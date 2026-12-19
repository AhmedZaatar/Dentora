import { Op } from "sequelize";
import { z } from "zod";
import {
	Clinic_ID,
	Clinic_IsActive,
	Clinic_Name,
	User_DefaultClinicID,
	User_FullName,
	User_ID,
	User_IsActive,
	User_PasswordHash,
	User_Phone,
	User_Role,
	User_Username,
} from "../../../constants/FieldsName.js";
import { mdlClinic, mdlUser } from "../../../constants/modelNames.js";
import { Api_User } from "../../../constants/SubApi.js";
import { allRoles_User, Role_ADMIN, Role_DOCTOR, Role_RECEPTIONIST } from "../../../constants/user.js";
import {
	St_BAD_REQUEST,
	St_CONFLICT,
	St_CREATED,
	St_FORBIDDEN,
	St_INTERNAL_SERVER_ERROR,
	St_NOT_FOUND,
	St_OK,
} from "../../../constants/HttpStatus.js";
import { hashPassword, verifyPassword } from "./authentication/hashPassword.js";
import {
	formatZodErrors,
	PUBLIC_DOCTOR_ATTRIBUTES,
	SAFE_USER_ATTRIBUTES,
	sanitizeUser,
	sendError,
	sendSuccess,
} from "./authentication/helper.js";

export const subapi = Api_User;

const usernameSchema = z
	.string({ error: "اسم المستخدم مطلوب" })
	.trim()
	.toLowerCase()
	.min(3, "اسم المستخدم يجب أن يكون 3 أحرف على الأقل")
	.max(60, "اسم المستخدم طويل جداً")
	.regex(/^[a-z0-9._-]+$/, "اسم المستخدم يجب أن يحتوي على أحرف إنجليزية وأرقام أو (. _ -) فقط دون مسافات");

const createUserSchema = z.object({
	full_name: z.string({ error: "الاسم الكامل مطلوب" }).trim().min(2, "الاسم الكامل مطلوب").max(120),
	username: usernameSchema,
	password: z.string({ error: "كلمة المرور مطلوبة" }).min(6, "كلمة المرور يجب أن تكون 6 أحرف على الأقل"),
	phone: z.string().trim().max(30).nullable().optional(),
	role: z.enum(allRoles_User).optional().default(Role_RECEPTIONIST),
	default_clinic_id: z.number().int().positive().nullable().optional(),
	is_active: z.boolean().optional().default(true),
});

const updateUserSchema = z.object({
	id: z.number().int().positive().optional(),
	full_name: z.string().trim().min(2, "الاسم الكامل مطلوب").max(120).optional(),
	username: usernameSchema.optional(),
	password: z.string().min(6, "كلمة المرور يجب أن تكون 6 أحرف على الأقل").optional(),
	phone: z.string().trim().max(30).nullable().optional(),
	role: z.enum(allRoles_User).optional(),
	default_clinic_id: z.number().int().positive().nullable().optional(),
	is_active: z.boolean().optional(),
});

const statusSchema = z.object({
	is_active: z.boolean({ error: "حالة التفعيل مطلوبة" }),
});

const resetPasswordSchema = z.object({
	new_password: z
		.string({ error: "كلمة المرور الجديدة مطلوبة" })
		.min(6, "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل"),
});

const changePasswordSchema = z.object({
	currentPassword: z.string({ error: "كلمة المرور الحالية مطلوبة" }).min(1, "كلمة المرور الحالية مطلوبة"),
	newPassword: z
		.string({ error: "كلمة المرور الجديدة مطلوبة" })
		.min(6, "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل"),
});

const parsePositiveId = (rawId) => {
	const num = Number(rawId);
	if (!Number.isInteger(num) || num <= 0) return null;
	return num;
};

const defaultClinicInclude = (Clinic) => [
	{
		model: Clinic,
		as: "defaultClinic",
		attributes: [Clinic_ID, Clinic_Name, Clinic_IsActive],
	},
];

export const get = async (req, res) => {
	const { [mdlUser]: User, [mdlClinic]: Clinic } = req.app.locals.db;
	try {
		const isAdmin = req.context?.isAdmin;

		if (!isAdmin) {
			if (req.query.role !== Role_DOCTOR || req.query.is_active !== "true") {
				return sendError(res, St_FORBIDDEN, "غير مسموح بعرض هذه القائمة، يمكنك عرض الأطباء النشطين فقط");
			}

			const doctors = await User.findAll({
				where: {
					[User_Role]: Role_DOCTOR,
					[User_IsActive]: true,
				},
				attributes: PUBLIC_DOCTOR_ATTRIBUTES,
				include: defaultClinicInclude(Clinic),
				order: [[User_FullName, "ASC"]],
			});
			return sendSuccess(res, St_OK, doctors);
		}

		const where = {};

		if (req.query.role && allRoles_User.includes(req.query.role)) {
			where[User_Role] = req.query.role;
		}
		if (req.query.is_active === "true") {
			where[User_IsActive] = true;
		} else if (req.query.is_active === "false") {
			where[User_IsActive] = false;
		}
		if (req.query.default_clinic_id) {
			const clinicId = parsePositiveId(req.query.default_clinic_id);
			if (clinicId) {
				where[User_DefaultClinicID] = clinicId;
			}
		}
		const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
		if (search) {
			where[Op.or] = [
				{ [User_FullName]: { [Op.iLike]: `%${search}%` } },
				{ [User_Username]: { [Op.iLike]: `%${search}%` } },
				{ [User_Phone]: { [Op.iLike]: `%${search}%` } },
			];
		}

		const users = await User.findAll({
			where,
			attributes: SAFE_USER_ATTRIBUTES,
			include: defaultClinicInclude(Clinic),
			order: [["created_at", "DESC"]],
		});
		return sendSuccess(res, St_OK, users);
	} catch (err) {
		console.error("Get users error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب المستخدمين");
	}
};

export const getOne = async (id, req, res) => {
	try {
		const numericId = parsePositiveId(id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف المستخدم غير صالح");
		}
		const requester = req.context?.user;
		if (!req.context?.isAdmin && numericId !== Number(requester?.[User_ID])) {
			return sendError(res, St_FORBIDDEN, "غير مسموح بعرض بيانات هذا المستخدم");
		}
		const { [mdlUser]: User, [mdlClinic]: Clinic } = req.app.locals.db;
		const user = await User.findByPk(numericId, {
			attributes: SAFE_USER_ATTRIBUTES,
			include: defaultClinicInclude(Clinic),
		});
		if (!user) return sendError(res, St_NOT_FOUND, "المستخدم غير موجود");
		return sendSuccess(res, St_OK, user);
	} catch (err) {
		console.error("Get user error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب بيانات المستخدم");
	}
};

export const getAll = async (req, res) => {
	try {
		const { [mdlUser]: User, [mdlClinic]: Clinic } = req.app.locals.db;
		const allUsers = await User.findAll({
			attributes: SAFE_USER_ATTRIBUTES,
			include: defaultClinicInclude(Clinic),
			order: [["created_at", "DESC"]],
		});
		return sendSuccess(res, St_OK, allUsers);
	} catch (err) {
		console.error("Get all users error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب المستخدمين");
	}
};

export const post = async (req, res) => {
	try {
		const parsed = createUserSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlUser]: User, [mdlClinic]: Clinic } = req.app.locals.db;
		const { full_name, username, password, phone = null, role, default_clinic_id = null, is_active } = parsed.data;

		if (await User.findOne({ where: { [User_Username]: username } })) {
			return sendError(res, St_CONFLICT, "اسم المستخدم مستخدم مسبقاً");
		}

		if (default_clinic_id !== null) {
			const clinic = await Clinic.findByPk(default_clinic_id);
			if (!clinic) return sendError(res, St_BAD_REQUEST, "العيادة المحددة غير موجودة");
		}

		const created = await User.create({
			[User_FullName]: full_name,
			[User_Username]: username,
			[User_PasswordHash]: await hashPassword(password),
			[User_Phone]: phone || null,
			[User_Role]: role,
			[User_DefaultClinicID]: default_clinic_id,
			[User_IsActive]: is_active,
		});

		const reloaded = await User.findByPk(created[User_ID], {
			attributes: SAFE_USER_ATTRIBUTES,
			include: defaultClinicInclude(Clinic),
		});

		return sendSuccess(res, St_CREATED, sanitizeUser(reloaded));
	} catch (err) {
		console.error("Create user error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إنشاء المستخدم");
	}
};

export const put = async (req, res) => {
	try {
		const parsed = updateUserSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlUser]: User, [mdlClinic]: Clinic } = req.app.locals.db;
		const requesterId = Number(req.context?.user?.[User_ID]);
		const targetId = parsePositiveId(req.params?.id ?? parsed.data.id ?? requesterId);

		if (!targetId) {
			return sendError(res, St_BAD_REQUEST, "معرّف المستخدم غير صالح");
		}

		const user = await User.findByPk(targetId);
		if (!user) return sendError(res, St_NOT_FOUND, "المستخدم غير موجود");

		const { full_name, username, password, phone, role, default_clinic_id, is_active } = parsed.data;
		const isSelf = targetId === requesterId;

		if (isSelf && is_active === false) {
			return sendError(res, St_BAD_REQUEST, "لا يمكنك تعطيل حسابك الشخصي");
		}
		if (isSelf && role !== undefined && role !== Role_ADMIN) {
			return sendError(res, St_BAD_REQUEST, "لا يمكنك تغيير دور حسابك الشخصي عن مدير النظام");
		}

		const updates = {};

		if (full_name !== undefined) updates[User_FullName] = full_name;
		if (phone !== undefined) updates[User_Phone] = phone || null;
		if (username !== undefined) {
			const dup = await User.findOne({
				where: { [User_Username]: username, [User_ID]: { [Op.ne]: targetId } },
			});
			if (dup) return sendError(res, St_CONFLICT, "اسم المستخدم مستخدم مسبقاً");
			updates[User_Username] = username;
		}
		if (role !== undefined) updates[User_Role] = role;
		if (is_active !== undefined) updates[User_IsActive] = is_active;
		if (default_clinic_id !== undefined) {
			if (default_clinic_id !== null) {
				const clinic = await Clinic.findByPk(default_clinic_id);
				if (!clinic) return sendError(res, St_BAD_REQUEST, "العيادة المحددة غير موجودة");
			}
			updates[User_DefaultClinicID] = default_clinic_id;
		}
		if (password !== undefined) {
			updates[User_PasswordHash] = await hashPassword(password);
		}

		await user.update(updates);

		const reloaded = await User.findByPk(targetId, {
			attributes: SAFE_USER_ATTRIBUTES,
			include: defaultClinicInclude(Clinic),
		});

		return sendSuccess(res, St_OK, sanitizeUser(reloaded));
	} catch (err) {
		console.error("Update user error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تعديل بيانات المستخدم");
	}
};

const updateStatus = async (req, res) => {
	try {
		const targetId = parsePositiveId(req.params.id);
		if (!targetId) {
			return sendError(res, St_BAD_REQUEST, "معرّف المستخدم غير صالح");
		}

		const parsed = statusSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const requesterId = Number(req.context?.user?.[User_ID]);
		const { is_active } = parsed.data;

		if (targetId === requesterId && is_active === false) {
			return sendError(res, St_BAD_REQUEST, "لا يمكنك تعطيل حسابك الشخصي");
		}

		const { [mdlUser]: User, [mdlClinic]: Clinic } = req.app.locals.db;
		const user = await User.findByPk(targetId);
		if (!user) return sendError(res, St_NOT_FOUND, "المستخدم غير موجود");

		await user.update({ [User_IsActive]: is_active });

		const reloaded = await User.findByPk(targetId, {
			attributes: SAFE_USER_ATTRIBUTES,
			include: defaultClinicInclude(Clinic),
		});

		return sendSuccess(res, St_OK, sanitizeUser(reloaded));
	} catch (err) {
		console.error("Update user status error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تحديث حالة المستخدم");
	}
};

const resetPassword = async (req, res) => {
	try {
		const targetId = parsePositiveId(req.params.id);
		if (!targetId) {
			return sendError(res, St_BAD_REQUEST, "معرّف المستخدم غير صالح");
		}

		const parsed = resetPasswordSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlUser]: User } = req.app.locals.db;
		const user = await User.findByPk(targetId);
		if (!user) return sendError(res, St_NOT_FOUND, "المستخدم غير موجود");

		await user.update({ [User_PasswordHash]: await hashPassword(parsed.data.new_password) });
		return sendSuccess(res, St_OK, { message: "تم إعادة تعيين كلمة المرور بنجاح" });
	} catch (err) {
		console.error("Reset password error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إعادة تعيين كلمة المرور");
	}
};

export const remove = async (req, res) => {
	try {
		const id = parsePositiveId(req.params?.id ?? req.body?.id);
		const requesterId = Number(req.context?.user?.[User_ID]);
		const { [mdlUser]: User } = req.app.locals.db;

		if (!id) {
			return sendError(res, St_BAD_REQUEST, "معرّف المستخدم غير صالح");
		}
		if (id === requesterId) {
			return sendError(res, St_FORBIDDEN, "لا يمكنك حذف حسابك النشط");
		}

		const user = await User.findByPk(id);
		if (!user) return sendError(res, St_NOT_FOUND, "المستخدم غير موجود");

		await user.destroy();
		return sendSuccess(res, St_OK, { message: "تم حذف المستخدم بنجاح" });
	} catch (err) {
		const pgCode = err?.parent?.code || err?.original?.code;
		if (err?.name === "SequelizeForeignKeyConstraintError" || pgCode === "23503" || pgCode === "23001") {
			return sendError(
				res,
				St_CONFLICT,
				"لا يمكن حذف المستخدم لارتباطه بمواعيد مسجلة، يمكنك تعطيل الحساب بدلاً من ذلك",
			);
		}
		console.error("Delete user error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء حذف المستخدم");
	}
};

const changePassword = async (req, res) => {
	try {
		const parsed = changePasswordSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { currentPassword, newPassword } = parsed.data;
		const userId = req.context?.user?.[User_ID];
		const { [mdlUser]: User } = req.app.locals.db;

		const user = await User.findByPk(userId);
		if (!user) return sendError(res, St_NOT_FOUND, "المستخدم غير موجود");

		const matches = await verifyPassword(currentPassword, user[User_PasswordHash]);
		if (!matches) {
			return sendError(res, St_BAD_REQUEST, "كلمة المرور الحالية غير صحيحة");
		}

		await user.update({ [User_PasswordHash]: await hashPassword(newPassword) });
		return sendSuccess(res, St_OK, { message: "تم تحديث كلمة المرور بنجاح" });
	} catch (err) {
		console.error("Change password error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تحديث كلمة المرور");
	}
};

export const register = (app, permissionCheck) => {
	app.patch(`/${subapi}/password`, permissionCheck(changePassword, subapi, "changePassword"));
	app.put(`/${subapi}/:id`, permissionCheck(put, subapi, "put"));
	app.patch(`/${subapi}/:id/status`, permissionCheck(updateStatus, subapi, "patch"));
	app.patch(`/${subapi}/:id/reset-password`, permissionCheck(resetPassword, subapi, "patch"));
	app.delete(`/${subapi}/:id`, permissionCheck(remove, subapi, "delete"));
};

