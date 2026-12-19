import { z } from "zod";
import { Api_Auth } from "../../../../constants/SubApi.js";
import {
	St_BAD_REQUEST,
	St_FORBIDDEN,
	St_INTERNAL_SERVER_ERROR,
	St_OK,
	St_UNAUTHORIZED,
} from "../../../../constants/HttpStatus.js";
import { mdlClinic, mdlUser } from "../../../../constants/modelNames.js";
import {
	Clinic_ID,
	Clinic_IsActive,
	Clinic_Name,
	User_Username,
	User_IsActive,
	User_PasswordHash,
} from "../../../../constants/FieldsName.js";
import { verifyPassword } from "./hashPassword.js";
import { generateToken } from "./token.js";
import {
	formatZodErrors,
	getActiveClinicsCount,
	sanitizeUser,
	sendError,
	sendSuccess,
} from "./helper.js";

export const subapi = Api_Auth;

const loginSchema = z.object({
	username: z
		.string({ error: "اسم المستخدم مطلوب" })
		.trim()
		.min(1, "اسم المستخدم مطلوب"),
	password: z
		.string({ error: "كلمة المرور مطلوبة" })
		.min(1, "كلمة المرور مطلوبة"),
});

const login = async (req, res) => {
	try {
		const parsed = loginSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { username, password } = parsed.data;
		const { [mdlUser]: User, [mdlClinic]: Clinic } = req.app.locals.db;

		const user = await User.findOne({
			where: { [User_Username]: username.toLowerCase() },
			include: [
				{
					model: Clinic,
					as: "defaultClinic",
					attributes: [Clinic_ID, Clinic_Name, Clinic_IsActive],
				},
			],
		});

		if (!user) {
			return sendError(res, St_UNAUTHORIZED, "اسم المستخدم أو كلمة المرور غير صحيحة");
		}

		if (!user[User_IsActive]) {
			return sendError(res, St_FORBIDDEN, "هذا الحساب معطّل");
		}

		const isMatch = await verifyPassword(password, user[User_PasswordHash]);
		if (!isMatch) {
			return sendError(res, St_UNAUTHORIZED, "اسم المستخدم أو كلمة المرور غير صحيحة");
		}

		const token = generateToken(user);
		const active_clinics_count = await getActiveClinicsCount(req.app.locals.db);

		return sendSuccess(res, St_OK, {
			token,
			user: sanitizeUser(user),
			active_clinics_count,
		});
	} catch (err) {
		console.error("Login error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تسجيل الدخول");
	}
};

const me = async (req, res) => {
	try {
		const active_clinics_count = await getActiveClinicsCount(req.app.locals.db);
		return sendSuccess(res, St_OK, {
			user: req.context.user,
			active_clinics_count,
		});
	} catch (err) {
		console.error("Auth me error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب بيانات المستخدم");
	}
};

export const register = (app, permissionCheck) => {
	app.post(`/${subapi}/login`, permissionCheck(login, subapi, "login"));
	app.get(`/${subapi}/me`, permissionCheck(me, subapi, "me"));
};
