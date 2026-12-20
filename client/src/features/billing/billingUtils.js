import { addDays, getTodayLocal, getWeekBounds } from "../appointments/appointmentUtils";
import { FDI_PERMANENT_SET, FDI_PRIMARY_SET } from "../odontogram/odontogramConstants";

// ============================================================================
// Statuses, Types & Methods Constants
// ============================================================================

export const InvoiceStatus_UNPAID = "UNPAID";
export const InvoiceStatus_PARTIAL = "PARTIAL";
export const InvoiceStatus_PAID = "PAID";
export const InvoiceStatus_VOID = "VOID";

export const ALL_INVOICE_STATUSES = [
	InvoiceStatus_UNPAID,
	InvoiceStatus_PARTIAL,
	InvoiceStatus_PAID,
	InvoiceStatus_VOID,
];

export const OPEN_INVOICE_STATUSES = [InvoiceStatus_UNPAID, InvoiceStatus_PARTIAL];

export const INVOICE_STATUS_META = {
	[InvoiceStatus_UNPAID]: {
		label: "غير مدفوعة",
		badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
		dotClass: "bg-rose-500",
	},
	[InvoiceStatus_PARTIAL]: {
		label: "مدفوعة جزئياً",
		badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
		dotClass: "bg-amber-500",
	},
	[InvoiceStatus_PAID]: {
		label: "مسددة بالكامل",
		badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
		dotClass: "bg-emerald-500",
	},
	[InvoiceStatus_VOID]: {
		label: "ملغاة (VOID)",
		badgeClass: "border-slate-300 bg-slate-100 text-slate-600 line-through",
		dotClass: "bg-slate-400",
	},
};

export const getInvoiceStatusMeta = (status) => {
	return INVOICE_STATUS_META[status] || INVOICE_STATUS_META[InvoiceStatus_UNPAID];
};

export const PaymentType_PAYMENT = "PAYMENT";
export const PaymentType_REFUND = "REFUND";

export const PAYMENT_TYPE_META = {
	[PaymentType_PAYMENT]: {
		label: "دفعة مقبوضة",
		shortLabel: "قبض",
		badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
		amountClass: "text-emerald-700",
	},
	[PaymentType_REFUND]: {
		label: "استرداد نقدي",
		shortLabel: "استرداد",
		badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
		amountClass: "text-rose-700",
	},
};

export const getPaymentTypeMeta = (type) => {
	return PAYMENT_TYPE_META[type] || PAYMENT_TYPE_META[PaymentType_PAYMENT];
};

export const PaymentMethod_CASH = "CASH";
export const PaymentMethod_CARD = "CARD";
export const PaymentMethod_TRANSFER = "TRANSFER";
export const PaymentMethod_OTHER = "OTHER";

export const ALL_PAYMENT_METHODS = [
	PaymentMethod_CASH,
	PaymentMethod_CARD,
	PaymentMethod_TRANSFER,
	PaymentMethod_OTHER,
];

export const PAYMENT_METHOD_META = {
	[PaymentMethod_CASH]: {
		label: "نقدي",
		enLabel: "CASH",
		badgeClass: "border-teal-200 bg-teal-50 text-teal-800",
	},
	[PaymentMethod_CARD]: {
		label: "بطاقة مصرفية",
		enLabel: "CARD",
		badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
	},
	[PaymentMethod_TRANSFER]: {
		label: "تحويل بنكي",
		enLabel: "TRANSFER",
		badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
	},
	[PaymentMethod_OTHER]: {
		label: "أخرى",
		enLabel: "OTHER",
		badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
	},
};

export const getPaymentMethodMeta = (method) => {
	return PAYMENT_METHOD_META[method] || PAYMENT_METHOD_META[PaymentMethod_OTHER];
};

export const SessionStatus_OPEN = "OPEN";
export const SessionStatus_COMPLETED = "COMPLETED";
export const SessionStatus_CANCELLED = "CANCELLED";

export const SESSION_STATUS_META = {
	[SessionStatus_COMPLETED]: {
		label: "مكتملة",
		badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
		dotClass: "bg-emerald-500",
	},
	[SessionStatus_OPEN]: {
		label: "مفتوحة (قيد المتابعة)",
		badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
		dotClass: "bg-sky-500",
	},
	[SessionStatus_CANCELLED]: {
		label: "ملغاة",
		badgeClass: "border-slate-300 bg-slate-100 text-slate-600 line-through",
		dotClass: "bg-slate-400",
	},
};

export const getSessionStatusMeta = (status) => {
	return SESSION_STATUS_META[status] || SESSION_STATUS_META[SessionStatus_COMPLETED];
};

// ============================================================================
// Integer-Cent Money Math & Formatting (Mirrors server/billing/money.js)
// ============================================================================

export const toCents = (val) => {
	if (val === null || val === undefined || val === "") return 0;
	const num = Number(val);
	if (!Number.isFinite(num)) return 0;
	return Math.round(num * 100);
};

export const centsToNumber = (cents) => {
	return Number((Math.round(cents) / 100).toFixed(2));
};

export const isBaseUsd = (currencyOrCode) => {
	if (!currencyOrCode) return true;
	if (typeof currencyOrCode === "string") {
		return currencyOrCode.trim().toUpperCase() === "USD";
	}
	return Boolean(currencyOrCode.is_base) || String(currencyOrCode.code || "").toUpperCase() === "USD";
};

export const formatUsd = (val, { showSign = false } = {}) => {
	const num = Number(val);
	if (!Number.isFinite(num)) return "$0.00";
	const absFormatted = Math.abs(num).toLocaleString("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
	if (num < 0) return `-$${absFormatted}`;
	if (showSign && num > 0) return `+$${absFormatted}`;
	return `$${absFormatted}`;
};

export const formatOriginalAmount = (amount, currencyCode = "USD", symbol = "") => {
	const num = Number(amount);
	const code = String(currencyCode || "USD").toUpperCase();
	if (!Number.isFinite(num)) return `0.00 ${symbol || code}`;
	if (code === "USD") return formatUsd(num);

	const hasFraction = Math.round(Math.abs(num) * 100) % 100 !== 0;
	const formatted = num.toLocaleString("en-US", {
		minimumFractionDigits: hasFraction ? 2 : 0,
		maximumFractionDigits: 2,
	});
	return `${formatted} ${symbol || code}`;
};

export const formatSnapshotRate = (rate) => {
	const num = Number(rate);
	if (!Number.isFinite(num) || num <= 0) return "1";
	return num.toLocaleString("en-US", {
		minimumFractionDigits: 0,
		maximumFractionDigits: 6,
	});
};

/**
 * Exact client preview matching server resolveCurrencySnapshot:
 * amount_usd = isBase ? amount_original : round2(amount_original / rate)
 */
export const computePaymentConversionPreview = (rawAmountOriginal, currency) => {
	const num = Number(rawAmountOriginal);
	if (rawAmountOriginal === "" || rawAmountOriginal === null || !Number.isFinite(num) || num <= 0) {
		return {
			valid: false,
			amountOriginalCents: 0,
			amountOriginal: 0,
			amountUsdCents: 0,
			amountUsd: 0,
			rate: Number(currency?.exchange_rate_to_usd || 1),
			isBase: isBaseUsd(currency),
			tooSmallUsd: false,
		};
	}

	const isBase = isBaseUsd(currency);
	const rate = isBase ? 1 : Number(currency?.exchange_rate_to_usd || 0);
	const amountOriginalCents = Math.round(num * 100);
	const amountOriginalExact = amountOriginalCents / 100;

	if (!Number.isFinite(rate) || rate <= 0) {
		return {
			valid: false,
			amountOriginalCents,
			amountOriginal: amountOriginalExact,
			amountUsdCents: 0,
			amountUsd: 0,
			rate: 0,
			isBase,
			tooSmallUsd: false,
		};
	}

	const amountUsdCents = isBase
		? amountOriginalCents
		: Math.round((amountOriginalExact / rate) * 100);

	return {
		valid: amountUsdCents > 0,
		amountOriginalCents,
		amountOriginal: amountOriginalExact,
		amountUsdCents,
		amountUsd: centsToNumber(amountUsdCents),
		rate,
		isBase,
		tooSmallUsd: amountOriginalCents > 0 && amountUsdCents <= 0,
	};
};

/**
 * Computes full remaining amount in the selected currency:
 * round2(remaining_usd * exchange_rate_to_usd)
 */
export const computeFullRemainingInCurrency = (remainingUsd, currency) => {
	const remCents = toCents(remainingUsd);
	if (remCents <= 0) return "";
	if (isBaseUsd(currency)) {
		return (remCents / 100).toFixed(2);
	}
	const rate = Number(currency?.exchange_rate_to_usd || 0);
	if (!Number.isFinite(rate) || rate <= 0) return "";
	const rawOrigCents = Math.round((remCents / 100) * rate * 100);
	const exact = rawOrigCents / 100;
	return Number.isInteger(exact) ? String(exact) : exact.toFixed(2);
};

/**
 * Validates FDI tooth number on client (optional field).
 */
export const isValidFdiToothNumber = (val) => {
	if (val === null || val === undefined || String(val).trim() === "") return true;
	const num = Number(val);
	if (!Number.isInteger(num)) return false;
	return FDI_PERMANENT_SET.has(num) || FDI_PRIMARY_SET.has(num);
};

/**
 * Live line item & summary calculator in integer cents.
 */
export const computeItemsSummaryClient = (items = [], overallDiscountUsd = 0) => {
	let subtotalCents = 0;
	const lineResults = items.map((item) => {
		const qty = Math.max(1, Number.parseInt(String(item.quantity ?? "1"), 10) || 1);
		const unitCents = Math.max(0, toCents(item.unit_price_usd));
		const discCents = Math.max(0, toCents(item.discount_usd));
		const grossCents = qty * unitCents;
		const lineError = discCents > grossCents ? "خصم البند يتجاوز إجمالي السطر" : null;
		const netLineCents = Math.max(0, grossCents - discCents);
		subtotalCents += netLineCents;
		return {
			qty,
			unitCents,
			discCents,
			grossCents,
			netLineCents,
			netLineUsd: centsToNumber(netLineCents),
			lineError,
		};
	});

	const overallDiscCents = Math.max(0, toCents(overallDiscountUsd));
	const discountExceedsSubtotal = overallDiscCents > subtotalCents;
	const totalCents = Math.max(0, subtotalCents - overallDiscCents);

	return {
		lines: lineResults,
		subtotalCents,
		subtotalUsd: centsToNumber(subtotalCents),
		discountCents: overallDiscCents,
		discountUsd: centsToNumber(overallDiscCents),
		totalCents,
		totalUsd: centsToNumber(totalCents),
		discountExceedsSubtotal,
		hasLineError: lineResults.some((l) => Boolean(l.lineError)),
	};
};

// ============================================================================
// Date Range Presets (Cashbox & Reports)
// ============================================================================

export const getMonthBoundsLocal = (todayStr = getTodayLocal()) => {
	const [y, m] = todayStr.split("-").map(Number);
	const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
	const mm = String(m).padStart(2, "0");
	return {
		start: `${y}-${mm}-01`,
		end: `${y}-${mm}-${String(lastDay).padStart(2, "0")}`,
	};
};

export const resolvePeriodPresetDates = (presetKey) => {
	const today = getTodayLocal();
	switch (presetKey) {
		case "today":
			return { date_from: today, date_to: today };
		case "yesterday": {
			const yest = addDays(today, -1);
			return { date_from: yest, date_to: yest };
		}
		case "week": {
			const wb = getWeekBounds(today);
			return { date_from: wb.start, date_to: wb.end };
		}
		case "month": {
			const mb = getMonthBoundsLocal(today);
			return { date_from: mb.start, date_to: mb.end };
		}
		default:
			return { date_from: today, date_to: today };
	}
};

// ============================================================================
// Centralized React Query Cache Invalidation
// ============================================================================

export const invalidateBillingAndClinicalQueries = async (queryClient) => {
	await Promise.all([
		queryClient.invalidateQueries({ queryKey: ["cashbox"] }),
		queryClient.invalidateQueries({ queryKey: ["invoices"] }),
		queryClient.invalidateQueries({ queryKey: ["invoice"] }),
		queryClient.invalidateQueries({ queryKey: ["payments"] }),
		queryClient.invalidateQueries({ queryKey: ["patient-ledger"] }),
		queryClient.invalidateQueries({ queryKey: ["sessions"] }),
		queryClient.invalidateQueries({ queryKey: ["session"] }),
		queryClient.invalidateQueries({ queryKey: ["odontogram"] }),
		queryClient.invalidateQueries({ queryKey: ["appointments"] }),
		queryClient.invalidateQueries({ queryKey: ["appointments-summary"] }),
	]);
};
