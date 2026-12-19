import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	ArrowLeftRight,
	Coins,
	Loader2,
	Lock,
	Pencil,
	Plus,
	Power,
	RefreshCw,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getCurrencies, updateCurrencyStatus } from "../../shared/api/currenciesApi";
import StatusBadge from "../../shared/components/StatusBadge";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import CurrencyFormModal from "./CurrencyFormModal";
import { formatExchangeRate, isBaseCurrency } from "./currencySchemas";
import QuickRateModal from "./QuickRateModal";

export default function SettingsPage() {
	const { canApi } = useAuth();
	const queryClient = useQueryClient();
	const toast = useToast();

	const canCreate = canApi("api/currencies", "post");
	const canEdit = canApi("api/currencies", "put");
	const canPatch = canApi("api/currencies", "patch");

	const [isFormOpen, setIsFormOpen] = useState(false);
	const [editingCurrency, setEditingCurrency] = useState(null);
	const [quickRateCurrency, setQuickRateCurrency] = useState(null);
	const [togglingCode, setTogglingCode] = useState(null);

	const { data, isLoading, isError, error, refetch } = useQuery({
		queryKey: ["currencies"],
		queryFn: () => getCurrencies(),
	});

	const currencies = Array.isArray(data) ? data : [];

	const refreshCurrencies = () => queryClient.invalidateQueries({ queryKey: ["currencies"] });

	const statusMutation = useMutation({
		mutationFn: ({ code, is_active }) => updateCurrencyStatus(code, is_active),
		onMutate: ({ code }) => setTogglingCode(code),
		onSuccess: async (_, variables) => {
			toast.success(variables.is_active ? "تم تفعيل العملة بنجاح" : "تم تعطيل العملة بنجاح");
			await refreshCurrencies();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تحديث حالة العملة"));
		},
		onSettled: () => setTogglingCode(null),
	});

	return (
		<div className="space-y-6">
			{/* ترويسة الصفحة */}
			<div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
				<div className="flex items-start gap-3.5">
					<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
						<Coins className="h-5 w-5" />
					</div>
					<div>
						<h2 className="text-lg font-bold text-slate-900">العملات وأسعار الصرف</h2>
						<p className="mt-1 text-sm text-slate-500">
							إدارة العملات المقبولة وتحديث أسعار الصرف اليومية مقابل الدولار الأمريكي (عملة الأساس{" "}
							<span className="font-semibold text-slate-700" dir="ltr">
								USD
							</span>
							).
						</p>
					</div>
				</div>

				{canCreate && (
					<button
						type="button"
						onClick={() => {
							setEditingCurrency(null);
							setIsFormOpen(true);
						}}
						className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
					>
						<Plus className="h-4 w-4" />
						<span>إضافة عملة</span>
					</button>
				)}
			</div>

			{/* جدول العملات */}
			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
				{isLoading ? (
					<div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
						<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
						<span>جاري تحميل العملات...</span>
					</div>
				) : isError ? (
					<div className="px-6 py-12 text-center">
						<p className="text-sm font-medium text-rose-600">
							{extractErrorMessage(error, "تعذر جلب قائمة العملات")}
						</p>
						<button
							type="button"
							onClick={() => refetch()}
							className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
						>
							<RefreshCw className="h-4 w-4" />
							<span>إعادة المحاولة</span>
						</button>
					</div>
				) : currencies.length === 0 ? (
					<div className="px-6 py-16 text-center">
						<Coins className="mx-auto mb-3 h-10 w-10 text-slate-300" />
						<p className="text-sm font-semibold text-slate-700">لا توجد عملات مسجلة حالياً</p>
					</div>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full min-w-[740px] text-right text-sm">
							<thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
								<tr>
									<th className="px-5 py-3.5">العملة</th>
									<th className="px-5 py-3.5">الرمز</th>
									<th className="px-5 py-3.5">سعر الصرف (مقابل 1 USD)</th>
									<th className="px-5 py-3.5">الحالة</th>
									{(canEdit || canPatch) && <th className="px-5 py-3.5 text-left">إجراءات</th>}
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100">
								{currencies.map((currency) => {
									const base = isBaseCurrency(currency);
									const isRowBusy = togglingCode === currency.code;
									return (
										<tr
											key={currency.code}
											className={`transition ${base ? "bg-teal-50/35" : "hover:bg-slate-50/70"}`}
										>
											<td className="px-5 py-4">
												<div className="flex flex-wrap items-center gap-2">
													<span className="font-semibold text-slate-900">{currency.name_ar}</span>
													{base && (
														<span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
															<Lock className="h-3 w-3" />
															<span>عملة الأساس</span>
														</span>
													)}
												</div>
											</td>
											<td className="px-5 py-4">
												<div className="flex items-center gap-2">
													<span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800" dir="ltr">
														{currency.code}
													</span>
													<span className="text-sm font-medium text-slate-500">
														{currency.symbol}
													</span>
												</div>
											</td>
											<td className="px-5 py-4">
												<div className="inline-flex items-center gap-1.5 font-semibold text-slate-900" dir="ltr">
													<span className="text-xs font-normal text-slate-500">1 USD =</span>
													<span>{formatExchangeRate(currency.exchange_rate_to_usd)}</span>
													<span className="text-xs font-medium text-slate-600">
														{currency.symbol}
													</span>
												</div>
											</td>
											<td className="px-5 py-4">
												<StatusBadge isActive={Boolean(currency.is_active)} />
											</td>
											{(canEdit || canPatch) && (
												<td className="px-5 py-4">
													<div className="flex items-center justify-end gap-2">
														{canEdit && (
															<button
																type="button"
																disabled={base}
																title={
																	base
																		? "لا يمكن تعديل سعر صرف عملة الأساس (USD)"
																		: "تحديث سعر الصرف اليومي"
																}
																onClick={() => setQuickRateCurrency(currency)}
																className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-45"
															>
																<ArrowLeftRight className="h-3.5 w-3.5" />
																<span>تحديث السعر</span>
															</button>
														)}
														{canEdit && (
															<button
																type="button"
																onClick={() => {
																	setEditingCurrency(currency);
																	setIsFormOpen(true);
																}}
																className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
															>
																<Pencil className="h-3.5 w-3.5" />
																<span>تعديل</span>
															</button>
														)}
														{canPatch && (
															<button
																type="button"
																disabled={base || isRowBusy}
																title={
																	base
																		? "لا يمكن تعطيل عملة الأساس (USD)"
																		: currency.is_active
																			? "تعطيل العملة"
																			: "تفعيل العملة"
																}
																onClick={() =>
																	statusMutation.mutate({
																		code: currency.code,
																		is_active: !currency.is_active,
																	})
																}
																className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-45 ${
																	currency.is_active
																		? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
																		: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
																}`}
															>
																{isRowBusy ? (
																	<Loader2 className="h-3.5 w-3.5 animate-spin" />
																) : (
																	<Power className="h-3.5 w-3.5" />
																)}
																<span>{currency.is_active ? "تعطيل" : "تفعيل"}</span>
															</button>
														)}
													</div>
												</td>
											)}
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}
			</div>

			<CurrencyFormModal
				isOpen={isFormOpen}
				onClose={() => setIsFormOpen(false)}
				currency={editingCurrency}
				onSuccess={refreshCurrencies}
			/>

			<QuickRateModal
				isOpen={Boolean(quickRateCurrency)}
				onClose={() => setQuickRateCurrency(null)}
				currency={quickRateCurrency}
				onSuccess={refreshCurrencies}
			/>
		</div>
	);
}
