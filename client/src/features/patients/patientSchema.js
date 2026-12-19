import { z } from "zod";

const isValidCalendarDate = (dateStr) => {
	if (!dateStr) return true;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
	const [year, month, day] = dateStr.split("-").map(Number);
	const dt = new Date(Date.UTC(year, month - 1, day));
	return (
		dt.getUTCFullYear() === year &&
		dt.getUTCMonth() === month - 1 &&
		dt.getUTCDate() === day
	);
};

export const patientSchema = z.object({
	full_name: z
		.string()
		.trim()
		.min(2, "اسم المريض يجب أن يكون حرفين على الأقل")
		.max(150, "اسم المريض طويل جداً"),
	phone: z
		.string()
		.trim()
		.min(5, "رقم الهاتف يجب أن يكون 5 أرقام/محارف على الأقل")
		.max(30, "رقم الهاتف طويل جداً"),
	gender: z.enum(["", "MALE", "FEMALE"]).optional(),
	birth_date: z
		.string()
		.trim()
		.optional()
		.refine(isValidCalendarDate, "تاريخ الميلاد غير صالح"),
	medical_notes: z.string().trim().max(5000, "الملاحظات الطبية طويلة جداً").optional(),
});
