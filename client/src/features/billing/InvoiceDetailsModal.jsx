import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	AlertTriangle,
	Ban,
	Building2,
	Calendar,
	ExternalLink,
	FileText,
	Loader2,
	Printer,
	RefreshCw,
	Stethoscope,
	User,
	Wallet,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import {
	getInvoiceById,
	voidInvoice,
	voidPayment,
} from "../../shared/api/billingApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import {
	InvoiceStatus_VOID,
	OPEN_INVOICE_STATUSES,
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
import PaymentModal from "./PaymentModal";
import { printInvoiceDocument, printPaymentReceipt } from "./printBillingDocument";
import VoidReasonModal from "./VoidReasonModal";

export default function InvoiceDetailsModal({
	isOpen,
	onClose,
	invoiceId,
	zIndexClass = "z-50",
}) {
	const { system, canApi } = useAuth();
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const canCollectPayment = canApi("api/billing", "createPayment");
	const canVoidInvoice = canApi("api/billing", "voidInvoice");
	const canVoidPayment = canApi("api/billing", "voidPayment");
	const queryClient = useQueryClient();
	const toast = useToast();

	const numericId = invoiceId ? Number(invoiceId) : null;

	const [isCollectOpen, setIsCollectOpen] = useState(false);
	const [isVoidInvoiceOpen, setIsVoidInvoiceOpen] = useState(false);
	const [voidingPaymentObj, setVoidingPaymentObj] = useState(null);
	const [voidError, setVoidError] = useState("");

	const {
		data: invoice,
		isLoading,
		isError,
		error,
		refetch,
	} = useQuery({
		queryKey: ["invoice", numericId],
		queryFn: () => getInvoiceById(numericId),
		enabled: isOpen && Boolean(numericId),
	});

	const activePayments = useMemo(() => {
		if (!Array.isArray(invoice?.payments)) return [];
		return invoice.payments.filter((p) => !p.is_void);
	}, [invoice]);

	const hasActivePayments =
		activePayments.length > 0 || Number(invoice?.paid_usd || 0) > 0;

	const voidInvoiceMutation = useMutation({
		mutationFn: (reason) => voidInvoice(numericId, reason),
		onSuccess: async () => {
			toast.success("تم إلغاء الفاتورة (VOID) بنجاح");
			setIsVoidInvoiceOpen(false);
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
			toast.success("تم إلغاء الحركة المالية وتحديث رصيد الفاتورة");
			setVoidingPaymentObj(null);
			setVoidError("");
			await invalidateBillingAndClinicalQueries(queryClient);
		},
		onError: (err) => {
			const msg = extractErrorMessage(err, "تعذر إلغاء الحركة المالية");
			setVoidError(msg);
			toast.error(msg);
		},
	});

	const isOpenInvoice =
		invoice &&
		OPEN_INVOICE_STATUSES.includes(invoice.status) &&
		Number(invoice.remaining_usd || 0) > 0;
	const isVoid = invoice?.status === InvoiceStatus_VOID;
	const statusMeta = getInvoiceStatusMeta(invoice?.status);

	return (
		<>
			<Modal
				isOpen={isOpen}
				onClose={onClose}
				title={
					invoice
						? `تفاصيل الفاتورة ${invoice.invoice_number}`
						: "تفاصيل الفاتورة"
				}
				subtitle="عرض كامل لبنود الفاتورة وسجل الدفعات وأسعار الصرف المثبّتة مع خيار الطباعة الفورية."
				size="xl"
				zIndexClass={zIndexClass}
				footer={
					<div className="flex w-full flex-wrap items-center justify-between gap-2">
						<div className="flex flex-wrap items-center gap-2">
							{invoice && canVoidInvoice && !isVoid && (
								<button
									type="button"
									disabled={hasActivePayments}
									title={
										hasActivePayments
											? "يجب إلغاء الدفعات النشطة المسجلة على الفاتورة أولاً قبل إلغاء الفاتورة"
											: "إلغاء الفاتورة محاسبياً (VOID)"
									}
									onClick={() => {
										setVoidError("");
										setIsVoidInvoiceOpen(true);
									}}
									className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-45"
								>
									<Ban className="h-3.5 w-3.5" />
									<span>إلغاء الفاتورة (VOID)</span>
								</button>
							)}
						</div>

						<div className="flex flex-wrap items-center gap-2">
							{invoice && (
								<button
									type="button"
									onClick={() => printInvoiceDocument(invoice)}
									className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
								>
									<Printer className="h-3.5 w-3.5" />
									<span>طباعة الفاتورة / الإيصال</span>
								</button>
							)}

							{isOpenInvoice && canCollectPayment && (
								<button
									type="button"
									onClick={() => setIsCollectOpen(true)}
									className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
								>
									<Wallet className="h-3.5 w-3.5" />
									<span>تحصيل دفعة</span>
								</button>
							)}

							<button
								type="button"
								onClick={onClose}
								className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
							>
								إغلاق
							</button>
						</div>
					</div>
				}
			>
				{isLoading ? (
					<div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
						<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
						<span>جاري تحميل تفاصيل الفاتورة...</span>
					</div>
				) : isError || !invoice ? (
					<div className="py-12 text-center">
						<p className="text-sm font-semibold text-rose-600">
							{extractErrorMessage(error, "تعذر جلب تفاصيل الفاتورة")}
						</p>
						<button
							type="button"
							onClick={() => refetch()}
							className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
						>
							<RefreshCw className="h-3.5 w-3.5" />
							<span>إعادة المحاولة</span>
						</button>
					</div>
				) : (
					<div className="space-y-5">
						{/* شريط الفاتورة الملغاة إن وُجد */}
						{isVoid && (
							<div className="flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-950">
								<Ban className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-700" />
								<div className="space-y-0.5">
									<p className="font-bold text-rose-900">هذه الفاتورة ملغاة محاسبياً (VOID)</p>
									<p>
										<strong>سبب الإلغاء:</strong> {invoice.void_reason || "غير محدد"}
									</p>
									<p className="text-[11px] text-rose-800">
										{invoice.voider?.full_name && `بواسطة: ${invoice.voider.full_name} • `}
										{invoice.voided_at &&
											`بتاريخ: ${new Date(invoice.voided_at).toLocaleString("ar-SY-u-nu-latn")}`}
									</p>
								</div>
							</div>
						)}

						{/* تنبيه المدير عند وجود دفعات نشطة تمنع إلغاء الفاتورة مباشرة */}
						{canVoidInvoice && !isVoid && hasActivePayments && (
							<div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
								<AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
								<span>
									تحتوي الفاتورة على دفعات نشطة؛ لإلغاء الفاتورة يجب أولاً إلغاء الدفعات النشطة من
									جدول الدفعات أدناه.
								</span>
							</div>
						)}

						{/* بطاقة البيانات الأساسية */}
						<div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
							<div>
								<p className="text-[11px] font-medium text-slate-500">المريض</p>
								{invoice.patient ? (
									<Link
										to={`/patients/${invoice.patient.id || invoice.patient_id}`}
										onClick={onClose}
										className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 hover:text-teal-700"
									>
										<User className="h-3.5 w-3.5 text-teal-600" />
										<span>{invoice.patient.full_name}</span>
										<ExternalLink className="h-3 w-3 text-slate-400" />
									</Link>
								) : (
									<p className="mt-1 text-sm font-bold text-slate-800">
										#{invoice.patient_id}
									</p>
								)}
								{invoice.patient?.phone && (
									<p className="font-mono text-[11px] text-slate-500" dir="ltr">
										{invoice.patient.phone}
									</p>
								)}
							</div>

							<div>
								<p className="text-[11px] font-medium text-slate-500">رقم وتاريخ الفاتورة</p>
								<p className="mt-1 font-mono text-sm font-bold text-slate-900" dir="ltr">
									{invoice.invoice_number}
								</p>
								<p className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
									<Calendar className="h-3 w-3" />
									<span dir="ltr">{invoice.issue_date}</span>
								</p>
							</div>

							<div>
								<p className="text-[11px] font-medium text-slate-500">الطبيب والعيادة</p>
								<p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-slate-800">
									<Stethoscope className="h-3.5 w-3.5 text-slate-400" />
									<span>
										{invoice.doctor?.full_name ? `د. ${invoice.doctor.full_name}` : "غير محدد"}
									</span>
								</p>
								{(isMultiClinic || invoice.clinic?.name) && (
									<p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
										<Building2 className="h-3 w-3" />
										<span>{invoice.clinic?.name || "—"}</span>
									</p>
								)}
							</div>

							<div>
								<p className="text-[11px] font-medium text-slate-500">الحالة المحاسبية</p>
								<div className="mt-1.5">
									<span
										className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusMeta.badgeClass}`}
									>
										<span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
										<span>{statusMeta.label}</span>
									</span>
								</div>
								{invoice.session_id && (
									<p className="mt-1 text-[11px] text-slate-500">
										مرتبطة بالجلسة <strong className="font-mono">#{invoice.session_id}</strong>
									</p>
								)}
							</div>
						</div>

						{/* ملخص المبالغ بالدولار */}
						<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
							<div className="rounded-xl border border-slate-200 bg-white p-3">
								<p className="text-[11px] font-semibold text-slate-500">المجموع الفرعي</p>
								<p className="mt-1 font-mono text-base font-bold text-slate-800" dir="ltr">
									{formatUsd(invoice.subtotal_usd)}
								</p>
							</div>
							<div className="rounded-xl border border-slate-200 bg-white p-3">
								<p className="text-[11px] font-semibold text-slate-500">الخصم</p>
								<p className="mt-1 font-mono text-base font-bold text-slate-700" dir="ltr">
									{formatUsd(invoice.discount_usd)}
								</p>
							</div>
							<div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
								<p className="text-[11px] font-semibold text-emerald-800">صافي المدفوع</p>
								<p className="mt-1 font-mono text-base font-extrabold text-emerald-700" dir="ltr">
									{formatUsd(invoice.paid_usd)}
								</p>
							</div>
							<div
								className={`rounded-xl border p-3 ${
									Number(invoice.remaining_usd) > 0 && !isVoid
										? "border-rose-200 bg-rose-50/60"
										: "border-teal-200 bg-teal-50/50"
								}`}
							>
								<p className="text-[11px] font-semibold text-slate-600">
									المتبقي من صافي ({formatUsd(invoice.total_usd)})
								</p>
								<p
									className={`mt-1 font-mono text-base font-extrabold ${
										Number(invoice.remaining_usd) > 0 && !isVoid
											? "text-rose-700"
											: "text-teal-700"
									}`}
									dir="ltr"
								>
									{formatUsd(invoice.remaining_usd)}
								</p>
							</div>
						</div>

						{/* جدول البنود */}
						<div className="space-y-2">
							<h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
								<FileText className="h-4 w-4 text-teal-600" />
								<span>بنود الفاتورة ({invoice.items?.length || 0})</span>
							</h4>
							<div className="overflow-x-auto rounded-xl border border-slate-200">
								<table className="w-full min-w-[580px] text-right text-xs">
									<thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
										<tr>
											<th className="px-3.5 py-2.5">#</th>
											<th className="px-3.5 py-2.5">البند / الإجراء</th>
											<th className="px-3.5 py-2.5 text-center">السن</th>
											<th className="px-3.5 py-2.5 text-center">الكمية</th>
											<th className="px-3.5 py-2.5">سعر الوحدة</th>
											<th className="px-3.5 py-2.5">الخصم</th>
											<th className="px-3.5 py-2.5">الإجمالي</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-slate-100 bg-white">
										{(invoice.items || []).map((item, idx) => (
											<tr key={item.id || idx} className="hover:bg-slate-50/70">
												<td className="px-3.5 py-2.5 font-mono text-slate-400">
													{idx + 1}
												</td>
												<td className="px-3.5 py-2.5">
													<p className="font-bold text-slate-900">
														{item.description || item.procedure?.name}
													</p>
													{item.notes && (
														<p className="mt-0.5 text-[11px] text-slate-500">
															{item.notes}
														</p>
													)}
												</td>
												<td className="px-3.5 py-2.5 text-center">
													{item.tooth_number ? (
														<span className="inline-flex rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 font-mono text-[11px] font-bold text-teal-800">
															#{item.tooth_number}
														</span>
													) : (
														<span className="text-slate-400">—</span>
													)}
												</td>
												<td className="px-3.5 py-2.5 text-center font-mono font-semibold">
													{item.quantity}
												</td>
												<td className="px-3.5 py-2.5 font-mono" dir="ltr">
													{formatUsd(item.unit_price_usd)}
												</td>
												<td className="px-3.5 py-2.5 font-mono text-slate-500" dir="ltr">
													{Number(item.discount_usd) > 0
														? formatUsd(item.discount_usd)
														: "—"}
												</td>
												<td className="px-3.5 py-2.5 font-mono font-bold text-slate-900" dir="ltr">
													{formatUsd(item.line_total_usd)}
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</div>

						{/* جدول الدفعات والاستردادات المرتبطة */}
						<div className="space-y-2">
							<h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
								<Wallet className="h-4 w-4 text-teal-600" />
								<span>
									سجل الدفعات والحركات على الفاتورة ({invoice.payments?.length || 0})
								</span>
							</h4>

							{!invoice.payments || invoice.payments.length === 0 ? (
								<div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
									لم تُسجّل أي دفعات على هذه الفاتورة بعد.
								</div>
							) : (
								<div className="overflow-x-auto rounded-xl border border-slate-200">
									<table className="w-full min-w-[660px] text-right text-xs">
										<thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
											<tr>
												<th className="px-3.5 py-2.5">رقم الإيصال</th>
												<th className="px-3.5 py-2.5">التاريخ</th>
												<th className="px-3.5 py-2.5">النوع / الطريقة</th>
												<th className="px-3.5 py-2.5">المبلغ بالعملة الأصلية</th>
												<th className="px-3.5 py-2.5">المكافئ ($)</th>
												<th className="px-3.5 py-2.5">المستلِم</th>
												<th className="px-3.5 py-2.5 text-left">إجراءات</th>
											</tr>
										</thead>
										<tbody className="divide-y divide-slate-100 bg-white">
											{invoice.payments.map((pay) => {
												const typeMeta = getPaymentTypeMeta(pay.payment_type);
												const methodMeta = getPaymentMethodMeta(pay.payment_method);
												const isRef = pay.payment_type === PaymentType_REFUND;
												return (
													<tr
														key={pay.id}
														className={
															pay.is_void
																? "bg-slate-50/80 opacity-60"
																: "hover:bg-slate-50/70"
														}
													>
														<td className="px-3.5 py-2.5 font-mono font-bold text-slate-800" dir="ltr">
															<span className={pay.is_void ? "line-through" : ""}>
																{pay.receipt_number}
															</span>
															{pay.is_void && (
																<span className="mr-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
																	VOID
																</span>
															)}
														</td>
														<td className="px-3.5 py-2.5 font-mono text-slate-600" dir="ltr">
															{pay.payment_date}
														</td>
														<td className="px-3.5 py-2.5">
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
														<td className="px-3.5 py-2.5">
															<p className="font-mono font-bold text-slate-900" dir="ltr">
																{formatOriginalAmount(
																	pay.amount_original,
																	pay.currency_code,
																	pay.currency?.symbol || pay.currency_code,
																)}
															</p>
															{!isBaseUsd(pay.currency_code) && (
																<p className="font-mono text-[10px] text-slate-500" dir="ltr">
																	سعر مثبت: 1$ = {formatSnapshotRate(pay.exchange_rate_snapshot)}{" "}
																	{pay.currency_code}
																</p>
															)}
														</td>
														<td
															className={`px-3.5 py-2.5 font-mono font-extrabold ${
																isRef ? "text-rose-700" : "text-emerald-700"
															}`}
															dir="ltr"
														>
															{isRef ? "-" : ""}
															{formatUsd(pay.amount_usd)}
														</td>
														<td className="px-3.5 py-2.5 text-slate-600">
															{pay.receiver?.full_name || "—"}
															{pay.is_void && pay.void_reason && (
																<p className="text-[10px] text-rose-700">
																	سبب الإلغاء: {pay.void_reason}
																</p>
															)}
														</td>
														<td className="px-3.5 py-2.5">
															<div className="flex items-center justify-end gap-1.5">
																<button
																	type="button"
																	title="طباعة الإيصال"
																	onClick={() =>
																		printPaymentReceipt(
																			{
																				...pay,
																				invoice: {
																					id: invoice.id,
																					invoice_number: invoice.invoice_number,
																				},
																				clinic: pay.clinic || invoice.clinic,
																			},
																			invoice.patient,
																		)
																	}
																	className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700"
																>
																	<Printer className="h-3.5 w-3.5" />
																</button>
																{canVoidPayment && !pay.is_void && (
																	<button
																		type="button"
																		title="إلغاء الإيصال (VOID)"
																		onClick={() => {
																			setVoidError("");
																			setVoidingPaymentObj(pay);
																		}}
																		className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 transition hover:bg-rose-100"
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
						</div>

						{invoice.notes && (
							<div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
								<p className="font-bold text-slate-700">ملاحظات الفاتورة:</p>
								<p className="mt-1 whitespace-pre-wrap text-slate-600">{invoice.notes}</p>
							</div>
						)}
					</div>
				)}
			</Modal>

			{/* نافذة تحصيل دفعة مكدّسة فوق تفاصيل الفاتورة (z-[60]) */}
			{invoice && isCollectOpen && (
				<PaymentModal
					isOpen={isCollectOpen}
					onClose={() => setIsCollectOpen(false)}
					lockedPatient={invoice.patient}
					lockedInvoice={invoice}
					zIndexClass="z-[60]"
				/>
			)}

			{/* نافذة تأكيد إلغاء الفاتورة مكدّسة (z-[60]) */}
			<VoidReasonModal
				isOpen={isVoidInvoiceOpen}
				onClose={() => setIsVoidInvoiceOpen(false)}
				targetType="invoice"
				targetLabel={invoice?.invoice_number || ""}
				summaryText={
					invoice ? `قيمة الفاتورة: ${formatUsd(invoice.total_usd)}` : ""
				}
				isSubmitting={voidInvoiceMutation.isPending}
				serverError={voidError}
				onConfirm={(reason) => voidInvoiceMutation.mutate(reason)}
				zIndexClass="z-[60]"
			/>

			{/* نافذة تأكيد إلغاء دفعة مرتبطة مكدّسة (z-[60]) */}
			<VoidReasonModal
				isOpen={Boolean(voidingPaymentObj)}
				onClose={() => setVoidingPaymentObj(null)}
				targetType="payment"
				targetLabel={voidingPaymentObj?.receipt_number || ""}
				summaryText={
					voidingPaymentObj
						? `المبلغ: ${formatOriginalAmount(
								voidingPaymentObj.amount_original,
								voidingPaymentObj.currency_code,
								voidingPaymentObj.currency?.symbol,
							)} (${formatUsd(voidingPaymentObj.amount_usd)})`
						: ""
				}
				isSubmitting={voidPaymentMutation.isPending}
				serverError={voidError}
				onConfirm={(reason) =>
					voidPaymentMutation.mutate({ id: voidingPaymentObj.id, reason })
				}
				zIndexClass="z-[60]"
			/>
		</>
	);
}
