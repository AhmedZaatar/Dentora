import {
	mdlClinic,
	mdlCurrency,
	mdlInvoice,
	mdlPatient,
	mdlPayment,
	mdlUser,
} from "../../../constants/modelNames.js";
import {
	allMethods_Payment,
	allTypes_Payment,
	Currency_Code,
	Payment_AmountOriginal,
	Payment_AmountUsd,
	Payment_ClinicID,
	Payment_CurrencyCode,
	Payment_Date,
	Payment_ExchangeRateSnapshot,
	Payment_ID,
	Payment_InvoiceID,
	Payment_IsVoid,
	Payment_Method,
	Payment_Notes,
	Payment_PatientID,
	Payment_ReceiptNumber,
	Payment_ReceivedBy,
	Payment_Type,
	Payment_VoidedAt,
	Payment_VoidedBy,
	Payment_VoidReason,
	PaymentMethod_CASH,
	PaymentType_PAYMENT,
} from "../../../constants/FieldsName.js";

const definePayment = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlPayment,
		{
			[Payment_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[Payment_ReceiptNumber]: { type: DataTypes.STRING(40), allowNull: false },
			[Payment_PatientID]: { type: DataTypes.INTEGER, allowNull: false },
			[Payment_InvoiceID]: { type: DataTypes.INTEGER, allowNull: true },
			[Payment_ClinicID]: { type: DataTypes.INTEGER, allowNull: false },
			[Payment_Type]: {
				type: DataTypes.ENUM(...allTypes_Payment),
				allowNull: false,
				defaultValue: PaymentType_PAYMENT,
			},
			[Payment_Method]: {
				type: DataTypes.ENUM(...allMethods_Payment),
				allowNull: false,
				defaultValue: PaymentMethod_CASH,
			},
			[Payment_CurrencyCode]: { type: DataTypes.STRING(10), allowNull: false },
			[Payment_AmountOriginal]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				validate: { min: 0.01 },
			},
			[Payment_ExchangeRateSnapshot]: {
				type: DataTypes.DECIMAL(18, 6),
				allowNull: false,
			},
			[Payment_AmountUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				validate: { min: 0.01 },
			},
			[Payment_Date]: { type: DataTypes.DATEONLY, allowNull: false },
			[Payment_Notes]: { type: DataTypes.TEXT, allowNull: true },
			[Payment_IsVoid]: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
			[Payment_VoidedBy]: { type: DataTypes.INTEGER, allowNull: true },
			[Payment_VoidedAt]: { type: DataTypes.DATE, allowNull: true },
			[Payment_VoidReason]: { type: DataTypes.STRING(255), allowNull: true },
			[Payment_ReceivedBy]: { type: DataTypes.INTEGER, allowNull: true },
		},
		{
			tableName: "payments",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "payments_receipt_number_unique",
					unique: true,
					fields: [Payment_ReceiptNumber],
				},
				{
					name: "payments_patient_date_idx",
					fields: [Payment_PatientID, Payment_Date],
				},
				{
					name: "payments_invoice_void_idx",
					fields: [Payment_InvoiceID, Payment_IsVoid],
				},
				{
					name: "payments_clinic_date_void_idx",
					fields: [Payment_ClinicID, Payment_Date, Payment_IsVoid],
				},
				{
					name: "payments_date_void_idx",
					fields: [Payment_Date, Payment_IsVoid],
				},
			],
		},
	);

	const defineRelation = (models) => {
		model.belongsTo(models[mdlPatient], {
			foreignKey: { name: Payment_PatientID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "patient",
		});
		model.belongsTo(models[mdlInvoice], {
			foreignKey: { name: Payment_InvoiceID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "invoice",
		});
		model.belongsTo(models[mdlClinic], {
			foreignKey: { name: Payment_ClinicID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "clinic",
		});
		model.belongsTo(models[mdlCurrency], {
			foreignKey: { name: Payment_CurrencyCode, allowNull: false },
			targetKey: Currency_Code,
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "currency",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: Payment_ReceivedBy, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "receiver",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: Payment_VoidedBy, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "voider",
		});
	};

	return [mdlPayment, model, defineRelation];
};

export default definePayment;
