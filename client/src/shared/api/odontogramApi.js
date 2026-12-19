import axiosClient from "./axiosClient";

export const getOdontogramMeta = () => {
	return axiosClient.get("/odontogram/meta");
};

export const getPatientOdontogram = (patientId, params = {}) => {
	return axiosClient.get(`/odontogram/patient/${patientId}`, { params });
};

export const getToothHistory = (patientId, toothNumber) => {
	return axiosClient.get(`/odontogram/patient/${patientId}/tooth/${toothNumber}`);
};

export const createToothRecord = (data) => {
	return axiosClient.post("/odontogram/records", data);
};

export const bulkCreateToothRecords = (data) => {
	return axiosClient.post("/odontogram/records/bulk", data);
};

export const updateToothRecord = (id, data) => {
	return axiosClient.put(`/odontogram/records/${id}`, data);
};

export const updateToothRecordStatus = (id, data) => {
	return axiosClient.patch(`/odontogram/records/${id}/status`, data);
};

export const deleteToothRecord = (id) => {
	return axiosClient.delete(`/odontogram/records/${id}`);
};
