import axiosClient from "./axiosClient";

export const getClinics = (params = {}) => {
	return axiosClient.get("/clinics", { params });
};

export const createClinic = (data) => {
	return axiosClient.post("/clinics", data);
};

export const updateClinic = (id, data) => {
	return axiosClient.put(`/clinics/${id}`, data);
};

export const updateClinicStatus = (id, is_active) => {
	return axiosClient.patch(`/clinics/${id}/status`, { is_active });
};
