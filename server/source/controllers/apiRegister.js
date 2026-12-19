import * as User from "./api.User.js";
import * as Clinic from "./api.Clinic.js";
import * as Currency from "./api.Currency.js";
import * as Procedure from "./api.Procedure.js";
import * as Patient from "./api.Patient.js";
import * as Appointment from "./api.Appointment.js";
import * as DoctorSchedule from "./api.DoctorSchedule.js";
import * as Odontogram from "./api.Odontogram.js";
import * as TreatmentSession from "./api.TreatmentSession.js";
import * as Billing from "./api.Billing.js";
import * as Auth from "./authentication/api.Auth.js";
import * as Architecture from "./authentication/api.Architecture.js";
import {
	St_FORBIDDEN,
	St_INTERNAL_SERVER_ERROR,
	St_NOT_FOUND,
	St_UNAUTHORIZED,
} from "../../../constants/HttpStatus.js";
import { sendError } from "./authentication/helper.js";

const controllers = [
	User,
	Clinic,
	Currency,
	Procedure,
	Patient,
	Appointment,
	DoctorSchedule,
	Odontogram,
	TreatmentSession,
	Billing,
	Auth,
	Architecture,
];

const permissionCheck = (method, resourceName, action) => async (req, res) => {
	try {
		if (!req.context) {
			return sendError(res, St_FORBIDDEN, "No context available");
		}

		if (!req.context.hasPermission(resourceName, action)) {
			if (!req.context.user) {
				return sendError(res, St_UNAUTHORIZED, "Authentication required");
			}
			return sendError(res, St_FORBIDDEN, "Access denied");
		}

		await method(req, res);
	} catch (error) {
		console.error(error);
		return sendError(res, St_INTERNAL_SERVER_ERROR, "Internal server error");
	}
};

const handleGetOne = (method, resourceName) => async (req, res) => {
	const id = req.params.id;
	if (!id) return sendError(res, St_NOT_FOUND, "ID not provided");
	await permissionCheck(async () => method(id, req, res), resourceName, "getOne")(req, res);
};

const handleGetSlice = (method, resourceName) => async (req, res) => {
	const { offset, limit, filter } = req.query;
	const parsedOffset = parseInt(offset, 10) || 0;
	const parsedLimit = parseInt(limit, 10) || 10;

	const params = { parsedOffset, parsedLimit, filter };

	await permissionCheck(() => method(params, req, res), resourceName, "getSlice")(req, res);
};

const handleGetAll = (method, resourceName) => async (req, res) => {
	const params = req.query;
	await permissionCheck(() => method(req, res, params), resourceName, "getAll")(req, res);
};

export default function registerAPIs(app) {
	controllers.forEach((api) => {
		if (!api.subapi) throw new Error("subapi is not defined");

		const basePath = `/${api.subapi}`;

		if (typeof api.register === "function") {
			api.register(app, permissionCheck);
		}

		if (typeof api.getSlice === "function") {
			app.get(`${basePath}/slice`, handleGetSlice(api.getSlice, api.subapi));
		}

		if (typeof api.getAll === "function") {
			app.get(`${basePath}/all`, handleGetAll(api.getAll, api.subapi));
		}

		if (typeof api.getOne === "function") {
			app.get(`${basePath}/:id`, handleGetOne(api.getOne, api.subapi));
		}

		if (typeof api.get === "function") {
			app.get(`${basePath}`, permissionCheck(api.get, api.subapi, "get"));
		}

		if (typeof api.post === "function") {
			app.post(`${basePath}`, permissionCheck(api.post, api.subapi, "post"));
		}

		if (typeof api.put === "function") {
			app.put(`${basePath}`, permissionCheck(api.put, api.subapi, "put"));
		}

		const deleteMethod = api.delete || api.remove;

		if (typeof deleteMethod === "function") {
			app.delete(`${basePath}`, permissionCheck(deleteMethod, api.subapi, "delete"));
		}

		if (typeof api.patch === "function") {
			app.patch(`${basePath}`, permissionCheck(api.patch, api.subapi, "patch"));
		}
	});
}
