import { Link } from "react-router-dom";
import { Building2, ChevronLeft, Layers, Phone, ShieldCheck, User } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getRoleLabel } from "../../shared/constants/roles";
import IconMapper from "../../shared/components/IconMapper";

export default function DashboardPage() {
	const { user, system, navigation } = useAuth();

	const roleLabel = getRoleLabel(user?.role);
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const activeClinicsCount = Number(system?.active_clinics_count || 0);
	const clinicName = user?.defaultClinic?.name || "غير محددة";
	const quickLinks = navigation.filter((item) => item.path !== "/dashboard");

	return (
		<div className="space-y-6">
			{/* بطاقة الترحيب الرئيسية */}
			<section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
				<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-teal-100 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
							<ShieldCheck className="h-3.5 w-3.5" />
							<span>{roleLabel}</span>
						</div>
						<h2 className="text-2xl font-bold text-slate-900">
							مرحباً، {user?.full_name || "مستخدم"}
						</h2>
						<p className="mt-1.5 text-sm text-slate-500">
							أهلاً بك في لوحة التحكم الرئيسية لنظام Dentora لإدارة العيادات والمراكز السنية.
						</p>
					</div>

					<div className="flex flex-col gap-1.5 text-xs text-slate-500 sm:text-left">
						{user?.username && (
							<div className="inline-flex items-center gap-1.5 sm:justify-end">
								<User className="h-3.5 w-3.5 text-slate-400" />
								<span dir="ltr">@{user.username}</span>
							</div>
						)}
						{user?.phone && (
							<div className="inline-flex items-center gap-1.5 sm:justify-end">
								<Phone className="h-3.5 w-3.5 text-slate-400" />
								<span dir="ltr">{user.phone}</span>
							</div>
						)}
					</div>
				</div>
			</section>

			{/* بطاقات المعلومات الأساسية */}
			<section className="grid grid-cols-1 gap-4 md:grid-cols-3">
				{/* العيادة الحالية */}
				<div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
					<div className="mb-4 flex items-center justify-between">
						<span className="text-sm font-medium text-slate-500">العيادة المرتبطة</span>
						<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
							<Building2 className="h-5 w-5" />
						</div>
					</div>
					<p className="text-lg font-bold text-slate-900">{clinicName}</p>
					<p className="mt-1 text-xs text-slate-500">
						{user?.defaultClinic
							? user.defaultClinic.is_active
								? "العيادة الافتراضية لحسابك (نشطة)"
								: "العيادة الافتراضية لحسابك (غير نشطة)"
							: "لا توجد عيادة افتراضية مرتبطة حالياً"}
					</p>
				</div>

				{/* حالة النظام */}
				<div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
					<div className="mb-4 flex items-center justify-between">
						<span className="text-sm font-medium text-slate-500">حالة النظام</span>
						<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
							<Layers className="h-5 w-5" />
						</div>
					</div>
					<p className="text-lg font-bold text-slate-900">
						{isMultiClinic ? "مركز متعدد العيادات" : "عيادة واحدة"}
					</p>
					<p className="mt-1 text-xs text-slate-500">
						عدد العيادات النشطة حالياً: <span className="font-semibold text-slate-700">{activeClinicsCount}</span>
					</p>
				</div>

				{/* الوحدات المتاحة حسب الصلاحيات */}
				<div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
					<div className="mb-4 flex items-center justify-between">
						<span className="text-sm font-medium text-slate-500">الوحدات المتاحة</span>
						<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
							<ShieldCheck className="h-5 w-5" />
						</div>
					</div>
					<p className="text-lg font-bold text-slate-900">{navigation.length} أقسام</p>
					<p className="mt-1 text-xs text-slate-500">محددة ديناميكياً وفق صلاحيات دور ({roleLabel})</p>
				</div>
			</section>

			{/* روابط سريعة للأقسام المتاحة للمستخدم */}
			{quickLinks.length > 0 && (
				<section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
					<h3 className="mb-4 text-base font-bold text-slate-900">الوصول السريع إلى الأقسام</h3>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
						{quickLinks.map((item) => (
							<Link
								key={item.key || item.path}
								to={item.path}
								className="group flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3.5 transition hover:border-teal-200 hover:bg-teal-50/60"
							>
								<div className="flex min-w-0 items-center gap-3">
									<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-xs ring-1 ring-slate-200 transition group-hover:ring-teal-200">
										<IconMapper name={item.icon} className="h-4.5 w-4.5" />
									</div>
									<span className="truncate text-sm font-semibold text-slate-800 group-hover:text-teal-800">
										{item.title}
									</span>
								</div>
								<ChevronLeft className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:-translate-x-0.5 group-hover:text-teal-600" />
							</Link>
						))}
					</div>
				</section>
			)}
		</div>
	);
}
