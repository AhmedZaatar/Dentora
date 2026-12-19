import { Op } from "sequelize";
import {
	activeStatuses_Appointment,
	Appointment_ClinicID,
	Appointment_Date,
	Appointment_DoctorID,
	Appointment_EndTime,
	Appointment_ID,
	Appointment_PatientID,
	Appointment_StartTime,
	Appointment_Status,
	AppointmentStatus_CANCELLED,
	Clinic_ID,
	Clinic_IsActive,
	Clinic_Name,
	Patient_FullName,
	Patient_ID,
	Patient_IsActive,
	Patient_Phone,
	User_FullName,
	User_ID,
	User_IsActive,
	User_Role,
} from "../../../../constants/FieldsName.js";
import { St_BAD_REQUEST, St_NOT_FOUND } from "../../../../constants/HttpStatus.js";
import { mdlAppointment, mdlClinic, mdlPatient, mdlUser } from "../../../../constants/modelNames.js";
import { Role_DOCTOR } from "../../../../constants/user.js";
import {
	checkDoctorAvailability,
	getDoctorAvailability,
	stripAvailabilityInternals,
} from "./availability.js";
import { formatTimeShort } from "./timeUtils.js";

/**
 * Acquire PostgreSQL transaction-scoped advisory locks for appointment dates in sorted order
 * to prevent concurrent double-booking race conditions without deadlocks.
 */
export const acquireDateLocks = async (sequelize, dates, transaction) => {
	const uniqueDates = [...new Set(dates.filter(Boolean))].sort();
	for (const d of uniqueDates) {
		await sequelize.query("SELECT pg_advisory_xact_lock(hashtext(:lockKey))", {
			replacements: { lockKey: `appointments:${d}` },
			transaction,
		});
	}
};

/**
 * Validate an explicitly provided clinic_id exists and is active.
 */
export const validateActiveClinic = async (db, clinicId, { transaction } = {}) => {
	const { [mdlClinic]: Clinic } = db;
	const clinic = await Clinic.findByPk(clinicId, {
		attributes: [Clinic_ID, Clinic_Name, Clinic_IsActive],
		transaction,
	});
	if (!clinic || clinic[Clinic_IsActive] !== true) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "العيادة المحددة غير موجودة أو غير نشطة",
			errors: [{ field: "clinic_id", message: "العيادة المحددة غير موجودة أو غير نشطة" }],
		};
	}
	return { ok: true, clinicId: clinic[Clinic_ID], clinic };
};

/**
 * Auto-adapt single-clinic mode:
 * - If clinic_id provided: must exist and be active (400 otherwise).
 * - If omitted and exactly 1 active clinic exists: auto-select it.
 * - If 0 active clinics: 400.
 * - If >1 active clinics: 400 requiring clinic_id.
 */
export const resolveClinicId = async (db, clinicId, { transaction } = {}) => {
	if (clinicId !== null && clinicId !== undefined) {
		return validateActiveClinic(db, clinicId, { transaction });
	}

	const { [mdlClinic]: Clinic } = db;
	const activeClinics = await Clinic.findAll({
		where: { [Clinic_IsActive]: true },
		attributes: [Clinic_ID, Clinic_Name, Clinic_IsActive],
		order: [[Clinic_ID, "ASC"]],
		limit: 2,
		transaction,
	});

	if (activeClinics.length === 0) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "لا توجد عيادة نشطة في النظام",
			errors: [{ field: "clinic_id", message: "لا توجد عيادة نشطة في النظام" }],
		};
	}

	if (activeClinics.length > 1) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "يجب تحديد العيادة لوجود أكثر من عيادة نشطة",
			errors: [{ field: "clinic_id", message: "يجب تحديد العيادة لوجود أكثر من عيادة نشطة" }],
		};
	}

	return {
		ok: true,
		clinicId: activeClinics[0][Clinic_ID],
		clinic: activeClinics[0],
	};
};

export const validateBookingRefs = async (db, { patient_id, doctor_id, transaction }) => {
	const { [mdlPatient]: Patient, [mdlUser]: User } = db;

	if (patient_id !== undefined) {
		const patient = await Patient.findByPk(patient_id, {
			attributes: [Patient_ID, Patient_FullName, Patient_IsActive],
			transaction,
		});
		if (!patient) {
			return {
				ok: false,
				status: St_NOT_FOUND,
				message: "ملف المريض غير موجود",
				errors: [{ field: "patient_id", message: "ملف المريض غير موجود" }],
			};
		}
		if (patient[Patient_IsActive] !== true) {
			return {
				ok: false,
				status: St_BAD_REQUEST,
				message: "لا يمكن الحجز لمريض مؤرشف أو غير نشط",
				errors: [{ field: "patient_id", message: "ملف المريض مؤرشف أو غير نشط" }],
			};
		}
	}

	if (doctor_id !== undefined) {
		const doctor = await User.findByPk(doctor_id, {
			attributes: [User_ID, User_FullName, User_Role, User_IsActive],
			transaction,
		});
		if (!doctor) {
			return {
				ok: false,
				status: St_NOT_FOUND,
				message: "الطبيب غير موجود",
				errors: [{ field: "doctor_id", message: "الطبيب غير موجود" }],
			};
		}
		if (doctor[User_Role] !== Role_DOCTOR) {
			return {
				ok: false,
				status: St_BAD_REQUEST,
				message: "المستخدم المحدد ليس طبيباً",
				errors: [{ field: "doctor_id", message: "المستخدم المحدد ليس طبيباً" }],
			};
		}
		if (doctor[User_IsActive] !== true) {
			return {
				ok: false,
				status: St_BAD_REQUEST,
				message: "لا يمكن الحجز لطبيب غير نشط",
				errors: [{ field: "doctor_id", message: "الطبيب غير نشط" }],
			};
		}
	}

	return { ok: true };
};

const CONFLICT_TYPE_LABELS = {
	DOCTOR: "الطبيب",
	CLINIC: "العيادة",
	PATIENT: "المريض",
};

/**
 * Find hard time-overlap conflicts across doctor, clinic, and patient (non-CANCELLED only).
 * Single query. Adjacent intervals are allowed.
 */
export const findHardConflicts = async (
	db,
	{ date, start_time, end_time, doctor_id, clinic_id, patient_id, excludeId = null, transaction },
) => {
	const orClauses = [];
	if (doctor_id !== undefined && doctor_id !== null) {
		orClauses.push({ [Appointment_DoctorID]: Number(doctor_id) });
	}
	if (clinic_id !== undefined && clinic_id !== null) {
		orClauses.push({ [Appointment_ClinicID]: Number(clinic_id) });
	}
	if (patient_id !== undefined && patient_id !== null) {
		orClauses.push({ [Appointment_PatientID]: Number(patient_id) });
	}
	if (orClauses.length === 0) return [];

	const where = {
		[Appointment_Date]: date,
		[Appointment_Status]: { [Op.ne]: AppointmentStatus_CANCELLED },
		[Appointment_StartTime]: { [Op.lt]: end_time },
		[Appointment_EndTime]: { [Op.gt]: start_time },
		[Op.or]: orClauses,
	};
	if (excludeId !== null && excludeId !== undefined) {
		where[Appointment_ID] = { [Op.ne]: Number(excludeId) };
	}

	const { [mdlAppointment]: Appointment, [mdlPatient]: Patient, [mdlUser]: User, [mdlClinic]: Clinic } = db;
	const rows = await Appointment.findAll({
		where,
		include: [
			{ model: Patient, as: "patient", attributes: [Patient_ID, Patient_FullName, Patient_Phone] },
			{ model: User, as: "doctor", attributes: [User_ID, User_FullName] },
			{ model: Clinic, as: "clinic", attributes: [Clinic_ID, Clinic_Name] },
		],
		order: [[Appointment_StartTime, "ASC"]],
		transaction,
	});

	return rows.map((row) => {
		const plain = row.toJSON();
		const conflictTypes = [];
		if (doctor_id !== undefined && doctor_id !== null && Number(plain[Appointment_DoctorID]) === Number(doctor_id)) {
			conflictTypes.push("DOCTOR");
		}
		if (clinic_id !== undefined && clinic_id !== null && Number(plain[Appointment_ClinicID]) === Number(clinic_id)) {
			conflictTypes.push("CLINIC");
		}
		if (patient_id !== undefined && patient_id !== null && Number(plain[Appointment_PatientID]) === Number(patient_id)) {
			conflictTypes.push("PATIENT");
		}

		const labels = conflictTypes.map((t) => CONFLICT_TYPE_LABELS[t]).join("، ");
		const range = `${formatTimeShort(plain[Appointment_StartTime])}–${formatTimeShort(plain[Appointment_EndTime])}`;
		return {
			appointment_id: plain[Appointment_ID],
			conflict_types: conflictTypes,
			appointment_date: plain[Appointment_Date],
			start_time: plain[Appointment_StartTime],
			end_time: plain[Appointment_EndTime],
			status: plain[Appointment_Status],
			patient: plain.patient,
			doctor: plain.doctor,
			clinic: plain.clinic,
			message: `تعارض في وقت (${labels}) مع موعد قائم (${range})`,
		};
	});
};

/**
 * Find active appointments (SCHEDULED, WAITING, IN_PROGRESS) impacted by an UNAVAILABLE exception.
 */
export const findAffectedAppointments = async (
	db,
	{ doctor_id, date, start_time = null, end_time = null, transaction },
) => {
	const where = {
		[Appointment_DoctorID]: Number(doctor_id),
		[Appointment_Date]: date,
		[Appointment_Status]: { [Op.in]: activeStatuses_Appointment },
	};
	if (start_time !== null && end_time !== null) {
		where[Appointment_StartTime] = { [Op.lt]: end_time };
		where[Appointment_EndTime] = { [Op.gt]: start_time };
	}

	const { [mdlAppointment]: Appointment, [mdlPatient]: Patient, [mdlClinic]: Clinic } = db;
	const rows = await Appointment.findAll({
		where,
		include: [
			{ model: Patient, as: "patient", attributes: [Patient_ID, Patient_FullName, Patient_Phone] },
			{ model: Clinic, as: "clinic", attributes: [Clinic_ID, Clinic_Name] },
		],
		order: [[Appointment_StartTime, "ASC"]],
		transaction,
	});

	return rows.map((row) => {
		const plain = row.toJSON();
		return {
			id: plain[Appointment_ID],
			appointment_date: plain[Appointment_Date],
			start_time: plain[Appointment_StartTime],
			end_time: plain[Appointment_EndTime],
			status: plain[Appointment_Status],
			reason: plain.reason ?? null,
			patient: plain.patient,
			clinic: plain.clinic,
		};
	});
};

/**
 * Full booking evaluation: hard conflicts + doctor schedule availability warnings.
 */
export const evaluateBooking = async (
	db,
	{ date, start_time, end_time, doctor_id, clinic_id, patient_id, excludeId = null, transaction },
) => {
	let conflicts;
	let availResult;
	if (transaction) {
		// Sequential queries on the single pg client bound to this transaction
		conflicts = await findHardConflicts(db, {
			date,
			start_time,
			end_time,
			doctor_id,
			clinic_id,
			patient_id,
			excludeId,
			transaction,
		});
		availResult = await getDoctorAvailability(db, doctor_id, date, { clinicId: clinic_id, transaction });
	} else {
		[conflicts, availResult] = await Promise.all([
			findHardConflicts(db, {
				date,
				start_time,
				end_time,
				doctor_id,
				clinic_id,
				patient_id,
				excludeId,
			}),
			getDoctorAvailability(db, doctor_id, date, { clinicId: clinic_id }),
		]);
	}
	const { availability, clinicsMap } = availResult;

	const availCheck = checkDoctorAvailability({
		availability,
		start_time,
		end_time,
		clinic_id,
		clinicsMap,
	});

	return {
		conflicts,
		schedule_warnings: availCheck.schedule_warnings,
		schedule_note: availCheck.schedule_note,
		availability: stripAvailabilityInternals(availability),
	};
};
