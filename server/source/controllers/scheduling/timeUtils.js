import { z } from "zod";

export const ARABIC_DAY_NAMES = [
	"الأحد",
	"الإثنين",
	"الثلاثاء",
	"الأربعاء",
	"الخميس",
	"الجمعة",
	"السبت",
];

export const emptyToNull = (val) => (val === "" ? null : val);

export const parsePositiveId = (rawId) => {
	if (rawId === null || rawId === undefined || rawId === "") return null;
	const num = Number(rawId);
	if (!Number.isInteger(num) || num <= 0) return null;
	return num;
};

export const isValidCalendarDate = (dateStr) => {
	if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
	const [year, month, day] = dateStr.split("-").map(Number);
	const dt = new Date(Date.UTC(year, month - 1, day));
	return (
		dt.getUTCFullYear() === year &&
		dt.getUTCMonth() === month - 1 &&
		dt.getUTCDate() === day
	);
};

export const normalizeTime = (raw) => {
	if (typeof raw !== "string") return null;
	const trimmed = raw.trim();
	const match = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec(trimmed);
	if (!match) return null;
	const h = Number(match[1]);
	const m = Number(match[2]);
	const s = match[3] !== undefined ? Number(match[3]) : 0;
	if (
		!Number.isInteger(h) ||
		!Number.isInteger(m) ||
		!Number.isInteger(s) ||
		h < 0 ||
		h > 23 ||
		m < 0 ||
		m > 59 ||
		s < 0 ||
		s > 59
	) {
		return null;
	}
	return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export const formatTimeShort = (timeStr) => {
	const norm = normalizeTime(timeStr);
	return norm ? norm.slice(0, 5) : String(timeStr ?? "");
};

export const timeToSeconds = (timeStr) => {
	const norm = normalizeTime(timeStr);
	if (!norm) return NaN;
	const [h, m, s] = norm.split(":").map(Number);
	return h * 3600 + m * 60 + s;
};

export const secondsToTime = (totalSeconds) => {
	const clamped = Math.max(0, Math.round(totalSeconds));
	const h = Math.floor(clamped / 3600);
	const m = Math.floor((clamped % 3600) / 60);
	const s = clamped % 60;
	return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export const timeToMinutes = (timeStr) => {
	const secs = timeToSeconds(timeStr);
	return Number.isNaN(secs) ? NaN : secs / 60;
};

export const minutesToTime = (minutes) => secondsToTime(minutes * 60);

export const getDayOfWeekUTC = (dateStr) => {
	return new Date(`${dateStr}T00:00:00Z`).getUTCDay();
};

export const getArabicDayName = (dayOfWeek) => {
	return ARABIC_DAY_NAMES[dayOfWeek] ?? "";
};

export const enumerateDates = (dateFrom, dateTo) => {
	const dates = [];
	const current = new Date(`${dateFrom}T00:00:00Z`);
	const end = new Date(`${dateTo}T00:00:00Z`);
	while (current.getTime() <= end.getTime()) {
		dates.push(current.toISOString().slice(0, 10));
		current.setUTCDate(current.getUTCDate() + 1);
	}
	return dates;
};

export const dateDiffDays = (dateFrom, dateTo) => {
	const start = new Date(`${dateFrom}T00:00:00Z`).getTime();
	const end = new Date(`${dateTo}T00:00:00Z`).getTime();
	return Math.round((end - start) / 86400000) + 1;
};

export const getTodayLocal = () => {
	const now = new Date();
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, "0");
	const d = String(now.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
};

/**
 * Overlap check: strictly overlapping intervals only.
 * Adjacent intervals (e.g. 09:00-09:30 and 09:30-10:00) return false.
 */
export const intervalsOverlap = (aStart, aEnd, bStart, bEnd) => {
	const s1 = typeof aStart === "number" ? aStart : timeToSeconds(aStart);
	const e1 = typeof aEnd === "number" ? aEnd : timeToSeconds(aEnd);
	const s2 = typeof bStart === "number" ? bStart : timeToSeconds(bStart);
	const e2 = typeof bEnd === "number" ? bEnd : timeToSeconds(bEnd);
	return s1 < e2 && e1 > s2;
};

export const dateSchema = (label = "التاريخ") =>
	z
		.string({ error: `${label} مطلوب` })
		.trim()
		.refine(isValidCalendarDate, `${label} يجب أن يكون بصيغة صحيحة YYYY-MM-DD`);

export const timeSchema = (label = "الوقت") =>
	z
		.string({ error: `${label} مطلوب` })
		.trim()
		.transform((val, ctx) => {
			const norm = normalizeTime(val);
			if (!norm) {
				ctx.addIssue({
					code: "custom",
					message: `${label} يجب أن يكون بصيغة صحيحة HH:MM أو HH:MM:SS`,
				});
				return z.NEVER;
			}
			return norm;
		});

export const nullableTimeSchema = (label = "الوقت") =>
	z.preprocess(emptyToNull, timeSchema(label).nullable().optional());

export const positiveIdSchema = (label = "المعرّف") =>
	z.preprocess(
		(val) => {
			if (val === undefined || val === null || val === "") return val;
			const num = Number(val);
			return Number.isNaN(num) ? val : num;
		},
		z
			.number({ error: `${label} يجب أن يكون رقماً صحيحاً موجباً` })
			.int(`${label} يجب أن يكون رقماً صحيحاً موجباً`)
			.positive(`${label} يجب أن يكون رقماً صحيحاً موجباً`),
	);

export const nullablePositiveIdSchema = (label = "المعرّف") =>
	z.preprocess(emptyToNull, positiveIdSchema(label).nullable().optional());

export const optionalPositiveIdSchema = (label = "المعرّف") =>
	z.preprocess(
		(val) => (val === "" || val === null ? undefined : val),
		positiveIdSchema(label).optional(),
	);
