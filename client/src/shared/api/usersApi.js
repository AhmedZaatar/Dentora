import axiosClient from "./axiosClient";

export const getUsers = (params = {}) => {
	return axiosClient.get("/users", { params });
};

export const getActiveDoctors = () => {
	return axiosClient.get("/users", {
		params: { role: "DOCTOR", is_active: "true" },
	});
};

export const createUser = (data) => {
	return axiosClient.post("/users", data);
};

export const updateUser = (id, data) => {
	return axiosClient.put(`/users/${id}`, data);
};

export const updateUserStatus = (id, is_active) => {
	return axiosClient.patch(`/users/${id}/status`, { is_active });
};

export const resetUserPassword = (id, new_password) => {
	return axiosClient.patch(`/users/${id}/reset-password`, { new_password });
};

export const changeMyPassword = ({ currentPassword, newPassword }) => {
	return axiosClient.patch("/users/password", { currentPassword, newPassword });
};
