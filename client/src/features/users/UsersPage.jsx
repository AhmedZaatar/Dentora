import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	KeyRound,
	Loader2,
	Pencil,
	Plus,
	Power,
	RefreshCw,
	Search,
	UserCog,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getUsers, updateUserStatus } from "../../shared/api/usersApi";
import StatusBadge from "../../shared/components/StatusBadge";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import {
	getRoleLabel,
	Role_ADMIN,
	Role_DOCTOR,
	Role_RECEPTIONIST,
	ROLE_LABELS_AR,
} from "../../shared/constants/roles";
import useDebounce from "../../shared/hooks/useDebounce";
import ResetPasswordModal from "./ResetPasswordModal";
import UserFormModal from "./UserFormModal";

const ROLE_BADGE_CLASSES = {
	[Role_ADMIN]: "border-teal-200 bg-teal-50 text-teal-700",
	[Role_DOCTOR]: "border-sky-200 bg-sky-50 text-sky-700",
	[Role_RECEPTIONIST]: "border-amber-200 bg-amber-50 text-amber-800",
};

export default function UsersPage() {
	const { user: currentUser, canApi, refreshUser } = useAuth();
	const queryClient = useQueryClient();
	const toast = useToast();

	const canCreate = canApi("api/users", "post");
	const canEdit = canApi("api/users", "put");
	const canPatch = canApi("api/users", "patch");

	const [search, setSearch] = useState("");
	const [roleFilter, setRoleFilter] = useState("");
	const [statusFilter, setStatusFilter] = useState("");
	const debouncedSearch = useDebounce(search, 350);

	const [isFormOpen, setIsFormOpen] = useState(false);
	const [editingUser, setEditingUser] = useState(null);
	const [resetTarget, setResetTarget] = useState(null);
	const [togglingId, setTogglingId] = useState(null);

	const queryParams = {};
	if (debouncedSearch.trim()) queryParams.search = debouncedSearch.trim();
	if (roleFilter) queryParams.role = roleFilter;
	if (statusFilter) queryParams.is_active = statusFilter;

	const { data, isLoading, isError, error, refetch } = useQuery({
		queryKey: ["users", queryParams],
		queryFn: () => getUsers(queryParams),
	});

	const users = Array.isArray(data) ? data : [];

	const handleAfterSave = async () => {
		await queryClient.invalidateQueries({ queryKey: ["users"] });
		if (editingUser && Number(editingUser.id) === Number(currentUser?.id)) {
			await refreshUser().catch(() => {});
		}
	};

	const statusMutation = useMutation({
		mutationFn: ({ id, is_active }) => updateUserStatus(id, is_active),
		onMutate: ({ id }) => setTogglingId(id),
		onSuccess: async (_, variables) => {
			toast.success(variables.is_active ? "تم تفعيل الحساب بنجاح" : "تم تعطيل الحساب بنجاح");
			await queryClient.invalidateQueries({ queryKey: ["users"] });
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تحديث حالة الحساب"));
		},
		onSettled: () => setTogglingId(null),
	});

	return (
		<div className="space-y-6">
			{/* ترويسة الصفحة */}
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h2 className="text-xl font-bold text-slate-900">إدارة المستخدمين</h2>
					<p className="mt-1 text-sm text-slate-500">
						إضافة وتعديل حسابات الأطباء وموظفي الاستقبال والمديرين وإدارة صلاحيات الدخول.
					</p>
				</div>
				{canCreate && (
					<button
						type="button"
						onClick={() => {
							setEditingUser(null);
							setIsFormOpen(true);
						}}
						className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
					>
						<Plus className="h-4 w-4" />
						<span>إضافة مستخدم</span>
					</button>
				)}
			</div>

			{/* شريط البحث والفلترة */}
			<div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-12">
				<div className="relative md:col-span-6">
					<Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
					<input
						type="text"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder="ابحث بالاسم الكامل أو اسم المستخدم أو الهاتف..."
						className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-3.5 text-sm text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
					/>
				</div>
				<div className="md:col-span-3">
					<select
						value={roleFilter}
						onChange={(e) => setRoleFilter(e.target.value)}
						className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition outline-none focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
					>
						<option value="">جميع الأدوار</option>
						{[Role_ADMIN, Role_DOCTOR, Role_RECEPTIONIST].map((r) => (
							<option key={r} value={r}>
								{ROLE_LABELS_AR[r]}
							</option>
						))}
					</select>
				</div>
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
			</div>

			{/* جدول المستخدمين */}
			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
				{isLoading ? (
					<div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
						<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
						<span>جاري تحميل المستخدمين...</span>
					</div>
				) : isError ? (
					<div className="px-6 py-12 text-center">
						<p className="text-sm font-medium text-rose-600">
							{extractErrorMessage(error, "تعذر جلب قائمة المستخدمين")}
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
				) : users.length === 0 ? (
					<div className="px-6 py-16 text-center">
						<UserCog className="mx-auto mb-3 h-10 w-10 text-slate-300" />
						<p className="text-sm font-semibold text-slate-700">لا توجد حسابات مطابقة للبحث</p>
					</div>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full min-w-[820px] text-right text-sm">
							<thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
								<tr>
									<th className="px-5 py-3.5">الاسم الكامل</th>
									<th className="px-5 py-3.5">اسم المستخدم</th>
									<th className="px-5 py-3.5">الدور</th>
									<th className="px-5 py-3.5">العيادة الافتراضية</th>
									<th className="px-5 py-3.5">الهاتف</th>
									<th className="px-5 py-3.5">الحالة</th>
									{(canEdit || canPatch) && <th className="px-5 py-3.5 text-left">إجراءات</th>}
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100">
								{users.map((row) => {
									const isSelf = Number(row.id) === Number(currentUser?.id);
									const isRowBusy = togglingId === row.id;
									return (
										<tr key={row.id} className="transition hover:bg-slate-50/70">
											<td className="px-5 py-4">
												<div className="flex items-center gap-2">
													<span className="font-semibold text-slate-900">{row.full_name}</span>
													{isSelf && (
														<span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
															أنت
														</span>
													)}
												</div>
											</td>
											<td className="px-5 py-4 font-mono text-xs text-slate-700">
												<span dir="ltr">@{row.username}</span>
											</td>
											<td className="px-5 py-4">
												<span
													className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
														ROLE_BADGE_CLASSES[row.role] ||
														"border-slate-200 bg-slate-100 text-slate-700"
													}`}
												>
													{getRoleLabel(row.role)}
												</span>
											</td>
											<td className="px-5 py-4 text-slate-600">
												{row.defaultClinic?.name || "—"}
											</td>
											<td className="px-5 py-4 text-slate-600">
												<span dir="ltr">{row.phone || "—"}</span>
											</td>
											<td className="px-5 py-4">
												<StatusBadge isActive={Boolean(row.is_active)} />
											</td>
											{(canEdit || canPatch) && (
												<td className="px-5 py-4">
													<div className="flex items-center justify-end gap-2">
														{canEdit && (
															<button
																type="button"
																onClick={() => {
																	setEditingUser(row);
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
																onClick={() => setResetTarget(row)}
																title="إعادة تعيين كلمة المرور"
																className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-700 transition hover:bg-sky-100"
															>
																<KeyRound className="h-3.5 w-3.5" />
																<span>كلمة المرور</span>
															</button>
														)}
														{canPatch && (
															<button
																type="button"
																disabled={isSelf || isRowBusy}
																title={
																	isSelf
																		? "لا يمكنك تعطيل حسابك الشخصي"
																		: row.is_active
																			? "تعطيل الحساب"
																			: "تفعيل الحساب"
																}
																onClick={() =>
																	statusMutation.mutate({
																		id: row.id,
																		is_active: !row.is_active,
																	})
																}
																className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-45 ${
																	row.is_active
																		? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
																		: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
																}`}
															>
																{isRowBusy ? (
																	<Loader2 className="h-3.5 w-3.5 animate-spin" />
																) : (
																	<Power className="h-3.5 w-3.5" />
																)}
																<span>{row.is_active ? "تعطيل" : "تفعيل"}</span>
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

			<UserFormModal
				isOpen={isFormOpen}
				onClose={() => setIsFormOpen(false)}
				editingUser={editingUser}
				currentUserId={currentUser?.id}
				onSuccess={handleAfterSave}
			/>

			<ResetPasswordModal
				isOpen={Boolean(resetTarget)}
				onClose={() => setResetTarget(null)}
				targetUser={resetTarget}
			/>
		</div>
	);
}
