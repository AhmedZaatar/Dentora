import {
	mdlAppointment,
	mdlPatient,
	mdlProcedure,
	mdlToothRecord,
	mdlUser,
} from "../../../constants/modelNames.js";
import {
	allConditionTypes_ToothRecord,
	allStatuses_ToothRecord,
	ToothRecord_AppointmentID,
	ToothRecord_CompletedAt,
	ToothRecord_ConditionType,
	ToothRecord_CreatedBy,
	ToothRecord_DoctorID,
	ToothRecord_EstimatedPriceUsd,
	ToothRecord_ID,
	ToothRecord_Notes,
	ToothRecord_PatientID,
	ToothRecord_ProcedureID,
	ToothRecord_Status,
	ToothRecord_Surfaces,
	ToothRecord_ToothNumber,
	ToothRecordStatus_EXISTING,
} from "../../../constants/FieldsName.js";

const defineToothRecord = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlToothRecord,
		{
			[ToothRecord_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[ToothRecord_PatientID]: { type: DataTypes.INTEGER, allowNull: false },
			[ToothRecord_ToothNumber]: { type: DataTypes.SMALLINT, allowNull: false },
			[ToothRecord_ConditionType]: {
				type: DataTypes.ENUM(...allConditionTypes_ToothRecord),
				allowNull: false,
			},
			[ToothRecord_Surfaces]: {
				type: DataTypes.JSONB,
				allowNull: false,
				defaultValue: [],
			},
			[ToothRecord_Status]: {
				type: DataTypes.ENUM(...allStatuses_ToothRecord),
				allowNull: false,
				defaultValue: ToothRecordStatus_EXISTING,
			},
			[ToothRecord_ProcedureID]: { type: DataTypes.INTEGER, allowNull: true },
			[ToothRecord_EstimatedPriceUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: true,
				validate: { min: 0 },
			},
			[ToothRecord_DoctorID]: { type: DataTypes.INTEGER, allowNull: true },
			[ToothRecord_AppointmentID]: { type: DataTypes.INTEGER, allowNull: true },
			[ToothRecord_CompletedAt]: { type: DataTypes.DATE, allowNull: true },
			[ToothRecord_Notes]: { type: DataTypes.TEXT, allowNull: true },
			[ToothRecord_CreatedBy]: { type: DataTypes.INTEGER, allowNull: true },
		},
		{
			tableName: "tooth_records",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "tooth_records_patient_tooth_idx",
					fields: [ToothRecord_PatientID, ToothRecord_ToothNumber],
				},
				{
					name: "tooth_records_patient_status_idx",
					fields: [ToothRecord_PatientID, ToothRecord_Status],
				},
				{
					name: "tooth_records_patient_created_at_idx",
					fields: [ToothRecord_PatientID, "created_at"],
				},
			],
		},
	);

	const defineRelation = (models) => {
		model.belongsTo(models[mdlPatient], {
			foreignKey: { name: ToothRecord_PatientID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "patient",
		});
		model.belongsTo(models[mdlProcedure], {
			foreignKey: { name: ToothRecord_ProcedureID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "procedure",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: ToothRecord_DoctorID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "doctor",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: ToothRecord_CreatedBy, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "creator",
		});
		model.belongsTo(models[mdlAppointment], {
			foreignKey: { name: ToothRecord_AppointmentID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "appointment",
		});
	};

	return [mdlToothRecord, model, defineRelation];
};

export default defineToothRecord;
