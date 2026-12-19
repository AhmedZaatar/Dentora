import { Op } from "sequelize";
import { z } from "zod";
import {
	allConditionTypes_ToothRecord,
	allStatuses_ToothRecord,
	Appointment_ID,
	Appointment_PatientID,
	Patient_BirthDate,
	Patient_FullName,
	Patient_ID,
	Patient_IsActive,
	Patient_MedicalNotes,
	Procedure_Category,
	Procedure_DefaultPrice,
	Procedure_ID,
	Procedure_Name,
	ToothRecord_AppointmentID,
	ToothRecord_CompletedAt,
	ToothRecord_ConditionType,
	ToothRecord_CreatedBy,
	ToothRecord_DoctorID,
	ToothRecord_EstimatedPriceUsd,
	ToothRecord_ID,
	ToothRecord_Notes,
	ToothRecord_PatientID,
	ToothRecord_ProcedureID,
	ToothRecord_Status,
	ToothRecord_Surfaces,
	ToothRecord_ToothNumber,
	ToothRecordStatus_CANCELLED,
	ToothRecordStatus_COMPLETED,
	ToothRecordStatus_EXISTING,
	ToothRecordStatus_PLANNED,
	User_FullName,
	User_ID,
	User_IsActive,
	User_Role,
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
	mdlPatient,
	mdlProcedure,
	mdlToothRecord,
	mdlUser,
} from "../../../constants/modelNames.js";
import {
	Dentition_PERMANENT,
	Dentition_PRIMARY,
	FDI_PERMANENT_QUADRANTS,
	FDI_PERMANENT_TEETH,
	FDI_PRIMARY_QUADRANTS,
	FDI_PRIMARY_TEETH,
	TOOTH_CONDITION_META,
	TOOTH_RECORD_STATUS_META,
	TOOTH_SURFACE_META,
	TOOTH_SURFACES,
	getToothDentition,
	isValidFdiTooth,
	normalizeSurfaces,
} from "../../../constants/odontogram.js";
import { Api_Odontogram } from "../../../constants/SubApi.js";
import { Role_DOCTOR } from "../../../constants/user.js";
import { formatZodErrors, sendError, sendSuccess } from "./authentication/helper.js";
import {
	emptyToNull,
	getTodayLocal,
	nullablePositiveIdSchema,
	parsePositiveId,
	positiveIdSchema,
} from "./scheduling/timeUtils.js";

export const subapi = Api_Odontogram;

const toothNumberSchema = z.preprocess(
	(val) => {
		if (val === undefined || val === null || val === "") return val;
		const num = Number(val);
		return Number.isNaN(num) ? val : num;
	},
	z
		.number({ error: "رقم السن مطلوب" })
		.int("رقم السن يجب أن يكون عدداً صحيحاً")
		.refine(isValidFdiTooth, "رقم السن غير صالح وفق ترقيم FDI"),
);

const surfacesSchema = z
	.array(
		z.enum(TOOTH_SURFACES, {
			error: "رمز السطح التشريحي غير صالح (المسموح: O, M, D, B, L)",
		}),
		{ error: "الأسطح يجب أن تكون مصفوفة من الرموز (O, M, D, B, L)" },
	)
	.max(TOOTH_SURFACES.length, "عدد الأسطح لا يمكن أن يتجاوز 5");

const estimatedPriceSchema = z.preprocess((val) => {
	if (val === "") return null;
	if (val === undefined || val === null) return val;
	const num = Number(val);
	return Number.isNaN(num) ? val : num;
}, z.number({ error: "السعر التقديري يجب أن يكون رقماً" }).finite("السعر التقديري غير صالح").min(0, "السعر التقديري يجب أن يكون صفراً أو أكبر").nullable().optional());

const completedAtSchema = z.preprocess(
	emptyToNull,
	z
		.union([z.string().trim().min(1), z.date()])
		.transform((val, ctx) => {
			const dt = val instanceof Date ? val : new Date(val);
			if (Number.isNaN(dt.getTime())) {
				ctx.addIssue({
					code: "custom",
					message: "تاريخ الإنجاز غير صالح",
				});
				return z.NEVER;
			}
			return dt;
		})
		.nullable()
		.optional(),
);

const notesSchema = z.preprocess(
	emptyToNull,
	z.string().trim().max(5000, "الملاحظات طويلة جداً").nullable().optional(),
);

const conditionTypeSchema = z.enum(allConditionTypes_ToothRecord, {
	error: "نوع الحالة السريرية غير صالح",
});

const recordStatusSchema = z.enum(allStatuses_ToothRecord, {
	error: "حالة السجل غير صالحة",
});

const createRecordSchema = z.object({
	patient_id: positiveIdSchema("معرّف المريض"),
	tooth_number: toothNumberSchema,
	condition_type: conditionTypeSchema,
	surfaces: surfacesSchema.optional().default([]),
	record_status: recordStatusSchema.optional().default(ToothRecordStatus_EXISTING),
	procedure_id: nullablePositiveIdSchema("معرّف الإجراء"),
	estimated_price_usd: estimatedPriceSchema,
	doctor_id: nullablePositiveIdSchema("معرّف الطبيب"),
	appointment_id: nullablePositiveIdSchema("معرّف الموعد"),
	completed_at: completedAtSchema,
	notes: notesSchema,
});

const bulkCreateSchema = z.object({
	patient_id: positiveIdSchema("معرّف المريض"),
	tooth_numbers: z
		.array(toothNumberSchema, { error: "قائمة أرقام الأسنان مطلوبة" })
		.min(1, "يجب اختيار سن واحد على الأقل")
		.max(32, "الحد الأقصى للإضافة الجماعية هو 32 سناً")
		.superRefine((list, ctx) => {
			const unique = new Set(list);
			if (unique.size !== list.length) {
				ctx.addIssue({
					code: "custom",
					message: "قائمة أرقام الأسنان تحتوي على قيم مكررة",
				});
			}
		}),
	condition_type: conditionTypeSchema,
	surfaces: surfacesSchema.optional().default([]),
	record_status: recordStatusSchema.optional().default(ToothRecordStatus_EXISTING),
	procedure_id: nullablePositiveIdSchema("معرّف الإجراء"),
	estimated_price_usd: estimatedPriceSchema,
	doctor_id: nullablePositiveIdSchema("معرّف الطبيب"),
	appointment_id: nullablePositiveIdSchema("معرّف الموعد"),
	completed_at: completedAtSchema,
	notes: notesSchema,
});

const updateRecordSchema = z
	.object({
		condition_type: conditionTypeSchema.optional(),
		surfaces: surfacesSchema.optional(),
		record_status: recordStatusSchema.optional(),
		procedure_id: nullablePositiveIdSchema("معرّف الإجراء"),
		estimated_price_usd: estimatedPriceSchema,
		doctor_id: nullablePositiveIdSchema("معرّف الطبيب"),
		appointment_id: nullablePositiveIdSchema("معرّف الموعد"),
		completed_at: completedAtSchema,
		notes: notesSchema,
	})
	.refine(
		(d) =>
			d.condition_type !== undefined ||
			d.surfaces !== undefined ||
			d.record_status !== undefined ||
			d.procedure_id !== undefined ||
			d.estimated_price_usd !== undefined ||
			d.doctor_id !== undefined ||
			d.appointment_id !== undefined ||
			d.completed_at !== undefined ||
			d.notes !== undefined,
		{ message: "يجب إرسال حقل واحد على الأقل للتعديل" },
	);

const updateStatusSchema = z.object({
	record_status: recordStatusSchema,
	estimated_price_usd: estimatedPriceSchema,
	appointment_id: nullablePositiveIdSchema("معرّف الموعد"),
	completed_at: completedAtSchema,
	notes: notesSchema,
});

const recordIncludes = (db) => {
	const { [mdlProcedure]: Procedure, [mdlUser]: User } = db;
	return [
		{
			model: Procedure,
			as: "procedure",
			attributes: [Procedure_ID, Procedure_Name, Procedure_Category, Procedure_DefaultPrice],
			required: false,
		},
		{
			model: User,
			as: "doctor",
			attributes: [User_ID, User_FullName],
			required: false,
		},
		{
			model: User,
			as: "creator",
			attributes: [User_ID, User_FullName],
			required: false,
		},
	];
};

const toMoneyNumber = (val) => {
	if (val === null || val === undefined || val === "") return null;
	const num = Number(val);
	if (!Number.isFinite(num)) return null;
	return Number((Math.round(num * 100) / 100).toFixed(2));
};

const sumMoneyUsd = (records) => {
	let totalCents = 0;
	for (const rec of records) {
		const price = rec[ToothRecord_EstimatedPriceUsd];
		if (price === null || price === undefined || price === "") continue;
		const num = Number(price);
		if (!Number.isFinite(num)) continue;
		totalCents += Math.round(num * 100);
	}
	return Number((totalCents / 100).toFixed(2));
};

const serializeRecord = (row) => {
	const plain = typeof row?.toJSON === "function" ? row.toJSON() : { ...row };
	const procedure = plain.procedure
		? {
				...plain.procedure,
				[Procedure_DefaultPrice]: toMoneyNumber(plain.procedure[Procedure_DefaultPrice]),
			}
		: null;

	return {
		...plain,
		[ToothRecord_ToothNumber]: Number(plain[ToothRecord_ToothNumber]),
		[ToothRecord_Surfaces]: Array.isArray(plain[ToothRecord_Surfaces])
			? plain[ToothRecord_Surfaces]
			: [],
		[ToothRecord_EstimatedPriceUsd]: toMoneyNumber(plain[ToothRecord_EstimatedPriceUsd]),
		procedure,
	};
};

const computeSuggestedDentition = (birthDate) => {
	if (!birthDate || typeof birthDate !== "string") {
		return Dentition_PERMANENT;
	}
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate.trim());
	if (!match) {
		return Dentition_PERMANENT;
	}
	const by = Number(match[1]);
	const bm = Number(match[2]);
	const bd = Number(match[3]);

	const [ty, tm, td] = getTodayLocal().split("-").map(Number);
	let age = ty - by;
	if (tm < bm || (tm === bm && td < bd)) {
		age -= 1;
	}
	return age < 12 ? Dentition_PRIMARY : Dentition_PERMANENT;
};

const requiresPriceSnapshot = (status) =>
	status === ToothRecordStatus_PLANNED || status === ToothRecordStatus_COMPLETED;

const validateWritePatient = async (db, patientId, { transaction } = {}) => {
	const { [mdlPatient]: Patient } = db;
	const patient = await Patient.findByPk(patientId, {
		attributes: [Patient_ID, Patient_FullName, Patient_IsActive],
		transaction,
	});
	if (!patient) {
		return {
			ok: false,
			status: St_NOT_FOUND,
			message: "ملف المريض غير موجود",
			errors: [{ field: "patient_id", message: "ملف المريض غير موجود" }],
		};
	}
	if (patient[Patient_IsActive] !== true) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "لا يمكن تعديل المخطط السني لمريض مؤرشف أو غير نشط",
			errors: [{ field: "patient_id", message: "ملف المريض مؤرشف أو غير نشط" }],
		};
	}
	return { ok: true, patient };
};

const validateProcedure = async (db, procedureId, { transaction } = {}) => {
	if (procedureId === null || procedureId === undefined) {
		return { ok: true, procedure: null };
	}
	const { [mdlProcedure]: Procedure } = db;
	const procedure = await Procedure.findByPk(procedureId, {
		attributes: [Procedure_ID, Procedure_Name, Procedure_Category, Procedure_DefaultPrice],
		transaction,
	});
	if (!procedure) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "الإجراء الطبي المحدد غير موجود",
			errors: [{ field: "procedure_id", message: "الإجراء الطبي المحدد غير موجود" }],
		};
	}
	return { ok: true, procedure };
};

const validateAppointmentForPatient = async (db, appointmentId, patientId, { transaction } = {}) => {
	if (appointmentId === null || appointmentId === undefined) {
		return { ok: true };
	}
	const { [mdlAppointment]: Appointment } = db;
	const appointment = await Appointment.findByPk(appointmentId, {
		attributes: [Appointment_ID, Appointment_PatientID],
		transaction,
	});
	if (!appointment) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "الموعد المحدد غير موجود",
			errors: [{ field: "appointment_id", message: "الموعد المحدد غير موجود" }],
		};
	}
	if (Number(appointment[Appointment_PatientID]) !== Number(patientId)) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "الموعد المحدد لا يعود لهذا المريض",
			errors: [{ field: "appointment_id", message: "الموعد المحدد لا يعود لهذا المريض" }],
		};
	}
	return { ok: true };
};

const resolveDoctorId = async (db, req, requestedDoctorId, { transaction } = {}) => {
	const user = req.context?.user;
	if (user?.[User_Role] === Role_DOCTOR) {
		return { ok: true, doctorId: Number(user[User_ID]) };
	}
	if (requestedDoctorId === undefined || requestedDoctorId === null) {
		return { ok: true, doctorId: requestedDoctorId };
	}
	const { [mdlUser]: User } = db;
	const doctor = await User.findByPk(requestedDoctorId, {
		attributes: [User_ID, User_Role, User_IsActive],
		transaction,
	});
	if (!doctor) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "الطبيب المحدد غير موجود",
			errors: [{ field: "doctor_id", message: "الطبيب المحدد غير موجود" }],
		};
	}
	if (doctor[User_Role] !== Role_DOCTOR) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "المستخدم المحدد ليس طبيباً",
			errors: [{ field: "doctor_id", message: "المستخدم المحدد ليس طبيباً" }],
		};
	}
	if (doctor[User_IsActive] !== true) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "الطبيب المحدد غير نشط",
			errors: [{ field: "doctor_id", message: "الطبيب المحدد غير نشط" }],
		};
	}
	return { ok: true, doctorId: Number(doctor[User_ID]) };
};

const getMeta = async (req, res) => {
	return sendSuccess(res, St_OK, {
		permanent_teeth: FDI_PERMANENT_TEETH,
		primary_teeth: FDI_PRIMARY_TEETH,
		permanent_quadrants: FDI_PERMANENT_QUADRANTS,
		primary_quadrants: FDI_PRIMARY_QUADRANTS,
		surfaces: TOOTH_SURFACE_META,
		conditions: TOOTH_CONDITION_META,
		statuses: TOOTH_RECORD_STATUS_META,
	});
};

const getPatientOdontogram = async (req, res) => {
	try {
		const patientId = parsePositiveId(req.params.patientId);
		if (!patientId) {
			return sendError(res, St_BAD_REQUEST, "معرّف المريض غير صالح");
		}

		const db = req.app.locals.db;
		const { [mdlPatient]: Patient, [mdlToothRecord]: ToothRecord } = db;

		const patient = await Patient.findByPk(patientId, {
			attributes: [
				Patient_ID,
				Patient_FullName,
				Patient_BirthDate,
				Patient_MedicalNotes,
				Patient_IsActive,
			],
		});
		if (!patient) {
			return sendError(res, St_NOT_FOUND, "ملف المريض غير موجود");
		}

		const includeCancelled = req.query.include_cancelled === "true";

		const rows = await ToothRecord.findAll({
			where: { [ToothRecord_PatientID]: patientId },
			include: recordIncludes(db),
			order: [
				["created_at", "DESC"],
				[ToothRecord_ID, "DESC"],
			],
		});

		const allRecords = rows.map(serializeRecord);

		// Group all records by tooth_number; teeth_map ALWAYS excludes CANCELLED from active visual layers
		const recordsByTooth = new Map();
		for (const rec of allRecords) {
			const tNum = rec[ToothRecord_ToothNumber];
			if (!recordsByTooth.has(tNum)) {
				recordsByTooth.set(tNum, []);
			}
			recordsByTooth.get(tNum).push(rec);
		}

		const teeth_map = {};
		for (const [toothNumber, toothRecords] of recordsByTooth.entries()) {
			const active_records = toothRecords.filter(
				(r) => r[ToothRecord_Status] !== ToothRecordStatus_CANCELLED,
			);
			const surfaces_state = { O: [], M: [], D: [], B: [], L: [] };
			const whole_tooth_records = [];

			for (const rec of active_records) {
				if (rec[ToothRecord_Surfaces].length > 0) {
					for (const surface of rec[ToothRecord_Surfaces]) {
						if (surfaces_state[surface]) {
							surfaces_state[surface].push(rec);
						}
					}
				} else {
					whole_tooth_records.push(rec);
				}
			}

			teeth_map[String(toothNumber)] = {
				tooth_number: toothNumber,
				dentition: getToothDentition(toothNumber),
				active_records,
				surfaces_state,
				whole_tooth_records,
				has_existing: active_records.some((r) => r[ToothRecord_Status] === ToothRecordStatus_EXISTING),
				has_planned: active_records.some((r) => r[ToothRecord_Status] === ToothRecordStatus_PLANNED),
				has_completed: active_records.some((r) => r[ToothRecord_Status] === ToothRecordStatus_COMPLETED),
				history_count: toothRecords.length,
			};
		}

		const records = includeCancelled
			? allRecords
			: allRecords.filter((r) => r[ToothRecord_Status] !== ToothRecordStatus_CANCELLED);

		const existingRecords = allRecords.filter((r) => r[ToothRecord_Status] === ToothRecordStatus_EXISTING);
		const plannedRecords = allRecords.filter((r) => r[ToothRecord_Status] === ToothRecordStatus_PLANNED);
		const completedRecords = allRecords.filter((r) => r[ToothRecord_Status] === ToothRecordStatus_COMPLETED);

		const treatment_plan_summary = {
			existing_count: existingRecords.length,
			planned_count: plannedRecords.length,
			planned_total_usd: sumMoneyUsd(plannedRecords),
			completed_count: completedRecords.length,
			completed_total_usd: sumMoneyUsd(completedRecords),
			planned_items: plannedRecords.map((r) => ({
				id: r[ToothRecord_ID],
				tooth_number: r[ToothRecord_ToothNumber],
				condition_type: r[ToothRecord_ConditionType],
				surfaces: r[ToothRecord_Surfaces],
				estimated_price_usd: r[ToothRecord_EstimatedPriceUsd],
				procedure: r.procedure,
				notes: r[ToothRecord_Notes],
			})),
		};

		const patientPlain = patient.toJSON();
		return sendSuccess(res, St_OK, {
			patient: {
				...patientPlain,
				suggested_dentition: computeSuggestedDentition(patientPlain[Patient_BirthDate]),
			},
			teeth_map,
			records,
			treatment_plan_summary,
		});
	} catch (err) {
		console.error("Get patient odontogram error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب المخطط السني للمريض");
	}
};

const getToothHistory = async (req, res) => {
	try {
		const patientId = parsePositiveId(req.params.patientId);
		if (!patientId) {
			return sendError(res, St_BAD_REQUEST, "معرّف المريض غير صالح");
		}
		const toothNumber = Number(req.params.toothNumber);
		if (!isValidFdiTooth(toothNumber)) {
			return sendError(res, St_BAD_REQUEST, "رقم السن غير صالح وفق ترقيم FDI");
		}

		const db = req.app.locals.db;
		const { [mdlPatient]: Patient, [mdlToothRecord]: ToothRecord } = db;

		const patient = await Patient.findByPk(patientId, { attributes: [Patient_ID] });
		if (!patient) {
			return sendError(res, St_NOT_FOUND, "ملف المريض غير موجود");
		}

		const rows = await ToothRecord.findAll({
			where: {
				[ToothRecord_PatientID]: patientId,
				[ToothRecord_ToothNumber]: toothNumber,
			},
			include: recordIncludes(db),
			order: [
				["created_at", "DESC"],
				[ToothRecord_ID, "DESC"],
			],
		});

		const records = rows.map(serializeRecord);
		return sendSuccess(res, St_OK, {
			patient_id: patientId,
			tooth_number: toothNumber,
			dentition: getToothDentition(toothNumber),
			total: records.length,
			records,
		});
	} catch (err) {
		console.error("Get tooth history error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب تاريخ السن");
	}
};

const createRecord = async (req, res) => {
	try {
		const parsed = createRecordSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const db = req.app.locals.db;
		const { [mdlToothRecord]: ToothRecord } = db;
		const {
			patient_id,
			tooth_number,
			condition_type,
			surfaces,
			record_status,
			procedure_id = null,
			estimated_price_usd = null,
			doctor_id = null,
			appointment_id = null,
			completed_at = null,
			notes = null,
		} = parsed.data;

		const patientCheck = await validateWritePatient(db, patient_id);
		if (!patientCheck.ok) {
			return sendError(res, patientCheck.status, patientCheck.message, patientCheck.errors);
		}

		const procCheck = await validateProcedure(db, procedure_id);
		if (!procCheck.ok) {
			return sendError(res, procCheck.status, procCheck.message, procCheck.errors);
		}

		const apptCheck = await validateAppointmentForPatient(db, appointment_id, patient_id);
		if (!apptCheck.ok) {
			return sendError(res, apptCheck.status, apptCheck.message, apptCheck.errors);
		}

		const docCheck = await resolveDoctorId(db, req, doctor_id);
		if (!docCheck.ok) {
			return sendError(res, docCheck.status, docCheck.message, docCheck.errors);
		}

		const normalizedSurfaces = normalizeSurfaces(surfaces, condition_type);
		const resolvedPrice =
			estimated_price_usd !== null && estimated_price_usd !== undefined
				? toMoneyNumber(estimated_price_usd)
				: requiresPriceSnapshot(record_status) && procCheck.procedure
					? toMoneyNumber(procCheck.procedure[Procedure_DefaultPrice])
					: null;
		const resolvedCompletedAt =
			record_status === ToothRecordStatus_COMPLETED ? completed_at ?? new Date() : null;

		const created = await ToothRecord.create({
			[ToothRecord_PatientID]: patient_id,
			[ToothRecord_ToothNumber]: tooth_number,
			[ToothRecord_ConditionType]: condition_type,
			[ToothRecord_Surfaces]: normalizedSurfaces,
			[ToothRecord_Status]: record_status,
			[ToothRecord_ProcedureID]: procedure_id ?? null,
			[ToothRecord_EstimatedPriceUsd]: resolvedPrice,
			[ToothRecord_DoctorID]: docCheck.doctorId ?? null,
			[ToothRecord_AppointmentID]: appointment_id ?? null,
			[ToothRecord_CompletedAt]: resolvedCompletedAt,
			[ToothRecord_Notes]: notes ?? null,
			[ToothRecord_CreatedBy]: req.context?.user?.[User_ID] ?? null,
		});

		const reloaded = await ToothRecord.findByPk(created[ToothRecord_ID], {
			include: recordIncludes(db),
		});

		return sendSuccess(res, St_CREATED, serializeRecord(reloaded));
	} catch (err) {
		console.error("Create tooth record error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إضافة سجل السن");
	}
};

const bulkCreateRecords = async (req, res) => {
	const db = req.app.locals.db;
	const { sequelize, [mdlToothRecord]: ToothRecord } = db;

	try {
		const parsed = bulkCreateSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const {
			patient_id,
			tooth_numbers,
			condition_type,
			surfaces,
			record_status,
			procedure_id = null,
			estimated_price_usd = null,
			doctor_id = null,
			appointment_id = null,
			completed_at = null,
			notes = null,
		} = parsed.data;

		const patientCheck = await validateWritePatient(db, patient_id);
		if (!patientCheck.ok) {
			return sendError(res, patientCheck.status, patientCheck.message, patientCheck.errors);
		}

		const procCheck = await validateProcedure(db, procedure_id);
		if (!procCheck.ok) {
			return sendError(res, procCheck.status, procCheck.message, procCheck.errors);
		}

		const apptCheck = await validateAppointmentForPatient(db, appointment_id, patient_id);
		if (!apptCheck.ok) {
			return sendError(res, apptCheck.status, apptCheck.message, apptCheck.errors);
		}

		const docCheck = await resolveDoctorId(db, req, doctor_id);
		if (!docCheck.ok) {
			return sendError(res, docCheck.status, docCheck.message, docCheck.errors);
		}

		const normalizedSurfaces = normalizeSurfaces(surfaces, condition_type);
		const resolvedPrice =
			estimated_price_usd !== null && estimated_price_usd !== undefined
				? toMoneyNumber(estimated_price_usd)
				: requiresPriceSnapshot(record_status) && procCheck.procedure
					? toMoneyNumber(procCheck.procedure[Procedure_DefaultPrice])
					: null;
		const resolvedCompletedAt =
			record_status === ToothRecordStatus_COMPLETED ? completed_at ?? new Date() : null;
		const createdBy = req.context?.user?.[User_ID] ?? null;

		const createdIds = await sequelize.transaction(async (transaction) => {
			const createdRows = await ToothRecord.bulkCreate(
				tooth_numbers.map((toothNumber) => ({
					[ToothRecord_PatientID]: patient_id,
					[ToothRecord_ToothNumber]: toothNumber,
					[ToothRecord_ConditionType]: condition_type,
					[ToothRecord_Surfaces]: normalizedSurfaces,
					[ToothRecord_Status]: record_status,
					[ToothRecord_ProcedureID]: procedure_id ?? null,
					[ToothRecord_EstimatedPriceUsd]: resolvedPrice,
					[ToothRecord_DoctorID]: docCheck.doctorId ?? null,
					[ToothRecord_AppointmentID]: appointment_id ?? null,
					[ToothRecord_CompletedAt]: resolvedCompletedAt,
					[ToothRecord_Notes]: notes ?? null,
					[ToothRecord_CreatedBy]: createdBy,
				})),
				{ transaction, returning: true },
			);
			return createdRows.map((r) => r[ToothRecord_ID]);
		});

		const reloadedRows = await ToothRecord.findAll({
			where: { [ToothRecord_ID]: { [Op.in]: createdIds } },
			include: recordIncludes(db),
			order: [
				[ToothRecord_ToothNumber, "ASC"],
				[ToothRecord_ID, "ASC"],
			],
		});

		const items = reloadedRows.map(serializeRecord);
		return sendSuccess(res, St_CREATED, { items, count: items.length });
	} catch (err) {
		console.error("Bulk create tooth records error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء الإضافة الجماعية لسجلات الأسنان");
	}
};

const updateRecord = async (req, res) => {
	try {
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف السجل غير صالح");
		}

		const parsed = updateRecordSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const db = req.app.locals.db;
		const { [mdlToothRecord]: ToothRecord } = db;

		const existing = await ToothRecord.findByPk(id);
		if (!existing) {
			return sendError(res, St_NOT_FOUND, "سجل السن غير موجود");
		}

		if (existing[ToothRecord_Status] === ToothRecordStatus_CANCELLED) {
			return sendError(res, St_BAD_REQUEST, "لا يمكن تعديل سجل ملغى");
		}

		const patientCheck = await validateWritePatient(db, existing[ToothRecord_PatientID]);
		if (!patientCheck.ok) {
			return sendError(res, patientCheck.status, patientCheck.message, patientCheck.errors);
		}

		const mergedConditionType =
			parsed.data.condition_type ?? existing[ToothRecord_ConditionType];
		const mergedSurfacesRaw =
			parsed.data.surfaces !== undefined
				? parsed.data.surfaces
				: existing[ToothRecord_Surfaces];
		const mergedStatus = parsed.data.record_status ?? existing[ToothRecord_Status];
		const mergedProcedureId =
			parsed.data.procedure_id !== undefined
				? parsed.data.procedure_id
				: existing[ToothRecord_ProcedureID];

		const procCheck = await validateProcedure(db, mergedProcedureId);
		if (!procCheck.ok) {
			return sendError(res, procCheck.status, procCheck.message, procCheck.errors);
		}

		if (parsed.data.appointment_id !== undefined) {
			const apptCheck = await validateAppointmentForPatient(
				db,
				parsed.data.appointment_id,
				existing[ToothRecord_PatientID],
			);
			if (!apptCheck.ok) {
				return sendError(res, apptCheck.status, apptCheck.message, apptCheck.errors);
			}
		}

		const updates = {
			[ToothRecord_ConditionType]: mergedConditionType,
			[ToothRecord_Surfaces]: normalizeSurfaces(mergedSurfacesRaw, mergedConditionType),
			[ToothRecord_Status]: mergedStatus,
		};

		if (parsed.data.procedure_id !== undefined) {
			updates[ToothRecord_ProcedureID] = parsed.data.procedure_id;
		}
		if (parsed.data.appointment_id !== undefined) {
			updates[ToothRecord_AppointmentID] = parsed.data.appointment_id;
		}
		if (parsed.data.notes !== undefined) {
			updates[ToothRecord_Notes] = parsed.data.notes;
		}

		// Doctor assignment handling
		if (req.context?.user?.[User_Role] === Role_DOCTOR) {
			if (mergedStatus === ToothRecordStatus_COMPLETED) {
				updates[ToothRecord_DoctorID] = Number(req.context.user[User_ID]);
			} else if (parsed.data.doctor_id !== undefined) {
				updates[ToothRecord_DoctorID] = Number(req.context.user[User_ID]);
			}
		} else if (parsed.data.doctor_id !== undefined) {
			const docCheck = await resolveDoctorId(db, req, parsed.data.doctor_id);
			if (!docCheck.ok) {
				return sendError(res, docCheck.status, docCheck.message, docCheck.errors);
			}
			updates[ToothRecord_DoctorID] = docCheck.doctorId;
		}

		// Price handling + auto-snapshot when PLANNED/COMPLETED and empty with a procedure_id
		if (parsed.data.estimated_price_usd !== undefined) {
			if (
				parsed.data.estimated_price_usd === null &&
				requiresPriceSnapshot(mergedStatus) &&
				procCheck.procedure
			) {
				updates[ToothRecord_EstimatedPriceUsd] = toMoneyNumber(
					procCheck.procedure[Procedure_DefaultPrice],
				);
			} else {
				updates[ToothRecord_EstimatedPriceUsd] = toMoneyNumber(parsed.data.estimated_price_usd);
			}
		} else if (
			existing[ToothRecord_EstimatedPriceUsd] === null &&
			requiresPriceSnapshot(mergedStatus) &&
			procCheck.procedure
		) {
			updates[ToothRecord_EstimatedPriceUsd] = toMoneyNumber(
				procCheck.procedure[Procedure_DefaultPrice],
			);
		}

		// completed_at handling
		if (mergedStatus === ToothRecordStatus_COMPLETED) {
			updates[ToothRecord_CompletedAt] =
				parsed.data.completed_at ?? existing[ToothRecord_CompletedAt] ?? new Date();
		} else {
			updates[ToothRecord_CompletedAt] = null;
		}

		await existing.update(updates);

		const reloaded = await ToothRecord.findByPk(id, { include: recordIncludes(db) });
		return sendSuccess(res, St_OK, serializeRecord(reloaded));
	} catch (err) {
		console.error("Update tooth record error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تعديل سجل السن");
	}
};

const updateRecordStatus = async (req, res) => {
	try {
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف السجل غير صالح");
		}

		const parsed = updateStatusSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const db = req.app.locals.db;
		const { [mdlToothRecord]: ToothRecord } = db;

		const existing = await ToothRecord.findByPk(id);
		if (!existing) {
			return sendError(res, St_NOT_FOUND, "سجل السن غير موجود");
		}

		const patientCheck = await validateWritePatient(db, existing[ToothRecord_PatientID]);
		if (!patientCheck.ok) {
			return sendError(res, patientCheck.status, patientCheck.message, patientCheck.errors);
		}

		const { record_status: newStatus, estimated_price_usd, appointment_id, completed_at, notes } =
			parsed.data;

		if (appointment_id !== undefined) {
			const apptCheck = await validateAppointmentForPatient(
				db,
				appointment_id,
				existing[ToothRecord_PatientID],
			);
			if (!apptCheck.ok) {
				return sendError(res, apptCheck.status, apptCheck.message, apptCheck.errors);
			}
		}

		const updates = {
			[ToothRecord_Status]: newStatus,
		};

		if (appointment_id !== undefined) {
			updates[ToothRecord_AppointmentID] = appointment_id;
		}
		if (notes !== undefined) {
			updates[ToothRecord_Notes] = notes;
		}

		// Record completing doctor when DOCTOR marks a record COMPLETED
		if (newStatus === ToothRecordStatus_COMPLETED && req.context?.user?.[User_Role] === Role_DOCTOR) {
			updates[ToothRecord_DoctorID] = Number(req.context.user[User_ID]);
		}

		// Auto-snapshot procedure default_price when status becomes PLANNED/COMPLETED and price is empty
		if (estimated_price_usd !== undefined) {
			if (
				estimated_price_usd === null &&
				requiresPriceSnapshot(newStatus) &&
				existing[ToothRecord_ProcedureID]
			) {
				const procCheck = await validateProcedure(db, existing[ToothRecord_ProcedureID]);
				updates[ToothRecord_EstimatedPriceUsd] =
					procCheck.ok && procCheck.procedure
						? toMoneyNumber(procCheck.procedure[Procedure_DefaultPrice])
						: null;
			} else {
				updates[ToothRecord_EstimatedPriceUsd] = toMoneyNumber(estimated_price_usd);
			}
		} else if (
			existing[ToothRecord_EstimatedPriceUsd] === null &&
			requiresPriceSnapshot(newStatus) &&
			existing[ToothRecord_ProcedureID]
		) {
			const procCheck = await validateProcedure(db, existing[ToothRecord_ProcedureID]);
			if (procCheck.ok && procCheck.procedure) {
				updates[ToothRecord_EstimatedPriceUsd] = toMoneyNumber(
					procCheck.procedure[Procedure_DefaultPrice],
				);
			}
		}

		// completed_at handling
		if (newStatus === ToothRecordStatus_COMPLETED) {
			updates[ToothRecord_CompletedAt] =
				completed_at ?? existing[ToothRecord_CompletedAt] ?? new Date();
		} else {
			updates[ToothRecord_CompletedAt] = null;
		}

		await existing.update(updates);

		const reloaded = await ToothRecord.findByPk(id, { include: recordIncludes(db) });
		return sendSuccess(res, St_OK, serializeRecord(reloaded));
	} catch (err) {
		console.error("Update tooth record status error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تحديث حالة سجل السن");
	}
};

const deleteRecord = async (req, res) => {
	try {
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف السجل غير صالح");
		}

		const db = req.app.locals.db;
		const { [mdlToothRecord]: ToothRecord } = db;

		const existing = await ToothRecord.findByPk(id);
		if (!existing) {
			return sendError(res, St_NOT_FOUND, "سجل السن غير موجود");
		}

		const patientCheck = await validateWritePatient(db, existing[ToothRecord_PatientID]);
		if (!patientCheck.ok) {
			return sendError(res, patientCheck.status, patientCheck.message, patientCheck.errors);
		}

		if (
			req.context?.user?.[User_Role] === Role_DOCTOR &&
			existing[ToothRecord_Status] === ToothRecordStatus_COMPLETED
		) {
			return sendError(res, St_FORBIDDEN, "لا يملك الطبيب صلاحية حذف سجل سريري منجز");
		}

		await existing.destroy();
		return sendSuccess(res, St_OK, { id, deleted: true });
	} catch (err) {
		console.error("Delete tooth record error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء حذف سجل السن");
	}
};

export const register = (app, permissionCheck) => {
	app.get(`/${subapi}/meta`, permissionCheck(getMeta, subapi, "meta"));
	app.get(
		`/${subapi}/patient/:patientId/tooth/:toothNumber`,
		permissionCheck(getToothHistory, subapi, "getTooth"),
	);
	app.get(`/${subapi}/patient/:patientId`, permissionCheck(getPatientOdontogram, subapi, "getPatient"));
	app.post(`/${subapi}/records/bulk`, permissionCheck(bulkCreateRecords, subapi, "bulkCreate"));
	app.post(`/${subapi}/records`, permissionCheck(createRecord, subapi, "createRecord"));
	app.put(`/${subapi}/records/:id`, permissionCheck(updateRecord, subapi, "updateRecord"));
	app.patch(`/${subapi}/records/:id/status`, permissionCheck(updateRecordStatus, subapi, "updateStatus"));
	app.delete(`/${subapi}/records/:id`, permissionCheck(deleteRecord, subapi, "deleteRecord"));
};
