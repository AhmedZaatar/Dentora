import { Role_ADMIN, Role_DOCTOR, Role_RECEPTIONIST } from "../../shared/constants/roles";

export const STATUS_SCHEDULED = "SCHEDULED";
export const STATUS_WAITING = "WAITING";
export const STATUS_IN_PROGRESS = "IN_PROGRESS";
export const STATUS_COMPLETED = "COMPLETED";
export const STATUS_CANCELLED = "CANCELLED";

export const ALL_APPOINTMENT_STATUSES = [
	STATUS_SCHEDULED,
	STATUS_WAITING,
	STATUS_IN_PROGRESS,
	STATUS_COMPLETED,
	STATUS_CANCELLED,
];

export const ACTIVE_APPOINTMENT_STATUSES = [
	STATUS_SCHEDULED,
	STATUS_WAITING,
	STATUS_IN_PROGRESS,
];

export const APPOINTMENT_STATUS_META = {
	[STATUS_SCHEDULED]: {
		label: "محجوز",
		badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
		dotClass: "bg-sky-500",
		cardClass:
			"border-sky-200/90 border-r-4 border-r-sky-500 bg-sky-50/95 text-sky-950 hover:border-sky-300 hover:bg-sky-50",
		weekCardClass: "border-sky-200 border-r-3 border-r-sky-500 bg-sky-50/80 hover:bg-sky-50",
		chipActiveClass: "border-sky-400 bg-sky-50 text-sky-900 ring-2 ring-sky-200/70",
		statCountClass: "text-sky-700",
	},
	[STATUS_WAITING]: {
		label: "في الانتظار",
		badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
		dotClass: "bg-amber-500",
		cardClass:
			"border-amber-200/90 border-r-4 border-r-amber-500 bg-amber-50/95 text-amber-950 hover:border-amber-300 hover:bg-amber-50",
		weekCardClass: "border-amber-200 border-r-3 border-r-amber-500 bg-amber-50/80 hover:bg-amber-50",
		chipActiveClass: "border-amber-400 bg-amber-50 text-amber-900 ring-2 ring-amber-200/70",
		statCountClass: "text-amber-700",
	},
	[STATUS_IN_PROGRESS]: {
		label: "قيد المعالجة",
		badgeClass: "border-teal-200 bg-teal-50 text-teal-800",
		dotClass: "bg-teal-600",
		cardClass:
			"border-teal-200/90 border-r-4 border-r-teal-600 bg-teal-50/95 text-teal-950 hover:border-teal-300 hover:bg-teal-50",
		weekCardClass: "border-teal-200 border-r-3 border-r-teal-600 bg-teal-50/80 hover:bg-teal-50",
		chipActiveClass: "border-teal-500 bg-teal-50 text-teal-900 ring-2 ring-teal-200/70",
		statCountClass: "text-teal-700",
	},
	[STATUS_COMPLETED]: {
		label: "مكتمل",
		badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
		dotClass: "bg-emerald-500",
		cardClass:
			"border-emerald-200/90 border-r-4 border-r-emerald-500 bg-emerald-50/90 text-emerald-950 hover:border-emerald-300 hover:bg-emerald-50",
		weekCardClass:
			"border-emerald-200 border-r-3 border-r-emerald-500 bg-emerald-50/80 hover:bg-emerald-50",
		chipActiveClass: "border-emerald-400 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-200/70",
		statCountClass: "text-emerald-700",
	},
	[STATUS_CANCELLED]: {
		label: "ملغى",
		badgeClass: "border-slate-300 bg-slate-100 text-slate-600",
		dotClass: "bg-slate-400",
		cardClass:
			"border-slate-300 border-r-4 border-r-slate-400 bg-slate-100/90 text-slate-600 opacity-80 hover:opacity-100",
		weekCardClass:
			"border-slate-200 border-r-3 border-r-slate-400 bg-slate-100/80 text-slate-600 opacity-80",
		chipActiveClass: "border-slate-400 bg-slate-100 text-slate-800 ring-2 ring-slate-200/80",
		statCountClass: "text-slate-600",
	},
};

export const getStatusMeta = (status) => {
	return APPOINTMENT_STATUS_META[status] || APPOINTMENT_STATUS_META[STATUS_SCHEDULED];
};

export const STATUS_ACTION_TONE_CLASSES = {
	amber: "border-amber-300 bg-amber-500 text-white hover:bg-amber-600",
	teal: "border-teal-600 bg-teal-600 text-white hover:bg-teal-700",
	emerald: "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700",
	sky: "border-sky-600 bg-sky-600 text-white hover:bg-sky-700",
	rose: "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
	slate: "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
};

export const getPrimaryStatusAction = (appointment, userRole, canUpdateStatus = false) => {
	if (!canUpdateStatus || !appointment) return null;
	const status = appointment.status;

	if (userRole === Role_DOCTOR) {
		if (status === STATUS_SCHEDULED || status === STATUS_WAITING) {
			return { status: STATUS_IN_PROGRESS, label: "بدء الجلسة", tone: "teal" };
		}
		if (status === STATUS_IN_PROGRESS) {
			return { status: STATUS_COMPLETED, label: "إنهاء الموعد", tone: "emerald" };
		}
		return null;
	}

	if (userRole === Role_ADMIN || userRole === Role_RECEPTIONIST) {
		if (status === STATUS_SCHEDULED) {
			return { status: STATUS_WAITING, label: "تسجيل وصول", tone: "amber" };
		}
		if (status === STATUS_WAITING) {
			return { status: STATUS_IN_PROGRESS, label: "بدء الجلسة", tone: "teal" };
		}
		if (status === STATUS_IN_PROGRESS) {
			return { status: STATUS_COMPLETED, label: "إنهاء الموعد", tone: "emerald" };
		}
		if (status === STATUS_CANCELLED) {
			return { status: STATUS_SCHEDULED, label: "إعادة تفعيل الموعد", tone: "sky" };
		}
		return null;
	}

	return null;
};

export const getSecondaryStatusActions = (appointment, userRole, canUpdateStatus = false) => {
	if (!canUpdateStatus || !appointment) return [];
	const status = appointment.status;

	if (userRole === Role_DOCTOR) {
		// Backend strictly allows only IN_PROGRESS or COMPLETED for DOCTOR
		return [];
	}

	if (userRole !== Role_ADMIN && userRole !== Role_RECEPTIONIST) {
		return [];
	}

	switch (status) {
		case STATUS_SCHEDULED:
			return [
				{ status: STATUS_IN_PROGRESS, label: "بدء الجلسة مباشرة", tone: "slate" },
				{ status: STATUS_CANCELLED, label: "إلغاء الموعد", tone: "rose" },
			];
		case STATUS_WAITING:
			return [
				{ status: STATUS_SCHEDULED, label: "إرجاع لمحجوز", tone: "slate" },
				{ status: STATUS_CANCELLED, label: "إلغاء الموعد", tone: "rose" },
			];
		case STATUS_IN_PROGRESS:
			return [
				{ status: STATUS_WAITING, label: "إرجاع للانتظار", tone: "slate" },
				{ status: STATUS_CANCELLED, label: "إلغاء الموعد", tone: "rose" },
			];
		case STATUS_COMPLETED:
			return [{ status: STATUS_IN_PROGRESS, label: "إعادة فتح الجلسة", tone: "slate" }];
		case STATUS_CANCELLED:
			return [{ status: STATUS_WAITING, label: "إعادة تفعيل كـ في الانتظار", tone: "slate" }];
		default:
			return [];
	}
};

export const ARABIC_DAYS = [
	"الأحد",
	"الإثنين",
	"الثلاثاء",
	"الأربعاء",
	"الخميس",
	"الجمعة",
	"السبت",
];

export const DURATION_OPTIONS = [15, 30, 45, 60, 90];

export const isValidDateString = (dateStr) => {
	if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
	const [y, m, d] = dateStr.split("-").map(Number);
	const dt = new Date(Date.UTC(y, m - 1, d));
	return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

export const getTodayLocal = () => {
	const now = new Date();
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, "0");
	const d = String(now.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
};

const parseDateUTC = (dateStr) => {
	const safe = isValidDateString(dateStr) ? dateStr : getTodayLocal();
	const [y, m, d] = safe.split("-").map(Number);
	return new Date(Date.UTC(y, m - 1, d));
};

const formatDateUTC = (dt) => {
	const y = dt.getUTCFullYear();
	const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
	const d = String(dt.getUTCDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
};

export const getDayOfWeekUTC = (dateStr) => {
	return parseDateUTC(dateStr).getUTCDay();
};

export const getArabicDayName = (dayOrDate) => {
	if (typeof dayOrDate === "number") return ARABIC_DAYS[dayOrDate] || "";
	if (typeof dayOrDate === "string") return ARABIC_DAYS[getDayOfWeekUTC(dayOrDate)] || "";
	return "";
};

export const addDays = (dateStr, delta) => {
	const dt = parseDateUTC(dateStr);
	dt.setUTCDate(dt.getUTCDate() + delta);
	return formatDateUTC(dt);
};

export const getWeekBounds = (dateStr) => {
	const dt = parseDateUTC(dateStr);
	const dow = dt.getUTCDay(); // 0 = Sunday .. 6 = Saturday
	const startDt = new Date(dt.getTime());
	startDt.setUTCDate(startDt.getUTCDate() - dow);

	const days = [];
	for (let i = 0; i < 7; i += 1) {
		const cur = new Date(startDt.getTime());
		cur.setUTCDate(cur.getUTCDate() + i);
		days.push(formatDateUTC(cur));
	}

	return {
		start: days[0],
		end: days[6],
		days,
	};
};

export const formatArabicDateFull = (dateStr) => {
	if (!isValidDateString(dateStr)) return dateStr || "";
	try {
		const dt = parseDateUTC(dateStr);
		return new Intl.DateTimeFormat("ar-SY-u-nu-latn", {
			weekday: "long",
			day: "numeric",
			month: "long",
			year: "numeric",
			timeZone: "UTC",
		}).format(dt);
	} catch {
		return `${getArabicDayName(dateStr)}، ${dateStr}`;
	}
};

export const formatArabicDateShort = (dateStr) => {
	if (!isValidDateString(dateStr)) return dateStr || "";
	try {
		const dt = parseDateUTC(dateStr);
		return new Intl.DateTimeFormat("ar-SY-u-nu-latn", {
			day: "numeric",
			month: "short",
			timeZone: "UTC",
		}).format(dt);
	} catch {
		return dateStr.slice(5);
	}
};

export const formatTimeHHMM = (timeStr) => {
	if (!timeStr || typeof timeStr !== "string") return "";
	const trimmed = timeStr.trim();
	const match = /^(\d{1,2}):(\d{2})/.exec(trimmed);
	if (!match) return trimmed.slice(0, 5);
	return `${match[1].padStart(2, "0")}:${match[2]}`;
};

export const timeToMinutes = (timeStr) => {
	const hhmm = formatTimeHHMM(timeStr);
	if (!/^\d{2}:\d{2}$/.test(hhmm)) return NaN;
	const [h, m] = hhmm.split(":").map(Number);
	if (h < 0 || h > 23 || m < 0 || m > 59) return NaN;
	return h * 60 + m;
};

export const minutesToHHMM = (minutes) => {
	const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
	const h = Math.floor(clamped / 60);
	const m = clamped % 60;
	return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

export const addMinutesToTime = (startTime, durationMinutes) => {
	const startMin = timeToMinutes(startTime);
	if (Number.isNaN(startMin)) return "";
	return minutesToHHMM(startMin + Number(durationMinutes || 30));
};

export const getAppointmentDurationMinutes = (startTime, endTime) => {
	const s = timeToMinutes(startTime);
	const e = timeToMinutes(endTime);
	if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return 0;
	return e - s;
};

export const getCurrentLocalMinutes = () => {
	const now = new Date();
	return now.getHours() * 60 + now.getMinutes();
};

export const intervalsOverlap = (aStart, aEnd, bStart, bEnd) => {
	const s1 = typeof aStart === "number" ? aStart : timeToMinutes(aStart);
	const e1 = typeof aEnd === "number" ? aEnd : timeToMinutes(aEnd);
	const s2 = typeof bStart === "number" ? bStart : timeToMinutes(bStart);
	const e2 = typeof bEnd === "number" ? bEnd : timeToMinutes(bEnd);
	if ([s1, e1, s2, e2].some(Number.isNaN)) return false;
	return s1 < e2 && e1 > s2;
};

/**
 * Compute horizontal side-by-side lane placement for overlapping appointments in a column.
 * Returns an array of { appointment, startMin, endMin, laneIndex, laneCount }.
 */
export const computeColumnLanes = (appointments) => {
	if (!Array.isArray(appointments) || appointments.length === 0) return [];

	const items = appointments
		.map((appointment) => {
			const startMin = timeToMinutes(appointment.start_time);
			const rawEndMin = timeToMinutes(appointment.end_time);
			if (Number.isNaN(startMin) || Number.isNaN(rawEndMin)) return null;
			const endMin = Math.max(startMin + 15, rawEndMin);
			return { appointment, startMin, endMin, laneIndex: 0, laneCount: 1 };
		})
		.filter(Boolean)
		.sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

	let cluster = [];
	let clusterEnd = -1;

	const flushCluster = () => {
		if (cluster.length === 0) return;
		const laneEnds = [];
		for (const item of cluster) {
			let placedLane = -1;
			for (let i = 0; i < laneEnds.length; i += 1) {
				if (laneEnds[i] <= item.startMin) {
					placedLane = i;
					break;
				}
			}
			if (placedLane === -1) {
				placedLane = laneEnds.length;
				laneEnds.push(item.endMin);
			} else {
				laneEnds[placedLane] = item.endMin;
			}
			item.laneIndex = placedLane;
		}
		const count = Math.max(1, laneEnds.length);
		for (const item of cluster) {
			item.laneCount = count;
		}
		cluster = [];
		clusterEnd = -1;
	};

	for (const item of items) {
		if (cluster.length === 0) {
			cluster.push(item);
			clusterEnd = item.endMin;
		} else if (item.startMin < clusterEnd) {
			cluster.push(item);
			clusterEnd = Math.max(clusterEnd, item.endMin);
		} else {
			flushCluster();
			cluster.push(item);
			clusterEnd = item.endMin;
		}
	}
	flushCluster();

	return items;
};

export const invalidateSchedulingQueries = (queryClient) => {
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: ["appointments"] }),
		queryClient.invalidateQueries({ queryKey: ["appointments-summary"] }),
		queryClient.invalidateQueries({ queryKey: ["doctor-availability"] }),
		queryClient.invalidateQueries({ queryKey: ["doctor-schedules"] }),
		queryClient.invalidateQueries({ queryKey: ["schedule-exceptions"] }),
	]);
};
