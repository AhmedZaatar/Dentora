import axiosClient from "./axiosClient";

export const getAppointments = (params = {}) => {
	return axiosClient.get("/appointments", { params });
};

export const getAppointmentsSummary = (params = {}) => {
	return axiosClient.get("/appointments/summary", { params });
};

export const checkAppointmentConflict = (params = {}) => {
	return axiosClient.get("/appointments/check-conflict", { params });
};

export const getAppointmentById = (id) => {
	return axiosClient.get(`/appointments/${id}`);
};

export const createAppointment = (data) => {
	return axiosClient.post("/appointments", data);
};

export const updateAppointment = (id, data) => {
	return axiosClient.put(`/appointments/${id}`, data);
};

export const rescheduleAppointment = (id, data) => {
	return axiosClient.patch(`/appointments/${id}/reschedule`, data);
};

export const updateAppointmentStatus = (id, status) => {
	return axiosClient.patch(`/appointments/${id}/status`, { status });
};
