import { Op } from "sequelize";
import { z } from "zod";
import {
	allGenders_Patient,
	Patient_BirthDate,
	Patient_FullName,
	Patient_Gender,
	Patient_ID,
	Patient_IsActive,
	Patient_MedicalNotes,
	Patient_Phone,
} from "../../../constants/FieldsName.js";
import { mdlPatient } from "../../../constants/modelNames.js";
import { Api_Patient } from "../../../constants/SubApi.js";
import {
	St_BAD_REQUEST,
	St_CREATED,
	St_INTERNAL_SERVER_ERROR,
	St_NOT_FOUND,
	St_OK,
} from "../../../constants/HttpStatus.js";
import { formatZodErrors, sendError, sendSuccess } from "./authentication/helper.js";

export const subapi = Api_Patient;

const emptyToNull = (val) => (val === "" ? null : val);

const isValidCalendarDate = (dateStr) => {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
	const [year, month, day] = dateStr.split("-").map(Number);
	const dt = new Date(Date.UTC(year, month - 1, day));
	return (
		dt.getUTCFullYear() === year &&
		dt.getUTCMonth() === month - 1 &&
		dt.getUTCDate() === day
	);
};

const birthDateSchema = z.preprocess(
	emptyToNull,
	z
		.string()
		.trim()
		.refine(isValidCalendarDate, "تاريخ الميلاد يجب أن يكون بصيغة صحيحة YYYY-MM-DD")
		.nullable()
		.optional(),
);

const genderSchema = z.preprocess(
	emptyToNull,
	z.enum(allGenders_Patient, { error: "الجنس يجب أن يكون MALE أو FEMALE" }).nullable().optional(),
);

const medicalNotesSchema = z.preprocess(emptyToNull, z.string().trim().max(5000).nullable().optional());

const createPatientSchema = z.object({
	full_name: z
		.string({ error: "اسم المريض الكامل مطلوب" })
		.trim()
		.min(2, "اسم المريض يجب أن يكون حرفين على الأقل")
		.max(150, "اسم المريض طويل جداً"),
	phone: z
		.string({ error: "رقم هاتف المريض مطلوب" })
		.trim()
		.min(5, "رقم الهاتف يجب أن يكون 5 أرقام/محارف على الأقل")
		.max(30, "رقم الهاتف طويل جداً"),
	gender: genderSchema,
	birth_date: birthDateSchema,
	medical_notes: medicalNotesSchema,
	is_active: z.boolean().optional().default(true),
});

const updatePatientSchema = z
	.object({
		full_name: z.string().trim().min(2, "اسم المريض يجب أن يكون حرفين على الأقل").max(150).optional(),
		phone: z.string().trim().min(5, "رقم الهاتف يجب أن يكون 5 أرقام/محارف على الأقل").max(30).optional(),
		gender: genderSchema,
		birth_date: birthDateSchema,
		medical_notes: medicalNotesSchema,
	})
	.refine(
		(data) =>
			data.full_name !== undefined ||
			data.phone !== undefined ||
			data.gender !== undefined ||
			data.birth_date !== undefined ||
			data.medical_notes !== undefined,
		{ message: "يجب إرسال حقل واحد على الأقل للتعديل" },
	);

const statusSchema = z.object({
	is_active: z.boolean({ error: "حالة التفعيل مطلوبة" }),
});

const parsePositiveId = (rawId) => {
	const num = Number(rawId);
	if (!Number.isInteger(num) || num <= 0) return null;
	return num;
};

export const get = async (req, res) => {
	try {
		const { [mdlPatient]: Patient } = req.app.locals.db;
		const where = {};

		if (req.query.is_active === "true") {
			where[Patient_IsActive] = true;
		} else if (req.query.is_active === "false") {
			where[Patient_IsActive] = false;
		}

		const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
		if (search) {
			where[Op.or] = [
				{ [Patient_FullName]: { [Op.iLike]: `%${search}%` } },
				{ [Patient_Phone]: { [Op.iLike]: `%${search}%` } },
			];
		}

		const rawPage = Number.parseInt(String(req.query.page ?? "1"), 10);
		const rawLimit = Number.parseInt(String(req.query.limit ?? "20"), 10);
		const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
		const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
		const offset = (page - 1) * limit;

		const { count, rows } = await Patient.findAndCountAll({
			where,
			order: [
				["created_at", "DESC"],
				[Patient_ID, "DESC"],
			],
			limit,
			offset,
		});

		return sendSuccess(res, St_OK, {
			items: rows,
			pagination: {
				total: count,
				page,
				limit,
				totalPages: Math.ceil(count / limit),
			},
		});
	} catch (err) {
		console.error("Get patients error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب قائمة المرضى");
	}
};

export const getOne = async (id, req, res) => {
	try {
		const numericId = parsePositiveId(id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف المريض غير صالح");
		}
		const { [mdlPatient]: Patient } = req.app.locals.db;
		const patient = await Patient.findByPk(numericId);
		if (!patient) {
			return sendError(res, St_NOT_FOUND, "ملف المريض غير موجود");
		}
		return sendSuccess(res, St_OK, patient);
	} catch (err) {
		console.error("Get patient error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء جلب ملف المريض");
	}
};

export const post = async (req, res) => {
	try {
		const parsed = createPatientSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlPatient]: Patient } = req.app.locals.db;
		const { full_name, phone, gender = null, birth_date = null, medical_notes = null, is_active } = parsed.data;
		const isAdmin = req.context?.isAdmin;

		const created = await Patient.create({
			[Patient_FullName]: full_name,
			[Patient_Phone]: phone,
			[Patient_Gender]: gender ?? null,
			[Patient_BirthDate]: birth_date ?? null,
			[Patient_MedicalNotes]: medical_notes ?? null,
			[Patient_IsActive]: isAdmin ? is_active : true,
		});

		return sendSuccess(res, St_CREATED, created);
	} catch (err) {
		console.error("Create patient error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء إنشاء ملف المريض");
	}
};

const updateById = async (req, res) => {
	try {
		const numericId = parsePositiveId(req.params.id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف المريض غير صالح");
		}

		const parsed = updatePatientSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlPatient]: Patient } = req.app.locals.db;
		const patient = await Patient.findByPk(numericId);
		if (!patient) {
			return sendError(res, St_NOT_FOUND, "ملف المريض غير موجود");
		}

		const { full_name, phone, gender, birth_date, medical_notes } = parsed.data;
		const updates = {};
		if (full_name !== undefined) updates[Patient_FullName] = full_name;
		if (phone !== undefined) updates[Patient_Phone] = phone;
		if (gender !== undefined) updates[Patient_Gender] = gender ?? null;
		if (birth_date !== undefined) updates[Patient_BirthDate] = birth_date ?? null;
		if (medical_notes !== undefined) updates[Patient_MedicalNotes] = medical_notes ?? null;

		await patient.update(updates);
		return sendSuccess(res, St_OK, patient);
	} catch (err) {
		console.error("Update patient error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تعديل ملف المريض");
	}
};

const updateStatus = async (req, res) => {
	try {
		const numericId = parsePositiveId(req.params.id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف المريض غير صالح");
		}

		const parsed = statusSchema.safeParse(req.body);
		if (!parsed.success) {
			return sendError(res, St_BAD_REQUEST, "البيانات المدخلة غير صالحة", formatZodErrors(parsed.error));
		}

		const { [mdlPatient]: Patient } = req.app.locals.db;
		const patient = await Patient.findByPk(numericId);
		if (!patient) {
			return sendError(res, St_NOT_FOUND, "ملف المريض غير موجود");
		}

		await patient.update({ [Patient_IsActive]: parsed.data.is_active });
		return sendSuccess(res, St_OK, patient);
	} catch (err) {
		console.error("Update patient status error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء تحديث حالة ملف المريض");
	}
};

const archiveById = async (req, res) => {
	try {
		const numericId = parsePositiveId(req.params.id);
		if (!numericId) {
			return sendError(res, St_BAD_REQUEST, "معرّف المريض غير صالح");
		}

		const { [mdlPatient]: Patient } = req.app.locals.db;
		const patient = await Patient.findByPk(numericId);
		if (!patient) {
			return sendError(res, St_NOT_FOUND, "ملف المريض غير موجود");
		}

		await patient.update({ [Patient_IsActive]: false });
		return sendSuccess(res, St_OK, patient);
	} catch (err) {
		console.error("Archive patient error:", err);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "حدث خطأ داخلي أثناء أرشفة ملف المريض");
	}
};

export const register = (app, permissionCheck) => {
	app.put(`/${subapi}/:id`, permissionCheck(updateById, subapi, "put"));
	app.patch(`/${subapi}/:id/status`, permissionCheck(updateStatus, subapi, "patch"));
	app.delete(`/${subapi}/:id`, permissionCheck(archiveById, subapi, "delete"));
};
