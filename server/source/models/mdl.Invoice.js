import {
	mdlClinic,
	mdlInvoice,
	mdlInvoiceItem,
	mdlPatient,
	mdlPayment,
	mdlTreatmentSession,
	mdlUser,
} from "../../../constants/modelNames.js";
import {
	allStatuses_Invoice,
	Invoice_ClinicID,
	Invoice_CreatedBy,
	Invoice_DiscountUsd,
	Invoice_DoctorID,
	Invoice_ID,
	Invoice_IssueDate,
	Invoice_Notes,
	Invoice_Number,
	Invoice_PaidUsd,
	Invoice_PatientID,
	Invoice_RemainingUsd,
	Invoice_SessionID,
	Invoice_Status,
	Invoice_SubtotalUsd,
	Invoice_TotalUsd,
	Invoice_VoidedAt,
	Invoice_VoidedBy,
	Invoice_VoidReason,
	InvoiceItem_InvoiceID,
	InvoiceStatus_UNPAID,
	Payment_InvoiceID,
} from "../../../constants/FieldsName.js";

const defineInvoice = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlInvoice,
		{
			[Invoice_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[Invoice_Number]: { type: DataTypes.STRING(40), allowNull: false },
			[Invoice_PatientID]: { type: DataTypes.INTEGER, allowNull: false },
			[Invoice_SessionID]: { type: DataTypes.INTEGER, allowNull: true },
			[Invoice_ClinicID]: { type: DataTypes.INTEGER, allowNull: false },
			[Invoice_DoctorID]: { type: DataTypes.INTEGER, allowNull: true },
			[Invoice_IssueDate]: { type: DataTypes.DATEONLY, allowNull: false },
			[Invoice_SubtotalUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				defaultValue: 0,
				validate: { min: 0 },
			},
			[Invoice_DiscountUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				defaultValue: 0,
				validate: { min: 0 },
			},
			[Invoice_TotalUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				defaultValue: 0,
				validate: { min: 0 },
			},
			[Invoice_PaidUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				defaultValue: 0,
				validate: { min: 0 },
			},
			[Invoice_RemainingUsd]: {
				type: DataTypes.DECIMAL(18, 2),
				allowNull: false,
				defaultValue: 0,
				validate: { min: 0 },
			},
			[Invoice_Status]: {
				type: DataTypes.ENUM(...allStatuses_Invoice),
				allowNull: false,
				defaultValue: InvoiceStatus_UNPAID,
			},
			[Invoice_Notes]: { type: DataTypes.TEXT, allowNull: true },
			[Invoice_CreatedBy]: { type: DataTypes.INTEGER, allowNull: true },
			[Invoice_VoidedBy]: { type: DataTypes.INTEGER, allowNull: true },
			[Invoice_VoidedAt]: { type: DataTypes.DATE, allowNull: true },
			[Invoice_VoidReason]: { type: DataTypes.STRING(255), allowNull: true },
		},
		{
			tableName: "invoices",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "invoices_invoice_number_unique",
					unique: true,
					fields: [Invoice_Number],
				},
				{
					name: "invoices_patient_status_idx",
					fields: [Invoice_PatientID, Invoice_Status],
				},
				{
					name: "invoices_clinic_issue_date_idx",
					fields: [Invoice_ClinicID, Invoice_IssueDate],
				},
				{
					name: "invoices_issue_date_idx",
					fields: [Invoice_IssueDate],
				},
				{
					name: "invoices_session_idx",
					fields: [Invoice_SessionID],
				},
			],
		},
	);

	const defineRelation = (models) => {
		model.belongsTo(models[mdlPatient], {
			foreignKey: { name: Invoice_PatientID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "patient",
		});
		model.belongsTo(models[mdlTreatmentSession], {
			foreignKey: { name: Invoice_SessionID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "session",
		});
		model.belongsTo(models[mdlClinic], {
			foreignKey: { name: Invoice_ClinicID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "clinic",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: Invoice_DoctorID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "doctor",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: Invoice_CreatedBy, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "creator",
		});
		model.belongsTo(models[mdlUser], {
			foreignKey: { name: Invoice_VoidedBy, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "voider",
		});
		model.hasMany(models[mdlInvoiceItem], {
			foreignKey: { name: InvoiceItem_InvoiceID, allowNull: false },
			onUpdate: "CASCADE",
			onDelete: "CASCADE",
			as: "items",
		});
		model.hasMany(models[mdlPayment], {
			foreignKey: { name: Payment_InvoiceID, allowNull: true },
			onUpdate: "CASCADE",
			onDelete: "RESTRICT",
			as: "payments",
		});
	};

	return [mdlInvoice, model, defineRelation];
};

export default defineInvoice;
