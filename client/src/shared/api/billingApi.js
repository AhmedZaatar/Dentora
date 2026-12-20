import axiosClient from "./axiosClient";

export const getInvoices = (params = {}) => {
	return axiosClient.get("/billing/invoices", { params });
};

export const getInvoiceById = (id) => {
	return axiosClient.get(`/billing/invoices/${id}`);
};

export const createInvoice = (data) => {
	return axiosClient.post("/billing/invoices", data);
};

export const voidInvoice = (id, void_reason) => {
	return axiosClient.patch(`/billing/invoices/${id}/void`, { void_reason });
};

export const getPayments = (params = {}) => {
	return axiosClient.get("/billing/payments", { params });
};

export const createPayment = (data) => {
	return axiosClient.post("/billing/payments", data);
};

export const voidPayment = (id, void_reason) => {
	return axiosClient.patch(`/billing/payments/${id}/void`, { void_reason });
};

export const getPatientLedger = (patientId) => {
	return axiosClient.get(`/billing/patients/${patientId}/ledger`);
};

export const getCashbox = (params = {}) => {
	return axiosClient.get("/billing/cashbox", { params });
};
