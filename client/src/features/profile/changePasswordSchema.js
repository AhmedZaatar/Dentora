import { z } from "zod";

export const changePasswordSchema = z
	.object({
		currentPassword: z.string().min(1, "كلمة المرور الحالية مطلوبة"),
		newPassword: z.string().min(6, "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل"),
		confirmPassword: z.string().min(1, "تأكيد كلمة المرور الجديدة مطلوب"),
	})
	.refine((data) => data.newPassword === data.confirmPassword, {
		path: ["confirmPassword"],
		message: "كلمتا المرور غير متطابقتين",
	});
