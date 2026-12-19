import { z } from "zod";
import { Role_ADMIN, Role_DOCTOR, Role_RECEPTIONIST } from "../../shared/constants/roles";

const roleEnum = z.enum([Role_ADMIN, Role_DOCTOR, Role_RECEPTIONIST], {
	errorMap: () => ({ message: "يرجى اختيار دور وظيفي صحيح" }),
});

const usernameField = z
	.string()
	.trim()
	.toLowerCase()
	.min(3, "اسم المستخدم يجب أن يكون 3 أحرف على الأقل")
	.max(60, "اسم المستخدم طويل جداً")
	.regex(/^[a-z0-9._-]+$/, "أحرف إنجليزية وأرقام أو (. _ -) فقط دون مسافات");

const baseFields = {
	full_name: z
		.string()
		.trim()
		.min(2, "الاسم الكامل يجب أن يكون حرفين على الأقل")
		.max(120, "الاسم الكامل طويل جداً"),
	username: usernameField,
	phone: z.string().trim().max(30, "رقم الهاتف طويل جداً").optional().or(z.literal("")),
	role: roleEnum,
	default_clinic_id: z.string().optional().or(z.literal("")),
};

export const createUserSchema = z.object({
	...baseFields,
	password: z.string().min(6, "كلمة المرور يجب أن تكون 6 أحرف على الأقل"),
});

export const editUserSchema = z.object({
	...baseFields,
});

export const resetPasswordSchema = z
	.object({
		new_password: z.string().min(6, "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل"),
		confirm_password: z.string().min(1, "تأكيد كلمة المرور مطلوب"),
	})
	.refine((data) => data.new_password === data.confirm_password, {
		path: ["confirm_password"],
		message: "كلمتا المرور غير متطابقتين",
	});
