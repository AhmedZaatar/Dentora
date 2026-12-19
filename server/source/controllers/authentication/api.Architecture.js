import { St_INTERNAL_SERVER_ERROR, St_OK, St_UNAUTHORIZED } from "../../../../constants/HttpStatus.js";
import { Api_Architecture } from "../../../../constants/SubApi.js";
import { getActiveClinicsCount, getNavigation, sendError, sendSuccess } from "./helper.js";

export const subapi = Api_Architecture;

export const get = async (req, res) => {
	try {
		const authHeader = req.headers?.authorization;
		if (authHeader && !req.context.user) {
			return sendError(res, St_UNAUTHORIZED, "الجلسة منتهية أو رمز الدخول غير صالح");
		}

		const rules = req.context.rules;
		const navigation = getNavigation(rules);
		const active_clinics_count = await getActiveClinicsCount(req.app.locals.db);

		return sendSuccess(res, St_OK, {
			navigation,
			permissions: rules,
			system: {
				active_clinics_count,
				is_multi_clinic: active_clinics_count > 1,
			},
		});
	} catch (err) {
		console.error("Architecture error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب إعدادات النظام");
	}
};
