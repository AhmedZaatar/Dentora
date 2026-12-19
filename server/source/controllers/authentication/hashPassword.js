import bcrypt from "bcryptjs";

const SALT_ROUNDS = 10;

export const hashPassword = async (password) => {
	return bcrypt.hash(password, SALT_ROUNDS);
};

export const verifyPassword = async (password, hashedPassword) => {
	try {
		if (!password || !hashedPassword) return false;
		return await bcrypt.compare(password, hashedPassword);
	} catch {
		return false;
	}
};
