import axiosClient from "./axiosClient";

export const getPatients = (params = {}) => {
	return axiosClient.get("/patients", { params });
};

export const getPatientById = (id) => {
	return axiosClient.get(`/patients/${id}`);
};

export const createPatient = (data) => {
	return axiosClient.post("/patients", data);
};

export const updatePatient = (id, data) => {
	return axiosClient.put(`/patients/${id}`, data);
};

export const updatePatientStatus = (id, is_active) => {
	return axiosClient.patch(`/patients/${id}/status`, { is_active });
};
