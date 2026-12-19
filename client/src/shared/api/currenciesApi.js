import axiosClient from "./axiosClient";

export const getCurrencies = (params = {}) => {
	return axiosClient.get("/currencies", { params });
};

export const createCurrency = (data) => {
	return axiosClient.post("/currencies", data);
};

export const updateCurrency = (code, data) => {
	return axiosClient.put(`/currencies/${encodeURIComponent(code)}`, data);
};

export const updateCurrencyStatus = (code, is_active) => {
	return axiosClient.patch(`/currencies/${encodeURIComponent(code)}/status`, { is_active });
};
