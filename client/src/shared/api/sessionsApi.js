import axiosClient from "./axiosClient";

export const getSessions = (params = {}) => {
	return axiosClient.get("/sessions", { params });
};

export const getSessionById = (id) => {
	return axiosClient.get(`/sessions/${id}`);
};

export const createSession = (data) => {
	return axiosClient.post("/sessions", data);
};

export const updateSession = (id, data) => {
	return axiosClient.put(`/sessions/${id}`, data);
};

export const cancelSession = (id, data = {}) => {
	return axiosClient.patch(`/sessions/${id}/cancel`, data);
};
