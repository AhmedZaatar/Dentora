import axios from "axios";

export const TOKEN_STORAGE_KEY = "dentora_token";

export const getStoredToken = () => {
	try {
		return window.localStorage.getItem(TOKEN_STORAGE_KEY);
	} catch {
		return null;
	}
};

export const setStoredToken = (token) => {
	try {
		if (token) {
			window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
		}
	} catch {
		// Ignore storage access errors
	}
};

export const clearStoredToken = () => {
	try {
		window.localStorage.removeItem(TOKEN_STORAGE_KEY);
	} catch {
		// Ignore storage access errors
	}
};

let unauthorizedHandler = null;

export const setUnauthorizedHandler = (handler) => {
	unauthorizedHandler = typeof handler === "function" ? handler : null;
};

const createNormalizedError = ({ message, status, errors = [], raw = null }) => {
	const apiError = new Error(message || "حدث خطأ في الاتصال بالخادم، يرجى المحاولة لاحقاً");
	apiError.status = status;
	apiError.errors = Array.isArray(errors) ? errors : [];
	apiError.raw = raw;
	return apiError;
};

const axiosClient = axios.create({
	baseURL: "/api",
	headers: {
		"Content-Type": "application/json",
	},
});

axiosClient.interceptors.request.use(
	(config) => {
		const token = getStoredToken();
		if (token) {
			config.headers = config.headers || {};
			config.headers.Authorization = `Bearer ${token}`;
		}
		return config;
	},
	(error) => Promise.reject(error),
);

axiosClient.interceptors.response.use(
	(response) => {
		const payload = response?.data;
		if (payload && typeof payload === "object" && "success" in payload) {
			if (payload.success === false) {
				return Promise.reject(
					createNormalizedError({
						message: payload.message,
						status: response.status,
						errors: payload.errors,
						raw: payload,
					}),
				);
			}
			return payload.data;
		}
		return payload;
	},
	(error) => {
		const status = error.response?.status;
		const payload = error.response?.data;
		const requestUrl = error.config?.url || "";
		const isLoginRequest = requestUrl.includes("/auth/login");

		if (status === 401 && !isLoginRequest) {
			clearStoredToken();
			if (unauthorizedHandler) {
				unauthorizedHandler();
			} else if (window.location.pathname !== "/login") {
				window.location.assign("/login");
			}
		}

		const fallbackMessage =
			status === 401
				? "الجلسة منتهية أو غير مصرح بها"
				: "حدث خطأ في الاتصال بالخادم، يرجى المحاولة لاحقاً";

		return Promise.reject(
			createNormalizedError({
				message: payload?.message || fallbackMessage,
				status,
				errors: payload?.errors,
				raw: payload,
			}),
		);
	},
);

export default axiosClient;
