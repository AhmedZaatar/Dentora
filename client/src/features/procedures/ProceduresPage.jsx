import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	Loader2,
	Pencil,
	Plus,
	Power,
	RefreshCw,
	Search,
	Stethoscope,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getProcedures, updateProcedureStatus } from "../../shared/api/proceduresApi";
import StatusBadge from "../../shared/components/StatusBadge";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import ProcedureFormModal from "./ProcedureFormModal";
import { DEFAULT_PROCEDURE_CATEGORIES, formatUsdPrice } from "./procedureSchema";

export default function ProceduresPage() {
	const { canApi } = useAuth();
	const queryClient = useQueryClient();
	const toast = useToast();

	const canCreate = canApi("api/procedures", "post");
	const canEdit = canApi("api/procedures", "put");
	const canPatch = canApi("api/procedures", "patch");
	const canManage = canCreate || canEdit || canPatch;

	const [search, setSearch] = useState("");
	const [selectedCategory, setSelectedCategory] = useState("");
	const [statusFilter, setStatusFilter] = useState("");
	const [isFormOpen, setIsFormOpen] = useState(false);
	const [editingProcedure, setEditingProcedure] = useState(null);
	const [togglingId, setTogglingId] = useState(null);

	const queryParams = canManage ? {} : { is_active: "true" };

	const { data, isLoading, isError, error, refetch } = useQuery({
		queryKey: ["procedures", queryParams],
		queryFn: () => getProcedures(queryParams),
	});

	const allProcedures = useMemo(() => (Array.isArray(data) ? data : []), [data]);

	const categories = useMemo(() => {
		const set = new Set(DEFAULT_PROCEDURE_CATEGORIES.slice(0, 6));
		allProcedures.forEach((item) => {
			if (item?.category) set.add(item.category);
		});
		return Array.from(set);
	}, [allProcedures]);

	const filteredProcedures = useMemo(() => {
		const q = search.trim().toLowerCase();
		return allProcedures.filter((item) => {
			if (selectedCategory && item.category !== selectedCategory) return false;
			if (canManage && statusFilter === "true" && !item.is_active) return false;
			if (canManage && statusFilter === "false" && item.is_active) return false;
			if (q) {
				const nameMatch = String(item.name || "").toLowerCase().includes(q);
				const catMatch = String(item.category || "").toLowerCase().includes(q);
				if (!nameMatch && !catMatch) return false;
			}
			return true;
		});
	}, [allProcedures, search, selectedCategory, statusFilter, canManage]);

	const refreshProcedures = () => queryClient.invalidateQueries({ queryKey: ["procedures"] });

	const statusMutation = useMutation({
		mutationFn: ({ id, is_active }) => updateProcedureStatus(id, is_active),
		onMutate: ({ id }) => setTogglingId(id),
		onSuccess: async (_, variables) => {
			toast.success(variables.is_active ? "تم تفعيل الإجراء بنجاح" : "تم تعطيل الإجراء بنجاح");
			await refreshProcedures();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تحديث حالة الإجراء"));
		},
		onSettled: () => setTogglingId(null),
	});

	return (
		<div className="space-y-6">
			{/* ترويسة الصفحة */}
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h2 className="text-xl font-bold text-slate-900">دليل العلاجات والأسعار</h2>
					<p className="mt-1 text-sm text-slate-500">
						{canManage
							? "إدارة قائمة الإجراءات السنية وتصنيفاتها والأسعار الافتراضية بالدولار الأمريكي."
							: "دليل عرض سريع للعلاجات السنية المتوفرة وأسعارها الافتراضية بالدولار الأمريكي."}
					</p>
				</div>
				{canCreate && (
					<button
						type="button"
						onClick={() => {
							setEditingProcedure(null);
							setIsFormOpen(true);
						}}
						className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
					>
						<Plus className="h-4 w-4" />
						<span>إضافة إجراء</span>
					</button>
				)}
			</div>

			{/* شريط البحث والفلترة بالتصنيف */}
			<div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
				<div className={`grid grid-cols-1 gap-3 ${canManage ? "md:grid-cols-12" : ""}`}>
					<div className={`relative ${canManage ? "md:col-span-9" : ""}`}>
						<Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
						<input
							type="text"
							value={search}
							onChange={(e) => setSearch(e.target.value)}
							placeholder="ابحث باسم الإجراء أو التصنيف..."
							className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-3.5 text-sm text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
						/>
					</div>
					{canManage && (
						<div className="md:col-span-3">
							<select
								value={statusFilter}
								onChange={(e) => setStatusFilter(e.target.value)}
								className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition outline-none focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
							>
								<option value="">جميع الحالات</option>
								<option value="true">نشط</option>
								<option value="false">معطّل</option>
							</select>
						</div>
					)}
				</div>

				{/* أزرار التصنيفات */}
				<div className="flex flex-wrap items-center gap-2">
					<button
						type="button"
						onClick={() => setSelectedCategory("")}
						className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
							selectedCategory === ""
								? "border-teal-600 bg-teal-600 text-white"
								: "border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
						}`}
					>
						الكل
					</button>
					{categories.map((cat) => (
						<button
							key={cat}
							type="button"
							onClick={() => setSelectedCategory(cat)}
							className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
								selectedCategory === cat
									? "border-teal-600 bg-teal-600 text-white"
									: "border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
							}`}
						>
							{cat}
						</button>
					))}
				</div>
			</div>

			{/* جدول الإجراءات */}
			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
				{isLoading ? (
					<div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
						<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
						<span>جاري تحميل دليل العلاجات...</span>
					</div>
				) : isError ? (
					<div className="px-6 py-12 text-center">
						<p className="text-sm font-medium text-rose-600">
							{extractErrorMessage(error, "تعذر جلب دليل الإجراءات")}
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
				) : filteredProcedures.length === 0 ? (
					<div className="px-6 py-16 text-center">
						<Stethoscope className="mx-auto mb-3 h-10 w-10 text-slate-300" />
						<p className="text-sm font-semibold text-slate-700">لا توجد إجراءات مطابقة للبحث</p>
					</div>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full min-w-[620px] text-right text-sm">
							<thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
								<tr>
									<th className="px-5 py-3.5">الإجراء العلاجي</th>
									<th className="px-5 py-3.5">التصنيف</th>
									<th className="px-5 py-3.5">السعر الافتراضي</th>
									{canManage && <th className="px-5 py-3.5">الحالة</th>}
									{(canEdit || canPatch) && <th className="px-5 py-3.5 text-left">إجراءات</th>}
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100">
								{filteredProcedures.map((item) => {
									const isRowBusy = togglingId === item.id;
									return (
										<tr key={item.id} className="transition hover:bg-slate-50/70">
											<td className="px-5 py-4 font-semibold text-slate-900">{item.name}</td>
											<td className="px-5 py-4">
												<span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
													{item.category}
												</span>
											</td>
											<td className="px-5 py-4">
												<span className="font-mono text-sm font-bold text-teal-700" dir="ltr">
													{formatUsdPrice(item.default_price)}
												</span>
											</td>
											{canManage && (
												<td className="px-5 py-4">
													<StatusBadge isActive={Boolean(item.is_active)} />
												</td>
											)}
											{(canEdit || canPatch) && (
												<td className="px-5 py-4">
													<div className="flex items-center justify-end gap-2">
														{canEdit && (
															<button
																type="button"
																onClick={() => {
																	setEditingProcedure(item);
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
																disabled={isRowBusy}
																onClick={() =>
																	statusMutation.mutate({
																		id: item.id,
																		is_active: !item.is_active,
																	})
																}
																className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
																	item.is_active
																		? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
																		: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
																}`}
															>
																{isRowBusy ? (
																	<Loader2 className="h-3.5 w-3.5 animate-spin" />
																) : (
																	<Power className="h-3.5 w-3.5" />
																)}
																<span>{item.is_active ? "تعطيل" : "تفعيل"}</span>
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

			{canManage && (
				<ProcedureFormModal
					isOpen={isFormOpen}
					onClose={() => setIsFormOpen(false)}
					procedure={editingProcedure}
					onSuccess={refreshProcedures}
				/>
			)}
		</div>
	);
}
