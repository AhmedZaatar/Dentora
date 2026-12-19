import { mdlPatient } from "../../../constants/modelNames.js";
import {
	Patient_ID,
	Patient_FullName,
	Patient_Phone,
	Patient_Gender,
	Patient_BirthDate,
	Patient_MedicalNotes,
	Patient_IsActive,
	allGenders_Patient,
} from "../../../constants/FieldsName.js";

const definePatient = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlPatient,
		{
			[Patient_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[Patient_FullName]: { type: DataTypes.STRING(150), allowNull: false },
			[Patient_Phone]: { type: DataTypes.STRING(30), allowNull: false },
			[Patient_Gender]: {
				type: DataTypes.ENUM(...allGenders_Patient),
				allowNull: true,
			},
			[Patient_BirthDate]: { type: DataTypes.DATEONLY, allowNull: true },
			[Patient_MedicalNotes]: { type: DataTypes.TEXT, allowNull: true },
			[Patient_IsActive]: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
		},
		{
			tableName: "patients",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "patients_phone_idx",
					fields: [Patient_Phone],
				},
				{
					name: "patients_full_name_idx",
					fields: [Patient_FullName],
				},
			],
		},
	);

	const defineRelation = () => {};

	return [mdlPatient, model, defineRelation];
};

export default definePatient;
