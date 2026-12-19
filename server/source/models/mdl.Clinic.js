import { mdlClinic, mdlUser } from "../../../constants/modelNames.js";
import {
	Clinic_ID,
	Clinic_Name,
	Clinic_IsActive,
	User_DefaultClinicID,
} from "../../../constants/FieldsName.js";

const defineClinic = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlClinic,
		{
			[Clinic_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[Clinic_Name]: { type: DataTypes.STRING(150), allowNull: false },
			[Clinic_IsActive]: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
		},
		{
			tableName: "clinics",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
		},
	);

	const defineRelation = (models) => {
		model.hasMany(models[mdlUser], {
			foreignKey: User_DefaultClinicID,
			as: "users",
		});
	};

	return [mdlClinic, model, defineRelation];
};

export default defineClinic;
