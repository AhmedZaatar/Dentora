import {
	Currency_Code,
	Currency_ExchangeRateToUsd,
	Currency_IsActive,
	Currency_IsBase,
	Currency_NameAr,
	Currency_Symbol,
} from "../../../../constants/FieldsName.js";
import { St_BAD_REQUEST } from "../../../../constants/HttpStatus.js";
import { mdlCurrency } from "../../../../constants/modelNames.js";

export const BASE_CURRENCY_CODE = "USD";

/**
 * Convert a monetary USD/original value (number or numeric string) into exact integer cents.
 */
export const toCents = (value) => {
	const num = Number(value);
	if (!Number.isFinite(num)) return NaN;
	return Math.round(num * 100);
};

/**
 * Format integer cents as a fixed 2-decimal string suitable for PostgreSQL DECIMAL(18, 2).
 */
export const centsToFixed = (cents) => {
	return (Math.round(cents) / 100).toFixed(2);
};

/**
 * Convert integer cents into a clean JS number rounded to 2 decimal places.
 */
export const centsToNumber = (cents) => {
	return Number((Math.round(cents) / 100).toFixed(2));
};

/**
 * Serialize a DB DECIMAL(18, 2) value to a clean JS number (or null if empty).
 */
export const toMoneyNumber = (val) => {
	if (val === null || val === undefined || val === "") return null;
	const cents = toCents(val);
	if (!Number.isFinite(cents)) return null;
	return centsToNumber(cents);
};

/**
 * Serialize a DB DECIMAL(18, 6) exchange rate value to a clean JS number (or null if empty).
 */
export const toRateNumber = (val) => {
	if (val === null || val === undefined || val === "") return null;
	const num = Number(val);
	if (!Number.isFinite(num)) return null;
	return Number(num.toFixed(6));
};

/**
 * Compute exact integer-cent line total for a session/invoice item.
 */
export const computeLineItemTotals = (
	{ quantity = 1, unit_price_usd, discount_usd = 0 },
	fieldPath = "items",
) => {
	const qty = Number(quantity);
	if (!Number.isInteger(qty) || qty < 1) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "الكمية يجب أن تكون عدداً صحيحاً موجباً (1 على الأقل)",
			errors: [{ field: `${fieldPath}.quantity`, message: "الكمية غير صالحة" }],
		};
	}

	const unitPriceCents = toCents(unit_price_usd);
	if (!Number.isFinite(unitPriceCents) || unitPriceCents < 0) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "سعر الوحدة بالدولار غير صالح",
			errors: [{ field: `${fieldPath}.unit_price_usd`, message: "سعر الوحدة غير صالح" }],
		};
	}

	const discountCents = toCents(discount_usd ?? 0);
	if (!Number.isFinite(discountCents) || discountCents < 0) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "خصم البند بالدولار غير صالح",
			errors: [{ field: `${fieldPath}.discount_usd`, message: "خصم البند غير صالح" }],
		};
	}

	const grossCents = qty * unitPriceCents;
	if (discountCents > grossCents) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "خصم البند لا يمكن أن يتجاوز إجمالي سعر البند",
			errors: [
				{
					field: `${fieldPath}.discount_usd`,
					message: "خصم البند يتجاوز إجمالي البند (الكمية × سعر الوحدة)",
				},
			],
		};
	}

	const lineTotalCents = grossCents - discountCents;

	return {
		ok: true,
		quantity: qty,
		unitPriceCents,
		discountCents,
		lineTotalCents,
		unit_price_usd: centsToFixed(unitPriceCents),
		discount_usd: centsToFixed(discountCents),
		line_total_usd: centsToFixed(lineTotalCents),
	};
};

/**
 * Compute exact integer-cent invoice subtotal, discount, and net total.
 */
export const computeInvoiceSummary = (
	computedItems,
	invoiceDiscountUsd = 0,
	discountField = "discount_usd",
) => {
	const subtotalCents = computedItems.reduce((sum, item) => sum + item.lineTotalCents, 0);
	const discountCents = toCents(invoiceDiscountUsd ?? 0);

	if (!Number.isFinite(discountCents) || discountCents < 0) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "قيمة الخصم غير صالحة",
			errors: [{ field: discountField, message: "قيمة الخصم يجب أن تكون صفراً أو أكبر" }],
		};
	}

	if (discountCents > subtotalCents) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "قيمة الخصم على الفاتورة لا يمكن أن تتجاوز المجموع الفرعي",
			errors: [
				{
					field: discountField,
					message: "خصم الفاتورة يتجاوز المجموع الفرعي للبنود",
				},
			],
		};
	}

	const totalCents = subtotalCents - discountCents;

	return {
		ok: true,
		subtotalCents,
		discountCents,
		totalCents,
		subtotal_usd: centsToFixed(subtotalCents),
		discount_usd: centsToFixed(discountCents),
		total_usd: centsToFixed(totalCents),
	};
};

/**
 * Validate active currency in DB, capture immutable exchange_rate_snapshot (ignoring any client rate),
 * and convert amount_original to USD using: amount_usd = round2(amount_original / exchange_rate_snapshot).
 */
export const resolveCurrencySnapshot = async (
	db,
	rawCurrencyCode,
	rawAmountOriginal,
	{ transaction } = {},
) => {
	const code = String(rawCurrencyCode || "")
		.trim()
		.toUpperCase();

	if (!code) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "رمز العملة مطلوب",
			errors: [{ field: "currency_code", message: "رمز العملة مطلوب" }],
		};
	}

	const { [mdlCurrency]: Currency } = db;
	const currency = await Currency.findByPk(code, {
		attributes: [
			Currency_Code,
			Currency_NameAr,
			Currency_Symbol,
			Currency_ExchangeRateToUsd,
			Currency_IsBase,
			Currency_IsActive,
		],
		transaction,
	});

	if (!currency) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "العملة المحددة غير موجودة في النظام",
			errors: [{ field: "currency_code", message: "العملة غير موجودة" }],
		};
	}

	if (currency[Currency_IsActive] !== true) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "العملة المحددة غير نشطة حالياً ولا يمكن استخدامها",
			errors: [{ field: "currency_code", message: "العملة غير نشطة" }],
		};
	}

	const rate = Number(currency[Currency_ExchangeRateToUsd]);
	if (!Number.isFinite(rate) || rate <= 0) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "سعر صرف العملة غير صالح في إعدادات النظام",
			errors: [{ field: "currency_code", message: "سعر صرف العملة غير صالح" }],
		};
	}

	const amountOriginalCents = toCents(rawAmountOriginal);
	if (!Number.isFinite(amountOriginalCents) || amountOriginalCents <= 0) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "المبلغ يجب أن يكون أكبر تماماً من الصفر",
			errors: [{ field: "amount_original", message: "المبلغ يجب أن يكون أكبر تماماً من 0" }],
		};
	}

	const amountOriginalExact = amountOriginalCents / 100;
	const isBase = currency[Currency_IsBase] === true || code === BASE_CURRENCY_CODE;
	const amountUsdCents = isBase
		? amountOriginalCents
		: Math.round((amountOriginalExact / rate) * 100);

	if (!Number.isFinite(amountUsdCents) || amountUsdCents <= 0) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "المبلغ المدخل ضئيل جداً ويعادل أقل من 0.01 دولار وفق سعر الصرف الحالي",
			errors: [
				{
					field: "amount_original",
					message: "المكافئ بالدولار يجب أن يكون 0.01 USD على الأقل",
				},
			],
		};
	}

	return {
		ok: true,
		currency,
		currency_code: code,
		is_base: isBase,
		amountOriginalCents,
		amount_original: centsToFixed(amountOriginalCents),
		exchange_rate_snapshot: rate.toFixed(6),
		amountUsdCents,
		amount_usd: centsToFixed(amountUsdCents),
	};
};
