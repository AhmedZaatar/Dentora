import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	AlertCircle,
	Archive,
	ArrowUpRight,
	Ban,
	CheckCircle2,
	Coins,
	Eye,
	FilePlus2,
	FileText,
	Loader2,
	Plus,
	Printer,
	Receipt,
	RefreshCw,
	Wallet,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import {
	getPatientLedger,
	voidInvoice,
	voidPayment,
} from "../../shared/api/billingApi";
import { getCurrencies } from "../../shared/api/currenciesApi";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { Role_DOCTOR } from "../../shared/constants/roles";
import { formatMoneyByCurrency, isBaseUsdCurrency } from "../odontogram/odontogramUtils";
import {
	InvoiceStatus_VOID,
	OPEN_INVOICE_STATUSES,
	PaymentType_PAYMENT,
	PaymentType_REFUND,
	formatOriginalAmount,
	formatSnapshotRate,
	formatUsd,
	getInvoiceStatusMeta,
	getPaymentMethodMeta,
	getPaymentTypeMeta,
	invalidateBillingAndClinicalQueries,
	isBaseUsd,
} from "./billingUtils";
import CreateInvoiceModal from "./CreateInvoiceModal";
import InvoiceDetailsModal from "./InvoiceDetailsModal";
import PaymentModal from "./PaymentModal";
import { printPaymentReceipt } from "./printBillingDocument";
import VoidReasonModal from "./VoidReasonModal";

export default function PatientLedgerTab({ patient }) {
	const { user, canApi } = useAuth();
	const isDoctor = user?.role === Role_DOCTOR;
	const isPatientActive = Boolean(patient?.is_active);
	const patientId = Number(patient?.id);

	const canCreatePayment = !isDoctor && canApi("api/billing", "createPayment");
	const canCreateInvoice = !isDoctor && canApi("api/billing", "createInvoice");
	const canCreateRefund = !isDoctor && canApi("api/billing", "createRefund");
	const canVoidInvoice = !isDoctor && canApi("api/billing", "voidInvoice");
	const canVoidPayment = !isDoctor && canApi("api/billing", "voidPayment");

	const queryClient = useQueryClient();
	const toast = useToast();

	const [previewCurrencyCode, setPreviewCurrencyCode] = useState("USD");
	const [paymentModal, setPaymentModal] = useState({
		isOpen: false,
		type: PaymentType_PAYMENT,
		invoice: null,
	});
	const [isCreateInvoiceOpen, setIsCreateInvoiceOpen] = useState(false);
	const [viewingInvoiceId, setViewingInvoiceId] = useState(null);
	const [voidingInvoice, setVoidingInvoice] = useState(null);
	const [voidingPayment, setVoidingPayment] = useState(null);
	const [voidError, setVoidError] = useState("");

	const {
		data: ledger,
		isLoading,
		isError,
		error,
		refetch,
	} = useQuery({
		queryKey: ["patient-ledger", patientId],
		queryFn: () => getPatientLedger(patientId),
		enabled: Boolean(patientId) && canApi("api/billing", "getPatientLedger"),
	});

	const { data: currenciesData } = useQuery({
		queryKey: ["currencies", { is_active: "true" }],
		queryFn: () => getCurrencies({ is_active: "true" }),
		enabled: canApi("api/currencies", "get"),
		staleTime: 60_000,
	});

	const activeCurrencies = useMemo(() => {
		const list = Array.isArray(currenciesData)
			? currenciesData.filter((c) => c?.is_active !== false)
			: [];
		if (!list.some((c) => c.code === "USD" || c.is_base)) {
			return [
				{
					code: "USD",
					name_ar: "دولار أمريكي",
					symbol: "$",
					exchange_rate_to_usd: 1,
					is_base: true,
				},
				...list,
			];
		}
		return list;
	}, [currenciesData]);

	const previewCurrency = useMemo(() => {
		return (
			activeCurrencies.find((c) => c.code === previewCurrencyCode) ||
			activeCurrencies.find((c) => isBaseUsdCurrency(c)) ||
			activeCurrencies[0]
		);
	}, [activeCurrencies, previewCurrencyCode]);

	const showSecondaryPreview = previewCurrency && !isBaseUsdCurrency(previewCurrency);

	const voidInvoiceMutation = useMutation({
		mutationFn: ({ id, reason }) => voidInvoice(id, reason),
		onSuccess: async () => {
			toast.success("تم إلغاء الفاتورة (VOID) بنجاح");
			setVoidingInvoice(null);
			setVoidError("");
			await invalidateBillingAndClinicalQueries(queryClient);
		},
		onError: (err) => {
			const msg = extractErrorMessage(err, "تعذر إلغاء الفاتورة");
			setVoidError(msg);
			toast.error(msg);
		},
	});

	const voidPaymentMutation = useMutation({
		mutationFn: ({ id, reason }) => voidPayment(id, reason),
		onSuccess: async () => {
			toast.success("تم إلغاء الحركة المالية وتحديث رصيد المريض");
			setVoidingPayment(null);
			setVoidError("");
			await invalidateBillingAndClinicalQueries(queryClient);
		},
		onError: (err) => {
			const msg = extractErrorMessage(err, "تعذر إلغاء الحركة المالية");
			setVoidError(msg);
			toast.error(msg);
		},
	});

	if (isLoading) {
		return (
			<div className="flex min-h-[260px] items-center justify-center gap-2 text-sm text-slate-500">
				<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
				<span>جاري تحميل دفتر حساب المريض...</span>
			</div>
		);
	}

	if (isError || !ledger) {
		return (
			<div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-10 text-center">
				<p className="text-sm font-semibold text-rose-700">
					{extractErrorMessage(error, "تعذر جلب دفتر حساب المريض")}
				</p>
				<button
					type="button"
					onClick={() => refetch()}
					className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
				>
					<RefreshCw className="h-3.5 w-3.5" />
					<span>إعادة المحاولة</span>
				</button>
			</div>
		);
	}

	const summary = ledger.summary || {
		total_invoiced_usd: ledger.total_invoiced_usd ?? 0,
		total_paid_usd: ledger.total_paid_usd ?? 0,
		total_refunded_usd: ledger.total_refunded_usd ?? 0,
		net_paid_usd: ledger.net_paid_usd ?? 0,
		balance_due_usd: ledger.balance_due_usd ?? 0,
		credit_balance_usd: ledger.credit_balance_usd ?? 0,
		unpaid_invoices_count: ledger.unpaid_invoices_count ?? 0,
	};

	const invoices = Array.isArray(ledger.invoices) ? ledger.invoices : [];
	const payments = Array.isArray(ledger.payments) ? ledger.payments : [];

	const hasBalanceDue = Number(summary.balance_due_usd || 0) > 0;
	const hasCredit = Number(summary.credit_balance_usd || 0) > 0;
	const canCollectOnArchived = !isPatientActive && hasBalanceDue;
	const canRefundOnArchived = !isPatientActive && Number(summary.net_paid_usd || 0) > 0;

	return (
		<div className="space-y-6">
			{/* تنبيه المريض المؤرشف */}
			{!isPatientActive && (
				<div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
					<Archive className="h-4.5 w-4.5 shrink-0 text-amber-700" />
					<span>
						الملف مؤرشف — لا يمكن إصدار فواتير جديدة لهذا المريض
						{hasBalanceDue && canCreatePayment
							? "، ويمكنك تسوية الذمم القائمة فقط."
							: "."}
					</span>
				</div>
			)}

			{/* تنبيه وضع القراءة فقط للطبيب */}
			{isDoctor && (
				<div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs font-medium text-sky-900">
					<Eye className="h-4 w-4 shrink-0 text-sky-600" />
					<span>وضع العرض فقط — يمكنك الاطلاع على كشف حساب المريض وطباعة الفواتير.</span>
				</div>
			)}

			{/* بطاقات ملخص حساب المريض */}
			<div
				className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
					hasCredit ? "lg:grid-cols-4" : "lg:grid-cols-3"
				}`}
			>
				{/* إجمالي الفواتير */}
				<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
					<p className="text-xs font-semibold text-slate-500">إجمالي الفواتير (USD)</p>
					<p className="mt-1.5 font-mono text-2xl font-extrabold text-slate-900" dir="ltr">
						{formatUsd(summary.total_invoiced_usd)}
					</p>
					{showSecondaryPreview && (
						<p className="mt-0.5 font-mono text-xs font-bold text-sky-700" dir="ltr">
							≈ {formatMoneyByCurrency(summary.total_invoiced_usd, previewCurrency)}
						</p>
					)}
					<p className="mt-1 text-[11px] text-slate-500">
						{invoices.filter((i) => i.status !== InvoiceStatus_VOID).length} فاتورة نشطة
					</p>
				</div>

				{/* صافي المدفوع */}
				<div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
					<p className="text-xs font-semibold text-slate-500">صافي المدفوع</p>
					<p className="mt-1.5 font-mono text-2xl font-extrabold text-emerald-700" dir="ltr">
						{formatUsd(summary.net_paid_usd)}
					</p>
					{showSecondaryPreview && (
						<p className="mt-0.5 font-mono text-xs font-bold text-sky-700" dir="ltr">
							≈ {formatMoneyByCurrency(summary.net_paid_usd, previewCurrency)}
						</p>
					)}
					<p className="mt-1 text-[11px] text-slate-500">
						{Number(summary.total_refunded_usd || 0) > 0
							? `المقبوض ${formatUsd(summary.total_paid_usd)} — المسترد ${formatUsd(summary.total_refunded_usd)}`
							: "إجمالي المبالغ المسددة بنجاح"}
					</p>
				</div>

				{/* الرصيد المستحق */}
				<div
					className={`rounded-2xl border p-4 shadow-sm ${
						hasBalanceDue
							? "border-rose-300 bg-rose-50/70"
							: "border-emerald-300 bg-emerald-50/60"
					}`}
				>
					<div className="flex items-center justify-between">
						<p
							className={`text-xs font-bold ${
								hasBalanceDue ? "text-rose-900" : "text-emerald-900"
							}`}
						>
							الرصيد المستحق للدفع
						</p>
						{hasBalanceDue ? (
							<AlertCircle className="h-4.5 w-4.5 text-rose-600" />
						) : (
							<CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
						)}
					</div>
					<p
						className={`mt-1.5 font-mono text-2xl font-extrabold ${
							hasBalanceDue ? "text-rose-700" : "text-emerald-700"
						}`}
						dir="ltr"
					>
						{formatUsd(summary.balance_due_usd)}
					</p>
					{showSecondaryPreview && hasBalanceDue && (
						<p className="mt-0.5 font-mono text-xs font-bold text-rose-800" dir="ltr">
							≈ {formatMoneyByCurrency(summary.balance_due_usd, previewCurrency)}
						</p>
					)}
					<p
						className={`mt-1 text-[11px] font-semibold ${
							hasBalanceDue ? "text-rose-800" : "text-emerald-800"
						}`}
					>
						{hasBalanceDue
							? `${summary.unpaid_invoices_count} فاتورة غير مسددة بالكامل`
							: "الحساب مسدّد بالكامل ✓"}
					</p>
				</div>

				{/* الرصيد الدائن إن وُجد */}
				{hasCredit && (
					<div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-sm">
						<p className="text-xs font-bold text-sky-900">رصيد دائن للمريض</p>
						<p className="mt-1.5 font-mono text-2xl font-extrabold text-sky-700" dir="ltr">
							{formatUsd(summary.credit_balance_usd)}
						</p>
						{showSecondaryPreview && (
							<p className="mt-0.5 font-mono text-xs font-bold text-sky-800" dir="ltr">
								≈ {formatMoneyByCurrency(summary.credit_balance_usd, previewCurrency)}
							</p>
						)}
						<p className="mt-1 text-[11px] text-sky-800">دفعة مقدمة لصالح المريض</p>
					</div>
				)}
			</div>

			{/* شريط مبدّل معاينة العملات النشطة + أزرار الإجراءات السريعة */}
			<div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 lg:flex-row lg:items-center lg:justify-between">
				{activeCurrencies.length > 1 ? (
					<div className="flex flex-wrap items-center gap-2">
						<span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
							<Coins className="h-4 w-4 text-sky-600" />
							<span>معاينة الرصيد بالعملة:</span>
						</span>
						<div className="flex flex-wrap gap-1.5">
							{activeCurrencies.map((curr) => {
								const active = previewCurrency?.code === curr.code;
								return (
									<button
										key={curr.code}
										type="button"
										onClick={() => setPreviewCurrencyCode(curr.code)}
										className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
											active
												? "border-sky-700 bg-sky-700 text-white"
												: "border-slate-200 bg-white text-slate-700 hover:bg-sky-50"
										}`}
									>
										{curr.name_ar} ({curr.symbol})
									</button>
								);
							})}
						</div>
					</div>
				) : (
					<div />
				)}

				{!isDoctor && (
					<div className="flex flex-wrap items-center gap-2">
						{canCreatePayment && (isPatientActive || canCollectOnArchived) && (
							<button
								type="button"
								onClick={() =>
									setPaymentModal({
										isOpen: true,
										type: PaymentType_PAYMENT,
										invoice: null,
									})
								}
								className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
							>
								<Plus className="h-3.5 w-3.5" />
								<span>تحصيل دفعة</span>
							</button>
						)}

						{canCreateInvoice && isPatientActive && (
							<button
								type="button"
								onClick={() => setIsCreateInvoiceOpen(true)}
								className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
							>
								<FilePlus2 className="h-3.5 w-3.5 text-teal-600" />
								<span>فاتورة جديدة</span>
							</button>
						)}

						{canCreateRefund && (isPatientActive || canRefundOnArchived) && (
							<button
								type="button"
								onClick={() =>
									setPaymentModal({
										isOpen: true,
										type: PaymentType_REFUND,
										invoice: null,
									})
								}
								className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
							>
								<ArrowUpRight className="h-3.5 w-3.5" />
								<span>تسجيل استرداد</span>
							</button>
						)}
					</div>
				)}
			</div>

			{/* القسم 1: فواتير المريض */}
			<section className="space-y-2.5">
				<h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
					<FileText className="h-4.5 w-4.5 text-teal-600" />
					<span>فواتير المريض ({invoices.length})</span>
				</h3>

				{invoices.length === 0 ? (
					<div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
						لا توجد فواتير صادرة لهذا المريض حتى الآن.
					</div>
				) : (
					<div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
						<table className="w-full min-w-[720px] text-right text-xs">
							<thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
								<tr>
									<th className="px-4 py-3">رقم الفاتورة</th>
									<th className="px-4 py-3">التاريخ</th>
									<th className="px-4 py-3">الطبيب</th>
									<th className="px-4 py-3">الإجمالي ($)</th>
									<th className="px-4 py-3">المدفوع ($)</th>
									<th className="px-4 py-3">المتبقي ($)</th>
									<th className="px-4 py-3">الحالة</th>
									<th className="px-4 py-3 text-left">إجراءات</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100">
								{invoices.map((inv) => {
									const meta = getInvoiceStatusMeta(inv.status);
									const isVoid = inv.status === InvoiceStatus_VOID;
									const canPayThis =
										canCreatePayment &&
										OPEN_INVOICE_STATUSES.includes(inv.status) &&
										Number(inv.remaining_usd || 0) > 0;

									return (
										<tr
											key={inv.id}
											className={isVoid ? "bg-slate-50/80 opacity-65" : "hover:bg-slate-50/70"}
										>
											<td className="px-4 py-3">
												<button
													type="button"
													onClick={() => setViewingInvoiceId(inv.id)}
													className="font-mono font-bold text-teal-700 hover:underline"
													dir="ltr"
												>
													{inv.invoice_number}
												</button>
											</td>
											<td className="px-4 py-3 font-mono text-slate-600" dir="ltr">
												{inv.issue_date}
											</td>
											<td className="px-4 py-3 text-slate-600">
												{inv.doctor?.full_name ? `د. ${inv.doctor.full_name}` : "—"}
											</td>
											<td className="px-4 py-3 font-mono font-bold text-slate-900" dir="ltr">
												{formatUsd(inv.total_usd)}
											</td>
											<td className="px-4 py-3 font-mono font-semibold text-emerald-700" dir="ltr">
												{formatUsd(inv.paid_usd)}
											</td>
											<td
												className={`px-4 py-3 font-mono font-extrabold ${
													Number(inv.remaining_usd) > 0 && !isVoid
														? "text-rose-700"
														: "text-slate-600"
												}`}
												dir="ltr"
											>
												{formatUsd(inv.remaining_usd)}
											</td>
											<td className="px-4 py-3">
												<span
													className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
												>
													<span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
													<span>{meta.label}</span>
												</span>
											</td>
											<td className="px-4 py-3">
												<div className="flex items-center justify-end gap-1.5">
													<button
														type="button"
														onClick={() => setViewingInvoiceId(inv.id)}
														className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
													>
														<Eye className="h-3.5 w-3.5" />
														<span>عرض / طباعة</span>
													</button>

													{canPayThis && (
														<button
															type="button"
															onClick={() =>
																setPaymentModal({
																	isOpen: true,
																	type: PaymentType_PAYMENT,
																	invoice: inv,
																})
															}
															className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-teal-700"
														>
															<Wallet className="h-3.5 w-3.5" />
															<span>تحصيل</span>
														</button>
													)}

													{canVoidInvoice && !isVoid && (
														<button
															type="button"
															title="إلغاء الفاتورة (VOID)"
															onClick={() => {
																if (Number(inv.paid_usd || 0) > 0) {
																	toast.info(
																		"يجب إلغاء الدفعات النشطة على الفاتورة أولاً من تفاصيل الفاتورة.",
																	);
																	setViewingInvoiceId(inv.id);
																	return;
																}
																setVoidError("");
																setVoidingInvoice(inv);
															}}
															className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
														>
															<Ban className="h-3.5 w-3.5" />
														</button>
													)}
												</div>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}
			</section>

			{/* القسم 2: دفعات واستردادات المريض */}
			<section className="space-y-2.5">
				<h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
					<Receipt className="h-4.5 w-4.5 text-teal-600" />
					<span>سجل دفعات واستردادات المريض ({payments.length})</span>
				</h3>

				{payments.length === 0 ? (
					<div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
						لا توجد دفعات أو استردادات مسجلة لهذا المريض حتى الآن.
					</div>
				) : (
					<div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
						<table className="w-full min-w-[780px] text-right text-xs">
							<thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
								<tr>
									<th className="px-4 py-3">رقم الإيصال</th>
									<th className="px-4 py-3">التاريخ</th>
									<th className="px-4 py-3">الفاتورة</th>
									<th className="px-4 py-3">النوع والطريقة</th>
									<th className="px-4 py-3">المبلغ الأصلي + سعر الصرف المثبّت</th>
									<th className="px-4 py-3">المكافئ ($)</th>
									<th className="px-4 py-3">المستلِم</th>
									<th className="px-4 py-3 text-left">إجراءات</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100">
								{payments.map((pay) => {
									const typeMeta = getPaymentTypeMeta(pay.payment_type);
									const methodMeta = getPaymentMethodMeta(pay.payment_method);
									const isRef = pay.payment_type === PaymentType_REFUND;
									const isVoid = Boolean(pay.is_void);

									return (
										<tr
											key={pay.id}
											className={isVoid ? "bg-slate-50/80 opacity-60" : "hover:bg-slate-50/70"}
										>
											<td className="px-4 py-3">
												<span
													className={`font-mono font-bold text-slate-900 ${
														isVoid ? "line-through" : ""
													}`}
													dir="ltr"
												>
													{pay.receipt_number}
												</span>
												{isVoid && (
													<span className="mr-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
														VOID
													</span>
												)}
											</td>
											<td className="px-4 py-3 font-mono text-slate-600" dir="ltr">
												{pay.payment_date}
											</td>
											<td className="px-4 py-3">
												{pay.invoice_id ? (
													<button
														type="button"
														onClick={() => setViewingInvoiceId(pay.invoice_id)}
														className="font-mono font-bold text-teal-700 hover:underline"
														dir="ltr"
													>
														{pay.invoice?.invoice_number || `#${pay.invoice_id}`}
													</button>
												) : (
													<span className="text-slate-400">على الحساب العام</span>
												)}
											</td>
											<td className="px-4 py-3">
												<div className="flex flex-wrap items-center gap-1">
													<span
														className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${typeMeta.badgeClass}`}
													>
														{typeMeta.shortLabel}
													</span>
													<span
														className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${methodMeta.badgeClass}`}
													>
														{methodMeta.label}
													</span>
												</div>
											</td>
											<td className="px-4 py-3">
												<p className="font-mono font-bold text-slate-900" dir="ltr">
													{formatOriginalAmount(
														pay.amount_original,
														pay.currency_code,
														pay.currency?.symbol || pay.currency_code,
													)}
												</p>
												<p className="font-mono text-[10px] text-slate-500" dir="ltr">
													{isBaseUsd(pay.currency_code)
														? "عملة الأساس (USD)"
														: `1$ = ${formatSnapshotRate(pay.exchange_rate_snapshot)} ${pay.currency_code}`}
												</p>
											</td>
											<td
												className={`px-4 py-3 font-mono font-extrabold ${
													isRef ? "text-rose-700" : "text-emerald-700"
												}`}
												dir="ltr"
											>
												{isRef ? "-" : ""}
												{formatUsd(pay.amount_usd)}
											</td>
											<td className="px-4 py-3 text-slate-600">
												{pay.receiver?.full_name || "—"}
											</td>
											<td className="px-4 py-3">
												<div className="flex items-center justify-end gap-1.5">
													<button
														type="button"
														onClick={() => printPaymentReceipt(pay, patient)}
														title="طباعة الإيصال"
														className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700"
													>
														<Printer className="h-3.5 w-3.5" />
													</button>

													{canVoidPayment && !isVoid && (
														<button
															type="button"
															title="إلغاء الإيصال (VOID)"
															onClick={() => {
																setVoidError("");
																setVoidingPayment(pay);
															}}
															className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
														>
															<Ban className="h-3.5 w-3.5" />
														</button>
													)}
												</div>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}
			</section>

			{/* النوافذ المنبثقة */}
			<PaymentModal
				isOpen={paymentModal.isOpen}
				onClose={() => setPaymentModal((prev) => ({ ...prev, isOpen: false }))}
				initialType={paymentModal.type}
				lockedPatient={patient}
				lockedInvoice={paymentModal.invoice}
			/>

			<CreateInvoiceModal
				isOpen={isCreateInvoiceOpen}
				onClose={() => setIsCreateInvoiceOpen(false)}
				lockedPatient={patient}
			/>

			<InvoiceDetailsModal
				isOpen={Boolean(viewingInvoiceId)}
				onClose={() => setViewingInvoiceId(null)}
				invoiceId={viewingInvoiceId}
			/>

			<VoidReasonModal
				isOpen={Boolean(voidingInvoice)}
				onClose={() => setVoidingInvoice(null)}
				targetType="invoice"
				targetLabel={voidingInvoice?.invoice_number || ""}
				summaryText={
					voidingInvoice ? `إجمالي الفاتورة: ${formatUsd(voidingInvoice.total_usd)}` : ""
				}
				isSubmitting={voidInvoiceMutation.isPending}
				serverError={voidError}
				onConfirm={(reason) =>
					voidInvoiceMutation.mutate({ id: voidingInvoice.id, reason })
				}
			/>

			<VoidReasonModal
				isOpen={Boolean(voidingPayment)}
				onClose={() => setVoidingPayment(null)}
				targetType="payment"
				targetLabel={voidingPayment?.receipt_number || ""}
				summaryText={
					voidingPayment
						? `المبلغ: ${formatOriginalAmount(
								voidingPayment.amount_original,
								voidingPayment.currency_code,
								voidingPayment.currency?.symbol,
							)} (${formatUsd(voidingPayment.amount_usd)})`
						: ""
				}
				isSubmitting={voidPaymentMutation.isPending}
				serverError={voidError}
				onConfirm={(reason) =>
					voidPaymentMutation.mutate({ id: voidingPayment.id, reason })
				}
			/>
		</div>
	);
}
