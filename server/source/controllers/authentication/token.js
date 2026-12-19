import jwt from "jsonwebtoken";
import { User_Username, User_ID, User_Role } from "../../../../constants/FieldsName.js";

const getSecret = () => process.env.JWT_SECRET || "dentora_dev_jwt_secret_change_in_production";
const getExpiresIn = () => process.env.JWT_EXPIRES_IN || "7d";

export const generateToken = (user) => {
	const payload = {
		sub: user[User_ID],
		role: user[User_Role],
		username: user[User_Username],
	};
	return jwt.sign(payload, getSecret(), { expiresIn: getExpiresIn() });
};

export const verifyToken = (token) => {
	try {
		if (!token || typeof token !== "string") return null;
		return jwt.verify(token, getSecret());
	} catch {
		return null;
	}
};
