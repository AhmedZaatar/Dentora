import { mdlClinic, mdlDoctorScheduleException, mdlUser } from "../../../constants/modelNames.js";
import {
	allTypes_DoctorScheduleException,
	DoctorScheduleException_ClinicID,
	DoctorScheduleException_CreatedBy,
	DoctorScheduleException_DoctorID,
	DoctorScheduleException_EndTime,
	DoctorScheduleException_ExceptionDate,
	DoctorScheduleException_ID,
	DoctorScheduleException_Reason,
	DoctorScheduleException_StartTime,
	DoctorScheduleException_Type,
} from "../../../constants/FieldsName.js";

const defineDoctorScheduleException = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlDoctorScheduleException,
		{
			[DoctorScheduleException_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[DoctorScheduleException_DoctorID]: { type: DataTypes.INTEGER, allowNull: false },
			[DoctorScheduleException_ClinicID]: { type: DataTypes.INTEGER, allowNull: true },
			[DoctorScheduleException_ExceptionDate]: { type: DataTypes.DATEONLY, allowNull: false },
			[DoctorScheduleException_Type]: {
				type: DataTypes.ENUM(...allTypes_DoctorScheduleException),
				allowNull: false,
			},
			[DoctorScheduleException_StartTime]: { type: DataTypes.TIME, allowNull: true },
			[DoctorScheduleException_EndTime]: { type: DataTypes.TIME, allowNull: true },
			[DoctorScheduleException_Reason]: { type: DataTypes.STRING(200), allowNull: true },
			[DoctorScheduleException_CreatedBy]: { type: DataTypes.INTEGER, allowNull: true },
		},
		{
			tableName: "doctor_schedule_exceptions",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "doctor_schedule_exceptions_doctor_date_idx",
					fields: [DoctorScheduleException_DoctorID, DoctorScheduleException_ExceptionDate],
				},
			],
		},
	);

	const defineRelation = (models) => {
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: DoctorScheduleException_DoctorID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "CASCADE",
			as: "doctor",
		});
		model.belongsTo(models[mdlClinic], {
			foreignKey: { name: DoctorScheduleException_ClinicID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "clinic",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: DoctorScheduleException_CreatedBy, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "creator",
		});
	};

	return [mdlDoctorScheduleException, model, defineRelation];
};

export default defineDoctorScheduleException;
