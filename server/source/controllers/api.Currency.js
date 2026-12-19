import { z } from "zod";
import {
	Currency_Code,
	Currency_ExchangeRateToUsd,
	Currency_IsActive,
	Currency_IsBase,
	Currency_NameAr,
	Currency_Symbol,
} from "../../../constants/FieldsName.js";
import { mdlCurrency } from "../../../constants/modelNames.js";
import { Api_Currency } from "../../../constants/SubApi.js";
import {
	St_BAD_REQUEST,
	St_CONFLICT,
	St_CREATED,
	St_INTERNAL_SERVER_ERROR,
	St_NOT_FOUND,
	St_OK,
} from "../../../constants/HttpStatus.js";
import { formatZodErrors, sendError, sendSuccess } from "./authentication/helper.js";

export const subapi = Api_Currency;

const BASE_CURRENCY_CODE = "USD";

const createCurrencySchema = z.object({
	code: z
		.string({ error: "رمز العملة مطلوب" })
		.trim()
		.toUpperCase()
		.regex(/^[A-Z]{2,10}$/, "رمز العملة يجب أن يتكون من 2 إلى 10 أحرف إنجليزية كبيرة"),
	name_ar: z
		.string({ error: "اسم العملة بالعربية مطلوب" })
		.trim()
		.min(2, "اسم العملة يجب أن يكون حرفين على الأقل")
		.max(80, "اسم العملة طويل جداً"),
	symbol: z
		.string({ error: "رمز العرض مطلوب" })
		.trim()
		.min(1, "رمز العرض مطلوب")
		.max(15, "رمز العرض طويل جداً"),
	exchange_rate_to_usd: z.coerce
		.number({ error: "سعر الصرف يجب أن يكون رقماً" })
		.finite("سعر الصرف غير صالح")
		.gt(0, "سعر الصرف يجب أن يكون أكبر تماماً من 0"),
	is_active: z.boolean().optional().default(true),
});

const updateCurrencySchema = z
	.object({
		name_ar: z.string().trim().min(2, "اسم العملة يجب أن يكون حرفين على الأقل").max(80).optional(),
		symbol: z.string().trim().min(1, "رمز العرض مطلوب").max(15).optional(),
		exchange_rate_to_usd: z.coerce
			.number({ error: "سعر الصرف يجب أن يكون رقماً" })
			.finite("سعر الصرف غير صالح")
			.gt(0, "سعر الصرف يجب أن يكون أكبر تماماً من 0")
			.optional(),
		is_active: z.boolean().optional(),
	})
	.refine(
		(data) =>
			data.name_ar !== undefined ||
			data.symbol !== undefined ||
			data.exchange_rate_to_usd !== undefined ||
			data.is_active !== undefined,
		{ message: "يجب إرسال حقل واحد على الأقل للتعديل" },
	);

const statusSchema = z.object({
	is_active: z.boolean({ error: "حالة التفعيل مطلوبة" }),
});

const isBaseCurrency = (currency) =>
	currency[Currency_IsBase] === true || currency[Currency_Code] === BASE_CURRENCY_CODE;

export const get = async (req, res) => {
	try {
		const { [mdlCurrency]: Currency } = req.app.locals.db;
		const where = {};

		if (req.query.is_active === "true") {
			where[Currency_IsActive] = true;
		} else if (req.query.is_active === "false") {
			where[Currency_IsActive] = false;
		}

		const currencies = await Currency.findAll({
			where,
			order: [
				[Currency_IsBase, "DESC"],
				[Currency_Code, "ASC"],
			],
		});

		return sendSuccess(res, St_OK, currencies);
	} catch (err) {
		console.error("Get currencies error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب العملات");
	}
};

export const post = async (req, res) => {
	try {
		const parsed = createCurrencySchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlCurrency]: Currency } = req.app.locals.db;
		const { code, name_ar, symbol, exchange_rate_to_usd, is_active } = parsed.data;

		const existing = await Currency.findByPk(code);
		if (existing) {
			return sendError(res, St_CONFLICT, "رمز العملة موجود مسبقاً");
		}

		const created = await Currency.create({
			[Currency_Code]: code,
			[Currency_NameAr]: name_ar,
			[Currency_Symbol]: symbol,
			[Currency_ExchangeRateToUsd]: exchange_rate_to_usd.toFixed(6),
			[Currency_IsBase]: false,
			[Currency_IsActive]: is_active,
		});

		return sendSuccess(res, St_CREATED, created);
	} catch (err) {
		console.error("Create currency error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إضافة العملة");
	}
};

const updateByCode = async (req, res) => {
	try {
		const code = String(req.params.code || "")
			.trim()
			.toUpperCase();
		if (!code) {
			return sendError(res, St_BAD_REQUEST, "رمز العملة غير صالح");
		}

		const parsed = updateCurrencySchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlCurrency]: Currency } = req.app.locals.db;
		const currency = await Currency.findByPk(code);
		if (!currency) {
			return sendError(res, St_NOT_FOUND, "العملة غير موجودة");
		}

		const { name_ar, symbol, exchange_rate_to_usd, is_active } = parsed.data;

		if (isBaseCurrency(currency)) {
			if (exchange_rate_to_usd !== undefined && Number(exchange_rate_to_usd) !== 1) {
				return sendError(res, St_BAD_REQUEST, "لا يمكن تعديل سعر صرف عملة الأساس (USD) عن 1");
			}
			if (is_active === false) {
				return sendError(res, St_BAD_REQUEST, "لا يمكن تعطيل عملة الأساس (USD)");
			}
		}

		const updates = {};
		if (name_ar !== undefined) updates[Currency_NameAr] = name_ar;
		if (symbol !== undefined) updates[Currency_Symbol] = symbol;
		if (exchange_rate_to_usd !== undefined) {
			updates[Currency_ExchangeRateToUsd] = exchange_rate_to_usd.toFixed(6);
		}
		if (is_active !== undefined) updates[Currency_IsActive] = is_active;

		await currency.update(updates);
		return sendSuccess(res, St_OK, currency);
	} catch (err) {
		console.error("Update currency error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تعديل العملة");
	}
};

const updateStatus = async (req, res) => {
	try {
		const code = String(req.params.code || "")
			.trim()
			.toUpperCase();
		if (!code) {
			return sendError(res, St_BAD_REQUEST, "رمز العملة غير صالح");
		}

		const parsed = statusSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlCurrency]: Currency } = req.app.locals.db;
		const currency = await Currency.findByPk(code);
		if (!currency) {
			return sendError(res, St_NOT_FOUND, "العملة غير موجودة");
		}

		const { is_active } = parsed.data;
		if (isBaseCurrency(currency) && is_active === false) {
			return sendError(res, St_BAD_REQUEST, "لا يمكن تعطيل عملة الأساس (USD)");
		}

		await currency.update({ [Currency_IsActive]: is_active });
		return sendSuccess(res, St_OK, currency);
	} catch (err) {
		console.error("Update currency status error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تحديث حالة العملة");
	}
};

export const register = (app, permissionCheck) => {
	app.put(`/${subapi}/:code`, permissionCheck(updateByCode, subapi, "put"));
	app.patch(`/${subapi}/:code/status`, permissionCheck(updateStatus, subapi, "patch"));
};
