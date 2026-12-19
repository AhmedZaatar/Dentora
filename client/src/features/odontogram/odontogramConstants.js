// Dentition constants (matching constants/odontogram.js + MIXED UI mode)
export const Dentition_PERMANENT = "PERMANENT";
export const Dentition_PRIMARY = "PRIMARY";
export const DentitionMode_MIXED = "MIXED";

// Exact dir="ltr" clinical arch arrays (facing the patient: Left = Patient's Right, Right = Patient's Left)
export const UPPER_PERMANENT_RIGHT_PATIENT_Q1 = [18, 17, 16, 15, 14, 13, 12, 11];
export const UPPER_PERMANENT_LEFT_PATIENT_Q2 = [21, 22, 23, 24, 25, 26, 27, 28];
export const LOWER_PERMANENT_RIGHT_PATIENT_Q4 = [48, 47, 46, 45, 44, 43, 42, 41];
export const LOWER_PERMANENT_LEFT_PATIENT_Q3 = [31, 32, 33, 34, 35, 36, 37, 38];

export const UPPER_PRIMARY_RIGHT_PATIENT_Q5 = [55, 54, 53, 52, 51];
export const UPPER_PRIMARY_LEFT_PATIENT_Q6 = [61, 62, 63, 64, 65];
export const LOWER_PRIMARY_RIGHT_PATIENT_Q8 = [85, 84, 83, 82, 81];
export const LOWER_PRIMARY_LEFT_PATIENT_Q7 = [71, 72, 73, 74, 75];

export const FDI_PERMANENT_TEETH = [
	...UPPER_PERMANENT_RIGHT_PATIENT_Q1,
	...UPPER_PERMANENT_LEFT_PATIENT_Q2,
	...LOWER_PERMANENT_LEFT_PATIENT_Q3,
	...LOWER_PERMANENT_RIGHT_PATIENT_Q4,
];

export const FDI_PRIMARY_TEETH = [
	...UPPER_PRIMARY_RIGHT_PATIENT_Q5,
	...UPPER_PRIMARY_LEFT_PATIENT_Q6,
	...LOWER_PRIMARY_LEFT_PATIENT_Q7,
	...LOWER_PRIMARY_RIGHT_PATIENT_Q8,
];

export const FDI_PERMANENT_SET = new Set(FDI_PERMANENT_TEETH);
export const FDI_PRIMARY_SET = new Set(FDI_PRIMARY_TEETH);

// Five anatomical tooth surfaces (canonical order)
export const TOOTH_SURFACES = ["O", "M", "D", "B", "L"];
export const TOOTH_SURFACE_SET = new Set(TOOTH_SURFACES);

export const TOOTH_SURFACE_META = [
	{ code: "O", label_ar: "إطباقي / قاطع", label_en: "Occlusal / Incisal" },
	{ code: "M", label_ar: "إنسي", label_en: "Mesial" },
	{ code: "D", label_ar: "وحشي", label_en: "Distal" },
	{ code: "B", label_ar: "دهليزي / شفوي", label_en: "Buccal / Labial" },
	{ code: "L", label_ar: "لساني / حنكي", label_en: "Lingual / Palatal" },
];

export const TOOTH_SURFACE_BY_CODE = Object.fromEntries(
	TOOTH_SURFACE_META.map((s) => [s.code, s]),
);

// 12 clinical conditions
export const ConditionType_CARIES = "CARIES";
export const ConditionType_FILLING = "FILLING";
export const ConditionType_FRACTURE = "FRACTURE";
export const ConditionType_ROOT_CANAL = "ROOT_CANAL";
export const ConditionType_CROWN = "CROWN";
export const ConditionType_EXTRACTION = "EXTRACTION";
export const ConditionType_MISSING = "MISSING";
export const ConditionType_IMPLANT = "IMPLANT";
export const ConditionType_BRIDGE = "BRIDGE";
export const ConditionType_VENEER = "VENEER";
export const ConditionType_IMPACTED = "IMPACTED";
export const ConditionType_OTHER = "OTHER";

export const WHOLE_TOOTH_ONLY_CONDITIONS = [
	ConditionType_MISSING,
	ConditionType_IMPLANT,
	ConditionType_CROWN,
	ConditionType_ROOT_CANAL,
	ConditionType_EXTRACTION,
	ConditionType_BRIDGE,
	ConditionType_IMPACTED,
];

export const WHOLE_TOOTH_ONLY_SET = new Set(WHOLE_TOOTH_ONLY_CONDITIONS);

export const TOOTH_CONDITIONS_META = [
	{
		code: ConditionType_CARIES,
		label_ar: "تسوس",
		short_ar: "تسوس",
		label_en: "Caries",
		supports_surfaces: true,
		existingColor: "#ef4444",
		existingStroke: "#b91c1c",
		dotClass: "bg-rose-500",
		badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
		activeBtnClass: "border-rose-500 bg-rose-50 text-rose-800 ring-2 ring-rose-200",
	},
	{
		code: ConditionType_FILLING,
		label_ar: "حشوة",
		short_ar: "حشوة",
		label_en: "Filling",
		supports_surfaces: true,
		existingColor: "#0ea5e9",
		existingStroke: "#0369a1",
		dotClass: "bg-sky-500",
		badgeClass: "border-sky-200 bg-sky-50 text-sky-700",
		activeBtnClass: "border-sky-500 bg-sky-50 text-sky-800 ring-2 ring-sky-200",
	},
	{
		code: ConditionType_FRACTURE,
		label_ar: "كسر",
		short_ar: "كسر",
		label_en: "Fracture",
		supports_surfaces: true,
		existingColor: "#fb923c",
		existingStroke: "#c2410c",
		dotClass: "bg-orange-500",
		badgeClass: "border-orange-200 bg-orange-50 text-orange-700",
		activeBtnClass: "border-orange-500 bg-orange-50 text-orange-800 ring-2 ring-orange-200",
	},
	{
		code: ConditionType_ROOT_CANAL,
		label_ar: "سحب عصب / معالجة لبية",
		short_ar: "معالجة لبية",
		label_en: "Root Canal",
		supports_surfaces: false,
		existingColor: "#e11d48",
		existingStroke: "#be123c",
		dotClass: "bg-pink-600",
		badgeClass: "border-pink-200 bg-pink-50 text-pink-700",
		activeBtnClass: "border-pink-500 bg-pink-50 text-pink-800 ring-2 ring-pink-200",
	},
	{
		code: ConditionType_CROWN,
		label_ar: "تاج / تلبيسة",
		short_ar: "تاج",
		label_en: "Crown",
		supports_surfaces: false,
		existingColor: "#2563eb",
		existingStroke: "#1d4ed8",
		dotClass: "bg-blue-600",
		badgeClass: "border-blue-200 bg-blue-50 text-blue-700",
		activeBtnClass: "border-blue-500 bg-blue-50 text-blue-800 ring-2 ring-blue-200",
	},
	{
		code: ConditionType_EXTRACTION,
		label_ar: "قلع",
		short_ar: "قلع",
		label_en: "Extraction",
		supports_surfaces: false,
		existingColor: "#dc2626",
		existingStroke: "#991b1b",
		dotClass: "bg-red-600",
		badgeClass: "border-red-200 bg-red-50 text-red-700",
		activeBtnClass: "border-red-600 bg-red-50 text-red-800 ring-2 ring-red-200",
	},
	{
		code: ConditionType_MISSING,
		label_ar: "مفقود",
		short_ar: "مفقود",
		label_en: "Missing",
		supports_surfaces: false,
		existingColor: "#94a3b8",
		existingStroke: "#64748b",
		dotClass: "bg-slate-400",
		badgeClass: "border-slate-300 bg-slate-100 text-slate-600",
		activeBtnClass: "border-slate-500 bg-slate-100 text-slate-800 ring-2 ring-slate-200",
	},
	{
		code: ConditionType_IMPLANT,
		label_ar: "زرعة",
		short_ar: "زرعة",
		label_en: "Implant",
		supports_surfaces: false,
		existingColor: "#0369a1",
		existingStroke: "#075985",
		dotClass: "bg-cyan-700",
		badgeClass: "border-cyan-200 bg-cyan-50 text-cyan-800",
		activeBtnClass: "border-cyan-600 bg-cyan-50 text-cyan-900 ring-2 ring-cyan-200",
	},
	{
		code: ConditionType_BRIDGE,
		label_ar: "جسر",
		short_ar: "جسر",
		label_en: "Bridge",
		supports_surfaces: false,
		existingColor: "#4f46e5",
		existingStroke: "#3730a3",
		dotClass: "bg-indigo-600",
		badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-700",
		activeBtnClass: "border-indigo-500 bg-indigo-50 text-indigo-800 ring-2 ring-indigo-200",
	},
	{
		code: ConditionType_VENEER,
		label_ar: "فينير",
		short_ar: "فينير",
		label_en: "Veneer",
		supports_surfaces: true,
		existingColor: "#6366f1",
		existingStroke: "#4338ca",
		dotClass: "bg-indigo-500",
		badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-700",
		activeBtnClass: "border-indigo-500 bg-indigo-50 text-indigo-800 ring-2 ring-indigo-200",
	},
	{
		code: ConditionType_IMPACTED,
		label_ar: "منطمر",
		short_ar: "منطمر",
		label_en: "Impacted",
		supports_surfaces: false,
		existingColor: "#7c3aed",
		existingStroke: "#5b21b6",
		dotClass: "bg-violet-600",
		badgeClass: "border-violet-200 bg-violet-50 text-violet-700",
		activeBtnClass: "border-violet-500 bg-violet-50 text-violet-800 ring-2 ring-violet-200",
	},
	{
		code: ConditionType_OTHER,
		label_ar: "أخرى",
		short_ar: "أخرى",
		label_en: "Other",
		supports_surfaces: true,
		existingColor: "#64748b",
		existingStroke: "#475569",
		dotClass: "bg-slate-500",
		badgeClass: "border-slate-200 bg-slate-50 text-slate-700",
		activeBtnClass: "border-slate-500 bg-slate-100 text-slate-800 ring-2 ring-slate-200",
	},
];

export const CONDITION_BY_CODE = Object.fromEntries(
	TOOTH_CONDITIONS_META.map((c) => [c.code, c]),
);

// 4 record statuses
export const ToothRecordStatus_EXISTING = "EXISTING";
export const ToothRecordStatus_PLANNED = "PLANNED";
export const ToothRecordStatus_COMPLETED = "COMPLETED";
export const ToothRecordStatus_CANCELLED = "CANCELLED";

export const RECORD_STATUS_META = [
	{
		code: ToothRecordStatus_EXISTING,
		label_ar: "حالة قائمة",
		label_en: "Existing",
		badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
		dotClass: "bg-rose-500",
		activeBtnClass: "border-rose-500 bg-rose-600 text-white shadow-xs",
	},
	{
		code: ToothRecordStatus_PLANNED,
		label_ar: "خطة علاجية",
		label_en: "Planned",
		badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
		dotClass: "bg-amber-500",
		activeBtnClass: "border-amber-500 bg-amber-500 text-white shadow-xs",
	},
	{
		code: ToothRecordStatus_COMPLETED,
		label_ar: "منجز",
		label_en: "Completed",
		badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
		dotClass: "bg-emerald-500",
		activeBtnClass: "border-emerald-600 bg-emerald-600 text-white shadow-xs",
	},
	{
		code: ToothRecordStatus_CANCELLED,
		label_ar: "ملغى",
		label_en: "Cancelled",
		badgeClass: "border-slate-200 bg-slate-100 text-slate-500",
		dotClass: "bg-slate-400",
		activeBtnClass: "border-slate-500 bg-slate-600 text-white shadow-xs",
	},
];

export const WRITABLE_RECORD_STATUSES = RECORD_STATUS_META.filter(
	(s) => s.code !== ToothRecordStatus_CANCELLED,
);

export const STATUS_BY_CODE = Object.fromEntries(
	RECORD_STATUS_META.map((s) => [s.code, s]),
);

const QUADRANT_LABELS_AR = {
	1: "الربع الأول (Q1) — الفك العلوي الأيمن",
	2: "الربع الثاني (Q2) — الفك العلوي الأيسر",
	3: "الربع الثالث (Q3) — الفك السفلي الأيسر",
	4: "الربع الرابع (Q4) — الفك السفلي الأيمن",
	5: "الربع الخامس (Q5) — الفك العلوي الأيمن (لبني)",
	6: "الربع السادس (Q6) — الفك العلوي الأيسر (لبني)",
	7: "الربع السابع (Q7) — الفك السفلي الأيسر (لبني)",
	8: "الربع الثامن (Q8) — الفك السفلي الأيمن (لبني)",
};

const PERMANENT_POSITION_NAMES = {
	1: { base: "القاطع المركزي", feminine: false },
	2: { base: "القاطع الجانبي", feminine: false },
	3: { base: "الناب", feminine: false },
	4: { base: "الضاحك الأول", feminine: false },
	5: { base: "الضاحك الثاني", feminine: false },
	6: { base: "الرحى الأولى", feminine: true },
	7: { base: "الرحى الثانية", feminine: true },
	8: { base: "الرحى الثالثة (ضرس العقل)", feminine: true },
};

const PRIMARY_POSITION_NAMES = {
	1: { base: "القاطع المركزي اللبني", feminine: false },
	2: { base: "القاطع الجانبي اللبني", feminine: false },
	3: { base: "الناب اللبني", feminine: false },
	4: { base: "الرحى اللبنية الأولى", feminine: true },
	5: { base: "الرحى اللبنية الثانية", feminine: true },
};

const buildToothMeta = (number) => {
	const quadrant = Math.floor(number / 10);
	const position = number % 10;
	const isPrimary = quadrant >= 5;
	const dentition = isPrimary ? Dentition_PRIMARY : Dentition_PERMANENT;
	const isUpper = quadrant === 1 || quadrant === 2 || quadrant === 5 || quadrant === 6;
	const arch = isUpper ? "UPPER" : "LOWER";
	const isPatientRight = quadrant === 1 || quadrant === 4 || quadrant === 5 || quadrant === 8;
	const patientSide = isPatientRight ? "RIGHT" : "LEFT";

	let morphology = "INCISOR";
	if (isPrimary) {
		if (position <= 2) morphology = "INCISOR";
		else if (position === 3) morphology = "CANINE";
		else morphology = "MOLAR";
	} else {
		if (position <= 2) morphology = "INCISOR";
		else if (position === 3) morphology = "CANINE";
		else if (position <= 5) morphology = "PREMOLAR";
		else morphology = "MOLAR";
	}

	const posInfo = isPrimary ? PRIMARY_POSITION_NAMES[position] : PERMANENT_POSITION_NAMES[position];
	const archAdj = posInfo.feminine
		? isUpper
			? "العلوية"
			: "السفلية"
		: isUpper
			? "العلوي"
			: "السفلي";
	const sideAdj = posInfo.feminine
		? isPatientRight
			? "اليمنى"
			: "اليسرى"
		: isPatientRight
			? "الأيمن"
			: "الأيسر";

	return {
		number,
		quadrant,
		position,
		dentition,
		arch,
		patientSide,
		morphology,
		isAnterior: position <= 3,
		nameAr: `${posInfo.base} ${archAdj} ${sideAdj}`,
		quadrantLabelAr: QUADRANT_LABELS_AR[quadrant] || "",
	};
};

const ALL_FDI_NUMBERS = [
	11, 12, 13, 14, 15, 16, 17, 18,
	21, 22, 23, 24, 25, 26, 27, 28,
	31, 32, 33, 34, 35, 36, 37, 38,
	41, 42, 43, 44, 45, 46, 47, 48,
	51, 52, 53, 54, 55,
	61, 62, 63, 64, 65,
	71, 72, 73, 74, 75,
	81, 82, 83, 84, 85,
];

export const FDI_TEETH_CATALOG = Object.fromEntries(
	ALL_FDI_NUMBERS.map((num) => [num, buildToothMeta(num)]),
);

export const getToothMeta = (toothNumber) => {
	return FDI_TEETH_CATALOG[Number(toothNumber)] || null;
};

/**
 * Returns the exact anatomical orientation of the 5-surface disc in dir="ltr" screen space
 * facing the patient:
 * - Upper Right (Q1, Q5): M right (toward midline), D left, B top, L bottom
 * - Upper Left  (Q2, Q6): M left  (toward midline), D right, B top, L bottom
 * - Lower Right (Q4, Q8): M right (toward midline), D left, L top (toward occlusal line), B bottom
 * - Lower Left  (Q3, Q7): M left  (toward midline), D right, L top (toward occlusal line), B bottom
 */
export const getQuadrantSurfaceLayout = (toothNumber) => {
	const meta = getToothMeta(toothNumber);
	if (!meta) {
		return { top: "B", bottom: "L", left: "D", right: "M", center: "O" };
	}
	const isUpper = meta.arch === "UPPER";
	const isPatientRight = meta.patientSide === "RIGHT";

	return {
		top: isUpper ? "B" : "L",
		bottom: isUpper ? "L" : "B",
		left: isPatientRight ? "D" : "M",
		right: isPatientRight ? "M" : "D",
		center: "O",
	};
};

export const getSurfaceLabelAr = (surfaceCode, toothNumber = null) => {
	const meta = getToothMeta(toothNumber);
	if (!meta) {
		const fallback = TOOTH_SURFACE_BY_CODE[surfaceCode];
		return fallback ? `${fallback.label_ar} (${surfaceCode})` : surfaceCode;
	}
	switch (surfaceCode) {
		case "O":
			return meta.isAnterior ? "قاطع (O)" : "إطباقي (O)";
		case "M":
			return "إنسي (M)";
		case "D":
			return "وحشي (D)";
		case "B":
			return meta.isAnterior ? "شفوي (B)" : "دهليزي (B)";
		case "L":
			return meta.arch === "UPPER" ? "حنكي (L)" : "لساني (L)";
		default:
			return surfaceCode;
	}
};
