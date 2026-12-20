import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
	AlertCircle,
	ArrowDownLeft,
	ArrowUpRight,
	Banknote,
	Building2,
	Calendar,
	Coins,
	CreditCard,
	Landmark,
	Loader2,
	RefreshCw,
	TrendingUp,
	Wallet,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getCashbox } from "../../shared/api/billingApi";
import { getClinics } from "../../shared/api/clinicsApi";
import { extractErrorMessage } from "../../shared/components/ToastProvider";
import { getTodayLocal } from "../appointments/appointmentUtils";
import {
	PaymentMethod_CARD,
	PaymentMethod_CASH,
	PaymentMethod_TRANSFER,
	formatOriginalAmount,
	formatUsd,
	getPaymentMethodMeta,
	resolvePeriodPresetDates,
} from "./billingUtils";

const PERIOD_PRESETS = [
	{ key: "today", label: "اليوم" },
	{ key: "yesterday", label: "أمس" },
	{ key: "week", label: "هذا الأسبوع" },
	{ key: "month", label: "هذا الشهر" },
	{ key: "custom", label: "نطاق مخصص" },
];

const getMethodIcon = (method) => {
	switch (method) {
		case PaymentMethod_CASH:
			return Banknote;
		case PaymentMethod_CARD:
			return CreditCard;
		case PaymentMethod_TRANSFER:
			return Landmark;
		default:
			return Wallet;
	}
};

export default function CashboxTab({ onNavigateToUnpaidInvoices }) {
	const { system, canApi } = useAuth();
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const canViewCashbox = canApi("api/billing", "getCashbox");

	const [periodPreset, setPeriodPreset] = useState("today");
	const [customFrom, setCustomFrom] = useState(getTodayLocal());
	const [customTo, setCustomTo] = useState(getTodayLocal());
	const [clinicId, setClinicId] = useState("");

	const { data: clinicsData } = useQuery({
		queryKey: ["clinics", "all-filter"],
		queryFn: () => getClinics(),
		enabled: isMultiClinic && canApi("api/clinics", "get"),
		staleTime: 60_000,
	});

	const clinics = Array.isArray(clinicsData?.items) ? clinicsData.items : [];

	const queryParams = useMemo(() => {
		const range =
			periodPreset === "custom"
				? { date_from: customFrom || undefined, date_to: customTo || undefined }
				: resolvePeriodPresetDates(periodPreset);

		const params = {};
		if (range.date_from && range.date_to && range.date_from === range.date_to) {
			params.date = range.date_from;
		} else {
			if (range.date_from) params.date_from = range.date_from;
			if (range.date_to) params.date_to = range.date_to;
		}
		if (isMultiClinic && clinicId) {
			params.clinic_id = Number(clinicId);
		}
		return params;
	}, [periodPreset, customFrom, customTo, isMultiClinic, clinicId]);

	const {
		data: cashboxData,
		isLoading,
		isFetching,
		isError,
		error,
		refetch,
	} = useQuery({
		queryKey: ["cashbox", queryParams],
		queryFn: () => getCashbox(queryParams),
		enabled: canViewCashbox,
	});

	const handleSelectPreset = (key) => {
		setPeriodPreset(key);
		if (key !== "custom") {
			const resolved = resolvePeriodPresetDates(key);
			setCustomFrom(resolved.date_from);
			setCustomTo(resolved.date_to);
		}
	};

	const totalsUsd = cashboxData?.totals_usd || {
		payments_usd: 0,
		refunds_usd: 0,
		net_usd: 0,
		payments_count: 0,
		refunds_count: 0,
		transactions_count: 0,
	};
	const byCurrency = Array.isArray(cashboxData?.by_currency) ? cashboxData.by_currency : [];
	const byMethod = Array.isArray(cashboxData?.by_method) ? cashboxData.by_method : [];
	const receivables = cashboxData?.outstanding_receivables || {
		outstanding_receivables_usd: cashboxData?.outstanding_receivables_usd ?? 0,
		open_invoices_count: cashboxData?.open_invoices_count ?? 0,
		unpaid_invoices_count: 0,
		partial_invoices_count: 0,
	};

	return (
		<div className="space-y-6">
			{/* شريط الفلاتر والفترات الزمنية السريعة */}
			<div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 lg:flex-row lg:items-center lg:justify-between">
				<div className="flex flex-wrap items-center gap-2">
					<div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1">
						{PERIOD_PRESETS.map((p) => {
							const active = periodPreset === p.key;
							return (
								<button
									key={p.key}
									type="button"
									onClick={() => handleSelectPreset(p.key)}
									className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
										active
											? "bg-teal-600 text-white shadow-2xs"
											: "text-slate-600 hover:text-slate-900"
									}`}
								>
									{p.label}
								</button>
							);
						})}
					</div>

					{periodPreset === "custom" && (
						<div className="flex flex-wrap items-center gap-2">
							<div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
								<Calendar className="h-3.5 w-3.5 text-slate-400" />
								<span className="text-slate-500">من:</span>
								<input
									type="date"
									dir="ltr"
									value={customFrom}
									onChange={(e) => setCustomFrom(e.target.value)}
									className="font-mono text-xs font-semibold text-slate-800 outline-none"
								/>
							</div>
							<div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
								<Calendar className="h-3.5 w-3.5 text-slate-400" />
								<span className="text-slate-500">إلى:</span>
								<input
									type="date"
									dir="ltr"
									value={customTo}
									onChange={(e) => setCustomTo(e.target.value)}
									className="font-mono text-xs font-semibold text-slate-800 outline-none"
								/>
							</div>
						</div>
					)}
				</div>

				<div className="flex flex-wrap items-center gap-2.5">
					{isMultiClinic && (
						<div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs">
							<Building2 className="h-3.5 w-3.5 text-slate-400" />
							<select
								value={clinicId}
								onChange={(e) => setClinicId(e.target.value)}
								className="bg-transparent font-semibold text-slate-800 outline-none"
							>
								<option value="">جميع العيادات</option>
								{clinics.map((c) => (
									<option key={c.id} value={c.id}>
										{c.name}
									</option>
								))}
							</select>
						</div>
					)}

					<button
						type="button"
						onClick={() => refetch()}
						disabled={isFetching}
						className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
					>
						<RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin text-teal-600" : ""}`} />
						<span>تحديث</span>
					</button>
				</div>
			</div>

			{isLoading ? (
				<div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
					<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
					<span>جاري تحميل تقرير الصندوق والذمم...</span>
				</div>
			) : isError ? (
				<div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-10 text-center">
					<p className="text-sm font-semibold text-rose-700">
						{extractErrorMessage(error, "تعذر جلب تقرير الصندوق")}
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
			) : (
				<>
					{/* 4 بطاقات ملخص عليا بالدولار */}
					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
						{/* صافي الصندوق */}
						<div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/80 to-white p-5 shadow-sm">
							<div className="flex items-center justify-between">
								<span className="text-xs font-bold text-teal-900">صافي الصندوق (USD)</span>
								<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
									<TrendingUp className="h-5 w-5" />
								</div>
							</div>
							<p className="mt-3 font-mono text-2xl font-extrabold text-slate-900" dir="ltr">
								{formatUsd(totalsUsd.net_usd)}
							</p>
							<p className="mt-1 text-xs text-slate-500">
								إجمالي الحركات الفعالة:{" "}
								<strong className="text-slate-800">{totalsUsd.transactions_count}</strong> حركة
							</p>
						</div>

						{/* إجمالي المقبوضات */}
						<div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
							<div className="flex items-center justify-between">
								<span className="text-xs font-bold text-slate-600">إجمالي المقبوضات</span>
								<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
									<ArrowDownLeft className="h-5 w-5" />
								</div>
							</div>
							<p className="mt-3 font-mono text-2xl font-extrabold text-emerald-700" dir="ltr">
								{formatUsd(totalsUsd.payments_usd)}
							</p>
							<p className="mt-1 text-xs text-slate-500">
								عدد سندات القبض:{" "}
								<strong className="text-slate-800">{totalsUsd.payments_count}</strong>
							</p>
						</div>

						{/* إجمالي الاستردادات */}
						<div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
							<div className="flex items-center justify-between">
								<span className="text-xs font-bold text-slate-600">إجمالي الاستردادات</span>
								<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
									<ArrowUpRight className="h-5 w-5" />
								</div>
							</div>
							<p className="mt-3 font-mono text-2xl font-extrabold text-rose-700" dir="ltr">
								{formatUsd(totalsUsd.refunds_usd)}
							</p>
							<p className="mt-1 text-xs text-slate-500">
								عمليات الاسترداد:{" "}
								<strong className="text-slate-800">{totalsUsd.refunds_count}</strong>
							</p>
						</div>

						{/* الذمم المدينة المفتوحة */}
						<div className="rounded-2xl border border-amber-200 bg-amber-50/35 p-5 shadow-sm">
							<div className="flex items-center justify-between">
								<span className="text-xs font-bold text-amber-950">الذمم المدينة المفتوحة</span>
								<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
									<AlertCircle className="h-5 w-5" />
								</div>
							</div>
							<p className="mt-3 font-mono text-2xl font-extrabold text-amber-800" dir="ltr">
								{formatUsd(receivables.outstanding_receivables_usd)}
							</p>
							<div className="mt-1 flex items-center justify-between text-xs text-slate-600">
								<span>
									<strong>{receivables.open_invoices_count}</strong> فاتورة مفتوحة
								</span>
								{receivables.open_invoices_count > 0 && onNavigateToUnpaidInvoices && (
									<button
										type="button"
										onClick={onNavigateToUnpaidInvoices}
										className="font-bold text-teal-700 hover:underline"
									>
										استعراض الفواتير ←
									</button>
								)}
							</div>
						</div>
					</div>

					{/* قسم جرد الصندوق الفعلي لكل عملة (by_currency) */}
					<section className="space-y-3">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<div>
								<h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
									<Coins className="h-4.5 w-4.5 text-teal-600" />
									<span>جرد الصندوق الفعلي حسب العملة</span>
								</h3>
								<p className="mt-0.5 text-xs text-slate-500">
									يعرض الرصيد الفعلي الموجود في الدرج لكل عملة على حدة دون دمج العملات المختلفة، مع
									المكافئ المحاسبي بالدولار.
								</p>
							</div>
							{cashboxData?.period && (
								<span
									className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-600"
									dir="ltr"
								>
									{cashboxData.period.date_from === cashboxData.period.date_to
										? cashboxData.period.date_from
										: `${cashboxData.period.date_from || "…"} → ${cashboxData.period.date_to || "…"}`}
								</span>
							)}
						</div>

						{byCurrency.length === 0 ? (
							<div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 py-10 text-center">
								<Coins className="mx-auto mb-2 h-8 w-8 text-slate-300" />
								<p className="text-sm font-semibold text-slate-700">
									لا توجد حركات مالية مسجلة خلال هذه الفترة
								</p>
								<p className="mt-1 text-xs text-slate-500">
									ستظهر بطاقات جرد العملات هنا تلقائياً فور تحصيل أول دفعة.
								</p>
							</div>
						) : (
							<div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
								{byCurrency.map((cur) => (
									<div
										key={cur.currency_code}
										className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
									>
										<div>
											<div className="flex items-center justify-between border-b border-slate-100 pb-3">
												<div className="flex items-center gap-2">
													<span
														className="rounded-lg bg-teal-50 px-2.5 py-1 font-mono text-xs font-extrabold text-teal-800 ring-1 ring-teal-200"
														dir="ltr"
													>
														{cur.currency_code}
													</span>
													<span className="text-sm font-bold text-slate-900">
														{cur.name_ar}
													</span>
												</div>
												<span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
													{cur.count} حركة
												</span>
											</div>

											<div className="mt-3.5 space-y-2 text-xs">
												<div className="flex items-center justify-between">
													<span className="text-slate-500">المقبوضات بالعملة الأصلية:</span>
													<strong className="font-mono text-emerald-700" dir="ltr">
														{formatOriginalAmount(
															cur.payments_original,
															cur.currency_code,
															cur.symbol,
														)}
													</strong>
												</div>
												<div className="flex items-center justify-between">
													<span className="text-slate-500">الاستردادات بالعملة الأصلية:</span>
													<strong className="font-mono text-rose-700" dir="ltr">
														{formatOriginalAmount(
															cur.refunds_original,
															cur.currency_code,
															cur.symbol,
														)}
													</strong>
												</div>
											</div>
										</div>

										<div className="mt-4 rounded-xl border border-teal-100 bg-teal-50/60 p-3">
											<div className="flex items-center justify-between">
												<span className="text-xs font-bold text-teal-950">
													الصافي الفعلي في الدرج:
												</span>
												<span
													className="font-mono text-base font-extrabold text-teal-800"
													dir="ltr"
												>
													{formatOriginalAmount(
														cur.net_original,
														cur.currency_code,
														cur.symbol,
													)}
												</span>
											</div>
											<div className="mt-1 flex items-center justify-between text-[11px] text-slate-600">
												<span>المكافئ المحاسبي بالدولار:</span>
												<strong className="font-mono text-slate-800" dir="ltr">
													{formatUsd(cur.net_usd)}
												</strong>
											</div>
										</div>
									</div>
								))}
							</div>
						)}
					</section>

					{/* قسم تفصيل طرق الدفع (by_method) */}
					<section className="space-y-3">
						<h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
							<CreditCard className="h-4.5 w-4.5 text-teal-600" />
							<span>تفصيل الحركات حسب طريقة الدفع</span>
						</h3>

						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
							{byMethod.map((m) => {
								const meta = getPaymentMethodMeta(m.payment_method);
								const Icon = getMethodIcon(m.payment_method);
								const methodCurrencies = Array.isArray(m.by_currency) ? m.by_currency : [];

								return (
									<div
										key={m.payment_method}
										className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
									>
										<div>
											<div className="flex items-center justify-between gap-2">
												<div className="flex items-center gap-2">
													<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
														<Icon className="h-4.5 w-4.5" />
													</div>
													<div>
														<p className="text-xs font-bold text-slate-900">{meta.label}</p>
														<p className="font-mono text-[10px] text-slate-400">
															{meta.enLabel}
														</p>
													</div>
												</div>
												<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
													{m.count}
												</span>
											</div>

											<div className="mt-3 border-t border-slate-100 pt-3">
												<div className="flex items-baseline justify-between">
													<span className="text-[11px] text-slate-500">الصافي (USD):</span>
													<span
														className="font-mono text-lg font-extrabold text-slate-900"
														dir="ltr"
													>
														{formatUsd(m.net_usd)}
													</span>
												</div>
												<div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
													<span>
														قبض:{" "}
														<strong className="font-mono text-emerald-700" dir="ltr">
															{formatUsd(m.payments_usd)}
														</strong>
													</span>
													<span>
														استرداد:{" "}
														<strong className="font-mono text-rose-700" dir="ltr">
															{formatUsd(m.refunds_usd)}
														</strong>
													</span>
												</div>
											</div>
										</div>

										<div className="mt-3 border-t border-slate-100 pt-2.5">
											{methodCurrencies.length === 0 ? (
												<p className="text-center text-[11px] text-slate-400">
													لا توجد حركات بهذه الطريقة
												</p>
											) : (
												<div className="space-y-1">
													<p className="text-[10px] font-semibold text-slate-500">
														الصافي بالعملات الأصلية:
													</p>
													{methodCurrencies.map((mc) => (
														<div
															key={mc.currency_code}
															className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1 text-[11px]"
														>
															<span className="font-semibold text-slate-700">
																{mc.name_ar}
															</span>
															<strong className="font-mono text-slate-900" dir="ltr">
																{formatOriginalAmount(
																	mc.net_original,
																	mc.currency_code,
																	mc.symbol,
																)}
															</strong>
														</div>
													))}
												</div>
											)}
										</div>
									</div>
								);
							})}
						</div>
					</section>
				</>
			)}
		</div>
	);
}
