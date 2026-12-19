import { Building2, Phone, ShieldCheck, User, UserCircle2 } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import StatusBadge from "../../shared/components/StatusBadge";
import { getRoleLabel } from "../../shared/constants/roles";
import ChangePasswordCard from "./ChangePasswordCard";

export default function ProfilePage() {
	const { user, canApi } = useAuth();
	const canChangePassword = canApi("api/users", "changePassword");

	return (
		<div className="space-y-6">
			{/* ترويسة الصفحة */}
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 className="text-xl font-bold text-slate-900">الملف الشخصي</h2>
					<p className="mt-1 text-sm text-slate-500">
						استعراض بيانات حسابك الأساسية وإدارة كلمة المرور الشخصية.
					</p>
				</div>
			</div>

			<div className={`grid grid-cols-1 gap-6 ${canChangePassword ? "lg:grid-cols-12" : ""}`}>
				{/* بطاقة بيانات حسابي */}
				<section
					className={`rounded-2xl border border-slate-200 bg-white p-6 shadow-sm ${
						canChangePassword ? "lg:col-span-5" : "max-w-2xl"
					}`}
				>
					<div className="mb-5 flex items-center gap-3.5 border-b border-slate-100 pb-5">
						<div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
							<UserCircle2 className="h-7 w-7" />
						</div>
						<div className="min-w-0 flex-1">
							<div className="flex flex-wrap items-center gap-2">
								<h3 className="truncate text-lg font-bold text-slate-900">
									{user?.full_name || "مستخدم"}
								</h3>
								<StatusBadge isActive={user?.is_active !== false} />
							</div>
							<p className="mt-0.5 text-xs font-medium text-slate-500" dir="ltr">
								@{user?.username}
							</p>
						</div>
					</div>

					<dl className="space-y-3.5 text-sm">
						<div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
							<dt className="inline-flex items-center gap-2 text-slate-500">
								<User className="h-4 w-4 text-slate-400" />
								<span>اسم المستخدم</span>
							</dt>
							<dd className="font-semibold text-slate-900" dir="ltr">
								@{user?.username || "—"}
							</dd>
						</div>

						<div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
							<dt className="inline-flex items-center gap-2 text-slate-500">
								<ShieldCheck className="h-4 w-4 text-slate-400" />
								<span>الدور الوظيفي</span>
							</dt>
							<dd>
								<span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
									{getRoleLabel(user?.role)}
								</span>
							</dd>
						</div>

						<div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
							<dt className="inline-flex items-center gap-2 text-slate-500">
								<Phone className="h-4 w-4 text-slate-400" />
								<span>رقم الهاتف</span>
							</dt>
							<dd className="font-medium text-slate-800" dir="ltr">
								{user?.phone || "غير محدد"}
							</dd>
						</div>

						<div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
							<dt className="inline-flex items-center gap-2 text-slate-500">
								<Building2 className="h-4 w-4 text-slate-400" />
								<span>العيادة الافتراضية</span>
							</dt>
							<dd className="font-medium text-slate-800">
								{user?.defaultClinic?.name || "غير محددة"}
							</dd>
						</div>
					</dl>
				</section>

				{/* بطاقة تغيير كلمة المرور */}
				{canChangePassword && (
					<div className="lg:col-span-7">
						<ChangePasswordCard />
					</div>
				)}
			</div>
		</div>
	);
}
