import axiosClient from "./axiosClient";

export const getProcedures = (params = {}) => {
	return axiosClient.get("/procedures", { params });
};

export const createProcedure = (data) => {
	return axiosClient.post("/procedures", data);
};

export const updateProcedure = (id, data) => {
	return axiosClient.put(`/procedures/${id}`, data);
};

export const updateProcedureStatus = (id, is_active) => {
	return axiosClient.patch(`/procedures/${id}/status`, { is_active });
};
