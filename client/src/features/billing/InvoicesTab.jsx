import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
	Ban,
	ChevronLeft,
	ChevronRight,
	Eye,
	FileText,
	Loader2,
	RefreshCw,
	RotateCcw,
	Search,
	Wallet,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getInvoices } from "../../shared/api/billingApi";
import { getClinics } from "../../shared/api/clinicsApi";
import { getActiveDoctors } from "../../shared/api/usersApi";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import useDebounce from "../../shared/hooks/useDebounce";
import {
	ALL_INVOICE_STATUSES,
	InvoiceStatus_VOID,
	OPEN_INVOICE_STATUSES,
	formatUsd,
	getInvoiceStatusMeta,
} from "./billingUtils";

const INPUT_CLASS =
	"rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export default function InvoicesTab({
	initialStatusFilter = "",
	onOpenInvoiceDetails,
	onOpenCollectPayment,
	onRequestVoidInvoice,
}) {
	const { system, canApi } = useAuth();
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const canCollect = canApi("api/billing", "createPayment");
	const canVoid = canApi("api/billing", "voidInvoice");
	const toast = useToast();

	const [search, setSearch] = useState("");
	const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
	const [clinicId, setClinicId] = useState("");
	const [doctorId, setDoctorId] = useState("");
	const [dateFrom, setDateFrom] = useState("");
	const [dateTo, setDateTo] = useState("");
	const [page, setPage] = useState(1);

	useEffect(() => {
		if (initialStatusFilter) {
			setStatusFilter(initialStatusFilter);
			setPage(1);
		}
	}, [initialStatusFilter]);

	const debouncedSearch = useDebounce(search, 350);

	useEffect(() => {
		setPage(1);
	}, [debouncedSearch, statusFilter, clinicId, doctorId, dateFrom, dateTo]);

	const { data: clinicsData } = useQuery({
		queryKey: ["clinics", "all-filter"],
		queryFn: () => getClinics(),
		enabled: isMultiClinic && canApi("api/clinics", "get"),
		staleTime: 60_000,
	});

	const { data: doctorsData } = useQuery({
		queryKey: ["users", "active-doctors"],
		queryFn: getActiveDoctors,
		enabled: canApi("api/users", "get"),
		staleTime: 60_000,
	});

	const clinics = Array.isArray(clinicsData?.items) ? clinicsData.items : [];
	const doctors = Array.isArray(doctorsData) ? doctorsData : [];

	const queryParams = useMemo(() => {
		const params = { page, limit: 15 };
		if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
		if (statusFilter) params.status = statusFilter;
		if (isMultiClinic && clinicId) params.clinic_id = Number(clinicId);
		if (doctorId) params.doctor_id = Number(doctorId);
		if (dateFrom) params.date_from = dateFrom;
		if (dateTo) params.date_to = dateTo;
		return params;
	}, [page, debouncedSearch, statusFilter, isMultiClinic, clinicId, doctorId, dateFrom, dateTo]);

	const {
		data,
		isLoading,
		isFetching,
		isError,
		error,
		refetch,
	} = useQuery({
		queryKey: ["invoices", queryParams],
		queryFn: () => getInvoices(queryParams),
		enabled: canApi("api/billing", "getInvoices"),
	});

	const invoices = Array.isArray(data?.items) ? data.items : [];
	const pagination = data?.pagination || { total: 0, page: 1, totalPages: 1 };

	const hasFilters = Boolean(search || statusFilter || clinicId || doctorId || dateFrom || dateTo);

	const resetFilters = () => {
		setSearch("");
		setStatusFilter("");
		setClinicId("");
		setDoctorId("");
		setDateFrom("");
		setDateTo("");
		setPage(1);
	};

	const handleVoidClick = (inv) => {
		if (Number(inv.paid_usd || 0) > 0) {
			toast.info(
				"تحتوي هذه الفاتورة على دفعات نشطة؛ يرجى إلغاء الدفعات المرتبطة من نافذة تفاصيل الفاتورة أولاً.",
			);
			onOpenInvoiceDetails?.(inv.id);
			return;
		}
		onRequestVoidInvoice?.(inv);
	};

	return (
		<div className="space-y-4">
			{/* شريط البحث والفلاتر */}
			<div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 md:grid-cols-12">
				<div className="relative md:col-span-4">
					<Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
					<input
						type="text"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder="بحث برقم الفاتورة أو اسم المريض أو هاتفه..."
						className={`${INPUT_CLASS} w-full pr-9`}
					/>
				</div>

				<div className="md:col-span-2">
					<select
						value={statusFilter}
						onChange={(e) => setStatusFilter(e.target.value)}
						className={`${INPUT_CLASS} w-full`}
					>
						<option value="">كل الحالات</option>
						{ALL_INVOICE_STATUSES.map((st) => (
							<option key={st} value={st}>
								{getInvoiceStatusMeta(st).label}
							</option>
						))}
					</select>
				</div>

				{isMultiClinic && (
					<div className="md:col-span-2">
						<select
							value={clinicId}
							onChange={(e) => setClinicId(e.target.value)}
							className={`${INPUT_CLASS} w-full`}
						>
							<option value="">كل العيادات</option>
							{clinics.map((c) => (
								<option key={c.id} value={c.id}>
									{c.name}
								</option>
							))}
						</select>
					</div>
				)}

				<div className="md:col-span-2">
					<select
						value={doctorId}
						onChange={(e) => setDoctorId(e.target.value)}
						className={`${INPUT_CLASS} w-full`}
					>
						<option value="">كل الأطباء</option>
						{doctors.map((d) => (
							<option key={d.id} value={d.id}>
								د. {d.full_name}
							</option>
						))}
					</select>
				</div>

				<div className={`flex items-center gap-2 ${isMultiClinic ? "md:col-span-2" : "md:col-span-4"}`}>
					<input
						type="date"
						dir="ltr"
						value={dateFrom}
						onChange={(e) => setDateFrom(e.target.value)}
						title="من تاريخ"
						className={`${INPUT_CLASS} min-w-0 flex-1`}
					/>
					<input
						type="date"
						dir="ltr"
						value={dateTo}
						onChange={(e) => setDateTo(e.target.value)}
						title="إلى تاريخ"
						className={`${INPUT_CLASS} min-w-0 flex-1`}
					/>
					{hasFilters && (
						<button
							type="button"
							onClick={resetFilters}
							title="تفريغ الفلاتر"
							className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
						>
							<RotateCcw className="h-4 w-4" />
						</button>
					)}
				</div>
			</div>

			{/* جدول الفواتير */}
			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
				{isLoading ? (
					<div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
						<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
						<span>جاري تحميل الفواتير...</span>
					</div>
				) : isError ? (
					<div className="px-6 py-12 text-center">
						<p className="text-sm font-semibold text-rose-600">
							{extractErrorMessage(error, "تعذر جلب قائمة الفواتير")}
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
				) : invoices.length === 0 ? (
					<div className="px-6 py-14 text-center">
						<FileText className="mx-auto mb-2.5 h-10 w-10 text-slate-300" />
						<p className="text-sm font-semibold text-slate-700">لا توجد فواتير مطابقة</p>
						<p className="mt-1 text-xs text-slate-500">
							يمكنك إصدار فاتورة جديدة من شريط الإجراءات السريع أو تلقائياً عند حفظ جلسة علاجية.
						</p>
					</div>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full min-w-[860px] text-right text-xs">
							<thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
								<tr>
									<th className="px-4 py-3.5">رقم الفاتورة</th>
									<th className="px-4 py-3.5">التاريخ</th>
									<th className="px-4 py-3.5">المريض</th>
									{isMultiClinic && <th className="px-4 py-3.5">العيادة</th>}
									<th className="px-4 py-3.5">الطبيب</th>
									<th className="px-4 py-3.5">الإجمالي ($)</th>
									<th className="px-4 py-3.5">المدفوع ($)</th>
									<th className="px-4 py-3.5">المتبقي ($)</th>
									<th className="px-4 py-3.5">الحالة</th>
									<th className="px-4 py-3.5 text-left">إجراءات</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100">
								{invoices.map((inv) => {
									const meta = getInvoiceStatusMeta(inv.status);
									const isVoid = inv.status === InvoiceStatus_VOID;
									const canPayThis =
										canCollect &&
										OPEN_INVOICE_STATUSES.includes(inv.status) &&
										Number(inv.remaining_usd || 0) > 0;

									return (
										<tr
											key={inv.id}
											className={`transition ${
												isVoid ? "bg-slate-50/70 opacity-70" : "hover:bg-slate-50/70"
											}`}
										>
											<td className="px-4 py-3.5">
												<button
													type="button"
													onClick={() => onOpenInvoiceDetails?.(inv.id)}
													className="font-mono font-bold text-teal-700 hover:underline"
													dir="ltr"
												>
													{inv.invoice_number}
												</button>
											</td>
											<td className="px-4 py-3.5 font-mono text-slate-600" dir="ltr">
												{inv.issue_date}
											</td>
											<td className="px-4 py-3.5">
												{inv.patient ? (
													<div>
														<Link
															to={`/patients/${inv.patient.id || inv.patient_id}`}
															className="font-bold text-slate-900 hover:text-teal-700"
														>
															{inv.patient.full_name}
														</Link>
														{inv.patient.phone && (
															<p className="font-mono text-[11px] text-slate-500" dir="ltr">
																{inv.patient.phone}
															</p>
														)}
													</div>
												) : (
													<span className="text-slate-500">#{inv.patient_id}</span>
												)}
											</td>
											{isMultiClinic && (
												<td className="px-4 py-3.5 text-slate-600">
													{inv.clinic?.name || "—"}
												</td>
											)}
											<td className="px-4 py-3.5 text-slate-600">
												{inv.doctor?.full_name ? `د. ${inv.doctor.full_name}` : "—"}
											</td>
											<td className="px-4 py-3.5 font-mono font-bold text-slate-900" dir="ltr">
												{formatUsd(inv.total_usd)}
											</td>
											<td className="px-4 py-3.5 font-mono font-semibold text-emerald-700" dir="ltr">
												{formatUsd(inv.paid_usd)}
											</td>
											<td
												className={`px-4 py-3.5 font-mono font-extrabold ${
													Number(inv.remaining_usd) > 0 && !isVoid
														? "text-rose-700"
														: "text-slate-600"
												}`}
												dir="ltr"
											>
												{formatUsd(inv.remaining_usd)}
											</td>
											<td className="px-4 py-3.5">
												<span
													className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
												>
													<span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
													<span>{meta.label}</span>
												</span>
											</td>
											<td className="px-4 py-3.5">
												<div className="flex items-center justify-end gap-1.5">
													<button
														type="button"
														onClick={() => onOpenInvoiceDetails?.(inv.id)}
														className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
													>
														<Eye className="h-3.5 w-3.5" />
														<span>عرض / طباعة</span>
													</button>

													{canPayThis && (
														<button
															type="button"
															onClick={() => onOpenCollectPayment?.(inv)}
															className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-teal-700"
														>
															<Wallet className="h-3.5 w-3.5" />
															<span>تحصيل دفعة</span>
														</button>
													)}

													{canVoid && !isVoid && (
														<button
															type="button"
															title={
																Number(inv.paid_usd || 0) > 0
																	? "توجد دفعات نشطة — افتح التفاصيل لإلغاء الدفعات أولاً"
																	: "إلغاء الفاتورة (VOID)"
															}
															onClick={() => handleVoidClick(inv)}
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
							إجمالي الفواتير: <strong>{pagination.total}</strong> • صفحة{" "}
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
