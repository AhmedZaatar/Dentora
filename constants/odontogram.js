// FDI World Dental Federation tooth numbering constants (52 teeth total)
export const Dentition_PERMANENT = "PERMANENT";
export const Dentition_PRIMARY = "PRIMARY";

export const FDI_PERMANENT_QUADRANTS = {
	Q1: [11, 12, 13, 14, 15, 16, 17, 18],
	Q2: [21, 22, 23, 24, 25, 26, 27, 28],
	Q3: [31, 32, 33, 34, 35, 36, 37, 38],
	Q4: [41, 42, 43, 44, 45, 46, 47, 48],
};

export const FDI_PRIMARY_QUADRANTS = {
	Q5: [51, 52, 53, 54, 55],
	Q6: [61, 62, 63, 64, 65],
	Q7: [71, 72, 73, 74, 75],
	Q8: [81, 82, 83, 84, 85],
};

export const FDI_PERMANENT_TEETH = [
	...FDI_PERMANENT_QUADRANTS.Q1,
	...FDI_PERMANENT_QUADRANTS.Q2,
	...FDI_PERMANENT_QUADRANTS.Q3,
	...FDI_PERMANENT_QUADRANTS.Q4,
];

export const FDI_PRIMARY_TEETH = [
	...FDI_PRIMARY_QUADRANTS.Q5,
	...FDI_PRIMARY_QUADRANTS.Q6,
	...FDI_PRIMARY_QUADRANTS.Q7,
	...FDI_PRIMARY_QUADRANTS.Q8,
];

export const FDI_ALL_TEETH = [...FDI_PERMANENT_TEETH, ...FDI_PRIMARY_TEETH];

export const FDI_PERMANENT_SET = new Set(FDI_PERMANENT_TEETH);
export const FDI_PRIMARY_SET = new Set(FDI_PRIMARY_TEETH);
export const FDI_TOOTH_SET = new Set(FDI_ALL_TEETH);

export const isValidFdiTooth = (toothNumber) => {
	const num = Number(toothNumber);
	return Number.isInteger(num) && FDI_TOOTH_SET.has(num);
};

export const getToothDentition = (toothNumber) => {
	const num = Number(toothNumber);
	if (!Number.isInteger(num)) return null;
	if (FDI_PERMANENT_SET.has(num)) return Dentition_PERMANENT;
	if (FDI_PRIMARY_SET.has(num)) return Dentition_PRIMARY;
	return null;
};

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

export const allConditionTypes_ToothRecord = [
	ConditionType_CARIES,
	ConditionType_FILLING,
	ConditionType_FRACTURE,
	ConditionType_ROOT_CANAL,
	ConditionType_CROWN,
	ConditionType_EXTRACTION,
	ConditionType_MISSING,
	ConditionType_IMPLANT,
	ConditionType_BRIDGE,
	ConditionType_VENEER,
	ConditionType_IMPACTED,
	ConditionType_OTHER,
];

export const SURFACE_CAPABLE_CONDITIONS = [
	ConditionType_CARIES,
	ConditionType_FILLING,
	ConditionType_FRACTURE,
];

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

export const TOOTH_CONDITION_META = [
	{ code: ConditionType_CARIES, label_ar: "تسوس", label_en: "Caries", supports_surfaces: true },
	{ code: ConditionType_FILLING, label_ar: "حشوة", label_en: "Filling", supports_surfaces: true },
	{ code: ConditionType_FRACTURE, label_ar: "كسر", label_en: "Fracture", supports_surfaces: true },
	{ code: ConditionType_ROOT_CANAL, label_ar: "سحب عصب / معالجة لبية", label_en: "Root Canal", supports_surfaces: false },
	{ code: ConditionType_CROWN, label_ar: "تاج / تلبيسة", label_en: "Crown", supports_surfaces: false },
	{ code: ConditionType_EXTRACTION, label_ar: "قلع", label_en: "Extraction", supports_surfaces: false },
	{ code: ConditionType_MISSING, label_ar: "مفقود", label_en: "Missing", supports_surfaces: false },
	{ code: ConditionType_IMPLANT, label_ar: "زرعة", label_en: "Implant", supports_surfaces: false },
	{ code: ConditionType_BRIDGE, label_ar: "جسر", label_en: "Bridge", supports_surfaces: false },
	{ code: ConditionType_VENEER, label_ar: "فينير", label_en: "Veneer", supports_surfaces: true },
	{ code: ConditionType_IMPACTED, label_ar: "منطمر", label_en: "Impacted", supports_surfaces: false },
	{ code: ConditionType_OTHER, label_ar: "أخرى", label_en: "Other", supports_surfaces: true },
];

// 4 record statuses
export const ToothRecordStatus_EXISTING = "EXISTING";
export const ToothRecordStatus_PLANNED = "PLANNED";
export const ToothRecordStatus_COMPLETED = "COMPLETED";
export const ToothRecordStatus_CANCELLED = "CANCELLED";

export const allStatuses_ToothRecord = [
	ToothRecordStatus_EXISTING,
	ToothRecordStatus_PLANNED,
	ToothRecordStatus_COMPLETED,
	ToothRecordStatus_CANCELLED,
];

export const TOOTH_RECORD_STATUS_META = [
	{ code: ToothRecordStatus_EXISTING, label_ar: "حالة قائمة", label_en: "Existing" },
	{ code: ToothRecordStatus_PLANNED, label_ar: "خطة علاجية", label_en: "Planned" },
	{ code: ToothRecordStatus_COMPLETED, label_ar: "منجز", label_en: "Completed" },
	{ code: ToothRecordStatus_CANCELLED, label_ar: "ملغى", label_en: "Cancelled" },
];

const SURFACE_ORDER_MAP = new Map(TOOTH_SURFACES.map((s, idx) => [s, idx]));

export const normalizeSurfaces = (rawSurfaces, conditionType) => {
	if (WHOLE_TOOTH_ONLY_SET.has(conditionType)) {
		return [];
	}
	if (!Array.isArray(rawSurfaces) || rawSurfaces.length === 0) {
		return [];
	}
	const unique = [...new Set(rawSurfaces.filter((s) => TOOTH_SURFACE_SET.has(s)))];
	unique.sort((a, b) => SURFACE_ORDER_MAP.get(a) - SURFACE_ORDER_MAP.get(b));
	return unique;
};
