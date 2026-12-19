import axiosClient from "./axiosClient";

export const getDoctorSchedules = (params = {}) => {
	return axiosClient.get("/doctor-schedules", { params });
};

export const saveDoctorWeeklySchedule = (doctorId, data) => {
	return axiosClient.put(`/doctor-schedules/doctor/${doctorId}`, data);
};

export const getDoctorsAvailability = (params = {}) => {
	return axiosClient.get("/doctor-schedules/availability", { params });
};

export const getScheduleExceptions = (params = {}) => {
	return axiosClient.get("/doctor-schedules/exceptions", { params });
};

export const createScheduleException = (data) => {
	return axiosClient.post("/doctor-schedules/exceptions", data);
};

export const updateScheduleException = (id, data) => {
	return axiosClient.put(`/doctor-schedules/exceptions/${id}`, data);
};

export const deleteScheduleException = (id) => {
	return axiosClient.delete(`/doctor-schedules/exceptions/${id}`);
};
