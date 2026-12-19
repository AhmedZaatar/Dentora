import {
	Currency_ExchangeRateToUsd,
	Invoice_DiscountUsd,
	Invoice_ID,
	Invoice_PaidUsd,
	Invoice_RemainingUsd,
	Invoice_Status,
	Invoice_SubtotalUsd,
	Invoice_TotalUsd,
	InvoiceItem_DiscountUsd,
	InvoiceItem_LineTotalUsd,
	InvoiceItem_ToothNumber,
	InvoiceItem_UnitPriceUsd,
	InvoiceStatus_VOID,
	Payment_AmountOriginal,
	Payment_AmountUsd,
	Payment_ExchangeRateSnapshot,
	Procedure_DefaultPrice,
	SessionItem_DiscountUsd,
	SessionItem_LineTotalUsd,
	SessionItem_ToothNumber,
	SessionItem_UnitPriceUsd,
	ToothRecord_EstimatedPriceUsd,
	ToothRecord_ToothNumber,
} from "../../../../constants/FieldsName.js";
import { toMoneyNumber, toRateNumber } from "./money.js";

const serializeProcedureRef = (proc) => {
	if (!proc) return null;
	return {
		...proc,
		[Procedure_DefaultPrice]: toMoneyNumber(proc[Procedure_DefaultPrice]),
	};
};

const serializeToothRecordRef = (tr) => {
	if (!tr) return null;
	return {
		...tr,
		[ToothRecord_ToothNumber]:
			tr[ToothRecord_ToothNumber] !== null && tr[ToothRecord_ToothNumber] !== undefined
				? Number(tr[ToothRecord_ToothNumber])
				: null,
		[ToothRecord_EstimatedPriceUsd]: toMoneyNumber(tr[ToothRecord_EstimatedPriceUsd]),
	};
};

export const serializeSessionItem = (row) => {
	if (!row) return null;
	const plain = typeof row.toJSON === "function" ? row.toJSON() : { ...row };
	return {
		...plain,
		[SessionItem_ToothNumber]:
			plain[SessionItem_ToothNumber] !== null && plain[SessionItem_ToothNumber] !== undefined
				? Number(plain[SessionItem_ToothNumber])
				: null,
		[SessionItem_UnitPriceUsd]: toMoneyNumber(plain[SessionItem_UnitPriceUsd]),
		[SessionItem_DiscountUsd]: toMoneyNumber(plain[SessionItem_DiscountUsd]),
		[SessionItem_LineTotalUsd]: toMoneyNumber(plain[SessionItem_LineTotalUsd]),
		procedure: plain.procedure ? serializeProcedureRef(plain.procedure) : plain.procedure ?? undefined,
		toothRecord: plain.toothRecord
			? serializeToothRecordRef(plain.toothRecord)
			: plain.toothRecord ?? undefined,
	};
};

export const serializeInvoiceItem = (row) => {
	if (!row) return null;
	const plain = typeof row.toJSON === "function" ? row.toJSON() : { ...row };
	return {
		...plain,
		[InvoiceItem_ToothNumber]:
			plain[InvoiceItem_ToothNumber] !== null && plain[InvoiceItem_ToothNumber] !== undefined
				? Number(plain[InvoiceItem_ToothNumber])
				: null,
		[InvoiceItem_UnitPriceUsd]: toMoneyNumber(plain[InvoiceItem_UnitPriceUsd]),
		[InvoiceItem_DiscountUsd]: toMoneyNumber(plain[InvoiceItem_DiscountUsd]),
		[InvoiceItem_LineTotalUsd]: toMoneyNumber(plain[InvoiceItem_LineTotalUsd]),
		procedure: plain.procedure ? serializeProcedureRef(plain.procedure) : plain.procedure ?? undefined,
	};
};

export const serializePayment = (row) => {
	if (!row) return null;
	const plain = typeof row.toJSON === "function" ? row.toJSON() : { ...row };
	const result = {
		...plain,
		[Payment_AmountOriginal]: toMoneyNumber(plain[Payment_AmountOriginal]),
		[Payment_ExchangeRateSnapshot]: toRateNumber(plain[Payment_ExchangeRateSnapshot]),
		[Payment_AmountUsd]: toMoneyNumber(plain[Payment_AmountUsd]),
	};
	if (plain.currency) {
		result.currency = {
			...plain.currency,
			[Currency_ExchangeRateToUsd]:
				plain.currency[Currency_ExchangeRateToUsd] !== undefined
					? toRateNumber(plain.currency[Currency_ExchangeRateToUsd])
					: undefined,
		};
	}
	if (plain.invoice) {
		result.invoice = serializeInvoice(plain.invoice);
	}
	return result;
};

export const serializeInvoice = (row) => {
	if (!row) return null;
	const plain = typeof row.toJSON === "function" ? row.toJSON() : { ...row };
	const result = {
		...plain,
		[Invoice_SubtotalUsd]: toMoneyNumber(plain[Invoice_SubtotalUsd]),
		[Invoice_DiscountUsd]: toMoneyNumber(plain[Invoice_DiscountUsd]),
		[Invoice_TotalUsd]: toMoneyNumber(plain[Invoice_TotalUsd]),
		[Invoice_PaidUsd]: toMoneyNumber(plain[Invoice_PaidUsd]),
		[Invoice_RemainingUsd]: toMoneyNumber(plain[Invoice_RemainingUsd]),
	};
	if (Array.isArray(plain.items)) {
		result.items = plain.items.map(serializeInvoiceItem);
	}
	if (Array.isArray(plain.payments)) {
		result.payments = plain.payments.map(serializePayment);
	}
	return result;
};

export const pickPrimarySessionInvoice = (invoices) => {
	if (!Array.isArray(invoices) || invoices.length === 0) return null;
	const sorted = [...invoices].sort((a, b) => Number(b[Invoice_ID]) - Number(a[Invoice_ID]));
	const active = sorted.find((inv) => inv[Invoice_Status] !== InvoiceStatus_VOID);
	return active || sorted[0] || null;
};

export const serializeSession = (row) => {
	if (!row) return null;
	const plain = typeof row.toJSON === "function" ? row.toJSON() : { ...row };
	const serializedInvoices = Array.isArray(plain.invoices)
		? plain.invoices.map(serializeInvoice)
		: undefined;
	const primaryInvoice = serializedInvoices ? pickPrimarySessionInvoice(serializedInvoices) : null;

	const result = {
		...plain,
		invoice: primaryInvoice,
	};
	if (Array.isArray(plain.items)) {
		result.items = plain.items.map(serializeSessionItem);
	}
	if (serializedInvoices !== undefined) {
		result.invoices = serializedInvoices;
	}
	return result;
};
