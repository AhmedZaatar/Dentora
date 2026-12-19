import { Op } from "sequelize";
import { z } from "zod";
import {
	allMethods_Payment,
	allStatuses_Invoice,
	allTypes_Payment,
	Clinic_ID,
	Clinic_IsActive,
	Clinic_Name,
	Currency_Code,
	Currency_ExchangeRateToUsd,
	Currency_IsBase,
	Currency_NameAr,
	Currency_Symbol,
	Invoice_ClinicID,
	Invoice_DiscountUsd,
	Invoice_DoctorID,
	Invoice_ID,
	Invoice_IssueDate,
	Invoice_Number,
	Invoice_PaidUsd,
	Invoice_PatientID,
	Invoice_RemainingUsd,
	Invoice_SessionID,
	Invoice_Status,
	Invoice_SubtotalUsd,
	Invoice_TotalUsd,
	Invoice_VoidedAt,
	Invoice_VoidedBy,
	Invoice_VoidReason,
	InvoiceStatus_PAID,
	InvoiceStatus_PARTIAL,
	InvoiceStatus_UNPAID,
	InvoiceStatus_VOID,
	openStatuses_Invoice,
	Patient_BirthDate,
	Patient_FullName,
	Patient_Gender,
	Patient_ID,
	Patient_IsActive,
	Patient_Phone,
	Payment_AmountOriginal,
	Payment_AmountUsd,
	Payment_ClinicID,
	Payment_CurrencyCode,
	Payment_Date,
	Payment_ExchangeRateSnapshot,
	Payment_ID,
	Payment_InvoiceID,
	Payment_IsVoid,
	Payment_Method,
	Payment_Notes,
	Payment_PatientID,
	Payment_ReceiptNumber,
	Payment_ReceivedBy,
	Payment_Type,
	Payment_VoidedAt,
	Payment_VoidedBy,
	Payment_VoidReason,
	PaymentMethod_CASH,
	PaymentType_PAYMENT,
	PaymentType_REFUND,
	Procedure_Category,
	Procedure_DefaultPrice,
	Procedure_ID,
	Procedure_Name,
	SessionStatus_CANCELLED,
	TreatmentSession_ClinicID,
	TreatmentSession_DoctorID,
	TreatmentSession_ID,
	TreatmentSession_PatientID,
	TreatmentSession_SessionDate,
	TreatmentSession_Status,
	User_FullName,
	User_ID,
	User_IsActive,
	User_Role,
} from "../../../constants/FieldsName.js";
import {
	St_BAD_REQUEST,
	St_CONFLICT,
	St_CREATED,
	St_FORBIDDEN,
	St_INTERNAL_SERVER_ERROR,
	St_NOT_FOUND,
	St_OK,
} from "../../../constants/HttpStatus.js";
import {
	mdlClinic,
	mdlCurrency,
	mdlInvoice,
	mdlInvoiceItem,
	mdlPatient,
	mdlPayment,
	mdlProcedure,
	mdlTreatmentSession,
	mdlUser,
} from "../../../constants/modelNames.js";
import { isValidFdiTooth } from "../../../constants/odontogram.js";
import { Api_Billing } from "../../../constants/SubApi.js";
import { Role_DOCTOR } from "../../../constants/user.js";
import { formatZodErrors, sendError, sendSuccess } from "./authentication/helper.js";
import { resolveEffectiveClinicId } from "./billing/clinicContext.js";
import {
	countActiveInvoicePayments,
	createInvoiceWithItems,
	getPatientBalanceSummary,
	recalculateInvoice,
	resolveLineItems,
} from "./billing/ledgerEngine.js";
import {
	BASE_CURRENCY_CODE,
	centsToNumber,
	resolveCurrencySnapshot,
	toCents,
} from "./billing/money.js";
import { acquirePatientBillingLock, generateReceiptNumber } from "./billing/numbering.js";
import { serializeInvoice, serializePayment } from "./billing/serializers.js";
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

export const subapi = Api_Billing;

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

const positiveMoneyInputSchema = (label) =>
	z.preprocess(
		(val) => {
			if (val === "" || val === null || val === undefined) return val;
			const num = Number(val);
			return Number.isNaN(num) ? val : num;
		},
		z
			.number({ error: `${label} مطلوب ويجب أن يكون رقماً` })
			.finite(`${label} غير صالح`)
			.gt(0, `${label} يجب أن يكون أكبر تماماً من 0`),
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

const invoiceItemInputSchema = z.object({
	procedure_id: nullablePositiveIdSchema("معرّف الإجراء"),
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

const createInvoiceSchema = z.object({
	patient_id: positiveIdSchema("معرّف المريض"),
	session_id: nullablePositiveIdSchema("معرّف الجلسة"),
	clinic_id: optionalPositiveIdSchema("معرّف العيادة"),
	doctor_id: nullablePositiveIdSchema("معرّف الطبيب"),
	issue_date: dateSchema("تاريخ الإصدار").optional(),
	items: z
		.array(invoiceItemInputSchema, { error: "بنود الفاتورة مطلوبة" })
		.min(1, "يجب أن تحتوي الفاتورة على بند واحد على الأقل"),
	discount_usd: moneyInputSchema("خصم الفاتورة بالدولار").default(0),
	notes: z.preprocess(
		emptyToNull,
		z.string().trim().max(5000, "الملاحظات طويلة جداً").nullable().optional(),
	),
});

const voidReasonSchema = z.object({
	void_reason: z
		.string({ error: "سبب الإلغاء المحاسبي مطلوب" })
		.trim()
		.min(2, "سبب الإلغاء يجب أن يكون حرفين على الأقل")
		.max(255, "سبب الإلغاء طويل جداً (الحد الأقصى 255 حرفاً)"),
});

const createPaymentSchema = z.object({
	patient_id: positiveIdSchema("معرّف المريض"),
	invoice_id: nullablePositiveIdSchema("معرّف الفاتورة"),
	clinic_id: optionalPositiveIdSchema("معرّف العيادة"),
	payment_type: z
		.enum(allTypes_Payment, {
			error: "نوع الحركة المالية يجب أن يكون PAYMENT أو REFUND",
		})
		.optional()
		.default(PaymentType_PAYMENT),
	payment_method: z
		.enum(allMethods_Payment, {
			error: "طريقة الدفع غير صالحة (CASH, CARD, TRANSFER, OTHER)",
		})
		.optional()
		.default(PaymentMethod_CASH),
	currency_code: z
		.string({ error: "رمز العملة مطلوب" })
		.trim()
		.toUpperCase()
		.min(2, "رمز العملة غير صالح")
		.max(10, "رمز العملة طويل جداً"),
	amount_original: positiveMoneyInputSchema("المبلغ بالعملة الأصلية"),
	payment_date: dateSchema("تاريخ الدفعة").optional(),
	notes: z.preprocess(
		emptyToNull,
		z.string().trim().max(5000, "الملاحظات طويلة جداً").nullable().optional(),
	),
});

const buildInvoiceListIncludes = (db) => {
	const { [mdlPatient]: Patient, [mdlClinic]: Clinic, [mdlUser]: User } = db;
	return [
		{
			model: Patient,
			as: "patient",
			attributes: [Patient_ID, Patient_FullName, Patient_Phone, Patient_IsActive],
		},
		{
			model: Clinic,
			as: "clinic",
			attributes: [Clinic_ID, Clinic_Name, Clinic_IsActive],
		},
		{
			model: User,
			as: "doctor",
			attributes: [User_ID, User_FullName, User_Role],
		},
	];
};

const buildInvoiceDetailIncludes = (db) => {
	const {
		[mdlInvoiceItem]: InvoiceItem,
		[mdlProcedure]: Procedure,
		[mdlPayment]: Payment,
		[mdlCurrency]: Currency,
		[mdlPatient]: Patient,
		[mdlClinic]: Clinic,
		[mdlUser]: User,
		[mdlTreatmentSession]: TreatmentSession,
	} = db;

	return [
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
			include: [
				{
					model: Currency,
					as: "currency",
					attributes: [
						Currency_Code,
						Currency_NameAr,
						Currency_Symbol,
						Currency_ExchangeRateToUsd,
						Currency_IsBase,
					],
				},
				{
					model: User,
					as: "receiver",
					attributes: [User_ID, User_FullName, User_Role],
				},
				{
					model: User,
					as: "voider",
					attributes: [User_ID, User_FullName, User_Role],
				},
			],
		},
		{
			model: Patient,
			as: "patient",
			attributes: [Patient_ID, Patient_FullName, Patient_Phone, Patient_IsActive],
		},
		{
			model: Clinic,
			as: "clinic",
			attributes: [Clinic_ID, Clinic_Name, Clinic_IsActive],
		},
		{
			model: User,
			as: "doctor",
			attributes: [User_ID, User_FullName, User_Role],
		},
		{
			model: TreatmentSession,
			as: "session",
		},
		{
			model: User,
			as: "creator",
			attributes: [User_ID, User_FullName, User_Role],
		},
		{
			model: User,
			as: "voider",
			attributes: [User_ID, User_FullName, User_Role],
		},
	];
};

const buildPaymentIncludes = (db) => {
	const {
		[mdlPatient]: Patient,
		[mdlClinic]: Clinic,
		[mdlCurrency]: Currency,
		[mdlInvoice]: Invoice,
		[mdlUser]: User,
	} = db;

	return [
		{
			model: Patient,
			as: "patient",
			attributes: [Patient_ID, Patient_FullName, Patient_Phone, Patient_IsActive],
		},
		{
			model: Clinic,
			as: "clinic",
			attributes: [Clinic_ID, Clinic_Name, Clinic_IsActive],
		},
		{
			model: Currency,
			as: "currency",
			attributes: [
				Currency_Code,
				Currency_NameAr,
				Currency_Symbol,
				Currency_ExchangeRateToUsd,
				Currency_IsBase,
			],
		},
		{
			model: Invoice,
			as: "invoice",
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
		{
			model: User,
			as: "receiver",
			attributes: [User_ID, User_FullName, User_Role],
		},
		{
			model: User,
			as: "voider",
			attributes: [User_ID, User_FullName, User_Role],
		},
	];
};

const parseDateRangeQuery = (query, fieldColumn) => {
	const dateExact = typeof query.date === "string" ? query.date.trim() : "";
	const dateFrom = typeof query.date_from === "string" ? query.date_from.trim() : "";
	const dateTo = typeof query.date_to === "string" ? query.date_to.trim() : "";

	if (dateExact) {
		if (!isValidCalendarDate(dateExact)) {
			return { ok: false, message: "صيغة التاريخ غير صالحة (المطلوب YYYY-MM-DD)" };
		}
		return { ok: true, condition: dateExact, dateFrom: dateExact, dateTo: dateExact };
	}

	if (dateFrom || dateTo) {
		if (dateFrom && !isValidCalendarDate(dateFrom)) {
			return { ok: false, message: "تاريخ البداية غير صالح (المطلوب YYYY-MM-DD)" };
		}
		if (dateTo && !isValidCalendarDate(dateTo)) {
			return { ok: false, message: "تاريخ النهاية غير صالح (المطلوب YYYY-MM-DD)" };
		}
		if (dateFrom && dateTo && dateFrom > dateTo) {
			return { ok: false, message: "تاريخ البداية يجب ألا يتجاوز تاريخ النهاية" };
		}
		const cond = {};
		if (dateFrom) cond[Op.gte] = dateFrom;
		if (dateTo) cond[Op.lte] = dateTo;
		return { ok: true, condition: cond, dateFrom: dateFrom || null, dateTo: dateTo || null };
	}

	return { ok: true, condition: undefined, fieldColumn };
};

// ============================================================================
// 1. INVOICES ENDPOINTS
// ============================================================================

const getInvoices = async (req, res) => {
	try {
		const db = req.app.locals.db;
		const { [mdlInvoice]: Invoice, [mdlPatient]: Patient } = db;
		const currentUser = req.context?.user;
		const isDoctor = currentUser?.[User_Role] === Role_DOCTOR;

		const where = {};

		if (req.query.patient_id !== undefined && req.query.patient_id !== "") {
			const pid = parsePositiveId(req.query.patient_id);
			if (!pid) return sendError(res, St_BAD_REQUEST, "معرّف المريض غير صالح");
			where[Invoice_PatientID] = pid;
		} else if (isDoctor) {
			// Restrict doctor center-wide invoice listing to their own invoices when no patient_id is provided
			where[Invoice_DoctorID] = Number(currentUser[User_ID]);
		}

		if (req.query.clinic_id !== undefined && req.query.clinic_id !== "") {
			const cid = parsePositiveId(req.query.clinic_id);
			if (!cid) return sendError(res, St_BAD_REQUEST, "معرّف العيادة غير صالح");
			where[Invoice_ClinicID] = cid;
		}

		if (req.query.doctor_id !== undefined && req.query.doctor_id !== "") {
			const did = parsePositiveId(req.query.doctor_id);
			if (!did) return sendError(res, St_BAD_REQUEST, "معرّف الطبيب غير صالح");
			if (isDoctor && !where[Invoice_PatientID] && did !== Number(currentUser[User_ID])) {
				return sendError(res, St_FORBIDDEN, "لا يملك الطبيب صلاحية عرض الفواتير العامة لطبيب آخر");
			}
			where[Invoice_DoctorID] = did;
		}

		if (req.query.session_id !== undefined && req.query.session_id !== "") {
			const sid = parsePositiveId(req.query.session_id);
			if (!sid) return sendError(res, St_BAD_REQUEST, "معرّف الجلسة غير صالح");
			where[Invoice_SessionID] = sid;
		}

		if (req.query.status !== undefined && req.query.status !== "") {
			const st = String(req.query.status).trim().toUpperCase();
			if (!allStatuses_Invoice.includes(st)) {
				return sendError(res, St_BAD_REQUEST, "حالة الفاتورة غير صالحة");
			}
			where[Invoice_Status] = st;
		}

		const dateFilter = parseDateRangeQuery(req.query, Invoice_IssueDate);
		if (!dateFilter.ok) {
			return sendError(res, St_BAD_REQUEST, dateFilter.message);
		}
		if (dateFilter.condition !== undefined) {
			where[Invoice_IssueDate] = dateFilter.condition;
		}

		const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
		if (search) {
			const matchingPatients = await Patient.findAll({
				where: {
					[Op.or]: [
						{ [Patient_FullName]: { [Op.iLike]: `%${search}%` } },
						{ [Patient_Phone]: { [Op.iLike]: `%${search}%` } },
					],
				},
				attributes: [Patient_ID],
			});
			const patientIds = matchingPatients.map((p) => Number(p[Patient_ID]));
			const orConditions = [{ [Invoice_Number]: { [Op.iLike]: `%${search}%` } }];
			if (patientIds.length > 0) {
				orConditions.push({ [Invoice_PatientID]: { [Op.in]: patientIds } });
			}
			where[Op.or] = orConditions;
		}

		const rawPage = Number.parseInt(String(req.query.page ?? "1"), 10);
		const rawLimit = Number.parseInt(String(req.query.limit ?? "20"), 10);
		const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
		const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
		const offset = (page - 1) * limit;

		const { count, rows } = await Invoice.findAndCountAll({
			where,
			include: buildInvoiceListIncludes(db),
			distinct: true,
			col: Invoice_ID,
			order: [
				[Invoice_IssueDate, "DESC"],
				[Invoice_ID, "DESC"],
			],
			limit,
			offset,
		});

		return sendSuccess(res, St_OK, {
			items: rows.map(serializeInvoice),
			pagination: {
				total: count,
				page,
				limit,
				totalPages: Math.ceil(count / limit),
			},
		});
	} catch (err) {
		console.error("Get invoices error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب قائمة الفواتير");
	}
};

const getInvoiceById = async (req, res) => {
	try {
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف الفاتورة غير صالح");
		}

		const db = req.app.locals.db;
		const { [mdlInvoice]: Invoice } = db;

		const invoice = await Invoice.findByPk(id, {
			include: buildInvoiceDetailIncludes(db),
		});

		if (!invoice) {
			return sendError(res, St_NOT_FOUND, "الفاتورة غير موجودة");
		}

		return sendSuccess(res, St_OK, serializeInvoice(invoice));
	} catch (err) {
		console.error("Get invoice detail error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب تفاصيل الفاتورة");
	}
};

const createInvoice = async (req, res) => {
	try {
		const parsed = createInvoiceSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const db = req.app.locals.db;
		const {
			[mdlPatient]: Patient,
			[mdlUser]: User,
			[mdlTreatmentSession]: TreatmentSession,
			[mdlInvoice]: Invoice,
		} = db;

		const {
			patient_id,
			session_id = null,
			clinic_id,
			doctor_id = null,
			issue_date,
			items,
			discount_usd,
			notes = null,
		} = parsed.data;

		const effectiveIssueDate = issue_date || getTodayLocal();
		const currentUserId = req.context?.user?.[User_ID] ?? null;

		const transaction = await db.sequelize.transaction();
		let createdInvoiceId = null;

		try {
			await acquirePatientBillingLock(db.sequelize, patient_id, transaction);

			const patient = await Patient.findByPk(patient_id, {
				attributes: [Patient_ID, Patient_FullName, Patient_IsActive],
				transaction,
			});
			if (!patient) {
				await transaction.rollback();
				return sendError(res, St_NOT_FOUND, "ملف المريض غير موجود", [
					{ field: "patient_id", message: "ملف المريض غير موجود" },
				]);
			}
			if (patient[Patient_IsActive] !== true) {
				await transaction.rollback();
				return sendError(res, St_BAD_REQUEST, "لا يمكن إصدار فاتورة لمريض مؤرشف أو غير نشط", [
					{ field: "patient_id", message: "ملف المريض مؤرشف أو غير نشط" },
				]);
			}

			let linkedSession = null;
			if (session_id !== null && session_id !== undefined) {
				linkedSession = await TreatmentSession.findByPk(session_id, { transaction });
				if (!linkedSession) {
					await transaction.rollback();
					return sendError(res, St_NOT_FOUND, "الجلسة العلاجية المحددة غير موجودة", [
						{ field: "session_id", message: "الجلسة غير موجودة" },
					]);
				}
				if (Number(linkedSession[TreatmentSession_PatientID]) !== Number(patient_id)) {
					await transaction.rollback();
					return sendError(res, St_BAD_REQUEST, "الجلسة المحددة لا تخص نفس المريض", [
						{ field: "session_id", message: "الجلسة تخص مريضاً آخر" },
					]);
				}
				if (linkedSession[TreatmentSession_Status] === SessionStatus_CANCELLED) {
					await transaction.rollback();
					return sendError(res, St_BAD_REQUEST, "لا يمكن إصدار فاتورة لجلسة علاجية ملغاة", [
						{ field: "session_id", message: "الجلسة العلاجية ملغاة" },
					]);
				}

				const existingSessionInvoice = await Invoice.findOne({
					where: {
						[Invoice_SessionID]: session_id,
						[Invoice_Status]: { [Op.ne]: InvoiceStatus_VOID },
					},
					attributes: [Invoice_ID, Invoice_Number],
					transaction,
				});
				if (existingSessionInvoice) {
					await transaction.rollback();
					return sendError(
						res,
						St_CONFLICT,
						`توجد فاتورة نشطة مرتبطة بهذه الجلسة مسبقاً (${existingSessionInvoice[Invoice_Number]})`,
						[{ field: "session_id", message: "الجلسة مفوترة مسبقاً" }],
					);
				}
			}

			let effectiveDoctorId =
				doctor_id !== null && doctor_id !== undefined
					? doctor_id
					: linkedSession
						? linkedSession[TreatmentSession_DoctorID]
						: null;

			if (doctor_id !== null && doctor_id !== undefined) {
				const doc = await User.findByPk(doctor_id, {
					attributes: [User_ID, User_Role, User_IsActive],
					transaction,
				});
				if (!doc || doc[User_Role] !== Role_DOCTOR) {
					await transaction.rollback();
					return sendError(res, St_BAD_REQUEST, "الطبيب المحدد غير موجود أو ليس بحساب طبيب", [
						{ field: "doctor_id", message: "معرّف الطبيب غير صالح" },
					]);
				}
			}

			const clinicCheck = await resolveEffectiveClinicId(db, {
				explicitClinicId: clinic_id ?? null,
				inheritedClinicId: linkedSession ? linkedSession[TreatmentSession_ClinicID] : null,
				transaction,
			});
			if (!clinicCheck.ok) {
				await transaction.rollback();
				return sendError(res, clinicCheck.status, clinicCheck.message, clinicCheck.errors);
			}

			const itemsCheck = await resolveLineItems(db, items, {
				patientId: patient_id,
				allowToothRecordLink: false,
				fieldPrefix: "items",
				transaction,
			});
			if (!itemsCheck.ok) {
				await transaction.rollback();
				return sendError(res, itemsCheck.status, itemsCheck.message, itemsCheck.errors);
			}

			const creation = await createInvoiceWithItems(db, {
				patientId: patient_id,
				sessionId: session_id ?? null,
				clinicId: clinicCheck.clinicId,
				doctorId: effectiveDoctorId,
				issueDate: effectiveIssueDate,
				resolvedItems: itemsCheck.items,
				discountUsd: discount_usd ?? 0,
				notes: notes ?? null,
				createdBy: currentUserId,
				discountField: "discount_usd",
				transaction,
			});
			if (!creation.ok) {
				await transaction.rollback();
				return sendError(res, creation.status, creation.message, creation.errors);
			}

			createdInvoiceId = creation.invoice[Invoice_ID];
			await transaction.commit();
		} catch (txErr) {
			if (!transaction.finished) await transaction.rollback();
			throw txErr;
		}

		const reloaded = await Invoice.findByPk(createdInvoiceId, {
			include: buildInvoiceDetailIncludes(db),
		});

		return sendSuccess(res, St_CREATED, serializeInvoice(reloaded));
	} catch (err) {
		console.error("Create invoice error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إنشاء الفاتورة");
	}
};

const voidInvoice = async (req, res) => {
	try {
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف الفاتورة غير صالح");
		}

		const parsed = voidReasonSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const db = req.app.locals.db;
		const { [mdlInvoice]: Invoice } = db;

		const initial = await Invoice.findByPk(id, {
			attributes: [Invoice_ID, Invoice_PatientID],
		});
		if (!initial) {
			return sendError(res, St_NOT_FOUND, "الفاتورة غير موجودة");
		}

		const transaction = await db.sequelize.transaction();
		try {
			await acquirePatientBillingLock(db.sequelize, initial[Invoice_PatientID], transaction);

			const invoice = await Invoice.findByPk(id, { transaction });
			if (!invoice) {
				await transaction.rollback();
				return sendError(res, St_NOT_FOUND, "الفاتورة غير موجودة");
			}

			if (invoice[Invoice_Status] === InvoiceStatus_VOID) {
				await transaction.rollback();
				return sendError(res, St_BAD_REQUEST, "هذه الفاتورة ملغاة مسبقاً");
			}

			const activePaymentsCount = await countActiveInvoicePayments(db, id, { transaction });
			if (activePaymentsCount > 0 || toCents(invoice[Invoice_PaidUsd]) > 0) {
				await transaction.rollback();
				return sendError(
					res,
					St_BAD_REQUEST,
					"لا يمكن إلغاء فاتورة لديها دفعات نشطة غير ملغاة؛ يجب إلغاء الدفعات المرتبطة أولاً",
				);
			}

			await invoice.update(
				{
					[Invoice_Status]: InvoiceStatus_VOID,
					[Invoice_RemainingUsd]: "0.00",
					[Invoice_VoidedBy]: req.context?.user?.[User_ID] ?? null,
					[Invoice_VoidedAt]: new Date(),
					[Invoice_VoidReason]: parsed.data.void_reason,
				},
				{ transaction },
			);

			await transaction.commit();
		} catch (txErr) {
			if (!transaction.finished) await transaction.rollback();
			throw txErr;
		}

		const reloaded = await Invoice.findByPk(id, {
			include: buildInvoiceDetailIncludes(db),
		});

		return sendSuccess(res, St_OK, serializeInvoice(reloaded));
	} catch (err) {
		console.error("Void invoice error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إلغاء الفاتورة");
	}
};

// ============================================================================
// 2. PAYMENTS & REFUNDS ENDPOINTS
// ============================================================================

const getPayments = async (req, res) => {
	try {
		const db = req.app.locals.db;
		const { [mdlPayment]: Payment } = db;
		const where = {};

		if (req.query.patient_id !== undefined && req.query.patient_id !== "") {
			const pid = parsePositiveId(req.query.patient_id);
			if (!pid) return sendError(res, St_BAD_REQUEST, "معرّف المريض غير صالح");
			where[Payment_PatientID] = pid;
		}

		if (req.query.invoice_id !== undefined && req.query.invoice_id !== "") {
			const iid = parsePositiveId(req.query.invoice_id);
			if (!iid) return sendError(res, St_BAD_REQUEST, "معرّف الفاتورة غير صالح");
			where[Payment_InvoiceID] = iid;
		}

		if (req.query.clinic_id !== undefined && req.query.clinic_id !== "") {
			const cid = parsePositiveId(req.query.clinic_id);
			if (!cid) return sendError(res, St_BAD_REQUEST, "معرّف العيادة غير صالح");
			where[Payment_ClinicID] = cid;
		}

		if (req.query.currency_code !== undefined && req.query.currency_code !== "") {
			where[Payment_CurrencyCode] = String(req.query.currency_code).trim().toUpperCase();
		}

		if (req.query.payment_type !== undefined && req.query.payment_type !== "") {
			const pt = String(req.query.payment_type).trim().toUpperCase();
			if (!allTypes_Payment.includes(pt)) {
				return sendError(res, St_BAD_REQUEST, "نوع الحركة المالية غير صالح");
			}
			where[Payment_Type] = pt;
		}

		if (req.query.payment_method !== undefined && req.query.payment_method !== "") {
			const pm = String(req.query.payment_method).trim().toUpperCase();
			if (!allMethods_Payment.includes(pm)) {
				return sendError(res, St_BAD_REQUEST, "طريقة الدفع غير صالحة");
			}
			where[Payment_Method] = pm;
		}

		const includeVoid =
			req.query.include_void === "true" || req.query.include_void === "1";
		if (!includeVoid) {
			where[Payment_IsVoid] = false;
		}

		const dateFilter = parseDateRangeQuery(req.query, Payment_Date);
		if (!dateFilter.ok) {
			return sendError(res, St_BAD_REQUEST, dateFilter.message);
		}
		if (dateFilter.condition !== undefined) {
			where[Payment_Date] = dateFilter.condition;
		}

		const rawPage = Number.parseInt(String(req.query.page ?? "1"), 10);
		const rawLimit = Number.parseInt(String(req.query.limit ?? "20"), 10);
		const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
		const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
		const offset = (page - 1) * limit;

		const { count, rows } = await Payment.findAndCountAll({
			where,
			include: buildPaymentIncludes(db),
			distinct: true,
			col: Payment_ID,
			order: [
				[Payment_Date, "DESC"],
				[Payment_ID, "DESC"],
			],
			limit,
			offset,
		});

		return sendSuccess(res, St_OK, {
			items: rows.map(serializePayment),
			pagination: {
				total: count,
				page,
				limit,
				totalPages: Math.ceil(count / limit),
			},
		});
	} catch (err) {
		console.error("Get payments error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب قائمة الدفعات");
	}
};

const createPayment = async (req, res) => {
	try {
		// Enforce centralized ADMIN-only permission for REFUND immediately (even before body schema details)
		if (
			typeof req.body?.payment_type === "string" &&
			req.body.payment_type.trim().toUpperCase() === PaymentType_REFUND &&
			!req.context?.hasPermission(subapi, "createRefund")
		) {
			return sendError(res, St_FORBIDDEN, "عملية الاسترداد النقدي متاحة لمدير النظام فقط");
		}

		const parsed = createPaymentSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const {
			patient_id,
			invoice_id = null,
			clinic_id,
			payment_type,
			payment_method,
			currency_code,
			amount_original,
			payment_date,
			notes = null,
		} = parsed.data;

		if (payment_type === PaymentType_REFUND && !req.context?.hasPermission(subapi, "createRefund")) {
			return sendError(res, St_FORBIDDEN, "عملية الاسترداد النقدي متاحة لمدير النظام فقط");
		}

		const effectivePaymentDate = payment_date || getTodayLocal();
		const currentUserId = req.context?.user?.[User_ID] ?? null;

		const db = req.app.locals.db;
		const { [mdlPatient]: Patient, [mdlInvoice]: Invoice, [mdlPayment]: Payment } = db;

		const transaction = await db.sequelize.transaction();
		let createdPaymentId = null;
		let updatedPatientBalance = null;

		try {
			await acquirePatientBillingLock(db.sequelize, patient_id, transaction);

			const patient = await Patient.findByPk(patient_id, {
				attributes: [Patient_ID, Patient_FullName, Patient_IsActive],
				transaction,
			});
			if (!patient) {
				await transaction.rollback();
				return sendError(res, St_NOT_FOUND, "ملف المريض غير موجود", [
					{ field: "patient_id", message: "ملف المريض غير موجود" },
				]);
			}

			let linkedInvoice = null;
			if (invoice_id !== null && invoice_id !== undefined) {
				linkedInvoice = await Invoice.findByPk(invoice_id, { transaction });
				if (!linkedInvoice) {
					await transaction.rollback();
					return sendError(res, St_NOT_FOUND, "الفاتورة المحددة غير موجودة", [
						{ field: "invoice_id", message: "الفاتورة غير موجودة" },
					]);
				}
				if (Number(linkedInvoice[Invoice_PatientID]) !== Number(patient_id)) {
					await transaction.rollback();
					return sendError(res, St_BAD_REQUEST, "الفاتورة المحددة لا تخص نفس المريض", [
						{ field: "invoice_id", message: "الفاتورة تخص مريضاً آخر" },
					]);
				}
				if (linkedInvoice[Invoice_Status] === InvoiceStatus_VOID) {
					await transaction.rollback();
					return sendError(res, St_BAD_REQUEST, "لا يمكن تسجيل دفعة أو استرداد على فاتورة ملغاة", [
						{ field: "invoice_id", message: "الفاتورة ملغاة (VOID)" },
					]);
				}
			}

			const clinicCheck = await resolveEffectiveClinicId(db, {
				explicitClinicId: clinic_id ?? null,
				inheritedClinicId: linkedInvoice ? linkedInvoice[Invoice_ClinicID] : null,
				allowInactiveInherited: true,
				transaction,
			});
			if (!clinicCheck.ok) {
				await transaction.rollback();
				return sendError(res, clinicCheck.status, clinicCheck.message, clinicCheck.errors);
			}

			const currencySnap = await resolveCurrencySnapshot(db, currency_code, amount_original, {
				transaction,
			});
			if (!currencySnap.ok) {
				await transaction.rollback();
				return sendError(res, currencySnap.status, currencySnap.message, currencySnap.errors);
			}

			if (payment_type === PaymentType_PAYMENT) {
				if (linkedInvoice) {
					// Ensure invoice state is freshly recalculated before validating remaining balance
					await recalculateInvoice(db, linkedInvoice[Invoice_ID], { transaction });
					await linkedInvoice.reload({ transaction });

					const remainingCents = toCents(linkedInvoice[Invoice_RemainingUsd]);
					if (remainingCents <= 0 || linkedInvoice[Invoice_Status] === InvoiceStatus_PAID) {
						await transaction.rollback();
						return sendError(res, St_BAD_REQUEST, "هذه الفاتورة مسددة بالكامل بالفعل", [
							{ field: "amount_original", message: "الرصيد المتبقي على الفاتورة يساوي 0" },
						]);
					}

					// Allow 0.01 USD (1 cent) rounding tolerance strictly for foreign currencies on open invoices
					const toleranceCents = !currencySnap.is_base && remainingCents > 0 ? 1 : 0;
					if (currencySnap.amountUsdCents > remainingCents + toleranceCents) {
						await transaction.rollback();
						return sendError(
							res,
							St_BAD_REQUEST,
							`مبلغ الدفعة (${currencySnap.amount_usd} USD) يتجاوز الرصيد المتبقي على الفاتورة (${linkedInvoice[Invoice_RemainingUsd]} USD)`,
							[
								{
									field: "amount_original",
									message: "المبلغ يتجاوز الرصيد المتبقي على الفاتورة",
								},
							],
						);
					}
				}
			} else if (payment_type === PaymentType_REFUND) {
				const currentBalance = await getPatientBalanceSummary(db, patient_id, { transaction });

				if (linkedInvoice) {
					await recalculateInvoice(db, linkedInvoice[Invoice_ID], { transaction });
					await linkedInvoice.reload({ transaction });

					const invoicePaidCents = toCents(linkedInvoice[Invoice_PaidUsd]);
					if (currencySnap.amountUsdCents > invoicePaidCents) {
						await transaction.rollback();
						return sendError(
							res,
							St_BAD_REQUEST,
							`مبلغ الاسترداد (${currencySnap.amount_usd} USD) يتجاوز المبلغ المدفوع على الفاتورة (${linkedInvoice[Invoice_PaidUsd]} USD)`,
							[
								{
									field: "amount_original",
									message: "مبلغ الاسترداد يتجاوز المدفوع على الفاتورة",
								},
							],
						);
					}
				}

				if (currencySnap.amountUsdCents > currentBalance.cents.netPaidCents) {
					await transaction.rollback();
					return sendError(
						res,
						St_BAD_REQUEST,
						"مبلغ الاسترداد يتجاوز صافي المبالغ التي دفعها المريض فعلياً",
						[
							{
								field: "amount_original",
								message: "لا يمكن استرداد مبلغ أكبر من صافي ما دفعه المريض",
							},
						],
					);
				}
			}

			const receiptNumber = await generateReceiptNumber(db, effectivePaymentDate, transaction);

			const createdPayment = await Payment.create(
				{
					[Payment_ReceiptNumber]: receiptNumber,
					[Payment_PatientID]: patient_id,
					[Payment_InvoiceID]: invoice_id ?? null,
					[Payment_ClinicID]: clinicCheck.clinicId,
					[Payment_Type]: payment_type,
					[Payment_Method]: payment_method,
					[Payment_CurrencyCode]: currencySnap.currency_code,
					[Payment_AmountOriginal]: currencySnap.amount_original,
					[Payment_ExchangeRateSnapshot]: currencySnap.exchange_rate_snapshot,
					[Payment_AmountUsd]: currencySnap.amount_usd,
					[Payment_Date]: effectivePaymentDate,
					[Payment_Notes]: notes ?? null,
					[Payment_IsVoid]: false,
					[Payment_ReceivedBy]: currentUserId,
				},
				{ transaction },
			);
			createdPaymentId = createdPayment[Payment_ID];

			if (linkedInvoice) {
				await recalculateInvoice(db, linkedInvoice[Invoice_ID], { transaction });
			}

			updatedPatientBalance = await getPatientBalanceSummary(db, patient_id, { transaction });
			await transaction.commit();
		} catch (txErr) {
			if (!transaction.finished) await transaction.rollback();
			throw txErr;
		}

		const reloadedPayment = await Payment.findByPk(createdPaymentId, {
			include: buildPaymentIncludes(db),
		});

		let reloadedInvoice = null;
		if (invoice_id) {
			reloadedInvoice = await Invoice.findByPk(invoice_id, {
				include: buildInvoiceDetailIncludes(db),
			});
		}

		return sendSuccess(res, St_CREATED, {
			payment: serializePayment(reloadedPayment),
			invoice: reloadedInvoice ? serializeInvoice(reloadedInvoice) : null,
			patient_balance: updatedPatientBalance.summary,
		});
	} catch (err) {
		console.error("Create payment error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تسجيل الحركة المالية");
	}
};

const voidPayment = async (req, res) => {
	try {
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف الدفعة غير صالح");
		}

		const parsed = voidReasonSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const db = req.app.locals.db;
		const { [mdlPayment]: Payment, [mdlInvoice]: Invoice } = db;

		const initial = await Payment.findByPk(id, {
			attributes: [Payment_ID, Payment_PatientID],
		});
		if (!initial) {
			return sendError(res, St_NOT_FOUND, "سجل الدفعة غير موجود");
		}

		const transaction = await db.sequelize.transaction();
		let linkedInvoiceId = null;
		let updatedPatientBalance = null;

		try {
			await acquirePatientBillingLock(db.sequelize, initial[Payment_PatientID], transaction);

			const payment = await Payment.findByPk(id, { transaction });
			if (!payment) {
				await transaction.rollback();
				return sendError(res, St_NOT_FOUND, "سجل الدفعة غير موجود");
			}

			if (payment[Payment_IsVoid] === true) {
				await transaction.rollback();
				return sendError(res, St_BAD_REQUEST, "هذه الدفعة ملغاة مسبقاً");
			}

			linkedInvoiceId = payment[Payment_InvoiceID] ?? null;
			const paymentUsdCents = toCents(payment[Payment_AmountUsd]);

			if (payment[Payment_Type] === PaymentType_PAYMENT) {
				// Prevent voiding a PAYMENT if an active REFUND already depended on those funds
				const currentPatientBal = await getPatientBalanceSummary(
					db,
					payment[Payment_PatientID],
					{ transaction },
				);
				if (currentPatientBal.cents.netPaidCents - paymentUsdCents < 0) {
					await transaction.rollback();
					return sendError(
						res,
						St_BAD_REQUEST,
						"لا يمكن إلغاء هذه الدفعة لوجود عملية استرداد نشطة معتمدة عليها؛ يجب إلغاء الاسترداد أولاً",
					);
				}

				if (linkedInvoiceId) {
					const inv = await Invoice.findByPk(linkedInvoiceId, { transaction });
					if (inv && inv[Invoice_Status] !== InvoiceStatus_VOID) {
						const invNetPaidCents = toCents(inv[Invoice_PaidUsd]);
						if (invNetPaidCents - paymentUsdCents < 0) {
							await transaction.rollback();
							return sendError(
								res,
								St_BAD_REQUEST,
								"لا يمكن إلغاء هذه الدفعة لوجود استرداد نشط مرتبط بنفس الفاتورة؛ يجب إلغاء الاسترداد أولاً",
							);
						}
					}
				}
			} else if (payment[Payment_Type] === PaymentType_REFUND && linkedInvoiceId) {
				// Prevent voiding a REFUND on an invoice if subsequent payments already refilled the invoice total
				const inv = await Invoice.findByPk(linkedInvoiceId, { transaction });
				if (inv && inv[Invoice_Status] !== InvoiceStatus_VOID) {
					const remainingCents = toCents(inv[Invoice_RemainingUsd]);
					const isBase = payment[Payment_CurrencyCode] === BASE_CURRENCY_CODE;
					const tolerance = !isBase ? 1 : 0;
					if (paymentUsdCents > remainingCents + tolerance) {
						await transaction.rollback();
						return sendError(
							res,
							St_BAD_REQUEST,
							"يتعذر إلغاء الاسترداد لأن الفاتورة سُددت لاحقاً وسيتجاوز المدفوع قيمة الفاتورة",
						);
					}
				}
			}

			await payment.update(
				{
					[Payment_IsVoid]: true,
					[Payment_VoidedBy]: req.context?.user?.[User_ID] ?? null,
					[Payment_VoidedAt]: new Date(),
					[Payment_VoidReason]: parsed.data.void_reason,
				},
				{ transaction },
			);

			if (linkedInvoiceId) {
				await recalculateInvoice(db, linkedInvoiceId, { transaction });
			}

			updatedPatientBalance = await getPatientBalanceSummary(
				db,
				payment[Payment_PatientID],
				{ transaction },
			);
			await transaction.commit();
		} catch (txErr) {
			if (!transaction.finished) await transaction.rollback();
			throw txErr;
		}

		const reloadedPayment = await Payment.findByPk(id, {
			include: buildPaymentIncludes(db),
		});

		let reloadedInvoice = null;
		if (linkedInvoiceId) {
			reloadedInvoice = await Invoice.findByPk(linkedInvoiceId, {
				include: buildInvoiceDetailIncludes(db),
			});
		}

		return sendSuccess(res, St_OK, {
			payment: serializePayment(reloadedPayment),
			invoice: reloadedInvoice ? serializeInvoice(reloadedInvoice) : null,
			patient_balance: updatedPatientBalance.summary,
		});
	} catch (err) {
		console.error("Void payment error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إلغاء الدفعة");
	}
};

// ============================================================================
// 3. PATIENT LEDGER & CASHBOX REPORTS
// ============================================================================

const getPatientLedger = async (req, res) => {
	try {
		const patientId = parsePositiveId(req.params.patientId);
		if (!patientId) {
			return sendError(res, St_BAD_REQUEST, "معرّف المريض غير صالح");
		}

		const db = req.app.locals.db;
		const {
			[mdlPatient]: Patient,
			[mdlInvoice]: Invoice,
			[mdlInvoiceItem]: InvoiceItem,
			[mdlProcedure]: Procedure,
			[mdlPayment]: Payment,
			[mdlClinic]: Clinic,
			[mdlUser]: User,
		} = db;

		const patient = await Patient.findByPk(patientId, {
			attributes: [
				Patient_ID,
				Patient_FullName,
				Patient_Phone,
				Patient_Gender,
				Patient_BirthDate,
				Patient_IsActive,
			],
		});
		if (!patient) {
			return sendError(res, St_NOT_FOUND, "ملف المريض غير موجود");
		}

		const [balance, invoices, payments] = await Promise.all([
			getPatientBalanceSummary(db, patientId),
			Invoice.findAll({
				where: { [Invoice_PatientID]: patientId },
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
						model: Clinic,
						as: "clinic",
						attributes: [Clinic_ID, Clinic_Name],
					},
					{
						model: User,
						as: "doctor",
						attributes: [User_ID, User_FullName],
					},
				],
				order: [
					[Invoice_IssueDate, "DESC"],
					[Invoice_ID, "DESC"],
				],
			}),
			Payment.findAll({
				where: { [Payment_PatientID]: patientId },
				include: buildPaymentIncludes(db),
				order: [
					[Payment_Date, "DESC"],
					[Payment_ID, "DESC"],
				],
			}),
		]);

		return sendSuccess(res, St_OK, {
			patient,
			...balance.summary,
			summary: balance.summary,
			invoices: invoices.map(serializeInvoice),
			payments: payments.map(serializePayment),
		});
	} catch (err) {
		console.error("Get patient ledger error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب دفتر حساب المريض");
	}
};

const getCashbox = async (req, res) => {
	try {
		const db = req.app.locals.db;
		const {
			[mdlPayment]: Payment,
			[mdlCurrency]: Currency,
			[mdlInvoice]: Invoice,
			[mdlClinic]: Clinic,
		} = db;

		let clinicId = null;
		let clinicObj = null;
		if (req.query.clinic_id !== undefined && req.query.clinic_id !== "") {
			clinicId = parsePositiveId(req.query.clinic_id);
			if (!clinicId) {
				return sendError(res, St_BAD_REQUEST, "معرّف العيادة غير صالح");
			}
			clinicObj = await Clinic.findByPk(clinicId, {
				attributes: [Clinic_ID, Clinic_Name, Clinic_IsActive],
			});
			if (!clinicObj) {
				return sendError(res, St_NOT_FOUND, "العيادة المحددة غير موجودة");
			}
		}

		const hasExplicitDate =
			(typeof req.query.date === "string" && req.query.date.trim() !== "") ||
			(typeof req.query.date_from === "string" && req.query.date_from.trim() !== "") ||
			(typeof req.query.date_to === "string" && req.query.date_to.trim() !== "");

		let paymentDateCondition;
		let reportDateFrom;
		let reportDateTo;

		if (hasExplicitDate) {
			const parsedDates = parseDateRangeQuery(req.query, Payment_Date);
			if (!parsedDates.ok) {
				return sendError(res, St_BAD_REQUEST, parsedDates.message);
			}
			paymentDateCondition = parsedDates.condition;
			reportDateFrom = parsedDates.dateFrom;
			reportDateTo = parsedDates.dateTo;
		} else {
			const today = getTodayLocal();
			paymentDateCondition = today;
			reportDateFrom = today;
			reportDateTo = today;
		}

		const paymentWhere = {
			[Payment_IsVoid]: false,
			[Payment_Date]: paymentDateCondition,
		};
		const openInvoiceWhere = {
			[Invoice_Status]: { [Op.in]: openStatuses_Invoice },
		};

		if (clinicId !== null) {
			paymentWhere[Payment_ClinicID] = clinicId;
			openInvoiceWhere[Invoice_ClinicID] = clinicId;
		}

		const [payments, openInvoices] = await Promise.all([
			Payment.findAll({
				where: paymentWhere,
				include: [
					{
						model: Currency,
						as: "currency",
						attributes: [Currency_Code, Currency_NameAr, Currency_Symbol, Currency_IsBase],
					},
				],
				order: [
					[Payment_Date, "ASC"],
					[Payment_ID, "ASC"],
				],
			}),
			Invoice.findAll({
				where: openInvoiceWhere,
				attributes: [Invoice_ID, Invoice_RemainingUsd, Invoice_Status],
			}),
		]);

		let totalPaymentsUsdCents = 0;
		let totalRefundsUsdCents = 0;
		let paymentsCount = 0;
		let refundsCount = 0;

		const currencyBuckets = new Map();
		const methodBuckets = new Map();

		for (const method of allMethods_Payment) {
			methodBuckets.set(method, {
				payment_method: method,
				paymentsUsdCents: 0,
				refundsUsdCents: 0,
				paymentsCount: 0,
				refundsCount: 0,
				count: 0,
				currencies: new Map(),
			});
		}

		for (const row of payments) {
			const code = row[Payment_CurrencyCode];
			const curMeta = row.currency;
			const origCents = toCents(row[Payment_AmountOriginal]);
			const usdCents = toCents(row[Payment_AmountUsd]);
			const isRefund = row[Payment_Type] === PaymentType_REFUND;
			const method = row[Payment_Method];

			if (isRefund) {
				totalRefundsUsdCents += usdCents;
				refundsCount += 1;
			} else {
				totalPaymentsUsdCents += usdCents;
				paymentsCount += 1;
			}

			if (!currencyBuckets.has(code)) {
				currencyBuckets.set(code, {
					currency_code: code,
					name_ar: curMeta ? curMeta[Currency_NameAr] : code,
					symbol: curMeta ? curMeta[Currency_Symbol] : code,
					is_base: curMeta ? Boolean(curMeta[Currency_IsBase]) : code === BASE_CURRENCY_CODE,
					paymentsOrigCents: 0,
					refundsOrigCents: 0,
					paymentsUsdCents: 0,
					refundsUsdCents: 0,
					count: 0,
				});
			}
			const cBucket = currencyBuckets.get(code);
			cBucket.count += 1;
			if (isRefund) {
				cBucket.refundsOrigCents += origCents;
				cBucket.refundsUsdCents += usdCents;
			} else {
				cBucket.paymentsOrigCents += origCents;
				cBucket.paymentsUsdCents += usdCents;
			}

			const mBucket = methodBuckets.get(method);
			if (mBucket) {
				mBucket.count += 1;
				if (isRefund) {
					mBucket.refundsUsdCents += usdCents;
					mBucket.refundsCount += 1;
				} else {
					mBucket.paymentsUsdCents += usdCents;
					mBucket.paymentsCount += 1;
				}

				if (!mBucket.currencies.has(code)) {
					mBucket.currencies.set(code, {
						currency_code: code,
						name_ar: curMeta ? curMeta[Currency_NameAr] : code,
						symbol: curMeta ? curMeta[Currency_Symbol] : code,
						paymentsOrigCents: 0,
						refundsOrigCents: 0,
						paymentsUsdCents: 0,
						refundsUsdCents: 0,
						count: 0,
					});
				}
				const mcBucket = mBucket.currencies.get(code);
				mcBucket.count += 1;
				if (isRefund) {
					mcBucket.refundsOrigCents += origCents;
					mcBucket.refundsUsdCents += usdCents;
				} else {
					mcBucket.paymentsOrigCents += origCents;
					mcBucket.paymentsUsdCents += usdCents;
				}
			}
		}

		const byCurrency = [...currencyBuckets.values()]
			.sort((a, b) => {
				if (a.is_base !== b.is_base) return a.is_base ? -1 : 1;
				return a.currency_code.localeCompare(b.currency_code);
			})
			.map((b) => ({
				currency_code: b.currency_code,
				name_ar: b.name_ar,
				symbol: b.symbol,
				payments_original: centsToNumber(b.paymentsOrigCents),
				refunds_original: centsToNumber(b.refundsOrigCents),
				net_original: centsToNumber(b.paymentsOrigCents - b.refundsOrigCents),
				payments_usd: centsToNumber(b.paymentsUsdCents),
				refunds_usd: centsToNumber(b.refundsUsdCents),
				net_usd: centsToNumber(b.paymentsUsdCents - b.refundsUsdCents),
				count: b.count,
			}));

		const byMethod = allMethods_Payment.map((method) => {
			const m = methodBuckets.get(method);
			const methodCurrencies = [...m.currencies.values()].map((mc) => ({
				currency_code: mc.currency_code,
				name_ar: mc.name_ar,
				symbol: mc.symbol,
				payments_original: centsToNumber(mc.paymentsOrigCents),
				refunds_original: centsToNumber(mc.refundsOrigCents),
				net_original: centsToNumber(mc.paymentsOrigCents - mc.refundsOrigCents),
				payments_usd: centsToNumber(mc.paymentsUsdCents),
				refunds_usd: centsToNumber(mc.refundsUsdCents),
				net_usd: centsToNumber(mc.paymentsUsdCents - mc.refundsUsdCents),
				count: mc.count,
			}));

			return {
				payment_method: m.payment_method,
				payments_usd: centsToNumber(m.paymentsUsdCents),
				refunds_usd: centsToNumber(m.refundsUsdCents),
				net_usd: centsToNumber(m.paymentsUsdCents - m.refundsUsdCents),
				payments_count: m.paymentsCount,
				refunds_count: m.refundsCount,
				count: m.count,
				by_currency: methodCurrencies,
			};
		});

		let outstandingCents = 0;
		let unpaidCount = 0;
		let partialCount = 0;
		for (const inv of openInvoices) {
			outstandingCents += toCents(inv[Invoice_RemainingUsd]);
			if (inv[Invoice_Status] === InvoiceStatus_UNPAID) unpaidCount += 1;
			else if (inv[Invoice_Status] === InvoiceStatus_PARTIAL) partialCount += 1;
		}

		const outstandingReceivablesUsd = centsToNumber(outstandingCents);
		const openInvoicesCount = openInvoices.length;

		return sendSuccess(res, St_OK, {
			period: {
				date_from: reportDateFrom,
				date_to: reportDateTo,
				clinic_id: clinicId,
				clinic: clinicObj,
			},
			totals_usd: {
				payments_usd: centsToNumber(totalPaymentsUsdCents),
				refunds_usd: centsToNumber(totalRefundsUsdCents),
				net_usd: centsToNumber(totalPaymentsUsdCents - totalRefundsUsdCents),
				payments_count: paymentsCount,
				refunds_count: refundsCount,
				transactions_count: payments.length,
			},
			by_currency: byCurrency,
			by_method: byMethod,
			outstanding_receivables_usd: outstandingReceivablesUsd,
			open_invoices_count: openInvoicesCount,
			outstanding_receivables: {
				outstanding_receivables_usd: outstandingReceivablesUsd,
				open_invoices_count: openInvoicesCount,
				unpaid_invoices_count: unpaidCount,
				partial_invoices_count: partialCount,
			},
		});
	} catch (err) {
		console.error("Get cashbox report error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب تقرير الصندوق");
	}
};

export const register = (app, permissionCheck) => {
	// Static & specific sub-paths registered strictly before parameterized /:id routes
	app.get(`/${subapi}/cashbox`, permissionCheck(getCashbox, subapi, "getCashbox"));
	app.get(
		`/${subapi}/patients/:patientId/ledger`,
		permissionCheck(getPatientLedger, subapi, "getPatientLedger"),
	);

	app.get(`/${subapi}/invoices`, permissionCheck(getInvoices, subapi, "getInvoices"));
	app.post(`/${subapi}/invoices`, permissionCheck(createInvoice, subapi, "createInvoice"));
	app.patch(`/${subapi}/invoices/:id/void`, permissionCheck(voidInvoice, subapi, "voidInvoice"));
	app.get(`/${subapi}/invoices/:id`, permissionCheck(getInvoiceById, subapi, "getInvoice"));

	app.get(`/${subapi}/payments`, permissionCheck(getPayments, subapi, "getPayments"));
	app.post(`/${subapi}/payments`, permissionCheck(createPayment, subapi, "createPayment"));
	app.patch(`/${subapi}/payments/:id/void`, permissionCheck(voidPayment, subapi, "voidPayment"));
};
