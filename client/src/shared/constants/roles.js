// يجب أن تطابق هذه القيم حرفياً ما هو معرّف في constants/user.js
export const Role_ADMIN = "ADMIN";
export const Role_DOCTOR = "DOCTOR";
export const Role_RECEPTIONIST = "RECEPTIONIST";

export const ROLE_LABELS_AR = {
	[Role_ADMIN]: "مدير النظام",
	[Role_DOCTOR]: "طبيب",
	[Role_RECEPTIONIST]: "موظف استقبال",
};

export const getRoleLabel = (role) => {
	return ROLE_LABELS_AR[role] || role || "مستخدم";
};
