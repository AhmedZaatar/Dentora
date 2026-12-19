import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Layers, Loader2, Pencil, Plus, Power, RefreshCw } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getClinics, updateClinicStatus } from "../../shared/api/clinicsApi";
import StatusBadge from "../../shared/components/StatusBadge";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import ClinicFormModal from "./ClinicFormModal";

export default function ClinicsPage() {
	const { system, canApi, refreshArchitecture } = useAuth();
	const queryClient = useQueryClient();
	const toast = useToast();

	const canCreate = canApi("api/clinics", "post");
	const canEdit = canApi("api/clinics", "put");
	const canToggleStatus = canApi("api/clinics", "patch");

	const [isModalOpen, setIsModalOpen] = useState(false);
	const [editingClinic, setEditingClinic] = useState(null);
	const [togglingId, setTogglingId] = useState(null);

	const { data, isLoading, isError, error, refetch } = useQuery({
		queryKey: ["clinics"],
		queryFn: () => getClinics(),
	});

	const clinics = Array.isArray(data?.items) ? data.items : [];
	const activeCount = Number(
		data?.active_clinics_count ?? system?.active_clinics_count ?? clinics.filter((c) => c.is_active).length,
	);
	const isMultiClinic = activeCount > 1 || Boolean(system?.is_multi_clinic);

	const syncArchitectureAndData = async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["clinics"] }),
			refreshArchitecture(),
		]);
	};

	const statusMutation = useMutation({
		mutationFn: ({ id, is_active }) => updateClinicStatus(id, is_active),
		onMutate: ({ id }) => {
			setTogglingId(id);
		},
		onSuccess: async (_, variables) => {
			toast.success(variables.is_active ? "تم تفعيل العيادة بنجاح" : "تم تعطيل العيادة بنجاح");
			await syncArchitectureAndData();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تحديث حالة العيادة"));
		},
		onSettled: () => {
			setTogglingId(null);
		},
	});

	const openCreate = () => {
		setEditingClinic(null);
		setIsModalOpen(true);
	};

	const openEdit = (clinic) => {
		setEditingClinic(clinic);
		setIsModalOpen(true);
	};

	return (
		<div className="space-y-6">
			{/* ترويسة الصفحة وحالة النظام المعمارية */}
			<div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
				<div className="flex items-start gap-3.5">
					<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
						<Layers className="h-5 w-5" />
					</div>
					<div>
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="text-lg font-bold text-slate-900">إدارة العيادات</h2>
							<span
								className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
									isMultiClinic
										? "border-sky-200 bg-sky-50 text-sky-700"
										: "border-slate-200 bg-slate-100 text-slate-700"
								}`}
							>
								{isMultiClinic ? "مركز متعدد العيادات" : "عيادة واحدة"}
							</span>
						</div>
						<p className="mt-1 text-sm text-slate-500">
							عدد العيادات النشطة حالياً:{" "}
							<span className="font-bold text-slate-800">{activeCount}</span> — يتحدث وضع النظام
							تلقائياً عند إضافة أو تعطيل أي عيادة.
						</p>
					</div>
				</div>

				{canCreate && (
					<button
						type="button"
						onClick={openCreate}
						className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
					>
						<Plus className="h-4 w-4" />
						<span>إضافة عيادة</span>
					</button>
				)}
			</div>

			{/* قائمة العيادات */}
			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
				{isLoading ? (
					<div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
						<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
						<span>جاري تحميل العيادات...</span>
					</div>
				) : isError ? (
					<div className="px-6 py-12 text-center">
						<p className="text-sm font-medium text-rose-600">
							{extractErrorMessage(error, "تعذر جلب بيانات العيادات")}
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
				) : clinics.length === 0 ? (
					<div className="px-6 py-16 text-center">
						<Building2 className="mx-auto mb-3 h-10 w-10 text-slate-300" />
						<p className="text-sm font-semibold text-slate-700">لا توجد عيادات مسجلة حالياً</p>
					</div>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full min-w-[600px] text-right text-sm">
							<thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
								<tr>
									<th className="px-5 py-3.5">#</th>
									<th className="px-5 py-3.5">اسم العيادة</th>
									<th className="px-5 py-3.5">الحالة</th>
									{(canEdit || canToggleStatus) && <th className="px-5 py-3.5 text-left">إجراءات</th>}
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100">
								{clinics.map((clinic) => {
									const isRowBusy = togglingId === clinic.id;
									return (
										<tr key={clinic.id} className="transition hover:bg-slate-50/70">
											<td className="px-5 py-4 font-mono text-xs text-slate-500">#{clinic.id}</td>
											<td className="px-5 py-4">
												<div className="flex items-center gap-2.5">
													<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
														<Building2 className="h-4 w-4" />
													</div>
													<span className="font-semibold text-slate-900">{clinic.name}</span>
												</div>
											</td>
											<td className="px-5 py-4">
												<StatusBadge isActive={Boolean(clinic.is_active)} />
											</td>
											{(canEdit || canToggleStatus) && (
												<td className="px-5 py-4">
													<div className="flex items-center justify-end gap-2">
														{canEdit && (
															<button
																type="button"
																onClick={() => openEdit(clinic)}
																className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
															>
																<Pencil className="h-3.5 w-3.5" />
																<span>تعديل</span>
															</button>
														)}
														{canToggleStatus && (
															<button
																type="button"
																disabled={isRowBusy}
																onClick={() =>
																	statusMutation.mutate({
																		id: clinic.id,
																		is_active: !clinic.is_active,
																	})
																}
																className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
																	clinic.is_active
																		? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
																		: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
																}`}
															>
																{isRowBusy ? (
																	<Loader2 className="h-3.5 w-3.5 animate-spin" />
																) : (
																	<Power className="h-3.5 w-3.5" />
																)}
																<span>{clinic.is_active ? "تعطيل" : "تفعيل"}</span>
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

			<ClinicFormModal
				isOpen={isModalOpen}
				onClose={() => setIsModalOpen(false)}
				clinic={editingClinic}
				onSuccess={syncArchitectureAndData}
			/>
		</div>
	);
}
