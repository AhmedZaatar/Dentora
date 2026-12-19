import { z } from "zod";

export const clinicSchema = z.object({
	name: z
		.string()
		.trim()
		.min(2, "اسم العيادة يجب أن يكون حرفين على الأقل")
		.max(150, "اسم العيادة طويل جداً"),
});
