import { z } from "zod";

export const DEFAULT_PROCEDURE_CATEGORIES = [
	"فحص",
	"ترميم",
	"لبيات",
	"جراحة",
	"تعويضات",
	"لثة",
	"تقويم",
	"أطفال",
	"أشعة",
];

export const procedureSchema = z.object({
	name: z
		.string()
		.trim()
		.min(2, "اسم الإجراء يجب أن يكون حرفين على الأقل")
		.max(150, "اسم الإجراء طويل جداً"),
	category: z
		.string()
		.trim()
		.min(2, "التصنيف يجب أن يكون حرفين على الأقل")
		.max(80, "اسم التصنيف طويل جداً"),
	default_price: z.coerce
		.number({ invalid_type_error: "السعر الافتراضي يجب أن يكون رقماً" })
		.finite("السعر الافتراضي غير صالح")
		.min(0, "السعر الافتراضي يجب أن يكون 0 أو أكثر"),
});

export const formatUsdPrice = (value) => {
	const num = Number(value);
	if (!Number.isFinite(num)) return "—";
	return `$${num.toLocaleString("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	})}`;
};
