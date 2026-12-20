import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	AlertCircle,
	AlertTriangle,
	Building2,
	CalendarDays,
	ChevronLeft,
	Coins,
	FolderOpen,
	Layers,
	Loader2,
	Phone,
	ShieldCheck,
	TrendingUp,
	User,
	Wallet,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import {
	getAppointments,
	getAppointmentsSummary,
	updateAppointmentStatus,
} from "../../shared/api/appointmentsApi";
import { getCashbox } from "../../shared/api/billingApi";
import { Role_DOCTOR, getRoleLabel } from "../../shared/constants/roles";
import IconMapper from "../../shared/components/IconMapper";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { formatOriginalAmount, formatUsd } from "../billing/billingUtils";
import {
	STATUS_ACTION_TONE_CLASSES,
	STATUS_CANCELLED,
	STATUS_IN_PROGRESS,
	STATUS_WAITING,
	formatArabicDateFull,
	formatTimeHHMM,
	getPrimaryStatusAction,
	getStatusMeta,
	getTodayLocal,
	invalidateSchedulingQueries,
} from "../appointments/appointmentUtils";

export default function DashboardPage() {
	const { user, system, navigation, canApi } = useAuth();
	const queryClient = useQueryClient();
	const toast = useToast();

	const roleLabel = getRoleLabel(user?.role);
	const isDoctor = user?.role === Role_DOCTOR;
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const activeClinicsCount = Number(system?.active_clinics_count || 0);
	const clinicName = user?.defaultClinic?.name || "غير محددة";
	const quickLinks = navigation.filter((item) => item.path !== "/dashboard");
	const canViewAppointments = canApi("api/appointments", "get");
	const canUpdateStatus = canApi("api/appointments", "updateStatus");
	const canViewCashbox = !isDoctor && canApi("api/billing", "getCashbox");

	const today = getTodayLocal();
	const [listMode, setListMode] = useState("queue"); // "queue" | "all"
	const [busyAppointmentId, setBusyAppointmentId] = useState(null);

	const { data: summaryData, isLoading: isSummaryLoading } = useQuery({
		queryKey: ["appointments-summary", { date: today }],
		queryFn: () => getAppointmentsSummary({ date: today }),
		enabled: canViewAppointments,
	});

	const { data: appointmentsData, isLoading: isAppointmentsLoading } = useQuery({
		queryKey: ["appointments", { date: today }],
		queryFn: () => getAppointments({ date: today }),
		enabled: canViewAppointments,
	});

	const { data: todayCashbox, isLoading: isCashboxLoading } = useQuery({
		queryKey: ["cashbox", { date: today }],
		queryFn: () => getCashbox({ date: today }),
		enabled: canViewCashbox,
	});

	const cashboxByCurrency = Array.isArray(todayCashbox?.by_currency)
		? todayCashbox.by_currency
		: [];

	const todayAppointments = useMemo(() => {
		const items = Array.isArray(appointmentsData?.items) ? appointmentsData.items : [];
		return items.filter((a) => a.status !== STATUS_CANCELLED);
	}, [appointmentsData]);

	const queueAppointments = useMemo(() => {
		return todayAppointments.filter(
			(a) => a.status === STATUS_WAITING || a.status === STATUS_IN_PROGRESS,
		);
	}, [todayAppointments]);

	const shownAppointments = listMode === "queue" ? queueAppointments : todayAppointments;

	const statusMutation = useMutation({
		mutationFn: ({ id, status }) => updateAppointmentStatus(id, status),
		onMutate: ({ id }) => setBusyAppointmentId(id),
		onSuccess: async (_, variables) => {
			const label = getStatusMeta(variables.status).label;
			toast.success(`تم تحديث حالة الموعد إلى «${label}»`);
			await invalidateSchedulingQueries(queryClient);
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تحديث حالة الموعد"));
		},
		onSettled: () => setBusyAppointmentId(null),
	});

	const summaryCards = [
		{ label: "إجمالي اليوم", value: summaryData?.total ?? 0, valueClass: "text-slate-900", ring: "bg-slate-100" },
		{ label: "محجوز", value: summaryData?.scheduled ?? 0, valueClass: "text-sky-700", ring: "bg-sky-500" },
		{ label: "في الانتظار", value: summaryData?.waiting ?? 0, valueClass: "text-amber-700", ring: "bg-amber-500" },
		{ label: "قيد المعالجة", value: summaryData?.in_progress ?? 0, valueClass: "text-teal-700", ring: "bg-teal-600" },
		{ label: "مكتمل", value: summaryData?.completed ?? 0, valueClass: "text-emerald-700", ring: "bg-emerald-500" },
	];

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

			{/* ملخص الصندوق اليومي والذمم (للمدير والاستقبال فقط) */}
			{canViewCashbox && (
				<section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
					<div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
						<div className="flex items-center gap-2.5">
							<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
								<Wallet className="h-4.5 w-4.5" />
							</div>
							<div>
								<h3 className="text-sm font-bold text-slate-900">
									ملخص الصندوق اليومي والذمم
								</h3>
								<p className="text-[11px] text-slate-500">
									حركة صندوق اليوم ({today}) وإجمالي الذمم المفتوحة في المركز
								</p>
							</div>
						</div>

						<Link
							to="/billing"
							className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
						>
							<Coins className="h-3.5 w-3.5" />
							<span>فتح المحاسبة والصندوق</span>
						</Link>
					</div>

					<div className="p-5">
						{isCashboxLoading ? (
							<div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
								<Loader2 className="h-4 w-4 animate-spin text-teal-600" />
								<span>جاري تحميل ملخص الصندوق اليومي...</span>
							</div>
						) : (
							<div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
								{/* صافي مقبوضات اليوم بالدولار */}
								<div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 lg:col-span-4">
									<div className="flex items-center justify-between">
										<span className="text-xs font-bold text-teal-900">
											صافي مقبوضات اليوم (USD)
										</span>
										<TrendingUp className="h-4 w-4 text-teal-700" />
									</div>
									<p
										className="mt-2 font-mono text-2xl font-extrabold text-slate-900"
										dir="ltr"
									>
										{formatUsd(todayCashbox?.totals_usd?.net_usd ?? 0)}
									</p>
									<div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
										<span>
											مقبوضات:{" "}
											<strong className="font-mono text-emerald-700" dir="ltr">
												{formatUsd(todayCashbox?.totals_usd?.payments_usd ?? 0)}
											</strong>
										</span>
										{Number(todayCashbox?.totals_usd?.refunds_usd || 0) > 0 && (
											<span>
												استردادات:{" "}
												<strong className="font-mono text-rose-700" dir="ltr">
													{formatUsd(todayCashbox.totals_usd.refunds_usd)}
												</strong>
											</span>
										)}
										<span>
											({todayCashbox?.totals_usd?.transactions_count ?? 0} حركة)
										</span>
									</div>
								</div>

								{/* شرائح المبالغ الفعلية لكل عملة */}
								<div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 lg:col-span-5">
									<p className="text-xs font-bold text-slate-800">
										الصافي الفعلي في الدرج اليوم حسب العملة
									</p>
									{cashboxByCurrency.length === 0 ? (
										<p className="mt-3 text-xs text-slate-500">
											لا توجد مقبوضات مسجلة في الصندوق اليوم بعد.
										</p>
									) : (
										<div className="mt-2.5 flex flex-wrap gap-2">
											{cashboxByCurrency.map((cur) => (
												<div
													key={cur.currency_code}
													className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-2xs"
												>
													<span
														className="rounded bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-teal-800"
														dir="ltr"
													>
														{cur.currency_code}
													</span>
													<span
														className="font-mono text-xs font-extrabold text-slate-900"
														dir="ltr"
													>
														{formatOriginalAmount(
															cur.net_original,
															cur.currency_code,
															cur.symbol,
														)}
													</span>
												</div>
											))}
										</div>
									)}
								</div>

								{/* إجمالي الذمم المدينة المفتوحة */}
								<div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 lg:col-span-3">
									<div className="flex items-center justify-between">
										<span className="text-xs font-bold text-amber-950">
											إجمالي الذمم المفتوحة
										</span>
										<AlertCircle className="h-4 w-4 text-amber-700" />
									</div>
									<p
										className="mt-2 font-mono text-2xl font-extrabold text-amber-800"
										dir="ltr"
									>
										{formatUsd(todayCashbox?.outstanding_receivables_usd ?? 0)}
									</p>
									<p className="mt-1.5 text-[11px] font-semibold text-amber-900">
										{todayCashbox?.open_invoices_count ?? 0} فاتورة غير مسددة بالكامل
									</p>
								</div>
							</div>
						)}
					</div>
				</section>
			)}

			{/* ملخص مواعيد اليوم + قائمة الانتظار الحية */}
			{canViewAppointments && (
				<section className="space-y-4">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<div>
							<h3 className="text-base font-bold text-slate-900">ملخص مواعيد اليوم</h3>
							<p className="text-xs text-slate-500">{formatArabicDateFull(today)}</p>
						</div>
						<Link
							to="/appointments"
							className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
						>
							<CalendarDays className="h-4 w-4" />
							<span>فتح شاشة المواعيد</span>
						</Link>
					</div>

					<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
						{summaryCards.map((card) => (
							<div
								key={card.label}
								className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
							>
								<div className="flex items-center justify-between gap-2">
									<span className="text-xs font-semibold text-slate-500">{card.label}</span>
									<span className={`h-2.5 w-2.5 rounded-full ${card.ring}`} />
								</div>
								<p className={`mt-2 text-2xl font-bold tabular-nums ${card.valueClass}`}>
									{isSummaryLoading ? "—" : card.value}
								</p>
							</div>
						))}
					</div>

					{/* لوحة مواعيد اليوم وقائمة الانتظار */}
					<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
						<div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
							<h4 className="text-sm font-bold text-slate-900">
								مواعيد اليوم وقائمة الانتظار
							</h4>
							<div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
								<button
									type="button"
									onClick={() => setListMode("queue")}
									className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
										listMode === "queue"
											? "bg-teal-600 text-white"
											: "text-slate-600 hover:text-slate-900"
									}`}
								>
									<span>قائمة الانتظار والحالية</span>
									<span
										className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
											listMode === "queue"
												? "bg-white/25 text-white"
												: "bg-slate-100 text-slate-700"
										}`}
									>
										{queueAppointments.length}
									</span>
								</button>
								<button
									type="button"
									onClick={() => setListMode("all")}
									className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
										listMode === "all"
											? "bg-teal-600 text-white"
											: "text-slate-600 hover:text-slate-900"
									}`}
								>
									<span>جميع مواعيد اليوم</span>
									<span
										className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
											listMode === "all"
												? "bg-white/25 text-white"
												: "bg-slate-100 text-slate-700"
										}`}
									>
										{todayAppointments.length}
									</span>
								</button>
							</div>
						</div>

						{isAppointmentsLoading ? (
							<div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
								<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
								<span>جاري تحميل مواعيد اليوم...</span>
							</div>
						) : shownAppointments.length === 0 ? (
							<div className="px-6 py-10 text-center">
								<CalendarDays className="mx-auto mb-2 h-8 w-8 text-slate-300" />
								<p className="text-sm font-semibold text-slate-600">
									{listMode === "queue"
										? "لا يوجد مرضى في الانتظار أو قيد المعالجة حالياً"
										: "لا توجد مواعيد مسجلة لهذا اليوم"}
								</p>
								{listMode === "queue" && todayAppointments.length > 0 && (
									<button
										type="button"
										onClick={() => setListMode("all")}
										className="mt-2 text-xs font-bold text-teal-700 hover:underline"
									>
										عرض جميع مواعيد اليوم ({todayAppointments.length})
									</button>
								)}
							</div>
						) : (
							<ul className="divide-y divide-slate-100">
								{shownAppointments.slice(0, 12).map((appt) => {
									const meta = getStatusMeta(appt.status);
									const primaryAction = getPrimaryStatusAction(
										appt,
										user?.role,
										canUpdateStatus,
									);
									const isBusy = busyAppointmentId === appt.id;
									const hasMedical = Boolean(appt.patient?.medical_notes?.trim());
									const hasConflict = Boolean(appt.schedule_conflict_warning);

									return (
										<li
											key={appt.id}
											className="flex flex-col gap-3 px-5 py-3.5 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
										>
											<div className="flex min-w-0 items-center gap-3.5">
												<span
													dir="ltr"
													className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-800"
												>
													{formatTimeHHMM(appt.start_time)}–{formatTimeHHMM(appt.end_time)}
												</span>

												<div className="min-w-0">
													<div className="flex flex-wrap items-center gap-1.5">
														<Link
															to={`/patients/${appt.patient_id}`}
															className="truncate text-sm font-bold text-slate-900 hover:text-teal-700"
														>
															{appt.patient?.full_name || "مريض"}
														</Link>
														{hasMedical && (
															<span
																title={appt.patient.medical_notes}
																className="inline-flex items-center gap-0.5 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
															>
																<AlertTriangle className="h-3 w-3" />
																<span>طبي</span>
															</span>
														)}
														<span
															className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
														>
															<span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
															<span>{meta.label}</span>
														</span>
														{hasConflict && (
															<span className="inline-flex items-center gap-0.5 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
																<AlertCircle className="h-3 w-3" />
																<span>تعارض اعتذار</span>
															</span>
														)}
													</div>
													<div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
														{!isDoctor && appt.doctor?.full_name && (
															<span>د. {appt.doctor.full_name}</span>
														)}
														{isMultiClinic && appt.clinic?.name && (
															<span>{appt.clinic.name}</span>
														)}
														{appt.reason && <span className="truncate">{appt.reason}</span>}
													</div>
												</div>
											</div>

											<div className="flex shrink-0 items-center gap-2">
												{primaryAction && (
													<button
														type="button"
														disabled={isBusy}
														onClick={() =>
															statusMutation.mutate({
																id: appt.id,
																status: primaryAction.status,
															})
														}
														className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
															STATUS_ACTION_TONE_CLASSES[primaryAction.tone] ||
															STATUS_ACTION_TONE_CLASSES.teal
														}`}
													>
														{isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
														<span>{primaryAction.label}</span>
													</button>
												)}

												<Link
													to={`/patients/${appt.patient_id}`}
													className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
												>
													<FolderOpen className="h-3.5 w-3.5" />
													<span>الملف</span>
												</Link>

												<Link
													to={`/appointments?date=${appt.appointment_date}&appointmentId=${appt.id}`}
													title="عرض في جدول المواعيد"
													className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
												>
													<CalendarDays className="h-3.5 w-3.5" />
												</Link>
											</div>
										</li>
									);
								})}
							</ul>
						)}
					</div>
				</section>
			)}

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
