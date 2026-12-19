import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	AlertTriangle,
	Archive,
	ArchiveRestore,
	ChevronLeft,
	ChevronRight,
	FolderOpen,
	Loader2,
	Pencil,
	Plus,
	RefreshCw,
	Search,
	Users,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getPatients, updatePatientStatus } from "../../shared/api/patientsApi";
import StatusBadge from "../../shared/components/StatusBadge";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import useDebounce from "../../shared/hooks/useDebounce";
import PatientFormModal from "./PatientFormModal";
import { formatAgeLabel, getGenderLabel } from "./patientUtils";

const PAGE_LIMIT = 15;

export default function PatientsPage() {
	const { canApi } = useAuth();
	const queryClient = useQueryClient();
	const toast = useToast();

	const canCreate = canApi("api/patients", "post");
	const canEdit = canApi("api/patients", "put");
	const canArchive = canApi("api/patients", "patch");

	const [search, setSearch] = useState("");
	const [statusFilter, setStatusFilter] = useState("true");
	const [page, setPage] = useState(1);
	const debouncedSearch = useDebounce(search, 350);

	const [isFormOpen, setIsFormOpen] = useState(false);
	const [editingPatient, setEditingPatient] = useState(null);
	const [togglingId, setTogglingId] = useState(null);

	useEffect(() => {
		setPage(1);
	}, [debouncedSearch, statusFilter]);

	const queryParams = {
		page,
		limit: PAGE_LIMIT,
	};
	if (debouncedSearch.trim()) queryParams.search = debouncedSearch.trim();
	if (statusFilter) queryParams.is_active = statusFilter;

	const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
		queryKey: ["patients", queryParams],
		queryFn: () => getPatients(queryParams),
		placeholderData: (previousData) => previousData,
	});

	const patients = Array.isArray(data?.items) ? data.items : [];
	const pagination = data?.pagination || {
		total: patients.length,
		page: 1,
		limit: PAGE_LIMIT,
		totalPages: 1,
	};

	const refreshPatients = () => queryClient.invalidateQueries({ queryKey: ["patients"] });

	const statusMutation = useMutation({
		mutationFn: ({ id, is_active }) => updatePatientStatus(id, is_active),
		onMutate: ({ id }) => setTogglingId(id),
		onSuccess: async (_, variables) => {
			toast.success(
				variables.is_active ? "تم إعادة تفعيل ملف المريض بنجاح" : "تم أرشفة ملف المريض بنجاح",
			);
			await refreshPatients();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تحديث حالة ملف المريض"));
		},
		onSettled: () => setTogglingId(null),
	});

	const handleSearchChange = (event) => {
		setSearch(event.target.value);
		setPage(1);
	};

	const handleStatusChange = (event) => {
		setStatusFilter(event.target.value);
		setPage(1);
	};

	const totalPages = Math.max(1, Number(pagination.totalPages || 1));

	return (
		<div className="space-y-6">
			{/* ترويسة الصفحة */}
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h2 className="text-xl font-bold text-slate-900">سجل المرضى</h2>
					<p className="mt-1 text-sm text-slate-500">
						البحث السريع عن ملفات المرضى وفتح الملف الطبي الكامل لكل مريض.
					</p>
				</div>
				{canCreate && (
					<button
						type="button"
						onClick={() => {
							setEditingPatient(null);
							setIsFormOpen(true);
						}}
						className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
					>
						<Plus className="h-4 w-4" />
						<span>إضافة مريض</span>
					</button>
				)}
			</div>

			{/* شريط البحث والفلترة */}
			<div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-12">
				<div className="relative md:col-span-9">
					<Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
					<input
						type="text"
						value={search}
						onChange={handleSearchChange}
						placeholder="ابحث باسم المريض أو رقم الهاتف..."
						className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-3.5 text-sm text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
					/>
				</div>
				<div className="md:col-span-3">
					<select
						value={statusFilter}
						onChange={handleStatusChange}
						className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition outline-none focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
					>
						<option value="true">المرضى النشطون</option>
						<option value="false">المؤرشفون</option>
						<option value="">الكل</option>
					</select>
				</div>
			</div>

			{/* جدول المرضى */}
			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
				{isLoading ? (
					<div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
						<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
						<span>جاري تحميل قائمة المرضى...</span>
					</div>
				) : isError ? (
					<div className="px-6 py-12 text-center">
						<p className="text-sm font-medium text-rose-600">
							{extractErrorMessage(error, "تعذر جلب قائمة المرضى")}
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
				) : patients.length === 0 ? (
					<div className="px-6 py-16 text-center">
						<Users className="mx-auto mb-3 h-10 w-10 text-slate-300" />
						<p className="text-sm font-semibold text-slate-700">لا يوجد مرضى مطابقون للبحث</p>
						<p className="mt-1 text-xs text-slate-500">
							جرّب تغيير عبارة البحث أو فلتر الحالة، أو أضف ملف مريض جديد.
						</p>
					</div>
				) : (
					<>
						<div className="overflow-x-auto">
							<table className="w-full min-w-[780px] text-right text-sm">
								<thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
									<tr>
										<th className="px-5 py-3.5">#</th>
										<th className="px-5 py-3.5">اسم المريض</th>
										<th className="px-5 py-3.5">الهاتف</th>
										<th className="px-5 py-3.5">الجنس</th>
										<th className="px-5 py-3.5">العمر</th>
										<th className="px-5 py-3.5">الحالة</th>
										<th className="px-5 py-3.5 text-left">إجراءات</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-slate-100">
									{patients.map((patient) => {
										const isRowBusy = togglingId === patient.id;
										const hasNotes = Boolean(patient.medical_notes?.trim());
										return (
											<tr key={patient.id} className="transition hover:bg-slate-50/70">
												<td className="px-5 py-4 font-mono text-xs text-slate-500">#{patient.id}</td>
												<td className="px-5 py-4">
													<div className="flex items-center gap-2">
														<Link
															to={`/patients/${patient.id}`}
															className="font-semibold text-slate-900 transition hover:text-teal-700"
														>
															{patient.full_name}
														</Link>
														{hasNotes && (
															<span
																title="توجد ملاحظات طبية أو حساسيات مسجلة"
																className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
															>
																<AlertTriangle className="h-3 w-3" />
																<span>تنبيه طبي</span>
															</span>
														)}
													</div>
												</td>
												<td className="px-5 py-4 text-slate-700">
													<span dir="ltr">{patient.phone}</span>
												</td>
												<td className="px-5 py-4 text-slate-600">
													{getGenderLabel(patient.gender)}
												</td>
												<td className="px-5 py-4 text-slate-600">
													{formatAgeLabel(patient.birth_date)}
												</td>
												<td className="px-5 py-4">
													<StatusBadge
														isActive={Boolean(patient.is_active)}
														inactiveLabel="مؤرشف"
													/>
												</td>
												<td className="px-5 py-4">
													<div className="flex items-center justify-end gap-2">
														<Link
															to={`/patients/${patient.id}`}
															className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-100"
														>
															<FolderOpen className="h-3.5 w-3.5" />
															<span>فتح الملف</span>
														</Link>
														{canEdit && (
															<button
																type="button"
																onClick={() => {
																	setEditingPatient(patient);
																	setIsFormOpen(true);
																}}
																className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
															>
																<Pencil className="h-3.5 w-3.5" />
																<span>تعديل</span>
															</button>
														)}
														{canArchive && (
															<button
																type="button"
																disabled={isRowBusy}
																onClick={() =>
																	statusMutation.mutate({
																		id: patient.id,
																		is_active: !patient.is_active,
																	})
																}
																className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
																	patient.is_active
																		? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
																		: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
																}`}
															>
																{isRowBusy ? (
																	<Loader2 className="h-3.5 w-3.5 animate-spin" />
																) : patient.is_active ? (
																	<Archive className="h-3.5 w-3.5" />
																) : (
																	<ArchiveRestore className="h-3.5 w-3.5" />
																)}
																<span>{patient.is_active ? "أرشفة" : "تفعيل"}</span>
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

						{/* شريط ترقيم الصفحات */}
						<div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 text-xs text-slate-600 sm:flex-row">
							<div className="flex items-center gap-2">
								<span>
									إجمالي السجلات:{" "}
									<strong className="font-bold text-slate-900">{pagination.total}</strong>
								</span>
								{isFetching && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />}
							</div>
							<div className="flex items-center gap-2">
								<button
									type="button"
									disabled={page <= 1}
									onClick={() => setPage((p) => Math.max(1, p - 1))}
									className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
								>
									<ChevronRight className="h-4 w-4" />
									<span>السابق</span>
								</button>
								<span className="px-2 font-medium text-slate-700">
									صفحة {pagination.page} من {totalPages}
								</span>
								<button
									type="button"
									disabled={page >= totalPages}
									onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
									className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
								>
									<span>التالي</span>
									<ChevronLeft className="h-4 w-4" />
								</button>
							</div>
						</div>
					</>
				)}
			</div>

			{(canCreate || canEdit) && (
				<PatientFormModal
					isOpen={isFormOpen}
					onClose={() => setIsFormOpen(false)}
					patient={editingPatient}
					onSuccess={refreshPatients}
				/>
			)}
		</div>
	);
}
