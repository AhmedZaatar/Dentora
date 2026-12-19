import {
	mdlAppointment,
	mdlClinic,
	mdlInvoice,
	mdlPatient,
	mdlSessionItem,
	mdlTreatmentSession,
	mdlUser,
} from "../../../constants/modelNames.js";
import {
	allStatuses_TreatmentSession,
	Invoice_SessionID,
	SessionItem_SessionID,
	SessionStatus_COMPLETED,
	TreatmentSession_AppointmentID,
	TreatmentSession_ChiefComplaint,
	TreatmentSession_ClinicID,
	TreatmentSession_ClinicalNotes,
	TreatmentSession_CreatedBy,
	TreatmentSession_Diagnosis,
	TreatmentSession_DoctorID,
	TreatmentSession_ID,
	TreatmentSession_PatientID,
	TreatmentSession_SessionDate,
	TreatmentSession_Status,
} from "../../../constants/FieldsName.js";

const defineTreatmentSession = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlTreatmentSession,
		{
			[TreatmentSession_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[TreatmentSession_PatientID]: { type: DataTypes.INTEGER, allowNull: false },
			[TreatmentSession_DoctorID]: { type: DataTypes.INTEGER, allowNull: false },
			[TreatmentSession_ClinicID]: { type: DataTypes.INTEGER, allowNull: false },
			[TreatmentSession_AppointmentID]: { type: DataTypes.INTEGER, allowNull: true },
			[TreatmentSession_SessionDate]: { type: DataTypes.DATEONLY, allowNull: false },
			[TreatmentSession_ChiefComplaint]: { type: DataTypes.STRING(255), allowNull: true },
			[TreatmentSession_Diagnosis]: { type: DataTypes.TEXT, allowNull: true },
			[TreatmentSession_ClinicalNotes]: { type: DataTypes.TEXT, allowNull: true },
			[TreatmentSession_Status]: {
				type: DataTypes.ENUM(...allStatuses_TreatmentSession),
				allowNull: false,
				defaultValue: SessionStatus_COMPLETED,
			},
			[TreatmentSession_CreatedBy]: { type: DataTypes.INTEGER, allowNull: true },
		},
		{
			tableName: "treatment_sessions",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "treatment_sessions_patient_date_idx",
					fields: [TreatmentSession_PatientID, TreatmentSession_SessionDate],
				},
				{
					name: "treatment_sessions_doctor_date_idx",
					fields: [TreatmentSession_DoctorID, TreatmentSession_SessionDate],
				},
				{
					name: "treatment_sessions_clinic_date_idx",
					fields: [TreatmentSession_ClinicID, TreatmentSession_SessionDate],
				},
				{
					name: "treatment_sessions_appointment_idx",
					fields: [TreatmentSession_AppointmentID],
				},
			],
		},
	);

	const defineRelation = (models) => {
		model.belongsTo(models[mdlPatient], {
			foreignKey: { name: TreatmentSession_PatientID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "patient",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: TreatmentSession_DoctorID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "doctor",
		});
		model.belongsTo(models[mdlClinic], {
			foreignKey: { name: TreatmentSession_ClinicID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "clinic",
		});
		model.belongsTo(models[mdlAppointment], {
			foreignKey: { name: TreatmentSession_AppointmentID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "appointment",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: TreatmentSession_CreatedBy, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "creator",
		});
		model.hasMany(models[mdlSessionItem], {
			foreignKey: { name: SessionItem_SessionID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "CASCADE",
			as: "items",
		});
		model.hasMany(models[mdlInvoice], {
			foreignKey: { name: Invoice_SessionID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "invoices",
		});
	};

	return [mdlTreatmentSession, model, defineRelation];
};

export default defineTreatmentSession;
