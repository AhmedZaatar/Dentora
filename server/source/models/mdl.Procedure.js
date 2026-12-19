import { mdlProcedure } from "../../../constants/modelNames.js";
import {
	Procedure_ID,
	Procedure_Name,
	Procedure_Category,
	Procedure_DefaultPrice,
	Procedure_IsActive,
} from "../../../constants/FieldsName.js";

const defineProcedure = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlProcedure,
		{
			[Procedure_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[Procedure_Name]: { type: DataTypes.STRING(150), allowNull: false },
			[Procedure_Category]: { type: DataTypes.STRING(80), allowNull: false },
			[Procedure_DefaultPrice]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				defaultValue: 0,
				validate: { min: 0 },
			},
			[Procedure_IsActive]: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
		},
		{
			tableName: "procedures_catalog",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "procedures_catalog_category_idx",
					fields: [Procedure_Category],
				},
				{
					name: "procedures_catalog_is_active_idx",
					fields: [Procedure_IsActive],
				},
			],
		},
	);

	const defineRelation = () => {};

	return [mdlProcedure, model, defineRelation];
};

export default defineProcedure;
