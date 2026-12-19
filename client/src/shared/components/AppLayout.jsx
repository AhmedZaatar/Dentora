import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Building2, LogOut, Menu, Stethoscope, User, X } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getRoleLabel } from "../constants/roles";
import IconMapper from "./IconMapper";

export default function AppLayout() {
	const { user, navigation, system, logout } = useAuth();
	const [isSidebarOpen, setIsSidebarOpen] = useState(false);
	const location = useLocation();

	const activeItem = navigation.find((item) => {
		if (item.path === "/dashboard") return location.pathname === "/dashboard";
		return location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
	});

	const pageTitle =
		location.pathname === "/profile"
			? "الملف الشخصي"
			: /^\/patients\/\d+/.test(location.pathname)
				? "ملف المريض"
				: activeItem?.title || "Dentora";
	const clinicLabel = user?.defaultClinic?.name || (system?.is_multi_clinic ? "مركز متعدد العيادات" : "العيادة الرئيسية");

	const closeSidebar = () => setIsSidebarOpen(false);

	return (
		<div className="flex min-h-screen bg-slate-50 text-slate-900">
			{/* خلفية التعتيم للشاشات الصغيرة */}
			{isSidebarOpen && (
				<button
					type="button"
					aria-label="إغلاق القائمة الجانبية"
					className="fixed inset-0 z-30 bg-slate-900/35 backdrop-blur-[1px] lg:hidden"
					onClick={closeSidebar}
				/>
			)}

			{/* القائمة الجانبية الديناميكية على اليمين (RTL) */}
			<aside
				className={`fixed inset-y-0 right-0 z-40 flex w-64 flex-col border-l border-slate-200 bg-white transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
					isSidebarOpen ? "translate-x-0" : "translate-x-full"
				}`}
			>
				{/* شعار النظام */}
				<div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
					<div className="flex items-center gap-3">
						<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
							<Stethoscope className="h-5 w-5" />
						</div>
						<div>
							<p className="text-base font-bold leading-tight text-slate-900">Dentora</p>
							<p className="text-[11px] font-medium text-slate-500">إدارة العيادات السنية</p>
						</div>
					</div>
					<button
						type="button"
						onClick={closeSidebar}
						aria-label="إغلاق القائمة"
						className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 lg:hidden"
					>
						<X className="h-5 w-5" />
					</button>
				</div>

				{/* روابط القائمة المولّدة بالكامل من الخادم عبر data.navigation */}
				<nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="القائمة الرئيسية">
					{navigation.map((item) => (
						<NavLink
							key={item.key || item.path}
							to={item.path}
							onClick={closeSidebar}
							className={({ isActive }) =>
								`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition ${
									isActive
										? "border-r-3 border-teal-600 bg-teal-50 font-semibold text-teal-700"
										: "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
								}`
							}
						>
							<IconMapper name={item.icon} className="h-5 w-5 shrink-0" />
							<span className="truncate">{item.title}</span>
						</NavLink>
					))}
				</nav>

				{/* تذييل القائمة الجانبية */}
				<div className="border-t border-slate-200 p-4">
					<Link
						to="/profile"
						onClick={closeSidebar}
						className="block rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 transition hover:bg-teal-50 hover:text-teal-800"
					>
						<p className="font-semibold text-slate-800">{user?.full_name || "مستخدم"}</p>
						<div className="mt-0.5 flex items-center justify-between gap-2 text-slate-500">
							<span>{getRoleLabel(user?.role)}</span>
							{user?.username && (
								<span dir="ltr" className="truncate text-[11px] opacity-80">
									@{user.username}
								</span>
							)}
						</div>
					</Link>
				</div>
			</aside>

			{/* المحتوى الرئيسي */}
			<div className="flex min-w-0 flex-1 flex-col">
				{/* الشريط العلوي (Topbar) */}
				<header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
					<div className="flex min-w-0 items-center gap-3">
						<button
							type="button"
							onClick={() => setIsSidebarOpen(true)}
							aria-label="فتح القائمة الجانبية"
							className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 lg:hidden"
						>
							<Menu className="h-5 w-5" />
						</button>
						<h1 className="truncate text-lg font-bold text-slate-900">{pageTitle}</h1>
					</div>

					<div className="flex items-center gap-2 sm:gap-3">
						<div className="hidden items-center gap-1.5 rounded-full border border-sky-100 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-800 md:flex">
							<Building2 className="h-3.5 w-3.5 text-sky-600" />
							<span>{clinicLabel}</span>
						</div>

						<div className="hidden h-7 w-px bg-slate-200 sm:block" />

						<Link
							to="/profile"
							title="الملف الشخصي"
							aria-label="الملف الشخصي"
							className="inline-flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 transition hover:bg-slate-100"
						>
							<div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
								<User className="h-4 w-4" />
							</div>
							<div className="hidden text-right sm:block">
								<p className="text-sm font-semibold leading-tight text-slate-800">
									{user?.full_name || "مستخدم"}
								</p>
								<p className="text-[11px] font-medium text-slate-500">
									{getRoleLabel(user?.role)}
								</p>
							</div>
						</Link>

						<button
							type="button"
							onClick={logout}
							className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
						>
							<LogOut className="h-4 w-4" />
							<span className="hidden sm:inline">تسجيل الخروج</span>
						</button>
					</div>
				</header>

				{/* منطقة الصفحات */}
				<main className="flex-1 p-4 sm:p-6 lg:p-8">
					<div className="mx-auto w-full max-w-7xl">
						<Outlet />
					</div>
				</main>
			</div>
		</div>
	);
}
