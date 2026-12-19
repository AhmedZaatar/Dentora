import { Op } from "sequelize";
import {
	Clinic_ID,
	Clinic_Name,
	DoctorSchedule_ClinicID,
	DoctorSchedule_DayOfWeek,
	DoctorSchedule_DoctorID,
	DoctorSchedule_EndTime,
	DoctorSchedule_IsActive,
	DoctorSchedule_StartTime,
	DoctorScheduleException_ClinicID,
	DoctorScheduleException_DoctorID,
	DoctorScheduleException_EndTime,
	DoctorScheduleException_ExceptionDate,
	DoctorScheduleException_ID,
	DoctorScheduleException_Reason,
	DoctorScheduleException_StartTime,
	DoctorScheduleException_Type,
	ExceptionType_EXTRA,
	ExceptionType_UNAVAILABLE,
} from "../../../../constants/FieldsName.js";
import {
	mdlClinic,
	mdlDoctorSchedule,
	mdlDoctorScheduleException,
} from "../../../../constants/modelNames.js";
import {
	formatTimeShort,
	getArabicDayName,
	getDayOfWeekUTC,
	intervalsOverlap,
	normalizeTime,
	secondsToTime,
	timeToSeconds,
} from "./timeUtils.js";

const toPlain = (item) => (typeof item?.toJSON === "function" ? item.toJSON() : item);

/**
 * Merge overlapping or adjacent intervals WITHIN the same clinic_id group.
 * `clinic_id = null` is its own independent group.
 */
const mergeSlotsByClinic = (slots) => {
	const groups = new Map();
	for (const slot of slots) {
		const startSec = timeToSeconds(slot.start_time);
		const endSec = timeToSeconds(slot.end_time);
		if (Number.isNaN(startSec) || Number.isNaN(endSec) || startSec >= endSec) continue;

		const clinicId = slot.clinic_id ?? null;
		const key = clinicId === null ? "__ANY__" : String(clinicId);
		if (!groups.has(key)) {
			groups.set(key, { clinic_id: clinicId, clinic_name: slot.clinic_name ?? null, items: [] });
		}
		groups.get(key).items.push({ startSec, endSec, clinic_name: slot.clinic_name ?? null });
	}

	const merged = [];
	for (const group of groups.values()) {
		group.items.sort((a, b) => a.startSec - b.startSec || a.endSec - b.endSec);
		const acc = [];
		for (const cur of group.items) {
			const prev = acc[acc.length - 1];
			// Merge overlapping OR adjacent intervals (<=)
			if (prev && cur.startSec <= prev.endSec) {
				prev.endSec = Math.max(prev.endSec, cur.endSec);
				if (!prev.clinic_name && cur.clinic_name) prev.clinic_name = cur.clinic_name;
			} else {
				acc.push({ ...cur });
			}
		}
		for (const item of acc) {
			merged.push({
				startSec: item.startSec,
				endSec: item.endSec,
				clinic_id: group.clinic_id,
				clinic_name: item.clinic_name,
			});
		}
	}

	merged.sort((a, b) => a.startSec - b.startSec || a.endSec - b.endSec);
	return merged;
};

/**
 * Subtract partial UNAVAILABLE intervals from all base intervals regardless of clinic_id.
 */
const subtractUnavailable = (baseSlots, unavailableIntervals) => {
	let current = baseSlots.map((s) => ({ ...s }));
	for (const block of unavailableIntervals) {
		const next = [];
		for (const slot of current) {
			if (!intervalsOverlap(slot.startSec, slot.endSec, block.startSec, block.endSec)) {
				next.push(slot);
				continue;
			}
			// Keep left remainder
			if (slot.startSec < block.startSec) {
				next.push({ ...slot, endSec: block.startSec });
			}
			// Keep right remainder
			if (slot.endSec > block.endSec) {
				next.push({ ...slot, startSec: block.endSec });
			}
		}
		current = next;
	}

	current.sort((a, b) => a.startSec - b.startSec || a.endSec - b.endSec);
	return current;
};

const formatSlotOut = (s) => ({
	start_time: secondsToTime(s.startSec),
	end_time: secondsToTime(s.endSec),
	clinic_id: s.clinic_id ?? null,
});

const serializeException = (raw) => {
	const ex = toPlain(raw);
	return {
		[DoctorScheduleException_ID]: ex[DoctorScheduleException_ID],
		[DoctorScheduleException_DoctorID]: ex[DoctorScheduleException_DoctorID],
		[DoctorScheduleException_ClinicID]: ex[DoctorScheduleException_ClinicID] ?? null,
		clinic_name: ex.clinic?.[Clinic_Name] ?? ex.clinic_name ?? null,
		[DoctorScheduleException_ExceptionDate]: ex[DoctorScheduleException_ExceptionDate],
		[DoctorScheduleException_Type]: ex[DoctorScheduleException_Type],
		[DoctorScheduleException_StartTime]: ex[DoctorScheduleException_StartTime]
			? normalizeTime(ex[DoctorScheduleException_StartTime])
			: null,
		[DoctorScheduleException_EndTime]: ex[DoctorScheduleException_EndTime]
			? normalizeTime(ex[DoctorScheduleException_EndTime])
			: null,
		[DoctorScheduleException_Reason]: ex[DoctorScheduleException_Reason] ?? null,
	};
};

/**
 * Pure availability calculation for a single doctor on a single date (UTC day-of-week).
 */
export const computeDayAvailability = ({
	date,
	weeklyShifts = [],
	exceptions = [],
	hasAnyWeeklyShift = null,
	clinicId = null,
}) => {
	const dayOfWeek = getDayOfWeekUTC(date);
	const activeWeekly = weeklyShifts
		.map(toPlain)
		.filter((s) => s[DoctorSchedule_IsActive] !== false);
	const anyWeekly = hasAnyWeeklyShift !== null ? Boolean(hasAnyWeeklyShift) : activeWeekly.length > 0;

	const dayWeekly = activeWeekly
		.filter((s) => Number(s[DoctorSchedule_DayOfWeek]) === dayOfWeek)
		.map((s) => ({
			start_time: normalizeTime(s[DoctorSchedule_StartTime]),
			end_time: normalizeTime(s[DoctorSchedule_EndTime]),
			clinic_id: s[DoctorSchedule_ClinicID] ?? null,
			clinic_name: s.clinic?.[Clinic_Name] ?? s.clinic_name ?? null,
		}))
		.sort((a, b) => timeToSeconds(a.start_time) - timeToSeconds(b.start_time));

	const dayExceptions = exceptions
		.map(toPlain)
		.filter((e) => e[DoctorScheduleException_ExceptionDate] === date);

	const serializedExceptions = dayExceptions
		.map(serializeException)
		.sort((a, b) => {
			if (a.start_time === null && b.start_time !== null) return -1;
			if (a.start_time !== null && b.start_time === null) return 1;
			if (a.start_time && b.start_time) {
				return timeToSeconds(a.start_time) - timeToSeconds(b.start_time);
			}
			return 0;
		});

	if (!anyWeekly && dayExceptions.length === 0) {
		return {
			date,
			day_of_week: dayOfWeek,
			has_schedule: false,
			status: "UNCONFIGURED",
			effective_slots: [],
			weekly_slots: [],
			exceptions: [],
			full_day_unavailable: false,
			_all_effective_slots: [],
		};
	}

	const extraRaw = dayExceptions
		.filter(
			(e) =>
				e[DoctorScheduleException_Type] === ExceptionType_EXTRA &&
				e[DoctorScheduleException_StartTime] &&
				e[DoctorScheduleException_EndTime],
		)
		.map((e) => ({
			start_time: normalizeTime(e[DoctorScheduleException_StartTime]),
			end_time: normalizeTime(e[DoctorScheduleException_EndTime]),
			clinic_id: e[DoctorScheduleException_ClinicID] ?? null,
			clinic_name: e.clinic?.[Clinic_Name] ?? e.clinic_name ?? null,
		}));

	const unavailableRaw = dayExceptions.filter(
		(e) => e[DoctorScheduleException_Type] === ExceptionType_UNAVAILABLE,
	);
	const fullDayUnavailable = unavailableRaw.some(
		(e) =>
			(e[DoctorScheduleException_StartTime] === null ||
				e[DoctorScheduleException_StartTime] === undefined) &&
			(e[DoctorScheduleException_EndTime] === null ||
				e[DoctorScheduleException_EndTime] === undefined),
	);

	const partialUnavailable = unavailableRaw
		.filter(
			(e) =>
				e[DoctorScheduleException_StartTime] !== null &&
				e[DoctorScheduleException_StartTime] !== undefined &&
				e[DoctorScheduleException_EndTime] !== null &&
				e[DoctorScheduleException_EndTime] !== undefined,
		)
		.map((e) => ({
			startSec: timeToSeconds(e[DoctorScheduleException_StartTime]),
			endSec: timeToSeconds(e[DoctorScheduleException_EndTime]),
		}))
		.filter((u) => !Number.isNaN(u.startSec) && !Number.isNaN(u.endSec) && u.startSec < u.endSec);

	const baseMerged = mergeSlotsByClinic([...dayWeekly, ...extraRaw]);
	const allEffectiveInternal = fullDayUnavailable
		? []
		: subtractUnavailable(baseMerged, partialUnavailable);

	let status;
	if (fullDayUnavailable) {
		status = "UNAVAILABLE";
	} else if (baseMerged.length === 0) {
		status = "OFF";
	} else if (allEffectiveInternal.length === 0) {
		status = "UNAVAILABLE";
	} else if (dayWeekly.length === 0 && extraRaw.length > 0) {
		status = "EXTRA_ONLY";
	} else {
		status = "AVAILABLE";
	}

	const filterClinicId = clinicId !== null && clinicId !== undefined ? Number(clinicId) : null;
	const filteredEffective =
		filterClinicId !== null
			? allEffectiveInternal.filter(
					(s) => s.clinic_id === null || Number(s.clinic_id) === filterClinicId,
				)
			: allEffectiveInternal;

	return {
		date,
		day_of_week: dayOfWeek,
		has_schedule: true,
		status,
		effective_slots: filteredEffective.map(formatSlotOut),
		weekly_slots: dayWeekly.map((s) => ({
			start_time: s.start_time,
			end_time: s.end_time,
			clinic_id: s.clinic_id,
		})),
		exceptions: serializedExceptions,
		full_day_unavailable: fullDayUnavailable,
		_all_effective_slots: allEffectiveInternal,
	};
};

export const stripAvailabilityInternals = (availability) => {
	if (!availability) return null;
	const { _all_effective_slots, ...publicView } = availability;
	return publicView;
};

/**
 * Pure check whether a proposed appointment [start_time, end_time] at clinic_id
 * fits completely within the doctor's computed effective_slots.
 */
export const checkDoctorAvailability = ({
	availability,
	start_time,
	end_time,
	clinic_id = null,
	clinicsMap = null,
}) => {
	const normStart = normalizeTime(start_time);
	const normEnd = normalizeTime(end_time);
	const reqS = timeToSeconds(normStart);
	const reqE = timeToSeconds(normEnd);
	const reqClinicId = clinic_id !== null && clinic_id !== undefined ? Number(clinic_id) : null;

	if (!availability.has_schedule || availability.status === "UNCONFIGURED") {
		return {
			ok: true,
			schedule_warnings: [],
			schedule_note: {
				code: "UNCONFIGURED",
				message: "لم يتم إعداد جدول دوام لهذا الطبيب بعد؛ تم السماح بالحجز",
			},
		};
	}

	const allSlots =
		availability._all_effective_slots ??
		availability.effective_slots.map((s) => ({
			startSec: timeToSeconds(s.start_time),
			endSec: timeToSeconds(s.end_time),
			clinic_id: s.clinic_id ?? null,
			clinic_name: s.clinic_name ?? null,
		}));

	const matchingSlot = allSlots.find(
		(s) =>
			s.startSec <= reqS &&
			s.endSec >= reqE &&
			(s.clinic_id === null || reqClinicId === null || Number(s.clinic_id) === reqClinicId),
	);

	if (matchingSlot) {
		return { ok: true, schedule_warnings: [], schedule_note: null };
	}

	const publicSlots = availability.effective_slots ?? [];
	const dayExceptions = availability.exceptions ?? [];

	// Priority 1: DOCTOR_UNAVAILABLE
	const fullDayEx = dayExceptions.find(
		(e) =>
			e.type === ExceptionType_UNAVAILABLE &&
			e.start_time === null &&
			e.end_time === null,
	);
	if (availability.full_day_unavailable || fullDayEx) {
		const reasonPart = fullDayEx?.reason ? ` — السبب: ${fullDayEx.reason}` : "";
		return {
			ok: false,
			schedule_warnings: [
				{
					code: "DOCTOR_UNAVAILABLE",
					message: `الطبيب معتذر عن العمل طوال هذا اليوم (${availability.date})${reasonPart}`,
					details: {
						date: availability.date,
						start_time: normStart,
						end_time: normEnd,
						effective_slots: publicSlots,
						...(fullDayEx ? { exception: fullDayEx } : {}),
					},
				},
			],
			schedule_note: null,
		};
	}

	const overlappingUnavailable = dayExceptions.find(
		(e) =>
			e.type === ExceptionType_UNAVAILABLE &&
			e.start_time !== null &&
			e.end_time !== null &&
			intervalsOverlap(reqS, reqE, e.start_time, e.end_time),
	);
	if (overlappingUnavailable) {
		const reasonPart = overlappingUnavailable.reason
			? ` — السبب: ${overlappingUnavailable.reason}`
			: "";
		return {
			ok: false,
			schedule_warnings: [
				{
					code: "DOCTOR_UNAVAILABLE",
					message: `الطبيب معتذر في هذا الوقت (من ${formatTimeShort(overlappingUnavailable.start_time)} إلى ${formatTimeShort(overlappingUnavailable.end_time)})${reasonPart}`,
					details: {
						date: availability.date,
						start_time: normStart,
						end_time: normEnd,
						effective_slots: publicSlots,
						exception: overlappingUnavailable,
					},
				},
			],
			schedule_note: null,
		};
	}

	if (availability.status === "UNAVAILABLE") {
		return {
			ok: false,
			schedule_warnings: [
				{
					code: "DOCTOR_UNAVAILABLE",
					message: `الطبيب غير متاح في هذا اليوم (${availability.date}) بسبب استثناءات الاعتذار`,
					details: {
						date: availability.date,
						start_time: normStart,
						end_time: normEnd,
						effective_slots: publicSlots,
					},
				},
			],
			schedule_note: null,
		};
	}

	// Priority 2: DOCTOR_DAY_OFF
	if (availability.status === "OFF") {
		const dayName = getArabicDayName(availability.day_of_week);
		return {
			ok: false,
			schedule_warnings: [
				{
					code: "DOCTOR_DAY_OFF",
					message: `هذا اليوم (${dayName}) ليس من أيام دوام الطبيب`,
					details: {
						date: availability.date,
						start_time: normStart,
						end_time: normEnd,
						effective_slots: publicSlots,
					},
				},
			],
			schedule_note: null,
		};
	}

	// Priority 3: WRONG_CLINIC_SHIFT
	const wrongClinicSlot = allSlots.find(
		(s) =>
			s.startSec <= reqS &&
			s.endSec >= reqE &&
			s.clinic_id !== null &&
			reqClinicId !== null &&
			Number(s.clinic_id) !== reqClinicId,
	);
	if (wrongClinicSlot) {
		const clinicName =
			wrongClinicSlot.clinic_name ||
			clinicsMap?.get(Number(wrongClinicSlot.clinic_id)) ||
			`#${wrongClinicSlot.clinic_id}`;
		return {
			ok: false,
			schedule_warnings: [
				{
					code: "WRONG_CLINIC_SHIFT",
					message: `وردية الطبيب في هذا الوقت مخصصة لعيادة «${clinicName}»`,
					details: {
						date: availability.date,
						start_time: normStart,
						end_time: normEnd,
						effective_slots: publicSlots,
						assigned_clinic_id: wrongClinicSlot.clinic_id,
						assigned_clinic_name: clinicName,
					},
				},
			],
			schedule_note: null,
		};
	}

	// Priority 4: OUTSIDE_SCHEDULE
	const displaySlots =
		publicSlots.length > 0
			? publicSlots
			: allSlots.map(formatSlotOut);
	const formattedRanges = displaySlots
		.map((s) => `${formatTimeShort(s.start_time)}–${formatTimeShort(s.end_time)}`)
		.join("، ");
	const message = formattedRanges
		? `الموعد خارج أوقات دوام الطبيب لهذا اليوم. الأوقات المتاحة: ${formattedRanges}`
		: "الموعد خارج أوقات دوام الطبيب لهذا اليوم";

	return {
		ok: false,
		schedule_warnings: [
			{
				code: "OUTSIDE_SCHEDULE",
				message,
				details: {
					date: availability.date,
					start_time: normStart,
					end_time: normEnd,
					effective_slots: publicSlots,
				},
			},
		],
		schedule_note: null,
	};
};

/**
 * Batch loader (2 queries total) to avoid N+1 across doctors and date ranges.
 */
export const loadAvailabilityContext = async (
	db,
	{ doctorIds = [], dateFrom, dateTo, transaction } = {},
) => {
	const shiftsByDoctor = new Map();
	const exceptionsByDoctor = new Map();
	const clinicsMap = new Map();

	const uniqueDoctorIds = [...new Set(doctorIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
	if (uniqueDoctorIds.length === 0) {
		return { shiftsByDoctor, exceptionsByDoctor, clinicsMap };
	}

	const {
		[mdlDoctorSchedule]: DoctorSchedule,
		[mdlDoctorScheduleException]: DoctorScheduleException,
		[mdlClinic]: Clinic,
	} = db;

	const shiftsQuery = DoctorSchedule.findAll({
		where: {
			[DoctorSchedule_DoctorID]: { [Op.in]: uniqueDoctorIds },
			[DoctorSchedule_IsActive]: true,
		},
		include: [
			{
				model: Clinic,
				as: "clinic",
				attributes: [Clinic_ID, Clinic_Name],
				required: false,
			},
		],
		order: [
			[DoctorSchedule_DayOfWeek, "ASC"],
			[DoctorSchedule_StartTime, "ASC"],
		],
		transaction,
	});

	let shifts;
	let exceptions;
	if (transaction) {
		// Avoid concurrent client.query() on the single pg client bound to this transaction
		shifts = await shiftsQuery;
		exceptions = await DoctorScheduleException.findAll({
			where: {
				[DoctorScheduleException_DoctorID]: { [Op.in]: uniqueDoctorIds },
				[DoctorScheduleException_ExceptionDate]: { [Op.between]: [dateFrom, dateTo] },
			},
			include: [
				{
					model: Clinic,
					as: "clinic",
					attributes: [Clinic_ID, Clinic_Name],
					required: false,
				},
			],
			order: [
				[DoctorScheduleException_ExceptionDate, "ASC"],
				[DoctorScheduleException_StartTime, "ASC"],
			],
			transaction,
		});
	} else {
		[shifts, exceptions] = await Promise.all([
			shiftsQuery,
			DoctorScheduleException.findAll({
				where: {
					[DoctorScheduleException_DoctorID]: { [Op.in]: uniqueDoctorIds },
					[DoctorScheduleException_ExceptionDate]: { [Op.between]: [dateFrom, dateTo] },
				},
				include: [
					{
						model: Clinic,
						as: "clinic",
						attributes: [Clinic_ID, Clinic_Name],
						required: false,
					},
				],
				order: [
					[DoctorScheduleException_ExceptionDate, "ASC"],
					[DoctorScheduleException_StartTime, "ASC"],
				],
			}),
		]);
	}

	for (const s of shifts) {
		const plain = s.toJSON();
		const dId = Number(plain[DoctorSchedule_DoctorID]);
		if (!shiftsByDoctor.has(dId)) shiftsByDoctor.set(dId, []);
		shiftsByDoctor.get(dId).push(plain);
		if (plain.clinic) {
			clinicsMap.set(Number(plain.clinic[Clinic_ID]), plain.clinic[Clinic_Name]);
		}
	}

	for (const e of exceptions) {
		const plain = e.toJSON();
		const dId = Number(plain[DoctorScheduleException_DoctorID]);
		if (!exceptionsByDoctor.has(dId)) exceptionsByDoctor.set(dId, []);
		exceptionsByDoctor.get(dId).push(plain);
		if (plain.clinic) {
			clinicsMap.set(Number(plain.clinic[Clinic_ID]), plain.clinic[Clinic_Name]);
		}
	}

	return { shiftsByDoctor, exceptionsByDoctor, clinicsMap };
};

export const getDoctorAvailability = async (
	db,
	doctorId,
	date,
	{ clinicId = null, transaction } = {},
) => {
	const dId = Number(doctorId);
	const { shiftsByDoctor, exceptionsByDoctor, clinicsMap } = await loadAvailabilityContext(db, {
		doctorIds: [dId],
		dateFrom: date,
		dateTo: date,
		transaction,
	});
	const weeklyShifts = shiftsByDoctor.get(dId) ?? [];
	const exceptions = exceptionsByDoctor.get(dId) ?? [];
	const availability = computeDayAvailability({
		date,
		weeklyShifts,
		exceptions,
		hasAnyWeeklyShift: weeklyShifts.length > 0,
		clinicId,
	});
	return { availability, clinicsMap };
};
