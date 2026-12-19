import { Op } from "sequelize";
import { z } from "zod";
import {
	Procedure_Category,
	Procedure_DefaultPrice,
	Procedure_IsActive,
	Procedure_Name,
} from "../../../constants/FieldsName.js";
import { mdlProcedure } from "../../../constants/modelNames.js";
import { Api_Procedure } from "../../../constants/SubApi.js";
import {
	St_BAD_REQUEST,
	St_CREATED,
	St_INTERNAL_SERVER_ERROR,
	St_NOT_FOUND,
	St_OK,
} from "../../../constants/HttpStatus.js";
import { formatZodErrors, sendError, sendSuccess } from "./authentication/helper.js";

export const subapi = Api_Procedure;

const createProcedureSchema = z.object({
	name: z
		.string({ error: "اسم الإجراء مطلوب" })
		.trim()
		.min(2, "اسم الإجراء يجب أن يكون حرفين على الأقل")
		.max(150, "اسم الإجراء طويل جداً"),
	category: z
		.string({ error: "التصنيف مطلوب" })
		.trim()
		.min(2, "التصنيف يجب أن يكون حرفين على الأقل")
		.max(80, "اسم التصنيف طويل جداً"),
	default_price: z.coerce
		.number({ error: "السعر الافتراضي يجب أن يكون رقماً" })
		.finite("السعر الافتراضي غير صالح")
		.min(0, "السعر الافتراضي يجب أن يكون 0 أو أكثر"),
	is_active: z.boolean().optional().default(true),
});

const updateProcedureSchema = z
	.object({
		name: z.string().trim().min(2, "اسم الإجراء يجب أن يكون حرفين على الأقل").max(150).optional(),
		category: z.string().trim().min(2, "التصنيف يجب أن يكون حرفين على الأقل").max(80).optional(),
		default_price: z.coerce
			.number({ error: "السعر الافتراضي يجب أن يكون رقماً" })
			.finite("السعر الافتراضي غير صالح")
			.min(0, "السعر الافتراضي يجب أن يكون 0 أو أكثر")
			.optional(),
		is_active: z.boolean().optional(),
	})
	.refine(
		(data) =>
			data.name !== undefined ||
			data.category !== undefined ||
			data.default_price !== undefined ||
			data.is_active !== undefined,
		{ message: "يجب إرسال حقل واحد على الأقل للتعديل" },
	);

const statusSchema = z.object({
	is_active: z.boolean({ error: "حالة التفعيل مطلوبة" }),
});

const parsePositiveId = (rawId) => {
	const num = Number(rawId);
	if (!Number.isInteger(num) || num <= 0) return null;
	return num;
};

export const get = async (req, res) => {
	try {
		const { [mdlProcedure]: Procedure } = req.app.locals.db;
		const where = {};

		if (req.query.is_active === "true") {
			where[Procedure_IsActive] = true;
		} else if (req.query.is_active === "false") {
			where[Procedure_IsActive] = false;
		}

		const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
		if (category) {
			where[Procedure_Category] = category;
		}

		const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
		if (search) {
			where[Op.or] = [
				{ [Procedure_Name]: { [Op.iLike]: `%${search}%` } },
				{ [Procedure_Category]: { [Op.iLike]: `%${search}%` } },
			];
		}

		const items = await Procedure.findAll({
			where,
			order: [
				[Procedure_Category, "ASC"],
				[Procedure_Name, "ASC"],
			],
		});

		return sendSuccess(res, St_OK, items);
	} catch (err) {
		console.error("Get procedures error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب دليل الإجراءات");
	}
};

export const getOne = async (id, req, res) => {
	try {
		const numericId = parsePositiveId(id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف الإجراء غير صالح");
		}
		const { [mdlProcedure]: Procedure } = req.app.locals.db;
		const procedure = await Procedure.findByPk(numericId);
		if (!procedure) {
			return sendError(res, St_NOT_FOUND, "الإجراء غير موجود");
		}
		return sendSuccess(res, St_OK, procedure);
	} catch (err) {
		console.error("Get procedure error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب بيانات الإجراء");
	}
};

export const post = async (req, res) => {
	try {
		const parsed = createProcedureSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlProcedure]: Procedure } = req.app.locals.db;
		const { name, category, default_price, is_active } = parsed.data;

		const created = await Procedure.create({
			[Procedure_Name]: name,
			[Procedure_Category]: category,
			[Procedure_DefaultPrice]: default_price.toFixed(2),
			[Procedure_IsActive]: is_active,
		});

		return sendSuccess(res, St_CREATED, created);
	} catch (err) {
		console.error("Create procedure error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إضافة الإجراء");
	}
};

const updateById = async (req, res) => {
	try {
		const numericId = parsePositiveId(req.params.id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف الإجراء غير صالح");
		}

		const parsed = updateProcedureSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlProcedure]: Procedure } = req.app.locals.db;
		const procedure = await Procedure.findByPk(numericId);
		if (!procedure) {
			return sendError(res, St_NOT_FOUND, "الإجراء غير موجود");
		}

		const { name, category, default_price, is_active } = parsed.data;
		const updates = {};
		if (name !== undefined) updates[Procedure_Name] = name;
		if (category !== undefined) updates[Procedure_Category] = category;
		if (default_price !== undefined) updates[Procedure_DefaultPrice] = default_price.toFixed(2);
		if (is_active !== undefined) updates[Procedure_IsActive] = is_active;

		await procedure.update(updates);
		return sendSuccess(res, St_OK, procedure);
	} catch (err) {
		console.error("Update procedure error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تعديل الإجراء");
	}
};

const updateStatus = async (req, res) => {
	try {
		const numericId = parsePositiveId(req.params.id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف الإجراء غير صالح");
		}

		const parsed = statusSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlProcedure]: Procedure } = req.app.locals.db;
		const procedure = await Procedure.findByPk(numericId);
		if (!procedure) {
			return sendError(res, St_NOT_FOUND, "الإجراء غير موجود");
		}

		await procedure.update({ [Procedure_IsActive]: parsed.data.is_active });
		return sendSuccess(res, St_OK, procedure);
	} catch (err) {
		console.error("Update procedure status error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تحديث حالة الإجراء");
	}
};

export const register = (app, permissionCheck) => {
	app.put(`/${subapi}/:id`, permissionCheck(updateById, subapi, "put"));
	app.patch(`/${subapi}/:id/status`, permissionCheck(updateStatus, subapi, "patch"));
};
