import { QueryTypes } from "sequelize";
import { Invoice_Number, Payment_ReceiptNumber } from "../../../../constants/FieldsName.js";
import { mdlInvoice, mdlPayment } from "../../../../constants/modelNames.js";

/**
 * Acquire a PostgreSQL transaction-scoped advisory lock for all billing mutations of a specific patient.
 * Always call this BEFORE sequence locks to guarantee deterministic lock ordering and prevent deadlocks.
 */
export const acquirePatientBillingLock = async (sequelize, patientId, transaction) => {
	if (!transaction) {
		throw new Error("acquirePatientBillingLock requires an active transaction");
	}
	await sequelize.query("SELECT pg_advisory_xact_lock(hashtext(:lockKey))", {
		replacements: { lockKey: `billing:patient:${Number(patientId)}` },
		transaction,
	});
};

const extractYear = (dateStr) => {
	if (typeof dateStr === "string" && /^\d{4}/.test(dateStr.trim())) {
		return dateStr.trim().slice(0, 4);
	}
	return String(new Date().getFullYear());
};

const generateSequentialCode = async ({
	sequelize,
	tableName,
	columnName,
	prefix,
	year,
	lockScope,
	transaction,
}) => {
	if (!transaction) {
		throw new Error("generateSequentialCode requires an active transaction");
	}

	await sequelize.query("SELECT pg_advisory_xact_lock(hashtext(:lockKey))", {
		replacements: { lockKey: `billing:seq:${lockScope}:${year}` },
		transaction,
	});

	const regexPattern = `^${prefix}-${year}-([0-9]+)$`;
	const likePattern = `${prefix}-${year}-%`;

	const rows = await sequelize.query(
		`SELECT COALESCE(MAX(CAST(SUBSTRING("${columnName}" FROM :regexPattern) AS INTEGER)), 0) AS max_seq
		 FROM "${tableName}"
		 WHERE "${columnName}" LIKE :likePattern`,
		{
			replacements: { regexPattern, likePattern },
			type: QueryTypes.SELECT,
			transaction,
		},
	);

	const maxSeq = Number(rows?.[0]?.max_seq) || 0;
	const nextSeq = maxSeq + 1;
	return `${prefix}-${year}-${String(nextSeq).padStart(4, "0")}`;
};

/**
 * Generate atomic gap-free invoice number formatted as INV-YYYY-XXXX (e.g. INV-2026-0001).
 */
export const generateInvoiceNumber = async (db, issueDate, transaction) => {
	const year = extractYear(issueDate);
	const tableName = db[mdlInvoice].getTableName();
	return generateSequentialCode({
		sequelize: db.sequelize,
		tableName,
		columnName: Invoice_Number,
		prefix: "INV",
		year,
		lockScope: "invoice",
		transaction,
	});
};

/**
 * Generate atomic gap-free payment receipt number formatted as RCP-YYYY-XXXX (e.g. RCP-2026-0001).
 */
export const generateReceiptNumber = async (db, paymentDate, transaction) => {
	const year = extractYear(paymentDate);
	const tableName = db[mdlPayment].getTableName();
	return generateSequentialCode({
		sequelize: db.sequelize,
		tableName,
		columnName: Payment_ReceiptNumber,
		prefix: "RCP",
		year,
		lockScope: "payment",
		transaction,
	});
};
