import {
	CONDITION_BY_CODE,
	ConditionType_BRIDGE,
	ConditionType_CARIES,
	ConditionType_CROWN,
	ConditionType_EXTRACTION,
	ConditionType_FILLING,
	ConditionType_FRACTURE,
	ConditionType_IMPACTED,
	ConditionType_IMPLANT,
	ConditionType_MISSING,
	ConditionType_OTHER,
	ConditionType_ROOT_CANAL,
	ConditionType_VENEER,
	Dentition_PERMANENT,
	Dentition_PRIMARY,
	FDI_PERMANENT_SET,
	FDI_PRIMARY_SET,
	TOOTH_SURFACES,
	TOOTH_SURFACE_SET,
	ToothRecordStatus_CANCELLED,
	ToothRecordStatus_COMPLETED,
	ToothRecordStatus_EXISTING,
	ToothRecordStatus_PLANNED,
	WHOLE_TOOTH_ONLY_SET,
	getToothMeta,
} from "./odontogramConstants";

const SURFACE_ORDER_MAP = new Map(TOOTH_SURFACES.map((s, idx) => [s, idx]));

export const getToothDentition = (toothNumber) => {
	const num = Number(toothNumber);
	if (FDI_PERMANENT_SET.has(num)) return Dentition_PERMANENT;
	if (FDI_PRIMARY_SET.has(num)) return Dentition_PRIMARY;
	return null;
};

export const normalizeSurfacesClient = (rawSurfaces, conditionType) => {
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

/**
 * Parses an optional USD price input.
 * Always returns null (never "" or 0) when the field is left blank so the backend
 * can auto-snapshot procedure.default_price when appropriate.
 */
export const parseOptionalPriceUsd = (rawValue) => {
	if (rawValue === null || rawValue === undefined || String(rawValue).trim() === "") {
		return { valid: true, value: null };
	}
	const num = Number(String(rawValue).trim());
	if (!Number.isFinite(num) || num < 0) {
		return {
			valid: false,
			value: null,
			error: "السعر التقديري يجب أن يكون رقماً صفراً أو أكبر",
		};
	}
	return { valid: true, value: Number((Math.round(num * 100) / 100).toFixed(2)) };
};

export const isBaseUsdCurrency = (currency) => {
	return !currency || Boolean(currency.is_base) || currency.code === "USD";
};

export const convertUsdToCurrency = (amountUsd, currency) => {
	const base = Number(amountUsd);
	if (!Number.isFinite(base)) return 0;
	if (isBaseUsdCurrency(currency)) return base;
	const rate = Number(currency?.exchange_rate_to_usd);
	if (!Number.isFinite(rate) || rate <= 0) return base;
	return base * rate;
};

export const formatUsdAmount = (amountUsd, { showDashWhenNull = false } = {}) => {
	if (showDashWhenNull && (amountUsd === null || amountUsd === undefined || amountUsd === "")) {
		return "—";
	}
	const num = Number(amountUsd);
	if (!Number.isFinite(num)) return showDashWhenNull ? "—" : "$0.00";
	return `$${num.toLocaleString("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	})}`;
};

export const formatMoneyByCurrency = (amountUsd, currency, { showDashWhenNull = false } = {}) => {
	if (showDashWhenNull && (amountUsd === null || amountUsd === undefined || amountUsd === "")) {
		return "—";
	}
	if (isBaseUsdCurrency(currency)) {
		return formatUsdAmount(amountUsd, { showDashWhenNull });
	}
	const rate = Number(currency?.exchange_rate_to_usd);
	const converted = convertUsdToCurrency(amountUsd, currency);
	const decimals = Number.isFinite(rate) && rate >= 50 ? 0 : 2;
	const formatted = new Intl.NumberFormat("en-US", {
		minimumFractionDigits: decimals,
		maximumFractionDigits: decimals,
	}).format(converted);
	return `${formatted} ${currency.symbol || currency.code}`;
};

export const formatClinicalDateTime = (dateValue) => {
	if (!dateValue) return "—";
	const dt = new Date(dateValue);
	if (Number.isNaN(dt.getTime())) return "—";
	return dt.toLocaleDateString("ar-EG", {
		year: "numeric",
		month: "short",
		day: "numeric",
	});
};

export const formatToothShortDisplay = (toothNumber) => {
	const meta = getToothMeta(toothNumber);
	return meta ? `${meta.number} — ${meta.nameAr}` : `#${toothNumber}`;
};

// Priority order when multiple clinical records share the same surface
const SURFACE_CONDITION_PRIORITY = {
	[ConditionType_FRACTURE]: 6,
	[ConditionType_CARIES]: 5,
	[ConditionType_VENEER]: 4,
	[ConditionType_FILLING]: 3,
	[ConditionType_OTHER]: 2,
};

const STATUS_PRIORITY = {
	[ToothRecordStatus_PLANNED]: 3,
	[ToothRecordStatus_EXISTING]: 2,
	[ToothRecordStatus_COMPLETED]: 1,
};

const pickHighestStatus = (records) => {
	if (!records || records.length === 0) return null;
	if (records.some((r) => r.record_status === ToothRecordStatus_PLANNED)) {
		return ToothRecordStatus_PLANNED;
	}
	if (records.some((r) => r.record_status === ToothRecordStatus_EXISTING)) {
		return ToothRecordStatus_EXISTING;
	}
	if (records.some((r) => r.record_status === ToothRecordStatus_COMPLETED)) {
		return ToothRecordStatus_COMPLETED;
	}
	return records[0].record_status;
};

export const getSurfaceStyleDescriptor = (record) => {
	if (!record) return null;
	const status = record.record_status;
	const condition = record.condition_type;
	const condMeta = CONDITION_BY_CODE[condition] || CONDITION_BY_CODE[ConditionType_OTHER];

	if (status === ToothRecordStatus_PLANNED) {
		return {
			usePlannedHatch: true,
			fill: "#fef3c7",
			stroke: "#d97706",
			strokeWidth: 1.5,
			isFracture: condition === ConditionType_FRACTURE,
			conditionType: condition,
			recordStatus: status,
		};
	}

	if (status === ToothRecordStatus_COMPLETED) {
		return {
			usePlannedHatch: false,
			fill: condition === ConditionType_CARIES ? "#14b8a6" : "#10b981",
			stroke: "#047857",
			strokeWidth: 1.3,
			isFracture: condition === ConditionType_FRACTURE,
			conditionType: condition,
			recordStatus: status,
		};
	}

	return {
		usePlannedHatch: false,
		fill: condMeta.existingColor,
		stroke: condMeta.existingStroke,
		strokeWidth: 1.3,
		isFracture: condition === ConditionType_FRACTURE,
		conditionType: condition,
		recordStatus: status,
	};
};

export const resolveToothVisualState = (toothEntry, chartStatusFilter = "ALL") => {
	const allActive = Array.isArray(toothEntry?.active_records)
		? toothEntry.active_records.filter((r) => r.record_status !== ToothRecordStatus_CANCELLED)
		: [];

	const filteredRecords =
		chartStatusFilter === "ALL"
			? allActive
			: allActive.filter((r) => r.record_status === chartStatusFilter);

	const isDimmedByFilter =
		chartStatusFilter !== "ALL" && allActive.length > 0 && filteredRecords.length === 0;

	const surfacesByCode = { O: [], M: [], D: [], B: [], L: [] };
	const byCondition = new Map();

	for (const rec of filteredRecords) {
		const cond = rec.condition_type;
		if (!byCondition.has(cond)) byCondition.set(cond, []);
		byCondition.get(cond).push(rec);

		if (Array.isArray(rec.surfaces) && rec.surfaces.length > 0) {
			for (const s of rec.surfaces) {
				if (surfacesByCode[s]) {
					surfacesByCode[s].push(rec);
				}
			}
		}
	}

	const surfaceVisuals = {};
	for (const s of TOOTH_SURFACES) {
		const recs = surfacesByCode[s];
		if (recs.length === 0) {
			surfaceVisuals[s] = null;
			continue;
		}
		const sorted = [...recs].sort((a, b) => {
			const sDiff = (STATUS_PRIORITY[b.record_status] || 0) - (STATUS_PRIORITY[a.record_status] || 0);
			if (sDiff !== 0) return sDiff;
			return (
				(SURFACE_CONDITION_PRIORITY[b.condition_type] || 0) -
				(SURFACE_CONDITION_PRIORITY[a.condition_type] || 0)
			);
		});
		const primary = sorted[0];
		surfaceVisuals[s] = {
			...getSurfaceStyleDescriptor(primary),
			count: recs.length,
			primaryRecord: primary,
		};
	}

	const wholeOnlyFor = (cond) =>
		(byCondition.get(cond) || []).filter(
			(r) => !Array.isArray(r.surfaces) || r.surfaces.length === 0,
		);

	return {
		activeCount: allActive.length,
		filteredCount: filteredRecords.length,
		isDimmedByFilter,
		hasPlanned: filteredRecords.some((r) => r.record_status === ToothRecordStatus_PLANNED),
		hasExisting: filteredRecords.some((r) => r.record_status === ToothRecordStatus_EXISTING),
		hasCompleted: filteredRecords.some((r) => r.record_status === ToothRecordStatus_COMPLETED),
		surfaceVisuals,
		missingStatus: pickHighestStatus(byCondition.get(ConditionType_MISSING)),
		extractionStatus: pickHighestStatus(byCondition.get(ConditionType_EXTRACTION)),
		rootCanalStatus: pickHighestStatus(byCondition.get(ConditionType_ROOT_CANAL)),
		crownStatus: pickHighestStatus(byCondition.get(ConditionType_CROWN)),
		implantStatus: pickHighestStatus(byCondition.get(ConditionType_IMPLANT)),
		bridgeStatus: pickHighestStatus(byCondition.get(ConditionType_BRIDGE)),
		impactedStatus: pickHighestStatus(byCondition.get(ConditionType_IMPACTED)),
		veneerWholeStatus: pickHighestStatus(wholeOnlyFor(ConditionType_VENEER)),
		fractureWholeStatus: pickHighestStatus(wholeOnlyFor(ConditionType_FRACTURE)),
		otherWholeStatus: pickHighestStatus(wholeOnlyFor(ConditionType_OTHER)),
		cariesWholeStatus: pickHighestStatus(wholeOnlyFor(ConditionType_CARIES)),
		fillingWholeStatus: pickHighestStatus(wholeOnlyFor(ConditionType_FILLING)),
	};
};
