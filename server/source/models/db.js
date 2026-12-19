import { Sequelize, DataTypes } from "sequelize";
import systemRecords from "./systemRecords.js";

const dbModels = [
	import("./mdl.Clinic.js"),
	import("./mdl.User.js"),
	import("./mdl.Currency.js"),
	import("./mdl.Procedure.js"),
	import("./mdl.Patient.js"),
	import("./mdl.Appointment.js"),
	import("./mdl.DoctorSchedule.js"),
	import("./mdl.DoctorScheduleException.js"),
	import("./mdl.ToothRecord.js"),
	import("./mdl.TreatmentSession.js"),
	import("./mdl.SessionItem.js"),
	import("./mdl.Invoice.js"),
	import("./mdl.InvoiceItem.js"),
	import("./mdl.Payment.js"),
];

const migrateUsersEmailToUsername = async (sequelize) => {
	let tableDesc;
	try {
		tableDesc = await sequelize.getQueryInterface().describeTable("users");
	} catch {
		return;
	}

	if (!tableDesc?.email) return;

	if (!tableDesc.username) {
		await sequelize.query('ALTER TABLE "users" ADD COLUMN "username" VARCHAR(60);');
		await sequelize.query(
			`UPDATE "users" SET "username" = 'admin' WHERE "username" IS NULL AND "role" = 'ADMIN';`,
		);
		await sequelize.query(
			`UPDATE "users" SET "username" = LOWER(SPLIT_PART("email", '@', 1)) || '_' || "id" WHERE "username" IS NULL;`,
		);
		await sequelize.query('ALTER TABLE "users" ALTER COLUMN "username" SET NOT NULL;');
	}

	await sequelize.query('DROP INDEX IF EXISTS "users_email_unique";');
	await sequelize.query('ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_email_unique";');
	await sequelize.query('ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_email_key";');
	await sequelize.query('ALTER TABLE "users" DROP COLUMN IF EXISTS "email";');
};

const connect = async () => {
	const dbName = process.env.DB_NAME || process.env.DB_DATABASE;
	const sequelize = new Sequelize(dbName, process.env.DB_USER, process.env.DB_PASSWORD, {
		host: process.env.DB_SERVER || "localhost",
		dialect: process.env.DB_DIALECT || "postgres",
		port: Number(process.env.DB_PORT) || 5432,
		logging: false,
		pool: {
			max: 10,
			min: 0,
			acquire: 30000,
			idle: 10000,
		},
	});

	const models = { sequelize };
	const relations = [];

	const modules = await Promise.all(dbModels);

	for (const mod of modules) {
		const defineFunc = mod.default;
		if (!defineFunc || typeof defineFunc !== "function") {
			throw new Error("Model module does not export a default define function");
		}

		const [name, model, defineRelation] = defineFunc(sequelize, DataTypes);

		if (!name || !model) {
			throw new Error("Model name or definition is missing");
		}

		if (models[name]) {
			throw new Error(`Model ${name} was already registered`);
		}

		models[name] = model;

		if (defineRelation) {
			if (typeof defineRelation !== "function") {
				throw new Error("defineRelation is not a function");
			}
			relations.push(defineRelation);
		}
	}

	await Promise.all(relations.map((fn) => fn(models)));

	await sequelize.authenticate();
	if (process.env.DB_SYNC === "true" || process.env.DB_SYNC === "1") {
		await migrateUsersEmailToUsername(sequelize);
		await sequelize.sync({ alter: true });
		await systemRecords(models);
	}

	return models;
};

export default connect;
