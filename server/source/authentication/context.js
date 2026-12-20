import {
	View_Dashboard,
	View_Appointments,
	View_Patients,
	View_PatientProfile,
	View_Billing,
	View_Procedures,
	View_Clinics,
	View_UsersManagement,
	View_Settings,
} from "../../../constants/Forms.js";
import { mdlClinic, mdlUser } from "../../../constants/modelNames.js";
import { Role_ADMIN, Role_DOCTOR, Role_RECEPTIONIST } from "../../../constants/user.js";
import {
	Api_Appointment,
	Api_Architecture,
	Api_Auth,
	Api_Billing,
	Api_Clinic,
	Api_Currency,
	Api_DoctorSchedule,
	Api_Odontogram,
	Api_Patient,
	Api_Procedure,
	Api_TreatmentSession,
	Api_User,
} from "../../../constants/SubApi.js";
import {
	Clinic_ID,
	Clinic_IsActive,
	Clinic_Name,
	User_ID,
	User_IsActive,
	User_Role,
} from "../../../constants/FieldsName.js";
import {
	getTokenPayloadFromReq,
	SAFE_USER_ATTRIBUTES,
	sanitizeUser,
} from "../controllers/authentication/helper.js";

export const adminRules = {
	[View_Dashboard]: { open: true },
	[View_Appointments]: { open: true },
	[View_Patients]: { open: true },
	[View_PatientProfile]: { open: true },
	[View_Billing]: { open: true },
	[View_Procedures]: { open: true },
	[View_Clinics]: { open: true },
	[View_UsersManagement]: { open: true },
	[View_Settings]: { open: true },
	[Api_Architecture]: { get: true },
	[Api_Auth]: { login: true, me: true },
	[Api_User]: {
		get: true,
		getAll: true,
		getOne: true,
		post: true,
		put: true,
		patch: true,
		changePassword: true,
		delete: true,
	},
	[Api_Clinic]: { get: true, getOne: true, post: true, put: true, patch: true },
	[Api_Currency]: { get: true, post: true, put: true, patch: true },
	[Api_Procedure]: { get: true, getOne: true, post: true, put: true, patch: true },
	[Api_Patient]: { get: true, getOne: true, post: true, put: true, patch: true, delete: true },
	[Api_Appointment]: {
		get: true,
		getOne: true,
		summary: true,
		checkConflict: true,
		post: true,
		put: true,
		reschedule: true,
		updateStatus: true,
	},
	[Api_DoctorSchedule]: {
		get: true,
		availability: true,
		putWeekly: true,
		getExceptions: true,
		postException: true,
		putException: true,
		deleteException: true,
	},
	[Api_Odontogram]: {
		meta: true,
		getPatient: true,
		getTooth: true,
		createRecord: true,
		bulkCreate: true,
		updateRecord: true,
		updateStatus: true,
		deleteRecord: true,
	},
	[Api_TreatmentSession]: {
		get: true,
		getOne: true,
		post: true,
		put: true,
		cancel: true,
	},
	[Api_Billing]: {
		getInvoices: true,
		getInvoice: true,
		createInvoice: true,
		voidInvoice: true,
		getPayments: true,
		createPayment: true,
		createRefund: true,
		voidPayment: true,
		getPatientLedger: true,
		getCashbox: true,
	},
};

export const receptionistRules = {
	[View_Dashboard]: { open: true },
	[View_Appointments]: { open: true },
	[View_Patients]: { open: true },
	[View_PatientProfile]: { open: true },
	[View_Billing]: { open: true },
	[View_Procedures]: { open: true },
	[Api_Architecture]: { get: true },
	[Api_Auth]: { login: true, me: true },
	[Api_User]: { get: true, getOne: true, changePassword: true },
	[Api_Clinic]: { get: true },
	[Api_Currency]: { get: true },
	[Api_Procedure]: { get: true, getOne: true },
	[Api_Patient]: { get: true, getOne: true, post: true, put: true },
	[Api_Appointment]: {
		get: true,
		getOne: true,
		summary: true,
		checkConflict: true,
		post: true,
		put: true,
		reschedule: true,
		updateStatus: true,
	},
	[Api_DoctorSchedule]: {
		get: true,
		availability: true,
		getExceptions: true,
		postException: true,
		putException: true,
		deleteException: true,
	},
	[Api_Odontogram]: {
		meta: true,
		getPatient: true,
		getTooth: true,
	},
	[Api_TreatmentSession]: {
		get: true,
		getOne: true,
	},
	[Api_Billing]: {
		getInvoices: true,
		getInvoice: true,
		createInvoice: true,
		getPayments: true,
		createPayment: true,
		getPatientLedger: true,
		getCashbox: true,
	},
};

export const doctorRules = {
	[View_Dashboard]: { open: true },
	[View_Appointments]: { open: true },
	[View_Patients]: { open: true },
	[View_PatientProfile]: { open: true },
	[View_Procedures]: { open: true },
	[Api_Architecture]: { get: true },
	[Api_Auth]: { login: true, me: true },
	[Api_User]: { get: true, getOne: true, changePassword: true },
	[Api_Clinic]: { get: true },
	[Api_Currency]: { get: true },
	[Api_Procedure]: { get: true, getOne: true },
	[Api_Patient]: { get: true, getOne: true },
	[Api_Appointment]: {
		get: true,
		getOne: true,
		summary: true,
		updateStatus: true,
	},
	[Api_DoctorSchedule]: {
		get: true,
		availability: true,
		getExceptions: true,
	},
	[Api_Odontogram]: {
		meta: true,
		getPatient: true,
		getTooth: true,
		createRecord: true,
		bulkCreate: true,
		updateRecord: true,
		updateStatus: true,
		deleteRecord: true,
	},
	[Api_TreatmentSession]: {
		get: true,
		getOne: true,
		post: true,
		put: true,
		cancel: true,
	},
	[Api_Billing]: {
		getInvoices: true,
		getInvoice: true,
		getPatientLedger: true,
	},
};

export const guestRules = {
	[Api_Architecture]: { get: true },
	[Api_Auth]: { login: true },
};

const ROLE_RULES_MAP = {
	[Role_ADMIN]: adminRules,
	[Role_DOCTOR]: doctorRules,
	[Role_RECEPTIONIST]: receptionistRules,
};

class Context {
	#rules;
	#user;

	constructor(rules, user = null) {
		this.#rules = rules;
		this.#user = user;
	}

	hasPermission(resource, method) {
		if (!this.#rules) return false;
		const res = this.#rules[resource];
		if (!res) return false;
		return Boolean(res[method]);
	}

	get isAdmin() {
		return this.#user?.[User_Role] === Role_ADMIN;
	}

	get rules() {
		return this.#rules;
	}

	get user() {
		return this.#user;
	}
}

export default async function assignContext(req, res, next) {
	try {
		const payload = getTokenPayloadFromReq(req);
		let rules = guestRules;
		let userObj = null;

		const userId = payload?.sub ? Number(payload.sub) : null;
		if (userId && Number.isInteger(userId) && userId > 0) {
			const User = req.app.locals.db[mdlUser];
			const Clinic = req.app.locals.db[mdlClinic];
			const foundUser = await User.findOne({
				where: { [User_ID]: userId },
				attributes: SAFE_USER_ATTRIBUTES,
				include: [
					{
						model: Clinic,
						as: "defaultClinic",
						attributes: [Clinic_ID, Clinic_Name, Clinic_IsActive],
					},
				],
			});

			if (foundUser && foundUser[User_IsActive] === true) {
				userObj = sanitizeUser(foundUser);
				rules = ROLE_RULES_MAP[foundUser[User_Role]] || guestRules;
			}
		}

		req.context = new Context(rules, userObj);
		next();
	} catch (error) {
		next(error);
	}
}
