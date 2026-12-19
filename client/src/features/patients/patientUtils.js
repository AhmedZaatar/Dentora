export const GENDER_LABELS_AR = {
	MALE: "ذكر",
	FEMALE: "أنثى",
};

export const getGenderLabel = (gender) => {
	if (!gender) return "غير محدد";
	return GENDER_LABELS_AR[gender] || "غير محدد";
};

export const calculateAge = (birthDateStr) => {
	if (!birthDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateStr)) {
		return null;
	}
	const [year, month, day] = birthDateStr.split("-").map(Number);
	const birth = new Date(Date.UTC(year, month - 1, day));
	if (
		birth.getUTCFullYear() !== year ||
		birth.getUTCMonth() !== month - 1 ||
		birth.getUTCDate() !== day
	) {
		return null;
	}

	const now = new Date();
	let age = now.getUTCFullYear() - year;
	const monthDiff = now.getUTCMonth() + 1 - month;
	if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < day)) {
		age -= 1;
	}
	return age >= 0 ? age : null;
};

export const formatAgeLabel = (birthDateStr) => {
	const age = calculateAge(birthDateStr);
	if (age === null) return "غير محدد";
	if (age === 0) return "أقل من سنة";
	if (age === 1) return "سنة واحدة";
	if (age === 2) return "سنتان";
	if (age >= 3 && age <= 10) return `${age} سنوات`;
	return `${age} سنة`;
};
