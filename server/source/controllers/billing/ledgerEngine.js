import { Op } from "sequelize";
import {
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
	InvoiceItem_Description,
	InvoiceItem_DiscountUsd,
	InvoiceItem_InvoiceID,
	InvoiceItem_LineTotalUsd,
	InvoiceItem_Notes,
	InvoiceItem_ProcedureID,
	InvoiceItem_Quantity,
	InvoiceItem_ToothNumber,
	InvoiceItem_UnitPriceUsd,
	InvoiceStatus_PAID,
	InvoiceStatus_PARTIAL,
	InvoiceStatus_UNPAID,
	InvoiceStatus_VOID,
	Payment_AmountUsd,
	Payment_ID,
	Payment_InvoiceID,
	Payment_IsVoid,
	Payment_PatientID,
	Payment_Type,
	PaymentType_PAYMENT,
	PaymentType_REFUND,
	Procedure_DefaultPrice,
	Procedure_ID,
	Procedure_Name,
	ToothRecord_ID,
	ToothRecord_PatientID,
	ToothRecord_Status,
	ToothRecord_ToothNumber,
} from "../../../../constants/FieldsName.js";
import { St_BAD_REQUEST } from "../../../../constants/HttpStatus.js";
import {
	mdlInvoice,
	mdlInvoiceItem,
	mdlPayment,
	mdlProcedure,
	mdlToothRecord,
} from "../../../../constants/modelNames.js";
import { isValidFdiTooth } from "../../../../constants/odontogram.js";
import {
	centsToFixed,
	centsToNumber,
	computeInvoiceSummary,
	computeLineItemTotals,
	toCents,
} from "./money.js";
import { generateInvoiceNumber } from "./numbering.js";

/**
 * Resolve & validate session/invoice items against procedures_catalog and (optionally) tooth_records.
 * Auto-populates description and unit_price_usd from procedures_catalog when omitted.
 */
export const resolveLineItems = async (
	db,
	rawItems,
	{ patientId, allowToothRecordLink = false, fieldPrefix = "items", transaction } = {},
) => {
	if (!Array.isArray(rawItems)) {
		return {
			ok: false,
			status: St_BAD_REQUEST,
			message: "قائمة البنود غير صالحة",
			errors: [{ field: fieldPrefix, message: "يجب إرسال مصفوفة من البنود" }],
		};
	}

	if (rawItems.length === 0) {
		return { ok: true, items: [], toothRecordsToComplete: [] };
	}

	const { [mdlProcedure]: Procedure, [mdlToothRecord]: ToothRecord } = db;

	const procedureIds = [
		...new Set(
			rawItems
				.map((it) => it.procedure_id)
				.filter((id) => id !== null && id !== undefined),
		),
	];

	const procedureMap = new Map();
	if (procedureIds.length > 0) {
		const procedures = await Procedure.findAll({
			where: { [Procedure_ID]: { [Op.in]: procedureIds } },
			attributes: [Procedure_ID, Procedure_Name, Procedure_DefaultPrice],
			transaction,
		});
		for (const proc of procedures) {
			procedureMap.set(Number(proc[Procedure_ID]), proc);
		}
	}

	const toothRecordIds = allowToothRecordLink
		? [
				...new Set(
					rawItems
						.map((it) => it.tooth_record_id)
						.filter((id) => id !== null && id !== undefined),
				),
			]
		: [];

	const toothRecordMap = new Map();
	if (toothRecordIds.length > 0) {
		const toothRecords = await ToothRecord.findAll({
			where: { [ToothRecord_ID]: { [Op.in]: toothRecordIds } },
			attributes: [
				ToothRecord_ID,
				ToothRecord_PatientID,
				ToothRecord_ToothNumber,
				ToothRecord_Status,
			],
			transaction,
		});
		for (const tr of toothRecords) {
			toothRecordMap.set(Number(tr[ToothRecord_ID]), tr);
		}
	}

	const resolvedItems = [];
	const linkedToothRecords = [];

	for (let idx = 0; idx < rawItems.length; idx++) {
		const raw = rawItems[idx];
		const itemPath = `${fieldPrefix}.${idx}`;

		let procedure = null;
		if (raw.procedure_id !== null && raw.procedure_id !== undefined) {
			procedure = procedureMap.get(Number(raw.procedure_id)) || null;
			if (!procedure) {
				return {
					ok: false,
					status: St_BAD_REQUEST,
					message: `الإجراء الطبي المحدد في البند رقم ${idx + 1} غير موجود`,
					errors: [
						{
							field: `${itemPath}.procedure_id`,
							message: "الإجراء الطبي المحدد غير موجود في دليل العلاجات",
						},
					],
				};
			}
		}

		let toothRecord = null;
		if (allowToothRecordLink && raw.tooth_record_id !== null && raw.tooth_record_id !== undefined) {
			toothRecord = toothRecordMap.get(Number(raw.tooth_record_id)) || null;
			if (!toothRecord) {
				return {
					ok: false,
					status: St_BAD_REQUEST,
					message: `سجل المخطط السني المحدد في البند رقم ${idx + 1} غير موجود`,
					errors: [
						{
							field: `${itemPath}.tooth_record_id`,
							message: "سجل المخطط السني غير موجود",
						},
					],
				};
			}
			if (Number(toothRecord[ToothRecord_PatientID]) !== Number(patientId)) {
				return {
					ok: false,
					status: St_BAD_REQUEST,
					message: `سجل المخطط السني في البند رقم ${idx + 1} لا يخص نفس المريض`,
					errors: [
						{
							field: `${itemPath}.tooth_record_id`,
							message: "سجل المخطط السني يخص مريضاً آخر",
						},
					],
				};
			}
			linkedToothRecords.push(toothRecord);
		}

		let toothNumber =
			raw.tooth_number !== null && raw.tooth_number !== undefined ? Number(raw.tooth_number) : null;

		if (toothNumber !== null && !isValidFdiTooth(toothNumber)) {
			return {
				ok: false,
				status: St_BAD_REQUEST,
				message: `رقم السن في البند رقم ${idx + 1} غير صالح وفق ترقيم FDI`,
				errors: [
					{
						field: `${itemPath}.tooth_number`,
						message: "رقم السن غير صالح وفق ترقيم FDI",
					},
				],
			};
		}

		if (toothRecord) {
			const recordToothNum = Number(toothRecord[ToothRecord_ToothNumber]);
			if (toothNumber === null) {
				toothNumber = recordToothNum;
			} else if (toothNumber !== recordToothNum) {
				return {
					ok: false,
					status: St_BAD_REQUEST,
					message: `رقم السن (${toothNumber}) لا يطابق رقم السن في سجل المخطط السني (${recordToothNum})`,
					errors: [
						{
							field: `${itemPath}.tooth_number`,
							message: "رقم السن لا يطابق سجل المخطط السني المرتبط",
						},
					],
				};
			}
		}

		const rawDesc = typeof raw.description === "string" ? raw.description.trim() : "";
		const description = rawDesc || (procedure ? String(procedure[Procedure_Name]).trim() : "");
		if (!description) {
			return {
				ok: false,
				status: St_BAD_REQUEST,
				message: `وصف العلاج مطلوب في البند رقم ${idx + 1} عند عدم تحديد إجراء من الدليل`,
				errors: [
					{
						field: `${itemPath}.description`,
						message: "وصف البند مطلوب",
					},
				],
			};
		}
		if (description.length > 200) {
			return {
				ok: false,
				status: St_BAD_REQUEST,
				message: `وصف البند رقم ${idx + 1} يتجاوز الحد الأقصى (200 حرف)`,
				errors: [
					{
						field: `${itemPath}.description`,
						message: "الوصف طويل جداً (الحد الأقصى 200 حرف)",
					},
				],
			};
		}

		let rawUnitPrice = raw.unit_price_usd;
		if (rawUnitPrice === null || rawUnitPrice === undefined || rawUnitPrice === "") {
			if (procedure) {
				rawUnitPrice = procedure[Procedure_DefaultPrice];
			} else {
				return {
					ok: false,
					status: St_BAD_REQUEST,
					message: `سعر الوحدة بالدولار مطلوب في البند رقم ${idx + 1}`,
					errors: [
						{
							field: `${itemPath}.unit_price_usd`,
							message: "سعر الوحدة بالدولار مطلوب",
						},
					],
				};
			}
		}

		const lineCalc = computeLineItemTotals(
			{
				quantity: raw.quantity ?? 1,
				unit_price_usd: rawUnitPrice,
				discount_usd: raw.discount_usd ?? 0,
			},
			itemPath,
		);
		if (!lineCalc.ok) {
			return lineCalc;
		}

		resolvedItems.push({
			procedure_id: procedure ? Number(procedure[Procedure_ID]) : null,
			tooth_record_id: toothRecord ? Number(toothRecord[ToothRecord_ID]) : null,
			tooth_number: toothNumber,
			description,
			quantity: lineCalc.quantity,
			unit_price_usd: lineCalc.unit_price_usd,
			discount_usd: lineCalc.discount_usd,
			line_total_usd: lineCalc.line_total_usd,
			unitPriceCents: lineCalc.unitPriceCents,
			discountCents: lineCalc.discountCents,
			lineTotalCents: lineCalc.lineTotalCents,
			notes: typeof raw.notes === "string" && raw.notes.trim() ? raw.notes.trim() : null,
		});
	}

	return {
		ok: true,
		items: resolvedItems,
		linkedToothRecords,
	};
};

/**
 * Create an Invoice + InvoiceItems inside an active transaction (caller must hold patient billing lock).
 */
export const createInvoiceWithItems = async (
	db,
	{
		patientId,
		sessionId = null,
		clinicId,
		doctorId = null,
		issueDate,
		resolvedItems,
		discountUsd = 0,
		notes = null,
		createdBy = null,
		discountField = "discount_usd",
		transaction,
	},
) => {
	const summary = computeInvoiceSummary(resolvedItems, discountUsd, discountField);
	if (!summary.ok) {
		return summary;
	}

	const invoiceNumber = await generateInvoiceNumber(db, issueDate, transaction);
	const initialStatus =
		summary.totalCents === 0 ? InvoiceStatus_PAID : InvoiceStatus_UNPAID;

	const { [mdlInvoice]: Invoice, [mdlInvoiceItem]: InvoiceItem } = db;

	const invoice = await Invoice.create(
		{
			[Invoice_Number]: invoiceNumber,
			[Invoice_PatientID]: patientId,
			[Invoice_SessionID]: sessionId,
			[Invoice_ClinicID]: clinicId,
			[Invoice_DoctorID]: doctorId,
			[Invoice_IssueDate]: issueDate,
			[Invoice_SubtotalUsd]: summary.subtotal_usd,
			[Invoice_DiscountUsd]: summary.discount_usd,
			[Invoice_TotalUsd]: summary.total_usd,
			[Invoice_PaidUsd]: "0.00",
			[Invoice_RemainingUsd]: summary.total_usd,
			[Invoice_Status]: initialStatus,
			[Invoice_Notes]: notes,
			[Invoice_CreatedBy]: createdBy,
		},
		{ transaction },
	);

	if (resolvedItems.length > 0) {
		await InvoiceItem.bulkCreate(
			resolvedItems.map((it) => ({
				[InvoiceItem_InvoiceID]: invoice[Invoice_ID],
				[InvoiceItem_ProcedureID]: it.procedure_id,
				[InvoiceItem_ToothNumber]: it.tooth_number,
				[InvoiceItem_Description]: it.description,
				[InvoiceItem_Quantity]: it.quantity,
				[InvoiceItem_UnitPriceUsd]: it.unit_price_usd,
				[InvoiceItem_DiscountUsd]: it.discount_usd,
				[InvoiceItem_LineTotalUsd]: it.line_total_usd,
				[InvoiceItem_Notes]: it.notes,
			})),
			{ transaction },
		);
	}

	return { ok: true, invoice };
};

/**
 * Atomically recompute an invoice's paid_usd, remaining_usd, and status from non-void payments.
 */
export const recalculateInvoice = async (db, invoiceId, { transaction }) => {
	const { [mdlInvoice]: Invoice, [mdlPayment]: Payment } = db;

	const invoice = await Invoice.findByPk(invoiceId, { transaction });
	if (!invoice) return null;
	if (invoice[Invoice_Status] === InvoiceStatus_VOID) {
		return invoice;
	}

	const activePayments = await Payment.findAll({
		where: {
			[Payment_InvoiceID]: invoiceId,
			[Payment_IsVoid]: false,
		},
		attributes: [Payment_ID, Payment_Type, Payment_AmountUsd],
		transaction,
	});

	let paidCents = 0;
	let refundCents = 0;
	for (const p of activePayments) {
		const cents = toCents(p[Payment_AmountUsd]);
		if (p[Payment_Type] === PaymentType_REFUND) {
			refundCents += cents;
		} else {
			paidCents += cents;
		}
	}

	const netPaidCents = Math.max(0, paidCents - refundCents);
	const totalCents = toCents(invoice[Invoice_TotalUsd]);
	const remainingCents = Math.max(0, totalCents - netPaidCents);

	let newStatus;
	if (totalCents === 0) {
		newStatus = InvoiceStatus_PAID;
	} else if (netPaidCents <= 0) {
		newStatus = InvoiceStatus_UNPAID;
	} else if (remainingCents === 0) {
		newStatus = InvoiceStatus_PAID;
	} else {
		newStatus = InvoiceStatus_PARTIAL;
	}

	await invoice.update(
		{
			[Invoice_PaidUsd]: centsToFixed(netPaidCents),
			[Invoice_RemainingUsd]: centsToFixed(remainingCents),
			[Invoice_Status]: newStatus,
		},
		{ transaction },
	);

	return invoice;
};

/**
 * Count active (non-void) payment records linked to an invoice.
 */
export const countActiveInvoicePayments = async (db, invoiceId, { transaction } = {}) => {
	const { [mdlPayment]: Payment } = db;
	return Payment.count({
		where: {
			[Payment_InvoiceID]: invoiceId,
			[Payment_IsVoid]: false,
		},
		transaction,
	});
};

/**
 * Compute exact integer-cent patient ledger balance summary in USD.
 */
export const getPatientBalanceSummary = async (db, patientId, { transaction } = {}) => {
	const { [mdlInvoice]: Invoice, [mdlPayment]: Payment } = db;

	const invoices = await Invoice.findAll({
		where: {
			[Invoice_PatientID]: patientId,
			[Invoice_Status]: { [Op.ne]: InvoiceStatus_VOID },
		},
		attributes: [Invoice_ID, Invoice_TotalUsd, Invoice_RemainingUsd, Invoice_Status],
		transaction,
	});

	const payments = await Payment.findAll({
		where: {
			[Payment_PatientID]: patientId,
			[Payment_IsVoid]: false,
		},
		attributes: [Payment_ID, Payment_Type, Payment_AmountUsd],
		transaction,
	});

	let totalInvoicedCents = 0;
	let unpaidInvoicesCount = 0;
	for (const inv of invoices) {
		totalInvoicedCents += toCents(inv[Invoice_TotalUsd]);
		if (
			inv[Invoice_Status] === InvoiceStatus_UNPAID ||
			inv[Invoice_Status] === InvoiceStatus_PARTIAL
		) {
			unpaidInvoicesCount += 1;
		}
	}

	let totalPaidCents = 0;
	let totalRefundedCents = 0;
	for (const pay of payments) {
		const cents = toCents(pay[Payment_AmountUsd]);
		if (pay[Payment_Type] === PaymentType_REFUND) {
			totalRefundedCents += cents;
		} else if (pay[Payment_Type] === PaymentType_PAYMENT) {
			totalPaidCents += cents;
		}
	}

	const netPaidCents = totalPaidCents - totalRefundedCents;
	const balanceDueCents = Math.max(0, totalInvoicedCents - netPaidCents);
	const creditBalanceCents = Math.max(0, netPaidCents - totalInvoicedCents);

	return {
		summary: {
			total_invoiced_usd: centsToNumber(totalInvoicedCents),
			total_paid_usd: centsToNumber(totalPaidCents),
			total_refunded_usd: centsToNumber(totalRefundedCents),
			net_paid_usd: centsToNumber(netPaidCents),
			balance_due_usd: centsToNumber(balanceDueCents),
			credit_balance_usd: centsToNumber(creditBalanceCents),
			unpaid_invoices_count: unpaidInvoicesCount,
		},
		cents: {
			totalInvoicedCents,
			totalPaidCents,
			totalRefundedCents,
			netPaidCents,
			balanceDueCents,
			creditBalanceCents,
		},
	};
};
