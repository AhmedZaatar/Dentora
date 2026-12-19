import { z } from "zod";

export const createCurrencySchema = z.object({
	code: z
		.string()
		.trim()
		.toUpperCase()
		.regex(/^[A-Z]{2,10}$/, "رمز العملة يجب أن يتكون من 2 إلى 10 أحرف إنجليزية كبيرة"),
	name_ar: z
		.string()
		.trim()
		.min(2, "اسم العملة يجب أن يكون حرفين على الأقل")
		.max(80, "اسم العملة طويل جداً"),
	symbol: z
		.string()
		.trim()
		.min(1, "رمز العرض مطلوب")
		.max(15, "رمز العرض طويل جداً"),
	exchange_rate_to_usd: z.coerce
		.number({ invalid_type_error: "سعر الصرف يجب أن يكون رقماً" })
		.finite("سعر الصرف غير صالح")
		.gt(0, "سعر الصرف يجب أن يكون أكبر تماماً من 0"),
});

export const editCurrencySchema = z.object({
	name_ar: z
		.string()
		.trim()
		.min(2, "اسم العملة يجب أن يكون حرفين على الأقل")
		.max(80, "اسم العملة طويل جداً"),
	symbol: z
		.string()
		.trim()
		.min(1, "رمز العرض مطلوب")
		.max(15, "رمز العرض طويل جداً"),
	exchange_rate_to_usd: z.coerce
		.number({ invalid_type_error: "سعر الصرف يجب أن يكون رقماً" })
		.finite("سعر الصرف غير صالح")
		.gt(0, "سعر الصرف يجب أن يكون أكبر تماماً من 0"),
});

export const quickRateSchema = z.object({
	exchange_rate_to_usd: z.coerce
		.number({ invalid_type_error: "سعر الصرف يجب أن يكون رقماً" })
		.finite("سعر الصرف غير صالح")
		.gt(0, "سعر الصرف يجب أن يكون أكبر تماماً من 0"),
});

export const isBaseCurrency = (currency) =>
	Boolean(currency?.is_base) || currency?.code === "USD";

export const formatExchangeRate = (value) => {
	const num = Number(value);
	if (!Number.isFinite(num)) return "—";
	return new Intl.NumberFormat("en-US", {
		minimumFractionDigits: 0,
		maximumFractionDigits: 6,
	}).format(num);
};
