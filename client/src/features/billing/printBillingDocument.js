import {
	InvoiceStatus_VOID,
	PaymentType_REFUND,
	formatOriginalAmount,
	formatSnapshotRate,
	formatUsd,
	getInvoiceStatusMeta,
	getPaymentMethodMeta,
	getPaymentTypeMeta,
	isBaseUsd,
} from "./billingUtils";

/**
 * Strict HTML entity escaping for all dynamic user/DB strings before injecting into print templates.
 */
export const escapeHtml = (raw) => {
	if (raw === null || raw === undefined) return "";
	return String(raw)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
};

const formatDateTimePrint = (val) => {
	if (!val) return "—";
	if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
		return escapeHtml(val.trim());
	}
	const dt = new Date(val);
	if (Number.isNaN(dt.getTime())) return escapeHtml(String(val));
	return escapeHtml(
		dt.toLocaleString("ar-SY-u-nu-latn", {
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			hour: "2-digit",
			minute: "2-digit",
		}),
	);
};

/**
 * Renders HTML inside a hidden <iframe> and triggers the browser print dialog cleanly
 * without pop-up blockers, then self-cleans the iframe from the DOM.
 */
const printHtmlViaHiddenIframe = (htmlDocument) => {
	if (typeof document === "undefined") return;

	const iframe = document.createElement("iframe");
	iframe.setAttribute("aria-hidden", "true");
	iframe.style.position = "fixed";
	iframe.style.right = "0";
	iframe.style.bottom = "0";
	iframe.style.width = "0";
	iframe.style.height = "0";
	iframe.style.border = "0";
	iframe.style.opacity = "0";
	iframe.style.pointerEvents = "none";

	document.body.appendChild(iframe);

	let cleaned = false;
	const cleanup = () => {
		if (cleaned) return;
		cleaned = true;
		try {
			if (iframe.parentNode) {
				iframe.parentNode.removeChild(iframe);
			}
		} catch {
			// Ignore DOM cleanup errors
		}
	};

	const fallbackTimer = window.setTimeout(cleanup, 60_000);

	const triggerPrint = () => {
		try {
			const win = iframe.contentWindow;
			if (!win) {
				window.clearTimeout(fallbackTimer);
				cleanup();
				return;
			}
			win.onafterprint = () => {
				window.clearTimeout(fallbackTimer);
				window.setTimeout(cleanup, 300);
			};
			win.focus();
			win.print();
		} catch {
			window.clearTimeout(fallbackTimer);
			cleanup();
		}
	};

	const doc = iframe.contentWindow?.document || iframe.contentDocument;
	if (!doc) {
		window.clearTimeout(fallbackTimer);
		cleanup();
		return;
	}

	let printed = false;
	iframe.onload = () => {
		if (printed) return;
		printed = true;
		window.setTimeout(triggerPrint, 120);
	};

	doc.open();
	doc.write(htmlDocument);
	doc.close();

	// Safety trigger if onload already fired synchronously on about:blank write
	window.setTimeout(() => {
		if (!printed) {
			printed = true;
			triggerPrint();
		}
	}, 450);
};

const BASE_PRINT_STYLES = `
	@page { size: A4; margin: 14mm; }
	* { box-sizing: border-box; }
	html, body {
		margin: 0;
		padding: 0;
		direction: rtl;
		text-align: right;
		font-family: "IBM Plex Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif;
		color: #0f172a;
		background: #ffffff;
		font-size: 13px;
		line-height: 1.55;
		-webkit-print-color-adjust: exact;
		print-color-adjust: exact;
	}
	.doc-wrap { max-width: 780px; margin: 0 auto; padding: 4px; }
	.header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		border-bottom: 2px solid #0d9488;
		padding-bottom: 14px;
		margin-bottom: 18px;
	}
	.brand-title { font-size: 22px; font-weight: 800; color: #0f766e; margin: 0; }
	.brand-sub { font-size: 12px; color: #475569; margin: 3px 0 0; }
	.doc-badge {
		display: inline-block;
		padding: 4px 12px;
		border-radius: 999px;
		font-size: 12px;
		font-weight: 700;
		border: 1px solid #cbd5e1;
		background: #f8fafc;
	}
	.badge-paid { border-color: #a7f3d0; background: #ecfdf5; color: #065f46; }
	.badge-partial { border-color: #fde68a; background: #fffbeb; color: #92400e; }
	.badge-unpaid { border-color: #fecdd3; background: #fff1f2; color: #9f1239; }
	.badge-void { border-color: #cbd5e1; background: #f1f5f9; color: #475569; text-decoration: line-through; }
	.void-banner {
		margin-bottom: 16px;
		padding: 10px 14px;
		border: 1.5px solid #fda4af;
		background: #fff1f2;
		border-radius: 10px;
		color: #881337;
		font-size: 12px;
	}
	.meta-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px 18px;
		background: #f8fafc;
		border: 1px solid #e2e8f0;
		border-radius: 12px;
		padding: 12px 16px;
		margin-bottom: 18px;
	}
	.meta-row { display: flex; justify-content: space-between; gap: 8px; font-size: 12.5px; }
	.meta-label { color: #64748b; }
	.meta-val { font-weight: 700; color: #0f172a; }
	.ltr { direction: ltr; unicode-bidi: embed; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
	.section-title { font-size: 13.5px; font-weight: 800; color: #0f172a; margin: 16px 0 8px; }
	table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12.5px; }
	th {
		background: #f1f5f9;
		color: #334155;
		font-weight: 700;
		text-align: right;
		padding: 8px 10px;
		border: 1px solid #cbd5e1;
	}
	td {
		padding: 8px 10px;
		border: 1px solid #e2e8f0;
		vertical-align: top;
	}
	.summary-box {
		margin-right: auto;
		width: 290px;
		border: 1px solid #cbd5e1;
		border-radius: 10px;
		overflow: hidden;
		margin-top: 8px;
	}
	.summary-row {
		display: flex;
		justify-content: space-between;
		padding: 7px 12px;
		border-bottom: 1px solid #e2e8f0;
		font-size: 12.5px;
	}
	.summary-row:last-child { border-bottom: 0; }
	.summary-total { background: #f0fdfa; font-weight: 800; font-size: 14px; color: #0f766e; }
	.summary-due { background: #fff1f2; font-weight: 800; color: #be123c; }
	.notes-box {
		margin-top: 14px;
		padding: 10px 14px;
		border: 1px dashed #cbd5e1;
		border-radius: 10px;
		background: #fafafa;
		font-size: 12px;
		white-space: pre-wrap;
	}
	.signatures {
		display: flex;
		justify-content: space-between;
		margin-top: 36px;
		padding-top: 14px;
		border-top: 1px solid #e2e8f0;
		font-size: 12px;
		color: #475569;
	}
	.sig-col { width: 42%; text-align: center; }
	.sig-line { margin-top: 34px; border-top: 1px dashed #94a3b8; padding-top: 6px; }
	.footer-note {
		margin-top: 22px;
		text-align: center;
		font-size: 11px;
		color: #94a3b8;
	}
`;

const getStatusBadgePrintClass = (status) => {
	switch (status) {
		case "PAID":
			return "badge-paid";
		case "PARTIAL":
			return "badge-partial";
		case "VOID":
			return "badge-void";
		default:
			return "badge-unpaid";
	}
};

/**
 * Clean RTL Arabic Invoice & Payments Statement Printout.
 */
export const printInvoiceDocument = (invoice) => {
	if (!invoice) return;

	const statusMeta = getInvoiceStatusMeta(invoice.status);
	const isVoid = invoice.status === InvoiceStatus_VOID;
	const clinicName = invoice.clinic?.name ? escapeHtml(invoice.clinic.name) : "مركز طب الأسنان";
	const patientName = escapeHtml(invoice.patient?.full_name || `#${invoice.patient_id || ""}`);
	const patientPhone = escapeHtml(invoice.patient?.phone || "—");
	const doctorName = invoice.doctor?.full_name
		? `د. ${escapeHtml(invoice.doctor.full_name)}`
		: "—";
	const invoiceNumber = escapeHtml(invoice.invoice_number || `#${invoice.id}`);
	const issueDate = escapeHtml(invoice.issue_date || "—");
	const printedAt = formatDateTimePrint(new Date());

	const items = Array.isArray(invoice.items) ? invoice.items : [];
	const itemsRowsHtml =
		items.length === 0
			? `<tr><td colspan="6" style="text-align:center;color:#64748b;">لا توجد بنود مسجلة</td></tr>`
			: items
					.map((item, idx) => {
						const desc = escapeHtml(item.description || item.procedure?.name || "بند علاجي");
						const itemNote = item.notes ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtml(item.notes)}</div>` : "";
						const tooth = item.tooth_number ? `<span class="ltr">#${escapeHtml(item.tooth_number)}</span>` : "—";
						const qty = escapeHtml(item.quantity ?? 1);
						const unitPrice = escapeHtml(formatUsd(item.unit_price_usd));
						const disc = Number(item.discount_usd || 0) > 0 ? escapeHtml(formatUsd(item.discount_usd)) : "—";
						const lineTotal = escapeHtml(formatUsd(item.line_total_usd));

						return `
							<tr>
								<td>${idx + 1}</td>
								<td><strong>${desc}</strong>${itemNote}</td>
								<td style="text-align:center;">${tooth}</td>
								<td style="text-align:center;" class="ltr">${qty}</td>
								<td class="ltr">${unitPrice}</td>
								<td class="ltr">${disc}</td>
								<td class="ltr" style="font-weight:700;">${lineTotal}</td>
							</tr>
						`;
					})
					.join("");

	const activePayments = Array.isArray(invoice.payments)
		? invoice.payments.filter((p) => !p.is_void)
		: [];

	const paymentsSectionHtml =
		activePayments.length === 0
			? ""
			: `
				<div class="section-title">الدفعات والحركات المالية المسجلة على الفاتورة</div>
				<table>
					<thead>
						<tr>
							<th>رقم الإيصال</th>
							<th>التاريخ</th>
							<th>النوع والطريقة</th>
							<th>المبلغ بالعملة الأصلية</th>
							<th>سعر الصرف المثبّت</th>
							<th>المكافئ (USD)</th>
						</tr>
					</thead>
					<tbody>
						${activePayments
							.map((pay) => {
								const typeMeta = getPaymentTypeMeta(pay.payment_type);
								const methodMeta = getPaymentMethodMeta(pay.payment_method);
								const isRef = pay.payment_type === PaymentType_REFUND;
								const origStr = escapeHtml(
									formatOriginalAmount(
										pay.amount_original,
										pay.currency_code,
										pay.currency?.symbol || pay.currency_code,
									),
								);
								const rateStr = isBaseUsd(pay.currency_code)
									? "عملة الأساس (1)"
									: `1 USD = ${escapeHtml(formatSnapshotRate(pay.exchange_rate_snapshot))} ${escapeHtml(pay.currency_code)}`;
								const usdStr = escapeHtml(
									`${isRef ? "-" : ""}${formatUsd(pay.amount_usd)}`,
								);
								return `
									<tr>
										<td class="ltr">${escapeHtml(pay.receipt_number || `#${pay.id}`)}</td>
										<td class="ltr">${escapeHtml(pay.payment_date || "—")}</td>
										<td>${escapeHtml(typeMeta.label)} — ${escapeHtml(methodMeta.label)}</td>
										<td class="ltr" style="font-weight:700;">${origStr}</td>
										<td class="ltr">${rateStr}</td>
										<td class="ltr" style="font-weight:700;color:${isRef ? "#be123c" : "#047857"};">${usdStr}</td>
									</tr>
								`;
							})
							.join("")}
					</tbody>
				</table>
			`;

	const voidBannerHtml = isVoid
		? `
			<div class="void-banner">
				<strong>هذه الفاتورة ملغاة محاسبياً (VOID)</strong><br/>
				سبب الإلغاء: ${escapeHtml(invoice.void_reason || "غير محدد")}
				${invoice.voider?.full_name ? ` — بواسطة: ${escapeHtml(invoice.voider.full_name)}` : ""}
				${invoice.voided_at ? ` — بتاريخ: ${formatDateTimePrint(invoice.voided_at)}` : ""}
			</div>
		`
		: "";

	const notesHtml = invoice.notes
		? `<div class="notes-box"><strong>ملاحظات:</strong><br/>${escapeHtml(invoice.notes)}</div>`
		: "";

	const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
	<meta charset="UTF-8" />
	<title>فاتورة ${invoiceNumber}</title>
	<style>${BASE_PRINT_STYLES}</style>
</head>
<body>
	<div class="doc-wrap">
		<div class="header">
			<div>
				<h1 class="brand-title">Dentora — ${clinicName}</h1>
				<p class="brand-sub">فاتورة خدمات علاجية وسنية</p>
			</div>
			<div style="text-align:left;">
				<div class="doc-badge ${getStatusBadgePrintClass(invoice.status)}">${escapeHtml(statusMeta.label)}</div>
				<div style="margin-top:6px;font-size:12px;color:#334155;">
					رقم الفاتورة: <strong class="ltr">${invoiceNumber}</strong>
				</div>
			</div>
		</div>

		${voidBannerHtml}

		<div class="meta-grid">
			<div class="meta-row">
				<span class="meta-label">اسم المريض:</span>
				<span class="meta-val">${patientName}</span>
			</div>
			<div class="meta-row">
				<span class="meta-label">تاريخ الإصدار:</span>
				<span class="meta-val ltr">${issueDate}</span>
			</div>
			<div class="meta-row">
				<span class="meta-label">هاتف المريض:</span>
				<span class="meta-val ltr">${patientPhone}</span>
			</div>
			<div class="meta-row">
				<span class="meta-label">الطبيب المعالج:</span>
				<span class="meta-val">${doctorName}</span>
			</div>
		</div>

		<div class="section-title">تفاصيل البنود والعلاجات</div>
		<table>
			<thead>
				<tr>
					<th style="width:36px;">#</th>
					<th>الوصف / الإجراء</th>
					<th style="width:65px;text-align:center;">السن</th>
					<th style="width:55px;text-align:center;">الكمية</th>
					<th style="width:95px;">سعر الوحدة</th>
					<th style="width:85px;">خصم السطر</th>
					<th style="width:105px;">الإجمالي</th>
				</tr>
			</thead>
			<tbody>
				${itemsRowsHtml}
			</tbody>
		</table>

		<div class="summary-box">
			<div class="summary-row">
				<span>المجموع الفرعي:</span>
				<strong class="ltr">${escapeHtml(formatUsd(invoice.subtotal_usd))}</strong>
			</div>
			<div class="summary-row">
				<span>خصم الفاتورة:</span>
				<strong class="ltr">${escapeHtml(formatUsd(invoice.discount_usd))}</strong>
			</div>
			<div class="summary-row summary-total">
				<span>صافي قيمة الفاتورة:</span>
				<span class="ltr">${escapeHtml(formatUsd(invoice.total_usd))}</span>
			</div>
			<div class="summary-row">
				<span>إجمالي المدفوع:</span>
				<strong class="ltr" style="color:#047857;">${escapeHtml(formatUsd(invoice.paid_usd))}</strong>
			</div>
			<div class="summary-row ${Number(invoice.remaining_usd || 0) > 0 && !isVoid ? "summary-due" : ""}">
				<span>الرصيد المتبقي:</span>
				<strong class="ltr">${escapeHtml(formatUsd(invoice.remaining_usd))}</strong>
			</div>
		</div>

		${paymentsSectionHtml}
		${notesHtml}

		<div class="signatures">
			<div class="sig-col">
				<div class="sig-line">توقيع المحاسبة / الاستقبال</div>
			</div>
			<div class="sig-col">
				<div class="sig-line">توقيع المريض / المراجع</div>
			</div>
		</div>

		<div class="footer-note">
			طُبعت بواسطة نظام Dentora بتاريخ <span class="ltr">${printedAt}</span>
		</div>
	</div>
</body>
</html>`;

	printHtmlViaHiddenIframe(html);
};

/**
 * Clean RTL Arabic Receipt Voucher (Payment or Refund) Printout.
 */
export const printPaymentReceipt = (payment, fallbackPatient = null) => {
	if (!payment) return;

	const isRefund = payment.payment_type === PaymentType_REFUND;
	const isVoid = Boolean(payment.is_void);
	const typeMeta = getPaymentTypeMeta(payment.payment_type);
	const methodMeta = getPaymentMethodMeta(payment.payment_method);

	const patientObj = payment.patient || fallbackPatient;
	const clinicName = payment.clinic?.name ? escapeHtml(payment.clinic.name) : "مركز طب الأسنان";
	const receiptNumber = escapeHtml(payment.receipt_number || `#${payment.id}`);
	const paymentDate = escapeHtml(payment.payment_date || "—");
	const patientName = escapeHtml(patientObj?.full_name || `#${payment.patient_id || ""}`);
	const patientPhone = escapeHtml(patientObj?.phone || "—");
	const invoiceNumber = payment.invoice?.invoice_number
		? escapeHtml(payment.invoice.invoice_number)
		: payment.invoice_id
			? `#${escapeHtml(payment.invoice_id)}`
			: "دفعة عامة على حساب المريض";
	const receiverName = escapeHtml(payment.receiver?.full_name || "—");

	const origFormatted = escapeHtml(
		formatOriginalAmount(
			payment.amount_original,
			payment.currency_code,
			payment.currency?.symbol || payment.currency_code,
		),
	);
	const currencyNameAr = escapeHtml(payment.currency?.name_ar || payment.currency_code || "USD");
	const isBase = isBaseUsd(payment.currency_code);
	const rateDisplay = isBase
		? "1.00 (عملة الأساس USD)"
		: `1 USD = ${escapeHtml(formatSnapshotRate(payment.exchange_rate_snapshot))} ${escapeHtml(payment.currency_code)}`;
	const usdFormatted = escapeHtml(formatUsd(payment.amount_usd));
	const printedAt = formatDateTimePrint(new Date());

	const voidBannerHtml = isVoid
		? `
			<div class="void-banner">
				<strong>هذا الإيصال ملغى محاسبياً (VOID)</strong><br/>
				سبب الإلغاء: ${escapeHtml(payment.void_reason || "غير محدد")}
				${payment.voider?.full_name ? ` — بواسطة: ${escapeHtml(payment.voider.full_name)}` : ""}
				${payment.voided_at ? ` — بتاريخ: ${formatDateTimePrint(payment.voided_at)}` : ""}
			</div>
		`
		: "";

	const notesHtml = payment.notes
		? `<div class="notes-box"><strong>ملاحظات الإيصال:</strong><br/>${escapeHtml(payment.notes)}</div>`
		: "";

	const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
	<meta charset="UTF-8" />
	<title>إيصال ${receiptNumber}</title>
	<style>${BASE_PRINT_STYLES}</style>
</head>
<body>
	<div class="doc-wrap">
		<div class="header">
			<div>
				<h1 class="brand-title">Dentora — ${clinicName}</h1>
				<p class="brand-sub">${isRefund ? "سند استرداد نقدي لمراجع" : "سند قبض دفعة مالية"}</p>
			</div>
			<div style="text-align:left;">
				<div class="doc-badge ${isVoid ? "badge-void" : isRefund ? "badge-unpaid" : "badge-paid"}">
					${isVoid ? "إيصال ملغى (VOID)" : escapeHtml(typeMeta.label)}
				</div>
				<div style="margin-top:6px;font-size:12px;color:#334155;">
					رقم الإيصال: <strong class="ltr">${receiptNumber}</strong>
				</div>
			</div>
		</div>

		${voidBannerHtml}

		<div class="meta-grid">
			<div class="meta-row">
				<span class="meta-label">اسم المريض:</span>
				<span class="meta-val">${patientName}</span>
			</div>
			<div class="meta-row">
				<span class="meta-label">تاريخ العملية:</span>
				<span class="meta-val ltr">${paymentDate}</span>
			</div>
			<div class="meta-row">
				<span class="meta-label">هاتف المريض:</span>
				<span class="meta-val ltr">${patientPhone}</span>
			</div>
			<div class="meta-row">
				<span class="meta-label">الفاتورة المرتبطة:</span>
				<span class="meta-val ltr">${invoiceNumber}</span>
			</div>
			<div class="meta-row">
				<span class="meta-label">طريقة الدفع:</span>
				<span class="meta-val">${escapeHtml(methodMeta.label)} (${escapeHtml(methodMeta.enLabel)})</span>
			</div>
			<div class="meta-row">
				<span class="meta-label">الموظف المسؤول:</span>
				<span class="meta-val">${receiverName}</span>
			</div>
		</div>

		<table>
			<thead>
				<tr>
					<th>العملة</th>
					<th>المبلغ بالعملة الأصلية</th>
					<th>سعر الصرف المثبّت وقت العملية</th>
					<th>المكافئ المعتمد بالدولار (USD)</th>
				</tr>
			</thead>
			<tbody>
				<tr>
					<td><strong>${currencyNameAr}</strong> (<span class="ltr">${escapeHtml(payment.currency_code)}</span>)</td>
					<td class="ltr" style="font-size:15px;font-weight:800;">${origFormatted}</td>
					<td class="ltr">${rateDisplay}</td>
					<td class="ltr" style="font-size:15px;font-weight:800;color:${isRefund ? "#be123c" : "#0f766e"};">${usdFormatted}</td>
				</tr>
			</tbody>
		</table>

		${notesHtml}

		<div class="signatures">
			<div class="sig-col">
				<div class="sig-line">توقيع المستلِم (${receiverName})</div>
			</div>
			<div class="sig-col">
				<div class="sig-line">توقيع المريض / المسلِّم</div>
			</div>
		</div>

		<div class="footer-note">
			طُبع بواسطة نظام Dentora بتاريخ <span class="ltr">${printedAt}</span>
		</div>
	</div>
</body>
</html>`;

	printHtmlViaHiddenIframe(html);
};
