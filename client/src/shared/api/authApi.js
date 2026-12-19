import axiosClient from "./axiosClient";

export const loginRequest = ({ username, password }) => {
	return axiosClient.post("/auth/login", { username, password });
};

export const getMeRequest = () => {
	return axiosClient.get("/auth/me");
};

export const getArchitectureRequest = () => {
	return axiosClient.get("/architecture");
};
