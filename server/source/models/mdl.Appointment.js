import { mdlAppointment, mdlClinic, mdlPatient, mdlUser } from "../../../constants/modelNames.js";
import {
	allStatuses_Appointment,
	Appointment_ClinicID,
	Appointment_CreatedBy,
	Appointment_Date,
	Appointment_DoctorID,
	Appointment_EndTime,
	Appointment_ID,
	Appointment_Notes,
	Appointment_PatientID,
	Appointment_Reason,
	Appointment_StartTime,
	Appointment_Status,
	AppointmentStatus_SCHEDULED,
} from "../../../constants/FieldsName.js";

const defineAppointment = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlAppointment,
		{
			[Appointment_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[Appointment_PatientID]: { type: DataTypes.INTEGER, allowNull: false },
			[Appointment_DoctorID]: { type: DataTypes.INTEGER, allowNull: false },
			[Appointment_ClinicID]: { type: DataTypes.INTEGER, allowNull: false },
			[Appointment_Date]: { type: DataTypes.DATEONLY, allowNull: false },
			[Appointment_StartTime]: { type: DataTypes.TIME, allowNull: false },
			[Appointment_EndTime]: { type: DataTypes.TIME, allowNull: false },
			[Appointment_Status]: {
				type: DataTypes.ENUM(...allStatuses_Appointment),
				allowNull: false,
				defaultValue: AppointmentStatus_SCHEDULED,
			},
			[Appointment_Reason]: { type: DataTypes.STRING(120), allowNull: true },
			[Appointment_Notes]: { type: DataTypes.TEXT, allowNull: true },
			[Appointment_CreatedBy]: { type: DataTypes.INTEGER, allowNull: true },
		},
		{
			tableName: "appointments",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "appointments_date_doctor_idx",
					fields: [Appointment_Date, Appointment_DoctorID],
				},
				{
					name: "appointments_date_clinic_idx",
					fields: [Appointment_Date, Appointment_ClinicID],
				},
				{
					name: "appointments_patient_date_idx",
					fields: [Appointment_PatientID, Appointment_Date],
				},
			],
		},
	);

	const defineRelation = (models) => {
		model.belongsTo(models[mdlPatient], {
			foreignKey: { name: Appointment_PatientID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "patient",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: Appointment_DoctorID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "doctor",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: Appointment_CreatedBy, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "creator",
		});
		model.belongsTo(models[mdlClinic], {
			foreignKey: { name: Appointment_ClinicID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "clinic",
		});
	};

	return [mdlAppointment, model, defineRelation];
};

export default defineAppointment;
