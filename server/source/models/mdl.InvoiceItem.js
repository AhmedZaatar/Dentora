import { mdlInvoice, mdlInvoiceItem, mdlProcedure } from "../../../constants/modelNames.js";
import {
	InvoiceItem_Description,
	InvoiceItem_DiscountUsd,
	InvoiceItem_ID,
	InvoiceItem_InvoiceID,
	InvoiceItem_LineTotalUsd,
	InvoiceItem_Notes,
	InvoiceItem_ProcedureID,
	InvoiceItem_Quantity,
	InvoiceItem_ToothNumber,
	InvoiceItem_UnitPriceUsd,
} from "../../../constants/FieldsName.js";

const defineInvoiceItem = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlInvoiceItem,
		{
			[InvoiceItem_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[InvoiceItem_InvoiceID]: { type: DataTypes.INTEGER, allowNull: false },
			[InvoiceItem_ProcedureID]: { type: DataTypes.INTEGER, allowNull: true },
			[InvoiceItem_ToothNumber]: { type: DataTypes.SMALLINT, allowNull: true },
			[InvoiceItem_Description]: { type: DataTypes.STRING(200), allowNull: false },
			[InvoiceItem_Quantity]: {
				type: DataTypes.INTEGER,
				allowNull: false,
				defaultValue: 1,
				validate: { min: 1 },
			},
			[InvoiceItem_UnitPriceUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				validate: { min: 0 },
			},
			[InvoiceItem_DiscountUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				defaultValue: 0,
				validate: { min: 0 },
			},
			[InvoiceItem_LineTotalUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				validate: { min: 0 },
			},
			[InvoiceItem_Notes]: { type: DataTypes.STRING(255), allowNull: true },
		},
		{
			tableName: "invoice_items",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "invoice_items_invoice_idx",
					fields: [InvoiceItem_InvoiceID],
				},
			],
		},
	);

	const defineRelation = (models) => {
		model.belongsTo(models[mdlInvoice], {
			foreignKey: { name: InvoiceItem_InvoiceID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "CASCADE",
			as: "invoice",
		});
		model.belongsTo(models[mdlProcedure], {
			foreignKey: { name: InvoiceItem_ProcedureID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "procedure",
		});
	};

	return [mdlInvoiceItem, model, defineRelation];
};

export default defineInvoiceItem;
