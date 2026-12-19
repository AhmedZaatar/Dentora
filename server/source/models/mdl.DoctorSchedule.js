import { mdlClinic, mdlDoctorSchedule, mdlUser } from "../../../constants/modelNames.js";
import {
	DoctorSchedule_ClinicID,
	DoctorSchedule_DayOfWeek,
	DoctorSchedule_DoctorID,
	DoctorSchedule_EndTime,
	DoctorSchedule_ID,
	DoctorSchedule_IsActive,
	DoctorSchedule_StartTime,
} from "../../../constants/FieldsName.js";

const defineDoctorSchedule = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlDoctorSchedule,
		{
			[DoctorSchedule_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[DoctorSchedule_DoctorID]: { type: DataTypes.INTEGER, allowNull: false },
			[DoctorSchedule_ClinicID]: { type: DataTypes.INTEGER, allowNull: true },
			[DoctorSchedule_DayOfWeek]: {
				type: DataTypes.SMALLINT,
				allowNull: false,
				validate: { min: 0, max: 6 },
			},
			[DoctorSchedule_StartTime]: { type: DataTypes.TIME, allowNull: false },
			[DoctorSchedule_EndTime]: { type: DataTypes.TIME, allowNull: false },
			[DoctorSchedule_IsActive]: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
		},
		{
			tableName: "doctor_schedules",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "doctor_schedules_doctor_day_active_idx",
					fields: [DoctorSchedule_DoctorID, DoctorSchedule_DayOfWeek, DoctorSchedule_IsActive],
				},
			],
		},
	);

	const defineRelation = (models) => {
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: DoctorSchedule_DoctorID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "CASCADE",
			as: "doctor",
		});
		model.belongsTo(models[mdlClinic], {
			foreignKey: { name: DoctorSchedule_ClinicID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "clinic",
		});
	};

	return [mdlDoctorSchedule, model, defineRelation];
};

export default defineDoctorSchedule;
