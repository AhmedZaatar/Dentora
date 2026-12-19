import { Op } from "sequelize";
import { z } from "zod";
import { Clinic_ID, Clinic_IsActive, Clinic_Name } from "../../../constants/FieldsName.js";
import { mdlClinic } from "../../../constants/modelNames.js";
import { Api_Clinic } from "../../../constants/SubApi.js";
import {
	St_BAD_REQUEST,
	St_CONFLICT,
	St_CREATED,
	St_INTERNAL_SERVER_ERROR,
	St_NOT_FOUND,
	St_OK,
} from "../../../constants/HttpStatus.js";
import {
	formatZodErrors,
	getActiveClinicsCount,
	sendError,
	sendSuccess,
} from "./authentication/helper.js";

export const subapi = Api_Clinic;

const createClinicSchema = z.object({
	name: z
		.string({ error: "اسم العيادة مطلوب" })
		.trim()
		.min(2, "اسم العيادة يجب أن يكون حرفين على الأقل")
		.max(150, "اسم العيادة طويل جداً"),
	is_active: z.boolean().optional().default(true),
});

const updateClinicSchema = z
	.object({
		name: z
			.string()
			.trim()
			.min(2, "اسم العيادة يجب أن يكون حرفين على الأقل")
			.max(150, "اسم العيادة طويل جداً")
			.optional(),
		is_active: z.boolean().optional(),
	})
	.refine((data) => data.name !== undefined || data.is_active !== undefined, {
		message: "يجب إرسال حقل واحد على الأقل للتعديل",
	});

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
		const { [mdlClinic]: Clinic } = req.app.locals.db;
		const where = {};

		if (req.query.is_active === "true") {
			where[Clinic_IsActive] = true;
		} else if (req.query.is_active === "false") {
			where[Clinic_IsActive] = false;
		}

		const items = await Clinic.findAll({
			where,
			order: [[Clinic_ID, "ASC"]],
		});
		const active_clinics_count = await getActiveClinicsCount(req.app.locals.db);

		return sendSuccess(res, St_OK, {
			items,
			active_clinics_count,
		});
	} catch (err) {
		console.error("Get clinics error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب العيادات");
	}
};

export const getOne = async (id, req, res) => {
	try {
		const numericId = parsePositiveId(id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف العيادة غير صالح");
		}
		const { [mdlClinic]: Clinic } = req.app.locals.db;
		const clinic = await Clinic.findByPk(numericId);
		if (!clinic) {
			return sendError(res, St_NOT_FOUND, "العيادة غير موجودة");
		}
		return sendSuccess(res, St_OK, clinic);
	} catch (err) {
		console.error("Get clinic error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب بيانات العيادة");
	}
};

export const post = async (req, res) => {
	try {
		const parsed = createClinicSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlClinic]: Clinic } = req.app.locals.db;
		const { name, is_active } = parsed.data;

		const existing = await Clinic.findOne({
			where: { [Clinic_Name]: { [Op.iLike]: name } },
		});
		if (existing) {
			return sendError(res, St_CONFLICT, "اسم العيادة مستخدم مسبقاً");
		}

		const clinic = await Clinic.create({
			[Clinic_Name]: name,
			[Clinic_IsActive]: is_active,
		});
		const active_clinics_count = await getActiveClinicsCount(req.app.locals.db);

		return sendSuccess(res, St_CREATED, {
			clinic,
			active_clinics_count,
		});
	} catch (err) {
		console.error("Create clinic error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إضافة العيادة");
	}
};

const updateById = async (req, res) => {
	try {
		const numericId = parsePositiveId(req.params.id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف العيادة غير صالح");
		}

		const parsed = updateClinicSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlClinic]: Clinic } = req.app.locals.db;
		const clinic = await Clinic.findByPk(numericId);
		if (!clinic) {
			return sendError(res, St_NOT_FOUND, "العيادة غير موجودة");
		}

		const { name, is_active } = parsed.data;
		const updates = {};

		if (name !== undefined) {
			const duplicate = await Clinic.findOne({
				where: {
					[Clinic_Name]: { [Op.iLike]: name },
					[Clinic_ID]: { [Op.ne]: numericId },
				},
			});
			if (duplicate) {
				return sendError(res, St_CONFLICT, "اسم العيادة مستخدم مسبقاً");
			}
			updates[Clinic_Name] = name;
		}

		if (is_active !== undefined) {
			if (is_active === false && clinic[Clinic_IsActive] === true) {
				const activeCount = await getActiveClinicsCount(req.app.locals.db);
				if (activeCount <= 1) {
					return sendError(res, St_BAD_REQUEST, "لا يمكن تعطيل آخر عيادة نشطة في النظام");
				}
			}
			updates[Clinic_IsActive] = is_active;
		}

		await clinic.update(updates);
		const active_clinics_count = await getActiveClinicsCount(req.app.locals.db);

		return sendSuccess(res, St_OK, {
			clinic,
			active_clinics_count,
		});
	} catch (err) {
		console.error("Update clinic error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تعديل العيادة");
	}
};

const updateStatus = async (req, res) => {
	try {
		const numericId = parsePositiveId(req.params.id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف العيادة غير صالح");
		}

		const parsed = statusSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlClinic]: Clinic } = req.app.locals.db;
		const clinic = await Clinic.findByPk(numericId);
		if (!clinic) {
			return sendError(res, St_NOT_FOUND, "العيادة غير موجودة");
		}

		const { is_active } = parsed.data;
		if (is_active === false && clinic[Clinic_IsActive] === true) {
			const activeCount = await getActiveClinicsCount(req.app.locals.db);
			if (activeCount <= 1) {
				return sendError(res, St_BAD_REQUEST, "لا يمكن تعطيل آخر عيادة نشطة في النظام");
			}
		}

		await clinic.update({ [Clinic_IsActive]: is_active });
		const active_clinics_count = await getActiveClinicsCount(req.app.locals.db);

		return sendSuccess(res, St_OK, {
			clinic,
			active_clinics_count,
		});
	} catch (err) {
		console.error("Update clinic status error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تحديث حالة العيادة");
	}
};

export const register = (app, permissionCheck) => {
	app.put(`/${subapi}/:id`, permissionCheck(updateById, subapi, "put"));
	app.patch(`/${subapi}/:id/status`, permissionCheck(updateStatus, subapi, "patch"));
};
