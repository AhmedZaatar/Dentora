import { fn, col, Op } from "sequelize";
import { z } from "zod";
import {
	activeStatuses_Appointment,
	allStatuses_Appointment,
	Appointment_ClinicID,
	Appointment_CreatedBy,
	Appointment_Date,
	Appointment_DoctorID,
	Appointment_EndTime,
	Appointment_ID,
	Appointment_Notes,
	Appointment_PatientID,
	Appointment_Reason,
	Appointment_StartTime,
	Appointment_Status,
	AppointmentStatus_CANCELLED,
	AppointmentStatus_COMPLETED,
	AppointmentStatus_IN_PROGRESS,
	AppointmentStatus_SCHEDULED,
	AppointmentStatus_WAITING,
	Clinic_ID,
	Clinic_Name,
	DoctorScheduleException_DoctorID,
	DoctorScheduleException_EndTime,
	DoctorScheduleException_ExceptionDate,
	DoctorScheduleException_ID,
	DoctorScheduleException_Reason,
	DoctorScheduleException_StartTime,
	DoctorScheduleException_Type,
	ExceptionType_UNAVAILABLE,
	Patient_FullName,
	Patient_ID,
	Patient_MedicalNotes,
	Patient_Phone,
	User_FullName,
	User_ID,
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
	mdlAppointment,
	mdlClinic,
	mdlDoctorScheduleException,
	mdlPatient,
	mdlUser,
} from "../../../constants/modelNames.js";
import { Api_Appointment } from "../../../constants/SubApi.js";
import { Role_DOCTOR } from "../../../constants/user.js";
import { formatZodErrors, sendError, sendSuccess } from "./authentication/helper.js";
import {
	acquireDateLocks,
	evaluateBooking,
	findHardConflicts,
	resolveClinicId,
	validateActiveClinic,
	validateBookingRefs,
} from "./scheduling/conflicts.js";
import {
	dateDiffDays,
	dateSchema,
	emptyToNull,
	getTodayLocal,
	intervalsOverlap,
	isValidCalendarDate,
	optionalPositiveIdSchema,
	parsePositiveId,
	positiveIdSchema,
	timeSchema,
	timeToSeconds,
} from "./scheduling/timeUtils.js";

export const subapi = Api_Appointment;

const MAX_LIST_RANGE_DAYS = 93;

const appointmentIncludes = (db) => {
	const { [mdlPatient]: Patient, [mdlUser]: User, [mdlClinic]: Clinic } = db;
	return [
		{
			model: Patient,
			as: "patient",
			attributes: [Patient_ID, Patient_FullName, Patient_Phone, Patient_MedicalNotes],
		},
		{
			model: User,
			as: "doctor",
			attributes: [User_ID, User_FullName],
		},
		{
			model: Clinic,
			as: "clinic",
			attributes: [Clinic_ID, Clinic_Name],
		},
	];
};

const createAppointmentSchema = z
	.object({
		patient_id: positiveIdSchema("معرّف المريض"),
		doctor_id: positiveIdSchema("معرّف الطبيب"),
		clinic_id: optionalPositiveIdSchema("معرّف العيادة"),
		appointment_date: dateSchema("تاريخ الموعد"),
		start_time: timeSchema("وقت البداية"),
		end_time: timeSchema("وقت النهاية"),
		reason: z.preprocess(
			emptyToNull,
			z.string().trim().max(120, "سبب الزيارة طويل جداً (الحد الأقصى 120 حرفاً)").nullable().optional(),
		),
		notes: z.preprocess(
			emptyToNull,
			z.string().trim().max(5000, "الملاحظات طويلة جداً").nullable().optional(),
		),
		status: z
			.enum([AppointmentStatus_SCHEDULED, AppointmentStatus_WAITING], {
				error: "الحالة الابتدائية للموعد يجب أن تكون SCHEDULED أو WAITING",
			})
			.optional()
			.default(AppointmentStatus_SCHEDULED),
		allow_outside_schedule: z.boolean().optional().default(false),
	})
	.superRefine((data, ctx) => {
		if (timeToSeconds(data.start_time) >= timeToSeconds(data.end_time)) {
			ctx.addIssue({
				code: "custom",
				path: ["end_time"],
				message: "وقت النهاية يجب أن يكون بعد وقت البداية",
			});
		}
	});

const updateAppointmentSchema = z
	.object({
		patient_id: positiveIdSchema("معرّف المريض").optional(),
		doctor_id: positiveIdSchema("معرّف الطبيب").optional(),
		clinic_id: positiveIdSchema("معرّف العيادة").optional(),
		appointment_date: dateSchema("تاريخ الموعد").optional(),
		start_time: timeSchema("وقت البداية").optional(),
		end_time: timeSchema("وقت النهاية").optional(),
		reason: z.preprocess(
			emptyToNull,
			z.string().trim().max(120, "سبب الزيارة طويل جداً (الحد الأقصى 120 حرفاً)").nullable().optional(),
		),
		notes: z.preprocess(
			emptyToNull,
			z.string().trim().max(5000, "الملاحظات طويلة جداً").nullable().optional(),
		),
		allow_outside_schedule: z.boolean().optional().default(false),
	})
	.refine(
		(d) =>
			d.patient_id !== undefined ||
			d.doctor_id !== undefined ||
			d.clinic_id !== undefined ||
			d.appointment_date !== undefined ||
			d.start_time !== undefined ||
			d.end_time !== undefined ||
			d.reason !== undefined ||
			d.notes !== undefined,
		{ message: "يجب إرسال حقل واحد على الأقل للتعديل" },
	);

const rescheduleSchema = z
	.object({
		appointment_date: dateSchema("تاريخ الموعد"),
		start_time: timeSchema("وقت البداية"),
		end_time: timeSchema("وقت النهاية"),
		doctor_id: positiveIdSchema("معرّف الطبيب").optional(),
		clinic_id: positiveIdSchema("معرّف العيادة").optional(),
		allow_outside_schedule: z.boolean().optional().default(false),
	})
	.superRefine((data, ctx) => {
		if (timeToSeconds(data.start_time) >= timeToSeconds(data.end_time)) {
			ctx.addIssue({
				code: "custom",
				path: ["end_time"],
				message: "وقت النهاية يجب أن يكون بعد وقت البداية",
			});
		}
	});

const statusUpdateSchema = z.object({
	status: z.enum(allStatuses_Appointment, {
		error: "حالة الموعد غير صالحة",
	}),
});

const checkConflictQuerySchema = z
	.object({
		appointment_date: dateSchema("تاريخ الموعد"),
		start_time: timeSchema("وقت البداية"),
		end_time: timeSchema("وقت النهاية"),
		doctor_id: positiveIdSchema("معرّف الطبيب"),
		patient_id: optionalPositiveIdSchema("معرّف المريض"),
		clinic_id: optionalPositiveIdSchema("معرّف العيادة"),
		exclude_id: optionalPositiveIdSchema("معرّف الموعد المستثنى"),
	})
	.superRefine((data, ctx) => {
		if (timeToSeconds(data.start_time) >= timeToSeconds(data.end_time)) {
			ctx.addIssue({
				code: "custom",
				path: ["end_time"],
				message: "وقت النهاية يجب أن يكون بعد وقت البداية",
			});
		}
	});

/**
 * Attach `schedule_conflict_warning` and `schedule_conflict_exception` flags to appointments
 * using ONE query against UNAVAILABLE exceptions.
 */
const attachScheduleConflictWarnings = async (db, appointmentRows) => {
	const plainList = appointmentRows.map((row) => (typeof row.toJSON === "function" ? row.toJSON() : { ...row }));
	const activeItems = plainList.filter((a) => activeStatuses_Appointment.includes(a[Appointment_Status]));

	if (activeItems.length === 0) {
		return plainList.map((a) => ({
			...a,
			schedule_conflict_warning: false,
			schedule_conflict_exception: null,
		}));
	}

	const doctorIds = [...new Set(activeItems.map((a) => Number(a[Appointment_DoctorID])))];
	const dates = [...new Set(activeItems.map((a) => a[Appointment_Date]))];

	const { [mdlDoctorScheduleException]: DoctorScheduleException } = db;
	const unavailableExceptions = await DoctorScheduleException.findAll({
		where: {
			[DoctorScheduleException_Type]: ExceptionType_UNAVAILABLE,
			[DoctorScheduleException_DoctorID]: { [Op.in]: doctorIds },
			[DoctorScheduleException_ExceptionDate]: { [Op.in]: dates },
		},
		attributes: [
			DoctorScheduleException_ID,
			DoctorScheduleException_DoctorID,
			DoctorScheduleException_ExceptionDate,
			DoctorScheduleException_StartTime,
			DoctorScheduleException_EndTime,
			DoctorScheduleException_Reason,
		],
		order: [[DoctorScheduleException_StartTime, "ASC NULLS FIRST"]],
	});

	const exByKey = new Map();
	for (const ex of unavailableExceptions) {
		const p = ex.toJSON();
		const key = `${p[DoctorScheduleException_DoctorID]}|${p[DoctorScheduleException_ExceptionDate]}`;
		if (!exByKey.has(key)) exByKey.set(key, []);
		exByKey.get(key).push(p);
	}

	return plainList.map((appt) => {
		if (!activeStatuses_Appointment.includes(appt[Appointment_Status])) {
			return {
				...appt,
				schedule_conflict_warning: false,
				schedule_conflict_exception: null,
			};
		}

		const key = `${appt[Appointment_DoctorID]}|${appt[Appointment_Date]}`;
		const candidates = exByKey.get(key) ?? [];
		const match = candidates.find((ex) => {
			const exStart = ex[DoctorScheduleException_StartTime];
			const exEnd = ex[DoctorScheduleException_EndTime];
			if (exStart === null && exEnd === null) return true;
			if (exStart === null || exEnd === null) return false;
			return intervalsOverlap(appt[Appointment_StartTime], appt[Appointment_EndTime], exStart, exEnd);
		});

		return {
			...appt,
			schedule_conflict_warning: Boolean(match),
			schedule_conflict_exception: match
				? {
						id: match[DoctorScheduleException_ID],
						start_time: match[DoctorScheduleException_StartTime],
						end_time: match[DoctorScheduleException_EndTime],
						reason: match[DoctorScheduleException_Reason] ?? null,
					}
				: null,
		};
	});
};

export const get = async (req, res) => {
	try {
		const db = req.app.locals.db;
		const { [mdlAppointment]: Appointment } = db;
		const user = req.context?.user;
		const isDoctor = user?.[User_Role] === Role_DOCTOR;

		const where = {};

		// Doctor isolation
		if (isDoctor) {
			where[Appointment_DoctorID] = Number(user[User_ID]);
		} else if (req.query.doctor_id !== undefined && req.query.doctor_id !== "") {
			const doctorId = parsePositiveId(req.query.doctor_id);
			if (!doctorId) {
				return sendError(res, St_BAD_REQUEST, "معرّف الطبيب غير صالح");
			}
			where[Appointment_DoctorID] = doctorId;
		}

		if (req.query.clinic_id !== undefined && req.query.clinic_id !== "") {
			const clinicId = parsePositiveId(req.query.clinic_id);
			if (!clinicId) {
				return sendError(res, St_BAD_REQUEST, "معرّف العيادة غير صالح");
			}
			where[Appointment_ClinicID] = clinicId;
		}

		let patientId = null;
		if (req.query.patient_id !== undefined && req.query.patient_id !== "") {
			patientId = parsePositiveId(req.query.patient_id);
			if (!patientId) {
				return sendError(res, St_BAD_REQUEST, "معرّف المريض غير صالح");
			}
			where[Appointment_PatientID] = patientId;
		}

		if (typeof req.query.status === "string" && req.query.status.trim() !== "") {
			const statuses = req.query.status
				.split(",")
				.map((s) => s.trim().toUpperCase())
				.filter(Boolean);
			const invalid = statuses.filter((s) => !allStatuses_Appointment.includes(s));
			if (invalid.length > 0) {
				return sendError(res, St_BAD_REQUEST, `حالة موعد غير صالحة: ${invalid.join(", ")}`);
			}
			where[Appointment_Status] = statuses.length === 1 ? statuses[0] : { [Op.in]: statuses };
		}

		const rawDate = typeof req.query.date === "string" ? req.query.date.trim() : "";
		const rawDateFrom = typeof req.query.date_from === "string" ? req.query.date_from.trim() : "";
		const rawDateTo = typeof req.query.date_to === "string" ? req.query.date_to.trim() : "";
		const hasDateFilter = Boolean(rawDate || rawDateFrom || rawDateTo);

		let order;
		if (hasDateFilter) {
			if (rawDate) {
				if (!isValidCalendarDate(rawDate)) {
					return sendError(res, St_BAD_REQUEST, "التاريخ يجب أن يكون بصيغة صحيحة YYYY-MM-DD");
				}
				where[Appointment_Date] = rawDate;
			} else {
				const dateFrom = rawDateFrom || rawDateTo;
				const dateTo = rawDateTo || rawDateFrom;
				if (!isValidCalendarDate(dateFrom) || !isValidCalendarDate(dateTo)) {
					return sendError(res, St_BAD_REQUEST, "نطاق التاريخ يجب أن يكون بصيغة صحيحة YYYY-MM-DD");
				}
				if (dateFrom > dateTo) {
					return sendError(res, St_BAD_REQUEST, "تاريخ البداية يجب أن يكون قبل أو يساوي تاريخ النهاية");
				}
				if (dateDiffDays(dateFrom, dateTo) > MAX_LIST_RANGE_DAYS) {
					return sendError(
						res,
						St_BAD_REQUEST,
						`الحد الأقصى لنطاق جلب المواعيد هو ${MAX_LIST_RANGE_DAYS} يوماً`,
					);
				}
				where[Appointment_Date] = { [Op.between]: [dateFrom, dateTo] };
			}
			order = [
				[Appointment_Date, "ASC"],
				[Appointment_StartTime, "ASC"],
				[Appointment_ID, "ASC"],
			];
		} else if (patientId !== null) {
			// Amendment A: when patient_id is provided without date filters, return ALL of that patient's appointments (newest first)
			order = [
				[Appointment_Date, "DESC"],
				[Appointment_StartTime, "DESC"],
				[Appointment_ID, "DESC"],
			];
		} else {
			// Default to today only when none of date, date_from, date_to, patient_id is passed
			where[Appointment_Date] = getTodayLocal();
			order = [
				[Appointment_Date, "ASC"],
				[Appointment_StartTime, "ASC"],
				[Appointment_ID, "ASC"],
			];
		}

		const rows = await Appointment.findAll({
			where,
			include: appointmentIncludes(db),
			order,
		});

		const items = await attachScheduleConflictWarnings(db, rows);
		return sendSuccess(res, St_OK, {
			items,
			total: items.length,
		});
	} catch (err) {
		console.error("Get appointments error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب المواعيد");
	}
};

const summary = async (req, res) => {
	try {
		const db = req.app.locals.db;
		const { [mdlAppointment]: Appointment } = db;
		const user = req.context?.user;
		const isDoctor = user?.[User_Role] === Role_DOCTOR;

		const rawDate = typeof req.query.date === "string" ? req.query.date.trim() : "";
		const targetDate = rawDate || getTodayLocal();
		if (!isValidCalendarDate(targetDate)) {
			return sendError(res, St_BAD_REQUEST, "التاريخ يجب أن يكون بصيغة صحيحة YYYY-MM-DD");
		}

		const where = { [Appointment_Date]: targetDate };

		if (isDoctor) {
			where[Appointment_DoctorID] = Number(user[User_ID]);
		} else if (req.query.doctor_id !== undefined && req.query.doctor_id !== "") {
			const doctorId = parsePositiveId(req.query.doctor_id);
			if (!doctorId) {
				return sendError(res, St_BAD_REQUEST, "معرّف الطبيب غير صالح");
			}
			where[Appointment_DoctorID] = doctorId;
		}

		if (req.query.clinic_id !== undefined && req.query.clinic_id !== "") {
			const clinicId = parsePositiveId(req.query.clinic_id);
			if (!clinicId) {
				return sendError(res, St_BAD_REQUEST, "معرّف العيادة غير صالح");
			}
			where[Appointment_ClinicID] = clinicId;
		}

		const grouped = await Appointment.findAll({
			where,
			attributes: [Appointment_Status, [fn("COUNT", col(Appointment_ID)), "count"]],
			group: [Appointment_Status],
			raw: true,
		});

		const counts = {
			scheduled: 0,
			waiting: 0,
			in_progress: 0,
			completed: 0,
			cancelled: 0,
		};
		let total = 0;

		for (const row of grouped) {
			const c = Number(row.count) || 0;
			total += c;
			switch (row[Appointment_Status]) {
				case AppointmentStatus_SCHEDULED:
					counts.scheduled = c;
					break;
				case AppointmentStatus_WAITING:
					counts.waiting = c;
					break;
				case AppointmentStatus_IN_PROGRESS:
					counts.in_progress = c;
					break;
				case AppointmentStatus_COMPLETED:
					counts.completed = c;
					break;
				case AppointmentStatus_CANCELLED:
					counts.cancelled = c;
					break;
			}
		}

		return sendSuccess(res, St_OK, {
			date: targetDate,
			total,
			...counts,
		});
	} catch (err) {
		console.error("Get appointments summary error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب ملخص المواعيد");
	}
};

const checkConflict = async (req, res) => {
	try {
		const db = req.app.locals.db;

		// Amendment B: accept appointment_date as primary, with date as alias
		const normalizedQuery = {
			...req.query,
			appointment_date: req.query.appointment_date ?? req.query.date,
		};

		const parsed = checkConflictQuerySchema.safeParse(normalizedQuery);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { appointment_date, start_time, end_time, doctor_id, patient_id, clinic_id, exclude_id } =
			parsed.data;

		const refCheck = await validateBookingRefs(db, { patient_id, doctor_id });
		if (!refCheck.ok) {
			return sendError(res, refCheck.status, refCheck.message, refCheck.errors);
		}

		const clinicCheck = await resolveClinicId(db, clinic_id);
		if (!clinicCheck.ok) {
			return sendError(res, clinicCheck.status, clinicCheck.message, clinicCheck.errors);
		}

		const evaluation = await evaluateBooking(db, {
			date: appointment_date,
			start_time,
			end_time,
			doctor_id,
			clinic_id: clinicCheck.clinicId,
			patient_id,
			excludeId: exclude_id ?? null,
		});

		return sendSuccess(res, St_OK, {
			has_conflict: evaluation.conflicts.length > 0,
			conflicts: evaluation.conflicts,
			has_schedule_warning: evaluation.schedule_warnings.length > 0,
			schedule_warnings: evaluation.schedule_warnings,
			schedule_note: evaluation.schedule_note,
			availability: evaluation.availability,
			clinic_id: clinicCheck.clinicId,
		});
	} catch (err) {
		console.error("Check conflict error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء فحص تعارض المواعيد");
	}
};

export const getOne = async (id, req, res) => {
	try {
		const numericId = parsePositiveId(id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف الموعد غير صالح");
		}

		const db = req.app.locals.db;
		const { [mdlAppointment]: Appointment } = db;
		const appointment = await Appointment.findByPk(numericId, {
			include: appointmentIncludes(db),
		});
		if (!appointment) {
			return sendError(res, St_NOT_FOUND, "الموعد غير موجود");
		}

		const user = req.context?.user;
		if (user?.[User_Role] === Role_DOCTOR && Number(appointment[Appointment_DoctorID]) !== Number(user[User_ID])) {
			return sendError(res, St_FORBIDDEN, "غير مسموح بعرض موعد طبيب آخر");
		}

		const [enriched] = await attachScheduleConflictWarnings(db, [appointment]);
		return sendSuccess(res, St_OK, enriched);
	} catch (err) {
		console.error("Get appointment error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب تفاصيل الموعد");
	}
};

export const post = async (req, res) => {
	const db = req.app.locals.db;
	const { sequelize, [mdlAppointment]: Appointment } = db;

	try {
		const parsed = createAppointmentSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const {
			patient_id,
			doctor_id,
			clinic_id,
			appointment_date,
			start_time,
			end_time,
			reason = null,
			notes = null,
			status,
			allow_outside_schedule,
		} = parsed.data;

		const refCheck = await validateBookingRefs(db, { patient_id, doctor_id });
		if (!refCheck.ok) {
			return sendError(res, refCheck.status, refCheck.message, refCheck.errors);
		}

		const clinicCheck = await resolveClinicId(db, clinic_id);
		if (!clinicCheck.ok) {
			return sendError(res, clinicCheck.status, clinicCheck.message, clinicCheck.errors);
		}
		const resolvedClinicId = clinicCheck.clinicId;

		const transaction = await sequelize.transaction();
		let createdId;
		let evaluation;
		try {
			await acquireDateLocks(sequelize, [appointment_date], transaction);

			evaluation = await evaluateBooking(db, {
				date: appointment_date,
				start_time,
				end_time,
				doctor_id,
				clinic_id: resolvedClinicId,
				patient_id,
				transaction,
			});

			if (evaluation.conflicts.length > 0) {
				await transaction.rollback();
				return sendError(
					res,
					St_CONFLICT,
					"يتعذر الحجز لوجود تعارض في الوقت",
					evaluation.conflicts.map((c) => ({ field: "start_time", message: c.message })),
					{
						conflicts: evaluation.conflicts,
						schedule_warnings: evaluation.schedule_warnings,
					},
				);
			}

			if (evaluation.schedule_warnings.length > 0 && !allow_outside_schedule) {
				await transaction.rollback();
				return sendError(
					res,
					St_CONFLICT,
					"الموعد يخالف جدول دوام الطبيب، أرسل allow_outside_schedule لتأكيد الحجز",
					evaluation.schedule_warnings.map((w) => ({ field: "start_time", message: w.message })),
					{
						requires_override: true,
						schedule_warnings: evaluation.schedule_warnings,
					},
				);
			}

			const created = await Appointment.create(
				{
					[Appointment_PatientID]: patient_id,
					[Appointment_DoctorID]: doctor_id,
					[Appointment_ClinicID]: resolvedClinicId,
					[Appointment_Date]: appointment_date,
					[Appointment_StartTime]: start_time,
					[Appointment_EndTime]: end_time,
					[Appointment_Status]: status,
					[Appointment_Reason]: reason ?? null,
					[Appointment_Notes]: notes ?? null,
					[Appointment_CreatedBy]: req.context?.user?.[User_ID] ?? null,
				},
				{ transaction },
			);
			createdId = created[Appointment_ID];
			await transaction.commit();
		} catch (txErr) {
			if (!transaction.finished) await transaction.rollback();
			throw txErr;
		}

		const reloaded = await Appointment.findByPk(createdId, {
			include: appointmentIncludes(db),
		});

		return sendSuccess(res, St_CREATED, {
			appointment: reloaded,
			schedule_warnings: evaluation.schedule_warnings,
			schedule_note: evaluation.schedule_note,
		});
	} catch (err) {
		console.error("Create appointment error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إنشاء الموعد");
	}
};

const put = async (req, res) => {
	const db = req.app.locals.db;
	const { sequelize, [mdlAppointment]: Appointment } = db;

	try {
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف الموعد غير صالح");
		}

		const parsed = updateAppointmentSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const existing = await Appointment.findByPk(id);
		if (!existing) {
			return sendError(res, St_NOT_FOUND, "الموعد غير موجود");
		}

		if (existing[Appointment_Status] === AppointmentStatus_COMPLETED) {
			return sendError(res, St_BAD_REQUEST, "لا يمكن تعديل موعد مكتمل");
		}

		const {
			patient_id,
			doctor_id,
			clinic_id,
			appointment_date,
			start_time,
			end_time,
			reason,
			notes,
			allow_outside_schedule,
		} = parsed.data;

		const mergedPatientId = patient_id ?? existing[Appointment_PatientID];
		const mergedDoctorId = doctor_id ?? existing[Appointment_DoctorID];
		const mergedClinicId = clinic_id ?? existing[Appointment_ClinicID];
		const mergedDate = appointment_date ?? existing[Appointment_Date];
		const mergedStart = start_time ?? existing[Appointment_StartTime];
		const mergedEnd = end_time ?? existing[Appointment_EndTime];

		if (timeToSeconds(mergedStart) >= timeToSeconds(mergedEnd)) {
			return sendError(res, St_BAD_REQUEST, "وقت النهاية يجب أن يكون بعد وقت البداية", [
				{ field: "end_time", message: "وقت النهاية يجب أن يكون بعد وقت البداية" },
			]);
		}

		const patientChanged = Number(mergedPatientId) !== Number(existing[Appointment_PatientID]);
		const doctorChanged = Number(mergedDoctorId) !== Number(existing[Appointment_DoctorID]);
		const clinicChanged = Number(mergedClinicId) !== Number(existing[Appointment_ClinicID]);
		const dateChanged = mergedDate !== existing[Appointment_Date];
		const startChanged = timeToSeconds(mergedStart) !== timeToSeconds(existing[Appointment_StartTime]);
		const endChanged = timeToSeconds(mergedEnd) !== timeToSeconds(existing[Appointment_EndTime]);
		const schedulingChanged =
			patientChanged || doctorChanged || clinicChanged || dateChanged || startChanged || endChanged;

		if (patientChanged || doctorChanged) {
			const refCheck = await validateBookingRefs(db, {
				patient_id: patientChanged ? mergedPatientId : undefined,
				doctor_id: doctorChanged ? mergedDoctorId : undefined,
			});
			if (!refCheck.ok) {
				return sendError(res, refCheck.status, refCheck.message, refCheck.errors);
			}
		}

		if (clinicChanged) {
			const clinicCheck = await validateActiveClinic(db, mergedClinicId);
			if (!clinicCheck.ok) {
				return sendError(res, clinicCheck.status, clinicCheck.message, clinicCheck.errors);
			}
		}

		const updates = {
			[Appointment_PatientID]: mergedPatientId,
			[Appointment_DoctorID]: mergedDoctorId,
			[Appointment_ClinicID]: mergedClinicId,
			[Appointment_Date]: mergedDate,
			[Appointment_StartTime]: mergedStart,
			[Appointment_EndTime]: mergedEnd,
		};
		if (reason !== undefined) updates[Appointment_Reason] = reason ?? null;
		if (notes !== undefined) updates[Appointment_Notes] = notes ?? null;

		let schedule_warnings = [];
		let schedule_note = null;

		if (schedulingChanged && existing[Appointment_Status] !== AppointmentStatus_CANCELLED) {
			const transaction = await sequelize.transaction();
			try {
				await acquireDateLocks(sequelize, [existing[Appointment_Date], mergedDate], transaction);

				const evaluation = await evaluateBooking(db, {
					date: mergedDate,
					start_time: mergedStart,
					end_time: mergedEnd,
					doctor_id: mergedDoctorId,
					clinic_id: mergedClinicId,
					patient_id: mergedPatientId,
					excludeId: id,
					transaction,
				});

				if (evaluation.conflicts.length > 0) {
					await transaction.rollback();
					return sendError(
						res,
						St_CONFLICT,
						"يتعذر التعديل لوجود تعارض في الوقت",
						evaluation.conflicts.map((c) => ({ field: "start_time", message: c.message })),
						{
							conflicts: evaluation.conflicts,
							schedule_warnings: evaluation.schedule_warnings,
						},
					);
				}

				if (evaluation.schedule_warnings.length > 0 && !allow_outside_schedule) {
					await transaction.rollback();
					return sendError(
						res,
						St_CONFLICT,
						"الموعد يخالف جدول دوام الطبيب، أرسل allow_outside_schedule لتأكيد التعديل",
						evaluation.schedule_warnings.map((w) => ({ field: "start_time", message: w.message })),
						{
							requires_override: true,
							schedule_warnings: evaluation.schedule_warnings,
						},
					);
				}

				schedule_warnings = evaluation.schedule_warnings;
				schedule_note = evaluation.schedule_note;

				await existing.update(updates, { transaction });
				await transaction.commit();
			} catch (txErr) {
				if (!transaction.finished) await transaction.rollback();
				throw txErr;
			}
		} else {
			await existing.update(updates);
		}

		const reloaded = await Appointment.findByPk(id, {
			include: appointmentIncludes(db),
		});

		return sendSuccess(res, St_OK, {
			appointment: reloaded,
			schedule_warnings,
			schedule_note,
		});
	} catch (err) {
		console.error("Update appointment error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تعديل الموعد");
	}
};

const reschedule = async (req, res) => {
	const db = req.app.locals.db;
	const { sequelize, [mdlAppointment]: Appointment } = db;

	try {
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف الموعد غير صالح");
		}

		const parsed = rescheduleSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const existing = await Appointment.findByPk(id);
		if (!existing) {
			return sendError(res, St_NOT_FOUND, "الموعد غير موجود");
		}

		if (
			existing[Appointment_Status] === AppointmentStatus_COMPLETED ||
			existing[Appointment_Status] === AppointmentStatus_CANCELLED
		) {
			return sendError(res, St_BAD_REQUEST, "لا يمكن إعادة جدولة موعد مكتمل أو ملغى");
		}

		const { appointment_date, start_time, end_time, doctor_id, clinic_id, allow_outside_schedule } =
			parsed.data;

		const targetDoctorId = doctor_id ?? existing[Appointment_DoctorID];
		const targetClinicId = clinic_id ?? existing[Appointment_ClinicID];
		const patientId = existing[Appointment_PatientID];

		if (doctor_id !== undefined && Number(doctor_id) !== Number(existing[Appointment_DoctorID])) {
			const refCheck = await validateBookingRefs(db, { doctor_id: targetDoctorId });
			if (!refCheck.ok) {
				return sendError(res, refCheck.status, refCheck.message, refCheck.errors);
			}
		}

		if (clinic_id !== undefined && Number(clinic_id) !== Number(existing[Appointment_ClinicID])) {
			const clinicCheck = await validateActiveClinic(db, targetClinicId);
			if (!clinicCheck.ok) {
				return sendError(res, clinicCheck.status, clinicCheck.message, clinicCheck.errors);
			}
		}

		const transaction = await sequelize.transaction();
		let evaluation;
		try {
			await acquireDateLocks(sequelize, [existing[Appointment_Date], appointment_date], transaction);

			evaluation = await evaluateBooking(db, {
				date: appointment_date,
				start_time,
				end_time,
				doctor_id: targetDoctorId,
				clinic_id: targetClinicId,
				patient_id: patientId,
				excludeId: id,
				transaction,
			});

			if (evaluation.conflicts.length > 0) {
				await transaction.rollback();
				return sendError(
					res,
					St_CONFLICT,
					"يتعذر إعادة الجدولة لوجود تعارض في الوقت",
					evaluation.conflicts.map((c) => ({ field: "start_time", message: c.message })),
					{
						conflicts: evaluation.conflicts,
						schedule_warnings: evaluation.schedule_warnings,
					},
				);
			}

			if (evaluation.schedule_warnings.length > 0 && !allow_outside_schedule) {
				await transaction.rollback();
				return sendError(
					res,
					St_CONFLICT,
					"الموعد الجديد يخالف جدول دوام الطبيب، أرسل allow_outside_schedule لتأكيد إعادة الجدولة",
					evaluation.schedule_warnings.map((w) => ({ field: "start_time", message: w.message })),
					{
						requires_override: true,
						schedule_warnings: evaluation.schedule_warnings,
					},
				);
			}

			await existing.update(
				{
					[Appointment_Date]: appointment_date,
					[Appointment_StartTime]: start_time,
					[Appointment_EndTime]: end_time,
					[Appointment_DoctorID]: targetDoctorId,
					[Appointment_ClinicID]: targetClinicId,
				},
				{ transaction },
			);
			await transaction.commit();
		} catch (txErr) {
			if (!transaction.finished) await transaction.rollback();
			throw txErr;
		}

		const reloaded = await Appointment.findByPk(id, {
			include: appointmentIncludes(db),
		});

		return sendSuccess(res, St_OK, {
			appointment: reloaded,
			schedule_warnings: evaluation.schedule_warnings,
			schedule_note: evaluation.schedule_note,
		});
	} catch (err) {
		console.error("Reschedule appointment error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إعادة جدولة الموعد");
	}
};

const updateStatus = async (req, res) => {
	const db = req.app.locals.db;
	const { sequelize, [mdlAppointment]: Appointment } = db;

	try {
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف الموعد غير صالح");
		}

		const parsed = statusUpdateSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const existing = await Appointment.findByPk(id);
		if (!existing) {
			return sendError(res, St_NOT_FOUND, "الموعد غير موجود");
		}

		const newStatus = parsed.data.status;
		const oldStatus = existing[Appointment_Status];
		const user = req.context?.user;

		if (user?.[User_Role] === Role_DOCTOR) {
			if (Number(existing[Appointment_DoctorID]) !== Number(user[User_ID])) {
				return sendError(res, St_FORBIDDEN, "غير مسموح بتغيير حالة موعد طبيب آخر");
			}
			if (newStatus === AppointmentStatus_CANCELLED) {
				return sendError(res, St_FORBIDDEN, "لا يملك الطبيب صلاحية إلغاء المواعيد");
			}
			if (newStatus !== AppointmentStatus_IN_PROGRESS && newStatus !== AppointmentStatus_COMPLETED) {
				return sendError(
					res,
					St_FORBIDDEN,
					"يمكن للطبيب تحديث الحالة إلى IN_PROGRESS أو COMPLETED فقط",
				);
			}
			if (oldStatus === AppointmentStatus_CANCELLED) {
				return sendError(res, St_BAD_REQUEST, "لا يمكن تغيير حالة موعد ملغى");
			}
		}

		const isReactivating = oldStatus === AppointmentStatus_CANCELLED && newStatus !== AppointmentStatus_CANCELLED;
		if (isReactivating) {
			const transaction = await sequelize.transaction();
			try {
				await acquireDateLocks(sequelize, [existing[Appointment_Date]], transaction);

				const conflicts = await findHardConflicts(db, {
					date: existing[Appointment_Date],
					start_time: existing[Appointment_StartTime],
					end_time: existing[Appointment_EndTime],
					doctor_id: existing[Appointment_DoctorID],
					clinic_id: existing[Appointment_ClinicID],
					patient_id: existing[Appointment_PatientID],
					excludeId: id,
					transaction,
				});

				if (conflicts.length > 0) {
					await transaction.rollback();
					return sendError(
						res,
						St_CONFLICT,
						"يتعذر إعادة تفعيل الموعد لوجود تعارض في الوقت",
						conflicts.map((c) => ({ field: "status", message: c.message })),
						{ conflicts },
					);
				}

				await existing.update({ [Appointment_Status]: newStatus }, { transaction });
				await transaction.commit();
			} catch (txErr) {
				if (!transaction.finished) await transaction.rollback();
				throw txErr;
			}
		} else {
			await existing.update({ [Appointment_Status]: newStatus });
		}

		const reloaded = await Appointment.findByPk(id, {
			include: appointmentIncludes(db),
		});

		return sendSuccess(res, St_OK, { appointment: reloaded });
	} catch (err) {
		console.error("Update appointment status error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تحديث حالة الموعد");
	}
};

export const register = (app, permissionCheck) => {
	app.get(`/${subapi}/summary`, permissionCheck(summary, subapi, "summary"));
	app.get(`/${subapi}/check-conflict`, permissionCheck(checkConflict, subapi, "checkConflict"));
	app.put(`/${subapi}/:id`, permissionCheck(put, subapi, "put"));
	app.patch(`/${subapi}/:id/reschedule`, permissionCheck(reschedule, subapi, "reschedule"));
	app.patch(`/${subapi}/:id/status`, permissionCheck(updateStatus, subapi, "updateStatus"));
};
