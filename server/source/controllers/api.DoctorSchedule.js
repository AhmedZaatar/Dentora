import { Op } from "sequelize";
import { z } from "zod";
import {
	allTypes_DoctorScheduleException,
	Clinic_ID,
	Clinic_Name,
	DoctorSchedule_ClinicID,
	DoctorSchedule_DayOfWeek,
	DoctorSchedule_DoctorID,
	DoctorSchedule_EndTime,
	DoctorSchedule_ID,
	DoctorSchedule_IsActive,
	DoctorSchedule_StartTime,
	DoctorScheduleException_ClinicID,
	DoctorScheduleException_CreatedBy,
	DoctorScheduleException_DoctorID,
	DoctorScheduleException_EndTime,
	DoctorScheduleException_ExceptionDate,
	DoctorScheduleException_ID,
	DoctorScheduleException_Reason,
	DoctorScheduleException_StartTime,
	DoctorScheduleException_Type,
	ExceptionType_EXTRA,
	ExceptionType_UNAVAILABLE,
	User_DefaultClinicID,
	User_FullName,
	User_ID,
	User_IsActive,
	User_Role,
} from "../../../constants/FieldsName.js";
import {
	St_BAD_REQUEST,
	St_CONFLICT,
	St_CREATED,
	St_INTERNAL_SERVER_ERROR,
	St_NOT_FOUND,
	St_OK,
} from "../../../constants/HttpStatus.js";
import {
	mdlClinic,
	mdlDoctorSchedule,
	mdlDoctorScheduleException,
	mdlUser,
} from "../../../constants/modelNames.js";
import { Api_DoctorSchedule } from "../../../constants/SubApi.js";
import { Role_DOCTOR } from "../../../constants/user.js";
import { formatZodErrors, sendError, sendSuccess } from "./authentication/helper.js";
import {
	computeDayAvailability,
	loadAvailabilityContext,
	stripAvailabilityInternals,
} from "./scheduling/availability.js";
import { findAffectedAppointments, validateActiveClinic } from "./scheduling/conflicts.js";
import {
	dateDiffDays,
	dateSchema,
	emptyToNull,
	enumerateDates,
	formatTimeShort,
	getArabicDayName,
	getTodayLocal,
	intervalsOverlap,
	isValidCalendarDate,
	nullablePositiveIdSchema,
	nullableTimeSchema,
	parsePositiveId,
	positiveIdSchema,
	timeSchema,
	timeToSeconds,
} from "./scheduling/timeUtils.js";

export const subapi = Api_DoctorSchedule;

const MAX_WEEKLY_SHIFTS = 50;
const MAX_AVAILABILITY_RANGE_DAYS = 31;

const shiftItemSchema = z
	.object({
		day_of_week: z
			.number({ error: "يوم الأسبوع مطلوب" })
			.int("يوم الأسبوع يجب أن يكون رقماً صحيحاً")
			.min(0, "يوم الأسبوع يجب أن يكون بين 0 (الأحد) و6 (السبت)")
			.max(6, "يوم الأسبوع يجب أن يكون بين 0 (الأحد) و6 (السبت)"),
		start_time: timeSchema("وقت البداية"),
		end_time: timeSchema("وقت النهاية"),
		clinic_id: nullablePositiveIdSchema("معرّف العيادة"),
		is_active: z.boolean().optional().default(true),
	})
	.superRefine((shift, ctx) => {
		if (timeToSeconds(shift.start_time) >= timeToSeconds(shift.end_time)) {
			ctx.addIssue({
				code: "custom",
				path: ["end_time"],
				message: "وقت النهاية يجب أن يكون بعد وقت البداية",
			});
		}
	});

const putWeeklySchema = z.object({
	shifts: z
		.array(shiftItemSchema, { error: "قائمة الورديات مطلوبة" })
		.max(MAX_WEEKLY_SHIFTS, `الحد الأقصى للورديات الأسبوعية هو ${MAX_WEEKLY_SHIFTS}`),
});

const validateExceptionFields = (data, ctx) => {
	const hasStart = data.start_time !== null && data.start_time !== undefined;
	const hasEnd = data.end_time !== null && data.end_time !== undefined;

	if (data.type === ExceptionType_EXTRA) {
		if (!hasStart) {
			ctx.addIssue({
				code: "custom",
				path: ["start_time"],
				message: "وقت البداية مطلوب لاستثناء الدوام الإضافي",
			});
		}
		if (!hasEnd) {
			ctx.addIssue({
				code: "custom",
				path: ["end_time"],
				message: "وقت النهاية مطلوب لاستثناء الدوام الإضافي",
			});
		}
		if (hasStart && hasEnd && timeToSeconds(data.start_time) >= timeToSeconds(data.end_time)) {
			ctx.addIssue({
				code: "custom",
				path: ["end_time"],
				message: "وقت النهاية يجب أن يكون بعد وقت البداية",
			});
		}
	} else if (data.type === ExceptionType_UNAVAILABLE) {
		if (hasStart !== hasEnd) {
			ctx.addIssue({
				code: "custom",
				path: [hasStart ? "end_time" : "start_time"],
				message: "يجب تحديد كلٍّ من وقت البداية والنهاية معاً، أو تركهما فارغَين لغياب اليوم الكامل",
			});
		} else if (hasStart && hasEnd && timeToSeconds(data.start_time) >= timeToSeconds(data.end_time)) {
			ctx.addIssue({
				code: "custom",
				path: ["end_time"],
				message: "وقت النهاية يجب أن يكون بعد وقت البداية",
			});
		}
	}
};

const createExceptionSchema = z
	.object({
		doctor_id: positiveIdSchema("معرّف الطبيب"),
		clinic_id: nullablePositiveIdSchema("معرّف العيادة"),
		exception_date: dateSchema("تاريخ الاستثناء"),
		type: z.enum(allTypes_DoctorScheduleException, {
			error: "نوع الاستثناء يجب أن يكون UNAVAILABLE أو EXTRA",
		}),
		start_time: nullableTimeSchema("وقت البداية"),
		end_time: nullableTimeSchema("وقت النهاية"),
		reason: z.preprocess(
			emptyToNull,
			z.string().trim().max(200, "السبب طويل جداً (الحد الأقصى 200 حرف)").nullable().optional(),
		),
	})
	.superRefine(validateExceptionFields);

const updateExceptionSchema = z
	.object({
		doctor_id: positiveIdSchema("معرّف الطبيب").optional(),
		clinic_id: nullablePositiveIdSchema("معرّف العيادة"),
		exception_date: dateSchema("تاريخ الاستثناء").optional(),
		type: z
			.enum(allTypes_DoctorScheduleException, {
				error: "نوع الاستثناء يجب أن يكون UNAVAILABLE أو EXTRA",
			})
			.optional(),
		start_time: nullableTimeSchema("وقت البداية"),
		end_time: nullableTimeSchema("وقت النهاية"),
		reason: z.preprocess(
			emptyToNull,
			z.string().trim().max(200, "السبب طويل جداً (الحد الأقصى 200 حرف)").nullable().optional(),
		),
	})
	.refine(
		(d) =>
			d.doctor_id !== undefined ||
			d.clinic_id !== undefined ||
			d.exception_date !== undefined ||
			d.type !== undefined ||
			d.start_time !== undefined ||
			d.end_time !== undefined ||
			d.reason !== undefined,
		{ message: "يجب إرسال حقل واحد على الأقل للتعديل" },
	);

const getEffectiveDoctorFilter = (req, rawDoctorId) => {
	const user = req.context?.user;
	if (user?.[User_Role] === Role_DOCTOR) {
		return { doctorId: Number(user[User_ID]), error: null };
	}
	if (rawDoctorId === undefined || rawDoctorId === null || rawDoctorId === "") {
		return { doctorId: null, error: null };
	}
	const parsed = parsePositiveId(rawDoctorId);
	if (!parsed) {
		return { doctorId: null, error: "معرّف الطبيب غير صالح" };
	}
	return { doctorId: parsed, error: null };
};

const ensureDoctor = async (db, doctorId, { requireActive = false, transaction } = {}) => {
	const { [mdlUser]: User } = db;
	const doctor = await User.findByPk(doctorId, {
		attributes: [User_ID, User_FullName, User_Role, User_DefaultClinicID, User_IsActive],
		transaction,
	});
	if (!doctor) {
		return { ok: false, status: St_NOT_FOUND, message: "الطبيب غير موجود" };
	}
	if (doctor[User_Role] !== Role_DOCTOR) {
		return { ok: false, status: St_BAD_REQUEST, message: "المستخدم المحدد ليس طبيباً" };
	}
	if (requireActive && doctor[User_IsActive] !== true) {
		return { ok: false, status: St_BAD_REQUEST, message: "الطبيب غير نشط" };
	}
	return { ok: true, doctor };
};

const exceptionIncludes = (db) => {
	const { [mdlUser]: User, [mdlClinic]: Clinic } = db;
	return [
		{ model: User, as: "doctor", attributes: [User_ID, User_FullName] },
		{ model: Clinic, as: "clinic", attributes: [Clinic_ID, Clinic_Name], required: false },
		{ model: User, as: "creator", attributes: [User_ID, User_FullName], required: false },
	];
};

const exceptionRangeLabel = (ex) => {
	if (ex[DoctorScheduleException_StartTime] === null && ex[DoctorScheduleException_EndTime] === null) {
		return "اليوم الكامل";
	}
	return `${formatTimeShort(ex[DoctorScheduleException_StartTime])}–${formatTimeShort(ex[DoctorScheduleException_EndTime])}`;
};

const exceptionsOverlap = (a, b) => {
	const aFull = a.start_time === null && a.end_time === null;
	const bFull = b.start_time === null && b.end_time === null;
	if (aFull || bFull) return true;
	return intervalsOverlap(a.start_time, a.end_time, b.start_time, b.end_time);
};

const checkExceptionOverlap = async (
	db,
	{ doctor_id, exception_date, type, start_time, end_time, excludeId = null },
) => {
	const { [mdlDoctorScheduleException]: DoctorScheduleException } = db;
	const where = {
		[DoctorScheduleException_DoctorID]: Number(doctor_id),
		[DoctorScheduleException_ExceptionDate]: exception_date,
	};
	if (excludeId !== null) {
		where[DoctorScheduleException_ID] = { [Op.ne]: Number(excludeId) };
	}

	const existingList = await DoctorScheduleException.findAll({ where });
	const candidate = { start_time: start_time ?? null, end_time: end_time ?? null };

	for (const ex of existingList) {
		const existing = {
			start_time: ex[DoctorScheduleException_StartTime] ?? null,
			end_time: ex[DoctorScheduleException_EndTime] ?? null,
		};
		if (exceptionsOverlap(candidate, existing)) {
			const existingTypeLabel =
				ex[DoctorScheduleException_Type] === ExceptionType_EXTRA ? "دوام إضافي" : "اعتذار/غياب";
			const newTypeLabel = type === ExceptionType_EXTRA ? "دوام إضافي" : "اعتذار/غياب";
			return {
				conflict: ex,
				message: `يتعارض استثناء (${newTypeLabel}) مع استثناء (${existingTypeLabel}) قائم في التاريخ نفسه (${exceptionRangeLabel(ex)})`,
			};
		}
	}
	return null;
};

export const get = async (req, res) => {
	try {
		const db = req.app.locals.db;
		const { [mdlDoctorSchedule]: DoctorSchedule, [mdlUser]: User, [mdlClinic]: Clinic } = db;

		const { doctorId, error } = getEffectiveDoctorFilter(req, req.query.doctor_id);
		if (error) {
			return sendError(res, St_BAD_REQUEST, error);
		}

		if (doctorId !== null) {
			const docCheck = await ensureDoctor(db, doctorId);
			if (!docCheck.ok) {
				return sendError(res, docCheck.status, docCheck.message);
			}
			const shifts = await DoctorSchedule.findAll({
				where: { [DoctorSchedule_DoctorID]: doctorId },
				include: [{ model: Clinic, as: "clinic", attributes: [Clinic_ID, Clinic_Name], required: false }],
				order: [
					[DoctorSchedule_DayOfWeek, "ASC"],
					[DoctorSchedule_StartTime, "ASC"],
				],
			});
			return sendSuccess(res, St_OK, {
				doctor: {
					[User_ID]: docCheck.doctor[User_ID],
					[User_FullName]: docCheck.doctor[User_FullName],
					[User_DefaultClinicID]: docCheck.doctor[User_DefaultClinicID],
					[User_IsActive]: docCheck.doctor[User_IsActive],
				},
				shifts,
			});
		}

		const doctors = await User.findAll({
			where: { [User_Role]: Role_DOCTOR, [User_IsActive]: true },
			attributes: [User_ID, User_FullName, User_DefaultClinicID, User_IsActive],
			order: [[User_ID, "ASC"]],
		});

		const doctorIds = doctors.map((d) => d[User_ID]);
		const allShifts =
			doctorIds.length > 0
				? await DoctorSchedule.findAll({
						where: { [DoctorSchedule_DoctorID]: { [Op.in]: doctorIds } },
						include: [{ model: Clinic, as: "clinic", attributes: [Clinic_ID, Clinic_Name], required: false }],
						order: [
							[DoctorSchedule_DayOfWeek, "ASC"],
							[DoctorSchedule_StartTime, "ASC"],
						],
					})
				: [];

		const shiftsByDoc = new Map();
		for (const s of allShifts) {
			const dId = Number(s[DoctorSchedule_DoctorID]);
			if (!shiftsByDoc.has(dId)) shiftsByDoc.set(dId, []);
			shiftsByDoc.get(dId).push(s);
		}

		const result = doctors.map((d) => ({
			doctor: d,
			shifts: shiftsByDoc.get(Number(d[User_ID])) ?? [],
		}));

		return sendSuccess(res, St_OK, result);
	} catch (err) {
		console.error("Get doctor schedules error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب جداول دوام الأطباء");
	}
};

const putWeekly = async (req, res) => {
	const db = req.app.locals.db;
	const { sequelize, [mdlDoctorSchedule]: DoctorSchedule, [mdlClinic]: Clinic } = db;

	try {
		const doctorId = parsePositiveId(req.params.doctorId);
		if (!doctorId) {
			return sendError(res, St_BAD_REQUEST, "معرّف الطبيب غير صالح");
		}

		const parsed = putWeeklySchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const docCheck = await ensureDoctor(db, doctorId, { requireActive: true });
		if (!docCheck.ok) {
			return sendError(res, docCheck.status, docCheck.message);
		}

		const { shifts } = parsed.data;

		// Validate all referenced clinic_ids exist and are active
		const clinicIds = [...new Set(shifts.map((s) => s.clinic_id).filter((id) => id !== null && id !== undefined))];
		if (clinicIds.length > 0) {
			const activeClinics = await Clinic.findAll({
				where: { [Clinic_ID]: { [Op.in]: clinicIds } },
				attributes: [Clinic_ID, "is_active"],
			});
			const activeSet = new Set(activeClinics.filter((c) => c.is_active === true).map((c) => Number(c[Clinic_ID])));
			for (let i = 0; i < shifts.length; i++) {
				const cId = shifts[i].clinic_id;
				if (cId !== null && cId !== undefined && !activeSet.has(Number(cId))) {
					return sendError(res, St_BAD_REQUEST, "العيادة المحددة في إحدى الورديات غير موجودة أو غير نشطة", [
						{ field: `shifts.${i}.clinic_id`, message: "العيادة المحددة غير موجودة أو غير نشطة" },
					]);
				}
			}
		}

		// Prevent overlapping ACTIVE shifts on the same day_of_week for this doctor (regardless of clinic_id)
		const activeByDay = new Map();
		for (let i = 0; i < shifts.length; i++) {
			const s = shifts[i];
			if (s.is_active === false) continue;
			if (!activeByDay.has(s.day_of_week)) activeByDay.set(s.day_of_week, []);
			activeByDay.get(s.day_of_week).push({ ...s, idx: i });
		}

		for (const [day, dayShifts] of activeByDay.entries()) {
			dayShifts.sort((a, b) => timeToSeconds(a.start_time) - timeToSeconds(b.start_time));
			for (let i = 1; i < dayShifts.length; i++) {
				const prev = dayShifts[i - 1];
				const cur = dayShifts[i];
				if (intervalsOverlap(prev.start_time, prev.end_time, cur.start_time, cur.end_time)) {
					const dayName = getArabicDayName(day);
					const msg = `تتداخل الوردية (${formatTimeShort(prev.start_time)}–${formatTimeShort(prev.end_time)}) مع (${formatTimeShort(cur.start_time)}–${formatTimeShort(cur.end_time)}) في يوم ${dayName}`;
					return sendError(res, St_BAD_REQUEST, msg, [
						{ field: `shifts.${cur.idx}.start_time`, message: msg },
					]);
				}
			}
		}

		await sequelize.transaction(async (transaction) => {
			await DoctorSchedule.destroy({
				where: { [DoctorSchedule_DoctorID]: doctorId },
				transaction,
			});

			if (shifts.length > 0) {
				await DoctorSchedule.bulkCreate(
					shifts.map((s) => ({
						[DoctorSchedule_DoctorID]: doctorId,
						[DoctorSchedule_ClinicID]: s.clinic_id ?? null,
						[DoctorSchedule_DayOfWeek]: s.day_of_week,
						[DoctorSchedule_StartTime]: s.start_time,
						[DoctorSchedule_EndTime]: s.end_time,
						[DoctorSchedule_IsActive]: s.is_active !== false,
					})),
					{ transaction },
				);
			}
		});

		const savedShifts = await DoctorSchedule.findAll({
			where: { [DoctorSchedule_DoctorID]: doctorId },
			include: [{ model: Clinic, as: "clinic", attributes: [Clinic_ID, Clinic_Name], required: false }],
			order: [
				[DoctorSchedule_DayOfWeek, "ASC"],
				[DoctorSchedule_StartTime, "ASC"],
			],
		});

		return sendSuccess(res, St_OK, {
			doctor: {
				[User_ID]: docCheck.doctor[User_ID],
				[User_FullName]: docCheck.doctor[User_FullName],
				[User_DefaultClinicID]: docCheck.doctor[User_DefaultClinicID],
				[User_IsActive]: docCheck.doctor[User_IsActive],
			},
			shifts: savedShifts,
		});
	} catch (err) {
		console.error("Put weekly doctor schedule error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء حفظ الجدول الأسبوعي للطبيب");
	}
};

const availability = async (req, res) => {
	try {
		const db = req.app.locals.db;
		const { [mdlUser]: User } = db;

		const { doctorId, error: docError } = getEffectiveDoctorFilter(req, req.query.doctor_id);
		if (docError) {
			return sendError(res, St_BAD_REQUEST, docError);
		}

		let clinicId = null;
		if (req.query.clinic_id !== undefined && req.query.clinic_id !== "") {
			clinicId = parsePositiveId(req.query.clinic_id);
			if (!clinicId) {
				return sendError(res, St_BAD_REQUEST, "معرّف العيادة غير صالح");
			}
		}

		const rawDate = typeof req.query.date === "string" ? req.query.date.trim() : "";
		const rawFrom = typeof req.query.date_from === "string" ? req.query.date_from.trim() : "";
		const rawTo = typeof req.query.date_to === "string" ? req.query.date_to.trim() : "";

		let dateFrom;
		let dateTo;
		if (rawDate) {
			if (!isValidCalendarDate(rawDate)) {
				return sendError(res, St_BAD_REQUEST, "التاريخ يجب أن يكون بصيغة صحيحة YYYY-MM-DD");
			}
			dateFrom = rawDate;
			dateTo = rawDate;
		} else if (rawFrom || rawTo) {
			dateFrom = rawFrom || rawTo;
			dateTo = rawTo || rawFrom;
			if (!isValidCalendarDate(dateFrom) || !isValidCalendarDate(dateTo)) {
				return sendError(res, St_BAD_REQUEST, "نطاق التاريخ يجب أن يكون بصيغة صحيحة YYYY-MM-DD");
			}
			if (dateFrom > dateTo) {
				return sendError(res, St_BAD_REQUEST, "تاريخ البداية يجب أن يكون قبل أو يساوي تاريخ النهاية");
			}
			if (dateDiffDays(dateFrom, dateTo) > MAX_AVAILABILITY_RANGE_DAYS) {
				return sendError(
					res,
					St_BAD_REQUEST,
					`الحد الأقصى لنطاق التوافر هو ${MAX_AVAILABILITY_RANGE_DAYS} يوماً`,
				);
			}
		} else {
			dateFrom = getTodayLocal();
			dateTo = dateFrom;
		}

		let doctors;
		if (doctorId !== null) {
			const docCheck = await ensureDoctor(db, doctorId);
			if (!docCheck.ok) {
				return sendError(res, docCheck.status, docCheck.message);
			}
			doctors = [docCheck.doctor];
		} else {
			doctors = await User.findAll({
				where: { [User_Role]: Role_DOCTOR, [User_IsActive]: true },
				attributes: [User_ID, User_FullName, User_DefaultClinicID, User_IsActive],
				order: [[User_ID, "ASC"]],
			});
		}

		const doctorIds = doctors.map((d) => Number(d[User_ID]));
		const { shiftsByDoctor, exceptionsByDoctor } = await loadAvailabilityContext(db, {
			doctorIds,
			dateFrom,
			dateTo,
		});

		const dates = enumerateDates(dateFrom, dateTo);
		const resultDoctors = doctors.map((doc) => {
			const dId = Number(doc[User_ID]);
			const weeklyShifts = shiftsByDoctor.get(dId) ?? [];
			const exceptions = exceptionsByDoctor.get(dId) ?? [];
			const days = dates.map((d) =>
				stripAvailabilityInternals(
					computeDayAvailability({
						date: d,
						weeklyShifts,
						exceptions,
						hasAnyWeeklyShift: weeklyShifts.length > 0,
						clinicId,
					}),
				),
			);
			return {
				doctor: {
					[User_ID]: doc[User_ID],
					[User_FullName]: doc[User_FullName],
					[User_DefaultClinicID]: doc[User_DefaultClinicID],
					[User_IsActive]: doc[User_IsActive],
				},
				days,
			};
		});

		return sendSuccess(res, St_OK, {
			date_from: dateFrom,
			date_to: dateTo,
			doctors: resultDoctors,
		});
	} catch (err) {
		console.error("Get doctor availability error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء حساب توافر الأطباء");
	}
};

const getExceptions = async (req, res) => {
	try {
		const db = req.app.locals.db;
		const { [mdlDoctorScheduleException]: DoctorScheduleException } = db;

		const { doctorId, error: docError } = getEffectiveDoctorFilter(req, req.query.doctor_id);
		if (docError) {
			return sendError(res, St_BAD_REQUEST, docError);
		}

		const where = {};
		if (doctorId !== null) {
			where[DoctorScheduleException_DoctorID] = doctorId;
		}

		const rawType = typeof req.query.type === "string" ? req.query.type.trim().toUpperCase() : "";
		if (rawType) {
			if (!allTypes_DoctorScheduleException.includes(rawType)) {
				return sendError(res, St_BAD_REQUEST, "نوع الاستثناء يجب أن يكون UNAVAILABLE أو EXTRA");
			}
			where[DoctorScheduleException_Type] = rawType;
		}

		const rawDate = typeof req.query.date === "string" ? req.query.date.trim() : "";
		const rawFrom = typeof req.query.date_from === "string" ? req.query.date_from.trim() : "";
		const rawTo = typeof req.query.date_to === "string" ? req.query.date_to.trim() : "";

		if (rawDate) {
			if (!isValidCalendarDate(rawDate)) {
				return sendError(res, St_BAD_REQUEST, "التاريخ يجب أن يكون بصيغة صحيحة YYYY-MM-DD");
			}
			where[DoctorScheduleException_ExceptionDate] = rawDate;
		} else if (rawFrom || rawTo) {
			const dateFrom = rawFrom || rawTo;
			const dateTo = rawTo || rawFrom;
			if (!isValidCalendarDate(dateFrom) || !isValidCalendarDate(dateTo)) {
				return sendError(res, St_BAD_REQUEST, "نطاق التاريخ يجب أن يكون بصيغة صحيحة YYYY-MM-DD");
			}
			if (dateFrom > dateTo) {
				return sendError(res, St_BAD_REQUEST, "تاريخ البداية يجب أن يكون قبل أو يساوي تاريخ النهاية");
			}
			where[DoctorScheduleException_ExceptionDate] = { [Op.between]: [dateFrom, dateTo] };
		}

		const exceptions = await DoctorScheduleException.findAll({
			where,
			include: exceptionIncludes(db),
			order: [
				[DoctorScheduleException_ExceptionDate, "ASC"],
				[DoctorScheduleException_StartTime, "ASC NULLS FIRST"],
				[DoctorScheduleException_ID, "ASC"],
			],
		});

		return sendSuccess(res, St_OK, exceptions);
	} catch (err) {
		console.error("Get schedule exceptions error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب استثناءات الدوام");
	}
};

const postException = async (req, res) => {
	try {
		const db = req.app.locals.db;
		const { [mdlDoctorScheduleException]: DoctorScheduleException } = db;

		const parsed = createExceptionSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const {
			doctor_id,
			clinic_id = null,
			exception_date,
			type,
			start_time = null,
			end_time = null,
			reason = null,
		} = parsed.data;

		const docCheck = await ensureDoctor(db, doctor_id, { requireActive: true });
		if (!docCheck.ok) {
			return sendError(res, docCheck.status, docCheck.message, [
				{ field: "doctor_id", message: docCheck.message },
			]);
		}

		if (clinic_id !== null && clinic_id !== undefined) {
			const clinicCheck = await validateActiveClinic(db, clinic_id);
			if (!clinicCheck.ok) {
				return sendError(res, clinicCheck.status, clinicCheck.message, clinicCheck.errors);
			}
		}

		const overlap = await checkExceptionOverlap(db, {
			doctor_id,
			exception_date,
			type,
			start_time,
			end_time,
		});
		if (overlap) {
			return sendError(res, St_CONFLICT, overlap.message, [], {
				conflicting_exception: overlap.conflict,
			});
		}

		const created = await DoctorScheduleException.create({
			[DoctorScheduleException_DoctorID]: doctor_id,
			[DoctorScheduleException_ClinicID]: clinic_id ?? null,
			[DoctorScheduleException_ExceptionDate]: exception_date,
			[DoctorScheduleException_Type]: type,
			[DoctorScheduleException_StartTime]: start_time ?? null,
			[DoctorScheduleException_EndTime]: end_time ?? null,
			[DoctorScheduleException_Reason]: reason ?? null,
			[DoctorScheduleException_CreatedBy]: req.context?.user?.[User_ID] ?? null,
		});

		const reloaded = await DoctorScheduleException.findByPk(created[DoctorScheduleException_ID], {
			include: exceptionIncludes(db),
		});

		const affected_appointments =
			type === ExceptionType_UNAVAILABLE
				? await findAffectedAppointments(db, {
						doctor_id,
						date: exception_date,
						start_time: start_time ?? null,
						end_time: end_time ?? null,
					})
				: [];

		return sendSuccess(res, St_CREATED, {
			exception: reloaded,
			affected_appointments,
		});
	} catch (err) {
		console.error("Create schedule exception error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إضافة استثناء الدوام");
	}
};

const putException = async (req, res) => {
	try {
		const db = req.app.locals.db;
		const { [mdlDoctorScheduleException]: DoctorScheduleException } = db;

		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف الاستثناء غير صالح");
		}

		const existing = await DoctorScheduleException.findByPk(id);
		if (!existing) {
			return sendError(res, St_NOT_FOUND, "استثناء الدوام غير موجود");
		}

		const parsed = updateExceptionSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const merged = {
			doctor_id: parsed.data.doctor_id ?? existing[DoctorScheduleException_DoctorID],
			clinic_id:
				parsed.data.clinic_id !== undefined
					? parsed.data.clinic_id
					: existing[DoctorScheduleException_ClinicID],
			exception_date: parsed.data.exception_date ?? existing[DoctorScheduleException_ExceptionDate],
			type: parsed.data.type ?? existing[DoctorScheduleException_Type],
			start_time:
				parsed.data.start_time !== undefined
					? parsed.data.start_time
					: existing[DoctorScheduleException_StartTime],
			end_time:
				parsed.data.end_time !== undefined
					? parsed.data.end_time
					: existing[DoctorScheduleException_EndTime],
			reason:
				parsed.data.reason !== undefined
					? parsed.data.reason
					: existing[DoctorScheduleException_Reason],
		};

		const fullCheck = createExceptionSchema.safeParse(merged);
		if (!fullCheck.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(fullCheck.error));
		}

		const finalData = fullCheck.data;

		if (parsed.data.doctor_id !== undefined) {
			const docCheck = await ensureDoctor(db, finalData.doctor_id, { requireActive: true });
			if (!docCheck.ok) {
				return sendError(res, docCheck.status, docCheck.message, [
					{ field: "doctor_id", message: docCheck.message },
				]);
			}
		}

		if (parsed.data.clinic_id !== undefined && parsed.data.clinic_id !== null) {
			const clinicCheck = await validateActiveClinic(db, parsed.data.clinic_id);
			if (!clinicCheck.ok) {
				return sendError(res, clinicCheck.status, clinicCheck.message, clinicCheck.errors);
			}
		}

		const overlap = await checkExceptionOverlap(db, {
			doctor_id: finalData.doctor_id,
			exception_date: finalData.exception_date,
			type: finalData.type,
			start_time: finalData.start_time ?? null,
			end_time: finalData.end_time ?? null,
			excludeId: id,
		});
		if (overlap) {
			return sendError(res, St_CONFLICT, overlap.message, [], {
				conflicting_exception: overlap.conflict,
			});
		}

		await existing.update({
			[DoctorScheduleException_DoctorID]: finalData.doctor_id,
			[DoctorScheduleException_ClinicID]: finalData.clinic_id ?? null,
			[DoctorScheduleException_ExceptionDate]: finalData.exception_date,
			[DoctorScheduleException_Type]: finalData.type,
			[DoctorScheduleException_StartTime]: finalData.start_time ?? null,
			[DoctorScheduleException_EndTime]: finalData.end_time ?? null,
			[DoctorScheduleException_Reason]: finalData.reason ?? null,
		});

		const reloaded = await DoctorScheduleException.findByPk(id, {
			include: exceptionIncludes(db),
		});

		const affected_appointments =
			finalData.type === ExceptionType_UNAVAILABLE
				? await findAffectedAppointments(db, {
						doctor_id: finalData.doctor_id,
						date: finalData.exception_date,
						start_time: finalData.start_time ?? null,
						end_time: finalData.end_time ?? null,
					})
				: [];

		return sendSuccess(res, St_OK, {
			exception: reloaded,
			affected_appointments,
		});
	} catch (err) {
		console.error("Update schedule exception error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تعديل استثناء الدوام");
	}
};

const deleteException = async (req, res) => {
	try {
		const { [mdlDoctorScheduleException]: DoctorScheduleException } = req.app.locals.db;
		const id = parsePositiveId(req.params.id);
		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف الاستثناء غير صالح");
		}

		const existing = await DoctorScheduleException.findByPk(id);
		if (!existing) {
			return sendError(res, St_NOT_FOUND, "استثناء الدوام غير موجود");
		}

		await existing.destroy();
		return sendSuccess(res, St_OK, { id, deleted: true });
	} catch (err) {
		console.error("Delete schedule exception error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء حذف استثناء الدوام");
	}
};

export const register = (app, permissionCheck) => {
	app.get(`/${subapi}/availability`, permissionCheck(availability, subapi, "availability"));
	app.get(`/${subapi}/exceptions`, permissionCheck(getExceptions, subapi, "getExceptions"));
	app.post(`/${subapi}/exceptions`, permissionCheck(postException, subapi, "postException"));
	app.put(`/${subapi}/exceptions/:id`, permissionCheck(putException, subapi, "putException"));
	app.delete(`/${subapi}/exceptions/:id`, permissionCheck(deleteException, subapi, "deleteException"));
	app.put(`/${subapi}/doctor/:doctorId`, permissionCheck(putWeekly, subapi, "putWeekly"));
};
