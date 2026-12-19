import { FORMS_REGISTRY } from "../../../../constants/Forms.js";
import { mdlClinic } from "../../../../constants/modelNames.js";
import {
	Clinic_IsActive,
	User_DefaultClinicID,
	User_Username,
	User_FullName,
	User_ID,
	User_IsActive,
	User_PasswordHash,
	User_Phone,
	User_Role,
} from "../../../../constants/FieldsName.js";
import { verifyToken } from "./token.js";

export const SAFE_USER_ATTRIBUTES = [
	User_ID,
	User_FullName,
	User_Username,
	User_Phone,
	User_Role,
	User_DefaultClinicID,
	User_IsActive,
	"created_at",
	"updated_at",
];

export const PUBLIC_DOCTOR_ATTRIBUTES = [
	User_ID,
	User_FullName,
	User_Role,
	User_DefaultClinicID,
	User_IsActive,
];

export const sanitizeUser = (user) => {
	if (!user) return null;
	const plain = typeof user.toJSON === "function" ? user.toJSON() : { ...user };
	delete plain[User_PasswordHash];
	return plain;
};

export const getTokenPayloadFromReq = (req) => {
	const authHeader = req.headers?.authorization;
	if (!authHeader || typeof authHeader !== "string") return null;
	const parts = authHeader.trim().split(/\s+/);
	if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") return null;
	const token = parts[1];
	if (!token) return null;
	return verifyToken(token);
};

export const getNavigation = (rules) => {
	if (!rules) return [];
	return FORMS_REGISTRY.filter((item) => rules[item.key]?.open === true && item.showInSidebar === true).sort(
		(a, b) => a.order - b.order,
	);
};

export const getActiveClinicsCount = async (db) => {
	const Clinic = db?.[mdlClinic];
	if (!Clinic) return 0;
	return Clinic.count({ where: { [Clinic_IsActive]: true } });
};

export const formatZodErrors = (zodError) => {
	if (!zodError?.issues) return [];
	return zodError.issues.map((issue) => ({
		field: issue.path.join("."),
		message: issue.message,
	}));
};

export const sendSuccess = (res, status, data) => {
	return res.status(status).json({
		success: true,
		data,
	});
};

export const sendError = (res, status, message, errors = [], extra = {}) => {
	return res.status(status).json({
		success: false,
		message,
		errors,
		...extra,
	});
};
