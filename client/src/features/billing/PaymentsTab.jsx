import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
	Ban,
	ChevronLeft,
	ChevronRight,
	Loader2,
	Printer,
	Receipt,
	RefreshCw,
	RotateCcw,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getPayments } from "../../shared/api/billingApi";
import { getClinics } from "../../shared/api/clinicsApi";
import { getCurrencies } from "../../shared/api/currenciesApi";
import { extractErrorMessage } from "../../shared/components/ToastProvider";
import {
	ALL_PAYMENT_METHODS,
	PaymentType_PAYMENT,
	PaymentType_REFUND,
	formatOriginalAmount,
	formatSnapshotRate,
	formatUsd,
	getPaymentMethodMeta,
	getPaymentTypeMeta,
	isBaseUsd,
} from "./billingUtils";
import { printPaymentReceipt } from "./printBillingDocument";

const INPUT_CLASS =
	"rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export default function PaymentsTab({
	onOpenInvoiceDetails,
	onRequestVoidPayment,
}) {
	const { system, canApi } = useAuth();
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const canVoidPayment = canApi("api/billing", "voidPayment");

	const [currencyCode, setCurrencyCode] = useState("");
	const [paymentType, setPaymentType] = useState("");
	const [paymentMethod, setPaymentMethod] = useState("");
	const [clinicId, setClinicId] = useState("");
	const [dateFrom, setDateFrom] = useState("");
	const [dateTo, setDateTo] = useState("");
	const [includeVoid, setIncludeVoid] = useState(false);
	const [page, setPage] = useState(1);

	useEffect(() => {
		setPage(1);
	}, [currencyCode, paymentType, paymentMethod, clinicId, dateFrom, dateTo, includeVoid]);

	const { data: currenciesData } = useQuery({
		queryKey: ["currencies"],
		queryFn: () => getCurrencies(),
		enabled: canApi("api/currencies", "get"),
		staleTime: 60_000,
	});

	const { data: clinicsData } = useQuery({
		queryKey: ["clinics", "all-filter"],
		queryFn: () => getClinics(),
		enabled: isMultiClinic && canApi("api/clinics", "get"),
		staleTime: 60_000,
	});

	const currencies = Array.isArray(currenciesData) ? currenciesData : [];
	const clinics = Array.isArray(clinicsData?.items) ? clinicsData.items : [];

	const queryParams = useMemo(() => {
		const params = {
			page,
			limit: 15,
			include_void: includeVoid ? "true" : "false",
		};
		if (currencyCode) params.currency_code = currencyCode;
		if (paymentType) params.payment_type = paymentType;
		if (paymentMethod) params.payment_method = paymentMethod;
		if (isMultiClinic && clinicId) params.clinic_id = Number(clinicId);
		if (dateFrom) params.date_from = dateFrom;
		if (dateTo) params.date_to = dateTo;
		return params;
	}, [
		page,
		includeVoid,
		currencyCode,
		paymentType,
		paymentMethod,
		isMultiClinic,
		clinicId,
		dateFrom,
		dateTo,
	]);

	const {
		data,
		isLoading,
		isFetching,
		isError,
		error,
		refetch,
	} = useQuery({
		queryKey: ["payments", queryParams],
		queryFn: () => getPayments(queryParams),
		enabled: canApi("api/billing", "getPayments"),
	});

	const payments = Array.isArray(data?.items) ? data.items : [];
	const pagination = data?.pagination || { total: 0, page: 1, totalPages: 1 };

	const hasFilters = Boolean(
		currencyCode || paymentType || paymentMethod || clinicId || dateFrom || dateTo || includeVoid,
	);

	const resetFilters = () => {
		setCurrencyCode("");
		setPaymentType("");
		setPaymentMethod("");
		setClinicId("");
		setDateFrom("");
		setDateTo("");
		setIncludeVoid(false);
		setPage(1);
	};

	return (
		<div className="space-y-4">
			{/* شريط الفلاتر */}
			<div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
				<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
					<select
						value={currencyCode}
						onChange={(e) => setCurrencyCode(e.target.value)}
						className={INPUT_CLASS}
					>
						<option value="">كل العملات</option>
						{currencies.map((c) => (
							<option key={c.code} value={c.code}>
								{c.name_ar} ({c.code})
							</option>
						))}
					</select>

					<select
						value={paymentType}
						onChange={(e) => setPaymentType(e.target.value)}
						className={INPUT_CLASS}
					>
						<option value="">كل الأنواع (قبض + استرداد)</option>
						<option value={PaymentType_PAYMENT}>دفعة مقبوضة (PAYMENT)</option>
						<option value={PaymentType_REFUND}>استرداد نقدي (REFUND)</option>
					</select>

					<select
						value={paymentMethod}
						onChange={(e) => setPaymentMethod(e.target.value)}
						className={INPUT_CLASS}
					>
						<option value="">كل طرق الدفع</option>
						{ALL_PAYMENT_METHODS.map((m) => (
							<option key={m} value={m}>
								{getPaymentMethodMeta(m).label}
							</option>
						))}
					</select>

					{isMultiClinic && (
						<select
							value={clinicId}
							onChange={(e) => setClinicId(e.target.value)}
							className={INPUT_CLASS}
						>
							<option value="">كل العيادات</option>
							{clinics.map((c) => (
								<option key={c.id} value={c.id}>
									{c.name}
								</option>
							))}
						</select>
					)}

					<input
						type="date"
						dir="ltr"
						value={dateFrom}
						onChange={(e) => setDateFrom(e.target.value)}
						title="من تاريخ"
						className={INPUT_CLASS}
					/>

					<input
						type="date"
						dir="ltr"
						value={dateTo}
						onChange={(e) => setDateTo(e.target.value)}
						title="إلى تاريخ"
						className={INPUT_CLASS}
					/>
				</div>

				<div className="flex flex-wrap items-center justify-between gap-2 pt-1">
					<label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
						<input
							type="checkbox"
							checked={includeVoid}
							onChange={(e) => setIncludeVoid(e.target.checked)}
							className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
						/>
						<span>إظهار الإيصالات الملغاة (VOID)</span>
					</label>

					{hasFilters && (
						<button
							type="button"
							onClick={resetFilters}
							className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
						>
							<RotateCcw className="h-3.5 w-3.5" />
							<span>إعادة ضبط الفلاتر</span>
						</button>
					)}
				</div>
			</div>

			{/* جدول الدفعات والإيصالات */}
			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
				{isLoading ? (
					<div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
						<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
						<span>جاري تحميل سجل الدفعات والإيصالات...</span>
					</div>
				) : isError ? (
					<div className="px-6 py-12 text-center">
						<p className="text-sm font-semibold text-rose-600">
							{extractErrorMessage(error, "تعذر جلب سجل الدفعات")}
						</p>
						<button
							type="button"
							onClick={() => refetch()}
							className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
						>
							<RefreshCw className="h-3.5 w-3.5" />
							<span>إعادة المحاولة</span>
						</button>
					</div>
				) : payments.length === 0 ? (
					<div className="px-6 py-14 text-center">
						<Receipt className="mx-auto mb-2.5 h-10 w-10 text-slate-300" />
						<p className="text-sm font-semibold text-slate-700">لا توجد حركات مالية مطابقة</p>
					</div>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full min-w-[900px] text-right text-xs">
							<thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
								<tr>
									<th className="px-4 py-3.5">رقم الإيصال</th>
									<th className="px-4 py-3.5">التاريخ</th>
									<th className="px-4 py-3.5">المريض</th>
									<th className="px-4 py-3.5">الفاتورة المرتبطة</th>
									{isMultiClinic && <th className="px-4 py-3.5">العيادة</th>}
									<th className="px-4 py-3.5">النوع والطريقة</th>
									<th className="px-4 py-3.5">المبلغ بالعملة الأصلية + سعر الصرف المثبّت</th>
									<th className="px-4 py-3.5">المكافئ ($)</th>
									<th className="px-4 py-3.5">المستلِم</th>
									<th className="px-4 py-3.5 text-left">إجراءات</th>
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
											className={`transition ${
												isVoid ? "bg-slate-50/80 opacity-65" : "hover:bg-slate-50/70"
											}`}
										>
											<td className="px-4 py-3.5">
												<div className="flex items-center gap-1.5">
													<span
														className={`font-mono font-bold text-slate-900 ${
															isVoid ? "line-through" : ""
														}`}
														dir="ltr"
													>
														{pay.receipt_number}
													</span>
													{isVoid && (
														<span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
															VOID
														</span>
													)}
												</div>
												{isVoid && pay.void_reason && (
													<p className="mt-0.5 text-[10px] text-rose-700">
														السبب: {pay.void_reason}
													</p>
												)}
											</td>

											<td className="px-4 py-3.5 font-mono text-slate-600" dir="ltr">
												{pay.payment_date}
											</td>

											<td className="px-4 py-3.5">
												{pay.patient ? (
													<div>
														<Link
															to={`/patients/${pay.patient.id || pay.patient_id}`}
															className="font-bold text-slate-900 hover:text-teal-700"
														>
															{pay.patient.full_name}
														</Link>
														{pay.patient.phone && (
															<p className="font-mono text-[11px] text-slate-500" dir="ltr">
																{pay.patient.phone}
															</p>
														)}
													</div>
												) : (
													<span className="text-slate-500">#{pay.patient_id}</span>
												)}
											</td>

											<td className="px-4 py-3.5">
												{pay.invoice_id ? (
													<button
														type="button"
														onClick={() => onOpenInvoiceDetails?.(pay.invoice_id)}
														className="font-mono font-bold text-teal-700 hover:underline"
														dir="ltr"
													>
														{pay.invoice?.invoice_number || `#${pay.invoice_id}`}
													</button>
												) : (
													<span className="text-slate-400">على الحساب العام</span>
												)}
											</td>

											{isMultiClinic && (
												<td className="px-4 py-3.5 text-slate-600">
													{pay.clinic?.name || "—"}
												</td>
											)}

											<td className="px-4 py-3.5">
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

											<td className="px-4 py-3.5">
												<p className="font-mono text-xs font-extrabold text-slate-900" dir="ltr">
													{formatOriginalAmount(
														pay.amount_original,
														pay.currency_code,
														pay.currency?.symbol || pay.currency_code,
													)}
												</p>
												<p className="mt-0.5 font-mono text-[10px] text-slate-500" dir="ltr">
													{isBaseUsd(pay.currency_code)
														? "عملة الأساس (1$ = 1 USD)"
														: `سعر الصرف المثبّت: 1$ = ${formatSnapshotRate(pay.exchange_rate_snapshot)} ${pay.currency_code}`}
												</p>
											</td>

											<td
												className={`px-4 py-3.5 font-mono text-xs font-extrabold ${
													isRef ? "text-rose-700" : "text-emerald-700"
												}`}
												dir="ltr"
											>
												{isRef ? "-" : ""}
												{formatUsd(pay.amount_usd)}
											</td>

											<td className="px-4 py-3.5 text-slate-600">
												{pay.receiver?.full_name || "—"}
											</td>

											<td className="px-4 py-3.5">
												<div className="flex items-center justify-end gap-1.5">
													<button
														type="button"
														onClick={() => printPaymentReceipt(pay)}
														title="طباعة الإيصال"
														className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
													>
														<Printer className="h-3.5 w-3.5" />
														<span>طباعة</span>
													</button>

													{canVoidPayment && !isVoid && (
														<button
															type="button"
															title="إلغاء الدفعة (VOID)"
															onClick={() => onRequestVoidPayment?.(pay)}
															className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 transition hover:bg-rose-100"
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

				{/* شريط ترقيم الصفحات */}
				{pagination.totalPages > 1 && (
					<div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs">
						<span className="text-slate-600">
							إجمالي الإيصالات: <strong>{pagination.total}</strong> • صفحة{" "}
							<strong>{pagination.page}</strong> من <strong>{pagination.totalPages}</strong>
							{isFetching && <Loader2 className="mr-2 inline h-3.5 w-3.5 animate-spin text-teal-600" />}
						</span>
						<div className="flex items-center gap-1.5">
							<button
								type="button"
								disabled={page <= 1}
								onClick={() => setPage((p) => Math.max(1, p - 1))}
								className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
							>
								<ChevronRight className="h-3.5 w-3.5" />
								<span>السابق</span>
							</button>
							<button
								type="button"
								disabled={page >= pagination.totalPages}
								onClick={() => setPage((p) => p + 1)}
								className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
							>
								<span>التالي</span>
								<ChevronLeft className="h-3.5 w-3.5" />
							</button>
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
