import {
	mdlProcedure,
	mdlSessionItem,
	mdlToothRecord,
	mdlTreatmentSession,
} from "../../../constants/modelNames.js";
import {
	SessionItem_Description,
	SessionItem_DiscountUsd,
	SessionItem_ID,
	SessionItem_LineTotalUsd,
	SessionItem_Notes,
	SessionItem_ProcedureID,
	SessionItem_Quantity,
	SessionItem_SessionID,
	SessionItem_ToothNumber,
	SessionItem_ToothRecordID,
	SessionItem_UnitPriceUsd,
} from "../../../constants/FieldsName.js";

const defineSessionItem = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlSessionItem,
		{
			[SessionItem_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[SessionItem_SessionID]: { type: DataTypes.INTEGER, allowNull: false },
			[SessionItem_ProcedureID]: { type: DataTypes.INTEGER, allowNull: true },
			[SessionItem_ToothRecordID]: { type: DataTypes.INTEGER, allowNull: true },
			[SessionItem_ToothNumber]: { type: DataTypes.SMALLINT, allowNull: true },
			[SessionItem_Description]: { type: DataTypes.STRING(200), allowNull: false },
			[SessionItem_Quantity]: {
				type: DataTypes.INTEGER,
				allowNull: false,
				defaultValue: 1,
				validate: { min: 1 },
			},
			[SessionItem_UnitPriceUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				validate: { min: 0 },
			},
			[SessionItem_DiscountUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				defaultValue: 0,
				validate: { min: 0 },
			},
			[SessionItem_LineTotalUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				validate: { min: 0 },
			},
			[SessionItem_Notes]: { type: DataTypes.STRING(255), allowNull: true },
		},
		{
			tableName: "session_items",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "session_items_session_idx",
					fields: [SessionItem_SessionID],
				},
				{
					name: "session_items_tooth_record_idx",
					fields: [SessionItem_ToothRecordID],
				},
			],
		},
	);

	const defineRelation = (models) => {
		model.belongsTo(models[mdlTreatmentSession], {
			foreignKey: { name: SessionItem_SessionID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "CASCADE",
			as: "session",
		});
		model.belongsTo(models[mdlProcedure], {
			foreignKey: { name: SessionItem_ProcedureID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "procedure",
		});
		model.belongsTo(models[mdlToothRecord], {
			foreignKey: { name: SessionItem_ToothRecordID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "toothRecord",
		});
	};

	return [mdlSessionItem, model, defineRelation];
};

export default defineSessionItem;
