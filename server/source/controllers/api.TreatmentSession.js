import { Op } from "sequelize";
import { z } from "zod";
import {
	Appointment_ClinicID,
	Appointment_Date,
	Appointment_ID,
	Appointment_PatientID,
	Appointment_StartTime,
	Appointment_Status,
	AppointmentStatus_CANCELLED,
	AppointmentStatus_COMPLETED,
	Clinic_ID,
	Clinic_IsActive,
	Clinic_Name,
	Invoice_ClinicID,
	Invoice_DiscountUsd,
	Invoice_DoctorID,
	Invoice_ID,
	Invoice_IssueDate,
	Invoice_Number,
	Invoice_PaidUsd,
	Invoice_RemainingUsd,
	Invoice_SessionID,
	Invoice_Status,
	Invoice_SubtotalUsd,
	Invoice_TotalUsd,
	Invoice_VoidedAt,
	Invoice_VoidedBy,
	Invoice_VoidReason,
	InvoiceItem_Description,
	InvoiceItem_DiscountUsd,
	InvoiceItem_InvoiceID,
	InvoiceItem_LineTotalUsd,
	InvoiceItem_Notes,
	InvoiceItem_ProcedureID,
	InvoiceItem_Quantity,
	InvoiceItem_ToothNumber,
	InvoiceItem_UnitPriceUsd,
	InvoiceStatus_PAID,
	InvoiceStatus_UNPAID,
	InvoiceStatus_VOID,
	Patient_FullName,
	Patient_ID,
	Patient_IsActive,
	Patient_Phone,
	Procedure_Category,
	Procedure_DefaultPrice,
	Procedure_ID,
	Procedure_Name,
	SessionItem_Description,
	SessionItem_DiscountUsd,
	SessionItem_ID,
	SessionItem_LineTotalUsd,
	SessionItem_Notes,
	SessionItem_ProcedureID,
	SessionItem_Quantity,
	SessionItem_SessionID,
	SessionItem_ToothNumber,
	SessionItem_ToothRecordID,
	SessionItem_UnitPriceUsd,
	SessionStatus_CANCELLED,
	SessionStatus_COMPLETED,
	SessionStatus_OPEN,
	ToothRecord_AppointmentID,
	ToothRecord_CompletedAt,
	ToothRecord_ConditionType,
	ToothRecord_DoctorID,
	ToothRecord_EstimatedPriceUsd,
	ToothRecord_ID,
	ToothRecord_Status,
	ToothRecord_Surfaces,
	ToothRecord_ToothNumber,
	ToothRecordStatus_COMPLETED,
	ToothRecordStatus_PLANNED,
	TreatmentSession_AppointmentID,
	TreatmentSession_ChiefComplaint,
	TreatmentSession_ClinicID,
	TreatmentSession_ClinicalNotes,
	TreatmentSession_CreatedBy,
	TreatmentSession_Diagnosis,
	TreatmentSession_DoctorID,
	TreatmentSession_ID,
	TreatmentSession_PatientID,
	TreatmentSession_SessionDate,
	TreatmentSession_Status,
	User_FullName,
	User_ID,
	User_Role,
	allStatuses_TreatmentSession,
} from "../../../constants/FieldsName.js";
import {
	St_BAD_REQUEST,
	St_CREATED,
	St_FORBIDDEN,
	St_INTERNAL_SERVER_ERROR,
	St_NOT_FOUND,
	St_OK,
} from "../../../constants/HttpStatus.js";
import {
	mdlAppointment,
	mdlClinic,
	mdlInvoice,
	mdlInvoiceItem,
	mdlPatient,
	mdlPayment,
	mdlProcedure,
	mdlSessionItem,
	mdlToothRecord,
	mdlTreatmentSession,
	mdlUser,
} from "../../../constants/modelNames.js";
import { isValidFdiTooth } from "../../../constants/odontogram.js";
import { Api_TreatmentSession } from "../../../constants/SubApi.js";
import { Role_DOCTOR } from "../../../constants/user.js";
import { formatZodErrors, sendError, sendSuccess } from "./authentication/helper.js";
import { resolveEffectiveClinicId } from "./billing/clinicContext.js";
import {
	countActiveInvoicePayments,
	createInvoiceWithItems,
	resolveLineItems,
} from "./billing/ledgerEngine.js";
import { computeInvoiceSummary, toCents } from "./billing/money.js";
import { acquirePatientBillingLock } from "./billing/numbering.js";
import { serializeInvoice, serializeSession } from "./billing/serializers.js";
import { validateBookingRefs } from "./scheduling/conflicts.js";
import {
	dateSchema,
	emptyToNull,
	getTodayLocal,
	isValidCalendarDate,
	nullablePositiveIdSchema,
	optionalPositiveIdSchema,
	parsePositiveId,
	positiveIdSchema,
} from "./scheduling/timeUtils.js";

export const subapi = Api_TreatmentSession;

const moneyInputSchema = (label) =>
	z.preprocess(
		(val) => {
			if (val === "" || val === null || val === undefined) return undefined;
			const num = Number(val);
			return Number.isNaN(num) ? val : num;
		},
		z
			.number({ error: `${label} يجب أن يكون رقماً` })
			.finite(`${label} غير صالح`)
			.min(0, `${label} يجب أن يكون صفراً أو أكبر`)
			.optional(),
	);

const optionalToothNumberSchema = z.preprocess(
	(val) => {
		if (val === undefined || val === null || val === "") return null;
		const num = Number(val);
		return Number.isNaN(num) ? val : num;
	},
	z
		.number({ error: "رقم السن يجب أن يكون رقماً صحيحاً" })
		.int("رقم السن يجب أن يكون عدداً صحيحاً")
		.refine(isValidFdiTooth, "رقم السن غير صالح وفق ترقيم FDI")
		.nullable()
		.optional(),
);

const sessionItemInputSchema = z.object({
	procedure_id: nullablePositiveIdSchema("معرّف الإجراء"),
	tooth_record_id: nullablePositiveIdSchema("معرّف سجل السن"),
	tooth_number: optionalToothNumberSchema,
	description: z.preprocess(
		emptyToNull,
		z.string().trim().max(200, "وصف البند طويل جداً (الحد الأقصى 200 حرف)").nullable().optional(),
	),
	quantity: z.preprocess(
		(val) => (val === undefined || val === null || val === "" ? 1 : Number(val)),
		z
			.number({ error: "الكمية يجب أن تكون رقماً صحيحاً" })
			.int("الكمية يجب أن تكون عدداً صحيحاً")
			.min(1, "الكمية يجب أن تكون 1 على الأقل"),
	),
	unit_price_usd: moneyInputSchema("سعر الوحدة بالدولار"),
	discount_usd: moneyInputSchema("خصم البند بالدولار").default(0),
	notes: z.preprocess(
		emptyToNull,
		z.string().trim().max(255, "ملاحظة البند طويلة جداً (الحد الأقصى 255 حرفاً)").nullable().optional(),
	),
});

const createSessionSchema = z.object({
	patient_id: positiveIdSchema("معرّف المريض"),
	doctor_id: optionalPositiveIdSchema("معرّف الطبيب"),
	clinic_id: optionalPositiveIdSchema("معرّف العيادة"),
	appointment_id: nullablePositiveIdSchema("معرّف الموعد"),
	session_date: dateSchema("تاريخ الجلسة").optional(),
	chief_complaint: z.preprocess(
		emptyToNull,
		z.string().trim().max(255, "الشكوى الرئيسية طويلة جداً (الحد الأقصى 255 حرفاً)").nullable().optional(),
	),
	diagnosis: z.preprocess(
		emptyToNull,
		z.string().trim().max(5000, "التشخيص طويل جداً").nullable().optional(),
	),
	clinical_notes: z.preprocess(
		emptyToNull,
		z.string().trim().max(10000, "الملاحظات السريرية طويلة جداً").nullable().optional(),
	),
	status: z
		.enum([SessionStatus_OPEN, SessionStatus_COMPLETED], {
			error: "حالة الجلسة عند الإنشاء يجب أن تكون OPEN أو COMPLETED",
		})
		.optional()
		.default(SessionStatus_COMPLETED),
	items: z.array(sessionItemInputSchema, { error: "بنود الجلسة يجب أن تكون مصفوفة" }).optional().default([]),
	complete_tooth_records: z.boolean().optional().default(true),
	complete_appointment: z.boolean().optional().default(false),
	auto_create_invoice: z.boolean().optional().default(true),
	invoice_discount_usd: moneyInputSchema("خصم الفاتورة بالدولار").default(0),
	invoice_notes: z.preprocess(
		emptyToNull,
		z.string().trim().max(5000, "ملاحظات الفاتورة طويلة جداً").nullable().optional(),
	),
});

const updateSessionSchema = z
	.object({
		clinic_id: optionalPositiveIdSchema("معرّف العيادة"),
		appointment_id: nullablePositiveIdSchema("معرّف الموعد"),
		session_date: dateSchema("تاريخ الجلسة").optional(),
		chief_complaint: z.preprocess(
			emptyToNull,
			z.string().trim().max(255, "الشكوى الرئيسية طويلة جداً (الحد الأقصى 255 حرفاً)").nullable().optional(),
		),
		diagnosis: z.preprocess(
			emptyToNull,
			z.string().trim().max(5000, "التشخيص طويل جداً").nullable().optional(),
		),
		clinical_notes: z.preprocess(
			emptyToNull,
			z.string().trim().max(10000, "الملاحظات السريرية طويلة جداً").nullable().optional(),
		),
		status: z
			.enum([SessionStatus_OPEN, SessionStatus_COMPLETED], {
				error: "حالة الجلسة يجب أن تكون OPEN أو COMPLETED",
			})
			.optional(),
		items: z.array(sessionItemInputSchema, { error: "بنود الجلسة يجب أن تكون مصفوفة" }).optional(),
		complete_tooth_records: z.boolean().optional().default(true),
	})
	.refine(
		(d) =>
			d.clinic_id !== undefined ||
			d.appointment_id !== undefined ||
			d.session_date !== undefined ||
			d.chief_complaint !== undefined ||
			d.diagnosis !== undefined ||
			d.clinical_notes !== undefined ||
			d.status !== undefined ||
			d.items !== undefined,
		{ message: "يجب إرسال حقل واحد على الأقل للتعديل" },
	);

const cancelSessionSchema = z.object({
	reason: z.preprocess(
		emptyToNull,
		z.string().trim().max(255, "سبب الإلغاء طويل جداً").nullable().optional(),
	),
});

const buildSessionListIncludes = (db) => {
	const {
		[mdlSessionItem]: SessionItem,
		[mdlProcedure]: Procedure,
		[mdlToothRecord]: ToothRecord,
		[mdlPatient]: Patient,
		[mdlUser]: User,
		[mdlClinic]: Clinic,
		[mdlInvoice]: Invoice,
	} = db;

	return [
		{
			model: SessionItem,
			as: "items",
			include: [
				{
					model: Procedure,
					as: "procedure",
					attributes: [Procedure_ID, Procedure_Name, Procedure_Category, Procedure_DefaultPrice],
				},
				{
					model: ToothRecord,
					as: "toothRecord",
					attributes: [
						ToothRecord_ID,
						ToothRecord_ToothNumber,
						ToothRecord_ConditionType,
						ToothRecord_Surfaces,
						ToothRecord_Status,
						ToothRecord_EstimatedPriceUsd,
					],
				},
			],
		},
		{
			model: Patient,
			as: "patient",
			attributes: [Patient_ID, Patient_FullName, Patient_Phone, Patient_IsActive],
		},
		{
			model: User,
			as: "doctor",
			attributes: [User_ID, User_FullName, User_Role],
		},
		{
			model: Clinic,
			as: "clinic",
			attributes: [Clinic_ID, Clinic_Name, Clinic_IsActive],
		},
		{
			model: Invoice,
			as: "invoices",
			attributes: [
				Invoice_ID,
				Invoice_Number,
				Invoice_IssueDate,
				Invoice_SubtotalUsd,
				Invoice_DiscountUsd,
				Invoice_TotalUsd,
				Invoice_PaidUsd,
				Invoice_RemainingUsd,
				Invoice_Status,
			],
		},
	];
};

const buildSessionDetailIncludes = (db) => {
	const {
		[mdlAppointment]: Appointment,
		[mdlUser]: User,
		[mdlInvoice]: Invoice,
		[mdlInvoiceItem]: InvoiceItem,
		[mdlProcedure]: Procedure,
		[mdlPayment]: Payment,
	} = db;

	const base = buildSessionListIncludes(db).filter((inc) => inc.as !== "invoices");
	return [
		...base,
		{
			model: Appointment,
			as: "appointment",
			attributes: [Appointment_ID, Appointment_Date, Appointment_StartTime, Appointment_Status],
		},
		{
			model: User,
			as: "creator",
			attributes: [User_ID, User_FullName, User_Role],
		},
		{
			model: Invoice,
			as: "invoices",
			include: [
				{
					model: InvoiceItem,
					as: "items",
					include: [
						{
							model: Procedure,
							as: "procedure",
							attributes: [Procedure_ID, Procedure_Name, Procedure_Category, Procedure_DefaultPrice],
						},
					],
				},
				{
					model: Payment,
					as: "payments",
				},
			],
		},
	];
};

const completePlannedToothRecords = async (
	linkedToothRecords,
	{ doctorId, appointmentId = null, transaction },
) => {
	if (!Array.isArray(linkedToothRecords) || linkedToothRecords.length === 0) return;

	const now = new Date();
	const seen = new Set();
	for (const tr of linkedToothRecords) {
		const trId = Number(tr[ToothRecord_ID]);
		if (seen.has(trId)) continue;
		seen.add(trId);

		if (tr[ToothRecord_Status] === ToothRecordStatus_PLANNED) {
			const updates = {
				[ToothRecord_Status]: ToothRecordStatus_COMPLETED,
				[ToothRecord_CompletedAt]: now,
				[ToothRecord_DoctorID]: doctorId,
			};
			if (appointmentId !== null && appointmentId !== undefined) {
				updates[ToothRecord_AppointmentID] = appointmentId;
			}
			await tr.update(updates, { transaction });
		}
	}
};

export const get = async (req, res) => {
	try {
		const db = req.app.locals.db;
		const { [mdlTreatmentSession]: TreatmentSession } = db;
		const where = {};

		if (req.query.patient_id !== undefined && req.query.patient_id !== "") {
			const pid = parsePositiveId(req.query.patient_id);
			if (!pid) {
				return sendError(res, St_BAD_REQUEST, "معرّف المريض غير صالح");
			}
			where[TreatmentSession_PatientID] = pid;
		}

		if (req.query.doctor_id !== undefined && req.query.doctor_id !== "") {
			const did = parsePositiveId(req.query.doctor_id);
			if (!did) {
				return sendError(res, St_BAD_REQUEST, "معرّف الطبيب غير صالح");
			}
			where[TreatmentSession_DoctorID] = did;
		}

		if (req.query.clinic_id !== undefined && req.query.clinic_id !== "") {
			const cid = parsePositiveId(req.query.clinic_id);
			if (!cid) {
				return sendError(res, St_BAD_REQUEST, "معرّف العيادة غير صالح");
			}
			where[TreatmentSession_ClinicID] = cid;
		}

		if (req.query.appointment_id !== undefined && req.query.appointment_id !== "") {
			const aid = parsePositiveId(req.query.appointment_id);
			if (!aid) {
				return sendError(res, St_BAD_REQUEST, "معرّف الموعد غير صالح");
			}
			where[TreatmentSession_AppointmentID] = aid;
		}

		if (req.query.status !== undefined && req.query.status !== "") {
			const st = String(req.query.status).trim().toUpperCase();
			if (!allStatuses_TreatmentSession.includes(st)) {
				return sendError(res, St_BAD_REQUEST, "حالة الجلسة غير صالحة");
			}
			where[TreatmentSession_Status] = st;
		}

		const dateExact = typeof req.query.date === "string" ? req.query.date.trim() : "";
		const dateFrom = typeof req.query.date_from === "string" ? req.query.date_from.trim() : "";
		const dateTo = typeof req.query.date_to === "string" ? req.query.date_to.trim() : "";

		if (dateExact) {
			if (!isValidCalendarDate(dateExact)) {
				return sendError(res, St_BAD_REQUEST, "صيغة التاريخ غير صالحة (المطلوب YYYY-MM-DD)");
			}
			where[TreatmentSession_SessionDate] = dateExact;
		} else if (dateFrom || dateTo) {
			if (dateFrom && !isValidCalendarDate(dateFrom)) {
				return sendError(res, St_BAD_REQUEST, "تاريخ البداية غير صالح (المطلوب YYYY-MM-DD)");
			}
			if (dateTo && !isValidCalendarDate(dateTo)) {
				return sendError(res, St_BAD_REQUEST, "تاريخ النهاية غير صالح (المطلوب YYYY-MM-DD)");
			}
			if (dateFrom && dateTo && dateFrom > dateTo) {
				return sendError(res, St_BAD_REQUEST, "تاريخ البداية يجب ألا يتجاوز تاريخ النهاية");
			}
			const dateCond = {};
			if (dateFrom) dateCond[Op.gte] = dateFrom;
			if (dateTo) dateCond[Op.lte] = dateTo;
			where[TreatmentSession_SessionDate] = dateCond;
		}

		const rawPage = Number.parseInt(String(req.query.page ?? "1"), 10);
		const rawLimit = Number.parseInt(String(req.query.limit ?? "20"), 10);
		const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
		const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
		const offset = (page - 1) * limit;

		const { count, rows } = await TreatmentSession.findAndCountAll({
			where,
			include: buildSessionListIncludes(db),
			distinct: true,
			col: TreatmentSession_ID,
			order: [
				[TreatmentSession_SessionDate, "DESC"],
				[TreatmentSession_ID, "DESC"],
			],
			limit,
			offset,
		});

		return sendSuccess(res, St_OK, {
			items: rows.map(serializeSession),
			pagination: {
				total: count,
				page,
				limit,
				totalPages: Math.ceil(count / limit),
			},
		});
	} catch (err) {
		console.error("Get treatment sessions error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب الجلسات العلاجية");
	}
};

export const getOne = async (id, req, res) => {
	try {
		const numericId = parsePositiveId(id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف الجلسة غير صالح");
		}

		const db = req.app.locals.db;
		const { [mdlTreatmentSession]: TreatmentSession } = db;

		const session = await TreatmentSession.findByPk(numericId, {
			include: buildSessionDetailIncludes(db),
		});

		if (!session) {
			return sendError(res, St_NOT_FOUND, "الجلسة العلاجية غير موجودة");
		}

		return sendSuccess(res, St_OK, serializeSession(session));
	} catch (err) {
		console.error("Get treatment session detail error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب تفاصيل الجلسة العلاجية");
	}
};

export const post = async (req, res) => {
	try {
		const parsed = createSessionSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const db = req.app.locals.db;
		const currentUser = req.context?.user;
		const isDoctor = currentUser?.[User_Role] === Role_DOCTOR;

		const {
			patient_id,
			doctor_id,
			clinic_id,
			appointment_id = null,
			session_date,
			chief_complaint = null,
			diagnosis = null,
			clinical_notes = null,
			status,
			items,
			complete_tooth_records,
			complete_appointment,
			auto_create_invoice,
			invoice_discount_usd,
			invoice_notes = null,
		} = parsed.data;

		const effectiveDoctorId = isDoctor ? Number(currentUser[User_ID]) : doctor_id;
		if (!effectiveDoctorId) {
			return sendError(res, St_BAD_REQUEST, "يجب تحديد الطبيب المعالج للجلسة", [
				{ field: "doctor_id", message: "معرّف الطبيب مطلوب" },
			]);
		}

		const effectiveSessionDate = session_date || getTodayLocal();

		const {
			[mdlTreatmentSession]: TreatmentSession,
			[mdlSessionItem]: SessionItem,
			[mdlAppointment]: Appointment,
			[mdlInvoice]: Invoice,
			[mdlInvoiceItem]: InvoiceItem,
			[mdlProcedure]: Procedure,
		} = db;

		const transaction = await db.sequelize.transaction();
		let createdSessionId = null;
		let createdInvoiceId = null;

		try {
			await acquirePatientBillingLock(db.sequelize, patient_id, transaction);

			const refsCheck = await validateBookingRefs(db, {
				patient_id,
				doctor_id: effectiveDoctorId,
				transaction,
			});
			if (!refsCheck.ok) {
				await transaction.rollback();
				return sendError(res, refsCheck.status, refsCheck.message, refsCheck.errors);
			}

			let linkedAppointment = null;
			if (appointment_id !== null && appointment_id !== undefined) {
				linkedAppointment = await Appointment.findByPk(appointment_id, { transaction });
				if (!linkedAppointment) {
					await transaction.rollback();
					return sendError(res, St_BAD_REQUEST, "الموعد المرتبط غير موجود", [
						{ field: "appointment_id", message: "الموعد غير موجود" },
					]);
				}
				if (Number(linkedAppointment[Appointment_PatientID]) !== Number(patient_id)) {
					await transaction.rollback();
					return sendError(res, St_BAD_REQUEST, "الموعد المحدد لا يخص نفس المريض", [
						{ field: "appointment_id", message: "الموعد يخص مريضاً آخر" },
					]);
				}
			}

			const clinicCheck = await resolveEffectiveClinicId(db, {
				explicitClinicId: clinic_id ?? null,
				inheritedClinicId: linkedAppointment ? linkedAppointment[Appointment_ClinicID] : null,
				transaction,
			});
			if (!clinicCheck.ok) {
				await transaction.rollback();
				return sendError(res, clinicCheck.status, clinicCheck.message, clinicCheck.errors);
			}

			const itemsCheck = await resolveLineItems(db, items, {
				patientId: patient_id,
				allowToothRecordLink: true,
				fieldPrefix: "items",
				transaction,
			});
			if (!itemsCheck.ok) {
				await transaction.rollback();
				return sendError(res, itemsCheck.status, itemsCheck.message, itemsCheck.errors);
			}

			const resolvedItems = itemsCheck.items;

			const createdSession = await TreatmentSession.create(
				{
					[TreatmentSession_PatientID]: patient_id,
					[TreatmentSession_DoctorID]: effectiveDoctorId,
					[TreatmentSession_ClinicID]: clinicCheck.clinicId,
					[TreatmentSession_AppointmentID]: appointment_id ?? null,
					[TreatmentSession_SessionDate]: effectiveSessionDate,
					[TreatmentSession_ChiefComplaint]: chief_complaint ?? null,
					[TreatmentSession_Diagnosis]: diagnosis ?? null,
					[TreatmentSession_ClinicalNotes]: clinical_notes ?? null,
					[TreatmentSession_Status]: status,
					[TreatmentSession_CreatedBy]: currentUser?.[User_ID] ?? null,
				},
				{ transaction },
			);
			createdSessionId = createdSession[TreatmentSession_ID];

			if (resolvedItems.length > 0) {
				await SessionItem.bulkCreate(
					resolvedItems.map((it) => ({
						[SessionItem_SessionID]: createdSessionId,
						[SessionItem_ProcedureID]: it.procedure_id,
						[SessionItem_ToothRecordID]: it.tooth_record_id,
						[SessionItem_ToothNumber]: it.tooth_number,
						[SessionItem_Description]: it.description,
						[SessionItem_Quantity]: it.quantity,
						[SessionItem_UnitPriceUsd]: it.unit_price_usd,
						[SessionItem_DiscountUsd]: it.discount_usd,
						[SessionItem_LineTotalUsd]: it.line_total_usd,
						[SessionItem_Notes]: it.notes,
					})),
					{ transaction },
				);
			}

			if (complete_tooth_records && itemsCheck.linkedToothRecords?.length > 0) {
				await completePlannedToothRecords(itemsCheck.linkedToothRecords, {
					doctorId: effectiveDoctorId,
					appointmentId: appointment_id ?? null,
					transaction,
				});
			}

			if (
				complete_appointment &&
				linkedAppointment &&
				linkedAppointment[Appointment_Status] !== AppointmentStatus_CANCELLED
			) {
				await linkedAppointment.update(
					{ [Appointment_Status]: AppointmentStatus_COMPLETED },
					{ transaction },
				);
			}

			if (auto_create_invoice && resolvedItems.length > 0) {
				const invoiceCreation = await createInvoiceWithItems(db, {
					patientId: patient_id,
					sessionId: createdSessionId,
					clinicId: clinicCheck.clinicId,
					doctorId: effectiveDoctorId,
					issueDate: effectiveSessionDate,
					resolvedItems,
					discountUsd: invoice_discount_usd ?? 0,
					notes: invoice_notes ?? null,
					createdBy: currentUser?.[User_ID] ?? null,
					discountField: "invoice_discount_usd",
					transaction,
				});
				if (!invoiceCreation.ok) {
					await transaction.rollback();
					return sendError(
						res,
						invoiceCreation.status,
						invoiceCreation.message,
						invoiceCreation.errors,
					);
				}
				createdInvoiceId = invoiceCreation.invoice[Invoice_ID];
			}

			await transaction.commit();
		} catch (txErr) {
			if (!transaction.finished) await transaction.rollback();
			throw txErr;
		}

		const reloadedSession = await TreatmentSession.findByPk(createdSessionId, {
			include: buildSessionDetailIncludes(db),
		});

		let reloadedInvoice = null;
		if (createdInvoiceId) {
			reloadedInvoice = await Invoice.findByPk(createdInvoiceId, {
				include: [
					{
						model: InvoiceItem,
						as: "items",
						include: [
							{
								model: Procedure,
								as: "procedure",
								attributes: [Procedure_ID, Procedure_Name, Procedure_Category, Procedure_DefaultPrice],
							},
						],
					},
				],
			});
		}

		return sendSuccess(res, St_CREATED, {
			session: serializeSession(reloadedSession),
			invoice: reloadedInvoice ? serializeInvoice(reloadedInvoice) : null,
		});
	} catch (err) {
		console.error("Create treatment session error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إنشاء الجلسة العلاجية");
	}
};

const updateSession = async (req, res) => {
	try {
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف الجلسة غير صالح");
		}

		const parsed = updateSessionSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const db = req.app.locals.db;
		const {
			[mdlTreatmentSession]: TreatmentSession,
			[mdlSessionItem]: SessionItem,
			[mdlInvoice]: Invoice,
			[mdlInvoiceItem]: InvoiceItem,
			[mdlAppointment]: Appointment,
			[mdlPatient]: Patient,
		} = db;

		const currentUser = req.context?.user;
		const isDoctor = currentUser?.[User_Role] === Role_DOCTOR;

		const existingCheck = await TreatmentSession.findByPk(id);
		if (!existingCheck) {
			return sendError(res, St_NOT_FOUND, "الجلسة العلاجية غير موجودة");
		}

		if (isDoctor && Number(existingCheck[TreatmentSession_DoctorID]) !== Number(currentUser[User_ID])) {
			return sendError(res, St_FORBIDDEN, "لا يملك الطبيب صلاحية تعديل جلسة علاجية لطبيب آخر");
		}

		const transaction = await db.sequelize.transaction();
		try {
			await acquirePatientBillingLock(
				db.sequelize,
				existingCheck[TreatmentSession_PatientID],
				transaction,
			);

			const existing = await TreatmentSession.findByPk(id, { transaction });
			if (!existing) {
				await transaction.rollback();
				return sendError(res, St_NOT_FOUND, "الجلسة العلاجية غير موجودة");
			}

			if (existing[TreatmentSession_Status] === SessionStatus_CANCELLED) {
				await transaction.rollback();
				return sendError(res, St_BAD_REQUEST, "لا يمكن تعديل جلسة علاجية ملغاة");
			}

			const patient = await Patient.findByPk(existing[TreatmentSession_PatientID], {
				attributes: [Patient_ID, Patient_IsActive],
				transaction,
			});
			if (!patient || patient[Patient_IsActive] !== true) {
				await transaction.rollback();
				return sendError(res, St_BAD_REQUEST, "لا يمكن تعديل جلسة لمريض مؤرشف أو غير نشط");
			}

			const data = parsed.data;
			const sessionUpdates = {};

			if (data.clinic_id !== undefined) {
				const clinicCheck = await resolveEffectiveClinicId(db, {
					explicitClinicId: data.clinic_id,
					transaction,
				});
				if (!clinicCheck.ok) {
					await transaction.rollback();
					return sendError(res, clinicCheck.status, clinicCheck.message, clinicCheck.errors);
				}
				sessionUpdates[TreatmentSession_ClinicID] = clinicCheck.clinicId;
			}

			if (data.appointment_id !== undefined) {
				if (data.appointment_id !== null) {
					const appt = await Appointment.findByPk(data.appointment_id, { transaction });
					if (!appt) {
						await transaction.rollback();
						return sendError(res, St_BAD_REQUEST, "الموعد المرتبط غير موجود", [
							{ field: "appointment_id", message: "الموعد غير موجود" },
						]);
					}
					if (
						Number(appt[Appointment_PatientID]) !==
						Number(existing[TreatmentSession_PatientID])
					) {
						await transaction.rollback();
						return sendError(res, St_BAD_REQUEST, "الموعد المحدد لا يخص نفس المريض", [
							{ field: "appointment_id", message: "الموعد يخص مريضاً آخر" },
						]);
					}
				}
				sessionUpdates[TreatmentSession_AppointmentID] = data.appointment_id;
			}

			if (data.session_date !== undefined) {
				sessionUpdates[TreatmentSession_SessionDate] = data.session_date;
			}
			if (data.chief_complaint !== undefined) {
				sessionUpdates[TreatmentSession_ChiefComplaint] = data.chief_complaint;
			}
			if (data.diagnosis !== undefined) {
				sessionUpdates[TreatmentSession_Diagnosis] = data.diagnosis;
			}
			if (data.clinical_notes !== undefined) {
				sessionUpdates[TreatmentSession_ClinicalNotes] = data.clinical_notes;
			}
			if (data.status !== undefined) {
				sessionUpdates[TreatmentSession_Status] = data.status;
			}

			if (Object.keys(sessionUpdates).length > 0) {
				await existing.update(sessionUpdates, { transaction });
			}

			if (data.items !== undefined) {
				const activeInvoice = await Invoice.findOne({
					where: {
						[Invoice_SessionID]: id,
						[Invoice_Status]: { [Op.ne]: InvoiceStatus_VOID },
					},
					order: [[Invoice_ID, "DESC"]],
					transaction,
				});

				if (activeInvoice) {
					const activePaymentsCount = await countActiveInvoicePayments(
						db,
						activeInvoice[Invoice_ID],
						{ transaction },
					);
					if (
						activePaymentsCount > 0 ||
						activeInvoice[Invoice_Status] !== InvoiceStatus_UNPAID ||
						toCents(activeInvoice[Invoice_PaidUsd]) > 0
					) {
						await transaction.rollback();
						return sendError(
							res,
							St_BAD_REQUEST,
							"لا يمكن تعديل بنود الجلسة لوجود فاتورة مرتبطة مدفوعة جزئياً أو كلياً",
							[{ field: "items", message: "الفاتورة المرتبطة تحتوي على دفعات مسجلة" }],
						);
					}

					if (data.items.length === 0) {
						await transaction.rollback();
						return sendError(
							res,
							St_BAD_REQUEST,
							"لا يمكن إفراغ جميع بنود الجلسة مع وجود فاتورة نشطة مرتبطة بها",
							[{ field: "items", message: "يجب الإبقاء على بند واحد على الأقل أو إلغاء الفاتورة أولاً" }],
						);
					}
				}

				const itemsCheck = await resolveLineItems(db, data.items, {
					patientId: existing[TreatmentSession_PatientID],
					allowToothRecordLink: true,
					fieldPrefix: "items",
					transaction,
				});
				if (!itemsCheck.ok) {
					await transaction.rollback();
					return sendError(res, itemsCheck.status, itemsCheck.message, itemsCheck.errors);
				}

				const resolvedItems = itemsCheck.items;

				if (activeInvoice) {
					const syncedSummary = computeInvoiceSummary(
						resolvedItems,
						activeInvoice[Invoice_DiscountUsd],
						"items",
					);
					if (!syncedSummary.ok) {
						await transaction.rollback();
						return sendError(
							res,
							syncedSummary.status,
							"المجموع الفرعي الجديد للبنود أقل من الخصم المسجل على الفاتورة المرتبطة",
							syncedSummary.errors,
						);
					}

					await InvoiceItem.destroy({
						where: { [InvoiceItem_InvoiceID]: activeInvoice[Invoice_ID] },
						transaction,
					});

					await InvoiceItem.bulkCreate(
						resolvedItems.map((it) => ({
							[InvoiceItem_InvoiceID]: activeInvoice[Invoice_ID],
							[InvoiceItem_ProcedureID]: it.procedure_id,
							[InvoiceItem_ToothNumber]: it.tooth_number,
							[InvoiceItem_Description]: it.description,
							[InvoiceItem_Quantity]: it.quantity,
							[InvoiceItem_UnitPriceUsd]: it.unit_price_usd,
							[InvoiceItem_DiscountUsd]: it.discount_usd,
							[InvoiceItem_LineTotalUsd]: it.line_total_usd,
							[InvoiceItem_Notes]: it.notes,
						})),
						{ transaction },
					);

					const updatedInvoiceUpdates = {
						[Invoice_SubtotalUsd]: syncedSummary.subtotal_usd,
						[Invoice_TotalUsd]: syncedSummary.total_usd,
						[Invoice_RemainingUsd]: syncedSummary.total_usd,
						[Invoice_Status]:
							syncedSummary.totalCents === 0 ? InvoiceStatus_PAID : InvoiceStatus_UNPAID,
					};
					if (sessionUpdates[TreatmentSession_ClinicID] !== undefined) {
						updatedInvoiceUpdates[Invoice_ClinicID] = sessionUpdates[TreatmentSession_ClinicID];
					}
					await activeInvoice.update(updatedInvoiceUpdates, { transaction });
				}

				await SessionItem.destroy({
					where: { [SessionItem_SessionID]: id },
					transaction,
				});

				if (resolvedItems.length > 0) {
					await SessionItem.bulkCreate(
						resolvedItems.map((it) => ({
							[SessionItem_SessionID]: id,
							[SessionItem_ProcedureID]: it.procedure_id,
							[SessionItem_ToothRecordID]: it.tooth_record_id,
							[SessionItem_ToothNumber]: it.tooth_number,
							[SessionItem_Description]: it.description,
							[SessionItem_Quantity]: it.quantity,
							[SessionItem_UnitPriceUsd]: it.unit_price_usd,
							[SessionItem_DiscountUsd]: it.discount_usd,
							[SessionItem_LineTotalUsd]: it.line_total_usd,
							[SessionItem_Notes]: it.notes,
						})),
						{ transaction },
					);
				}

				if (data.complete_tooth_records && itemsCheck.linkedToothRecords?.length > 0) {
					await completePlannedToothRecords(itemsCheck.linkedToothRecords, {
						doctorId: existing[TreatmentSession_DoctorID],
						appointmentId:
							sessionUpdates[TreatmentSession_AppointmentID] !== undefined
								? sessionUpdates[TreatmentSession_AppointmentID]
								: existing[TreatmentSession_AppointmentID],
						transaction,
					});
				}
			}

			await transaction.commit();
		} catch (txErr) {
			if (!transaction.finished) await transaction.rollback();
			throw txErr;
		}

		const reloaded = await TreatmentSession.findByPk(id, {
			include: buildSessionDetailIncludes(db),
		});
		const serialized = serializeSession(reloaded);

		return sendSuccess(res, St_OK, {
			session: serialized,
			invoice: serialized.invoice,
		});
	} catch (err) {
		console.error("Update treatment session error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تعديل الجلسة العلاجية");
	}
};

const cancelSession = async (req, res) => {
	try {
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف الجلسة غير صالح");
		}

		const parsed = cancelSessionSchema.safeParse(req.body ?? {});
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const db = req.app.locals.db;
		const { [mdlTreatmentSession]: TreatmentSession, [mdlInvoice]: Invoice } = db;

		const currentUser = req.context?.user;
		const isDoctor = currentUser?.[User_Role] === Role_DOCTOR;

		const existingCheck = await TreatmentSession.findByPk(id);
		if (!existingCheck) {
			return sendError(res, St_NOT_FOUND, "الجلسة العلاجية غير موجودة");
		}

		if (isDoctor && Number(existingCheck[TreatmentSession_DoctorID]) !== Number(currentUser[User_ID])) {
			return sendError(res, St_FORBIDDEN, "لا يملك الطبيب صلاحية إلغاء جلسة علاجية لطبيب آخر");
		}

		const transaction = await db.sequelize.transaction();
		try {
			await acquirePatientBillingLock(
				db.sequelize,
				existingCheck[TreatmentSession_PatientID],
				transaction,
			);

			const existing = await TreatmentSession.findByPk(id, { transaction });
			if (!existing) {
				await transaction.rollback();
				return sendError(res, St_NOT_FOUND, "الجلسة العلاجية غير موجودة");
			}

			if (existing[TreatmentSession_Status] === SessionStatus_CANCELLED) {
				await transaction.rollback();
				return sendError(res, St_BAD_REQUEST, "الجلسة العلاجية ملغاة مسبقاً");
			}

			const activeInvoices = await Invoice.findAll({
				where: {
					[Invoice_SessionID]: id,
					[Invoice_Status]: { [Op.ne]: InvoiceStatus_VOID },
				},
				transaction,
			});

			for (const inv of activeInvoices) {
				const activePaymentsCount = await countActiveInvoicePayments(db, inv[Invoice_ID], {
					transaction,
				});
				if (
					activePaymentsCount > 0 ||
					inv[Invoice_Status] !== InvoiceStatus_UNPAID ||
					toCents(inv[Invoice_PaidUsd]) > 0
				) {
					await transaction.rollback();
					return sendError(
						res,
						St_BAD_REQUEST,
						"لا يمكن إلغاء الجلسة لوجود دفعات نشطة على الفاتورة المرتبطة؛ يجب إلغاء الدفعات أولاً",
					);
				}

				await inv.update(
					{
						[Invoice_Status]: InvoiceStatus_VOID,
						[Invoice_RemainingUsd]: "0.00",
						[Invoice_VoidedBy]: currentUser?.[User_ID] ?? null,
						[Invoice_VoidedAt]: new Date(),
						[Invoice_VoidReason]:
							parsed.data.reason || "إلغاء تلقائي نتيجة إلغاء الجلسة العلاجية المرتبطة",
					},
					{ transaction },
				);
			}

			await existing.update(
				{ [TreatmentSession_Status]: SessionStatus_CANCELLED },
				{ transaction },
			);

			await transaction.commit();
		} catch (txErr) {
			if (!transaction.finished) await transaction.rollback();
			throw txErr;
		}

		const reloaded = await TreatmentSession.findByPk(id, {
			include: buildSessionDetailIncludes(db),
		});
		const serialized = serializeSession(reloaded);

		return sendSuccess(res, St_OK, {
			session: serialized,
			invoice: serialized.invoice,
		});
	} catch (err) {
		console.error("Cancel treatment session error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إلغاء الجلسة العلاجية");
	}
};

export const register = (app, permissionCheck) => {
	app.put(`/${subapi}/:id`, permissionCheck(updateSession, subapi, "put"));
	app.patch(`/${subapi}/:id/cancel`, permissionCheck(cancelSession, subapi, "cancel"));
};
