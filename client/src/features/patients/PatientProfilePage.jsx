import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	AlertCircle,
	AlertTriangle,
	Archive,
	ArchiveRestore,
	ArrowRight,
	Calendar,
	CalendarDays,
	ClipboardList,
	ExternalLink,
	FileText,
	Loader2,
	Pencil,
	Phone,
	Plus,
	RefreshCw,
	ScanLine,
	User,
	Wallet,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getAppointments } from "../../shared/api/appointmentsApi";
import { getPatientLedger } from "../../shared/api/billingApi";
import { getClinics } from "../../shared/api/clinicsApi";
import { getPatientOdontogram } from "../../shared/api/odontogramApi";
import { getPatientById, updatePatientStatus } from "../../shared/api/patientsApi";
import { getSessions } from "../../shared/api/sessionsApi";
import { getActiveDoctors } from "../../shared/api/usersApi";
import StatusBadge from "../../shared/components/StatusBadge";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import AppointmentFormModal from "../appointments/AppointmentFormModal";
import {
	formatArabicDateFull,
	formatTimeHHMM,
	getStatusMeta,
} from "../appointments/appointmentUtils";
import { formatUsd } from "../billing/billingUtils";
import PatientLedgerTab from "../billing/PatientLedgerTab";
import OdontogramTab from "../odontogram/OdontogramTab";
import PatientSessionsTab from "../sessions/PatientSessionsTab";
import PatientFormModal from "./PatientFormModal";
import { formatAgeLabel, getGenderLabel } from "./patientUtils";

const TABS = [
	{ key: "medical", label: "البيانات الطبية", icon: FileText },
	{ key: "appointments", label: "المواعيد", icon: CalendarDays },
	{ key: "odontogram", label: "المخطط السني التفاعلي", icon: ScanLine },
	{ key: "sessions", label: "الجلسات", icon: ClipboardList },
	{ key: "billing", label: "الحسابات والدفعات", icon: Wallet },
];

export default function PatientProfilePage() {
	const { id } = useParams();
	const { system, canApi } = useAuth();
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const queryClient = useQueryClient();
	const toast = useToast();

	const canEdit = canApi("api/patients", "put");
	const canArchive = canApi("api/patients", "patch");
	const canViewAppointments = canApi("api/appointments", "get");
	const canBookAppointment = canApi("api/appointments", "post");
	const canViewOdontogram = canApi("api/odontogram", "getPatient");
	const canViewSessions = canApi("api/sessions", "get");
	const canViewLedger = canApi("api/billing", "getPatientLedger");

	const [activeTab, setActiveTab] = useState("medical");
	const [isEditOpen, setIsEditOpen] = useState(false);
	const [isBookModalOpen, setIsBookModalOpen] = useState(false);

	const {
		data: patient,
		isLoading,
		isError,
		error,
		refetch,
	} = useQuery({
		queryKey: ["patient", id],
		queryFn: () => getPatientById(id),
		enabled: Boolean(id),
	});

	const {
		data: patientAppointmentsData,
		isLoading: isApptsLoading,
		isError: isApptsError,
		error: apptsError,
		refetch: refetchAppts,
	} = useQuery({
		queryKey: ["appointments", "patient", id],
		queryFn: () => getAppointments({ patient_id: id }),
		enabled: Boolean(id) && canViewAppointments,
	});

	// Shared React Query cache with OdontogramTab (zero duplicate requests)
	const { data: odontogramPreviewData } = useQuery({
		queryKey: ["odontogram", "patient", Number(id), { include_cancelled: false }],
		queryFn: () => getPatientOdontogram(id, { include_cancelled: "false" }),
		enabled: Boolean(id) && canViewOdontogram,
	});

	const plannedItemsCount = Number(
		odontogramPreviewData?.treatment_plan_summary?.planned_count || 0,
	);

	// Shared React Query cache with PatientSessionsTab & PatientLedgerTab (zero duplicate requests)
	const { data: sessionsPreviewData } = useQuery({
		queryKey: ["sessions", "patient", Number(id)],
		queryFn: () => getSessions({ patient_id: Number(id), limit: 50 }),
		enabled: Boolean(id) && canViewSessions,
	});

	const { data: ledgerPreviewData } = useQuery({
		queryKey: ["patient-ledger", Number(id)],
		queryFn: () => getPatientLedger(Number(id)),
		enabled: Boolean(id) && canViewLedger,
	});

	const sessionsCount = Number(
		sessionsPreviewData?.pagination?.total ?? sessionsPreviewData?.items?.length ?? 0,
	);
	const patientBalanceDueUsd = Number(
		ledgerPreviewData?.summary?.balance_due_usd ?? ledgerPreviewData?.balance_due_usd ?? 0,
	);

	const patientAppointments = useMemo(() => {
		return Array.isArray(patientAppointmentsData?.items)
			? patientAppointmentsData.items
			: [];
	}, [patientAppointmentsData]);

	const { data: doctorsData = [] } = useQuery({
		queryKey: ["users", "active-doctors"],
		queryFn: getActiveDoctors,
		enabled: canBookAppointment && isBookModalOpen,
		staleTime: 60_000,
	});

	const { data: clinicsData } = useQuery({
		queryKey: ["clinics", "active"],
		queryFn: () => getClinics({ is_active: "true" }),
		enabled: canBookAppointment && isBookModalOpen && isMultiClinic,
		staleTime: 60_000,
	});

	const activeDoctors = Array.isArray(doctorsData) ? doctorsData : [];
	const activeClinics = Array.isArray(clinicsData?.items) ? clinicsData.items : [];

	const refreshPatient = async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["patient", id] }),
			queryClient.invalidateQueries({ queryKey: ["patients"] }),
		]);
	};

	const statusMutation = useMutation({
		mutationFn: (is_active) => updatePatientStatus(patient.id, is_active),
		onSuccess: async (_, is_active) => {
			toast.success(is_active ? "تم إعادة تفعيل ملف المريض بنجاح" : "تم أرشفة ملف المريض بنجاح");
			await refreshPatient();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تحديث حالة الملف"));
		},
	});

	if (isLoading) {
		return (
			<div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-500">
				<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
				<span>جاري تحميل ملف المريض...</span>
			</div>
		);
	}

	if (isError || !patient) {
		return (
			<div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
				<p className="text-sm font-semibold text-rose-600">
					{extractErrorMessage(error, "تعذر العثور على ملف المريض")}
				</p>
				<div className="mt-5 flex items-center justify-center gap-3">
					<button
						type="button"
						onClick={() => refetch()}
						className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
					>
						<RefreshCw className="h-4 w-4" />
						<span>إعادة المحاولة</span>
					</button>
					<Link
						to="/patients"
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700"
					>
						<ArrowRight className="h-4 w-4" />
						<span>العودة إلى المرضى</span>
					</Link>
				</div>
			</div>
		);
	}

	const hasMedicalNotes = Boolean(patient.medical_notes?.trim());

	return (
		<div className="space-y-6">
			{/* رابط العودة */}
			<div>
				<Link
					to="/patients"
					className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-teal-700"
				>
					<ArrowRight className="h-4 w-4" />
					<span>العودة إلى سجل المرضى</span>
				</Link>
			</div>

			{/* بطاقة المريض الكاملة */}
			<section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
				<div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
					<div className="flex items-start gap-4">
						<div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
							<User className="h-7 w-7" />
						</div>
						<div className="min-w-0">
							<div className="flex flex-wrap items-center gap-2.5">
								<h2 className="text-xl font-bold text-slate-900">{patient.full_name}</h2>
								<span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
									#{patient.id}
								</span>
								<StatusBadge isActive={Boolean(patient.is_active)} inactiveLabel="مؤرشف" />
							</div>

							<div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
								<div className="inline-flex items-center gap-1.5">
									<Phone className="h-4 w-4 text-slate-400" />
									<span dir="ltr" className="font-medium text-slate-800">
										{patient.phone}
									</span>
								</div>
								<div className="inline-flex items-center gap-1.5">
									<Calendar className="h-4 w-4 text-slate-400" />
									<span>
										العمر:{" "}
										<strong className="font-semibold text-slate-800">
											{formatAgeLabel(patient.birth_date)}
										</strong>
										{patient.birth_date ? ` (${patient.birth_date})` : ""}
									</span>
								</div>
								<div className="inline-flex items-center gap-1.5">
									<User className="h-4 w-4 text-slate-400" />
									<span>
										الجنس:{" "}
										<strong className="font-semibold text-slate-800">
											{getGenderLabel(patient.gender)}
										</strong>
									</span>
								</div>
							</div>
						</div>
					</div>

					{(canEdit || canArchive) && (
						<div className="flex flex-wrap items-center gap-2">
							{canEdit && (
								<button
									type="button"
									onClick={() => setIsEditOpen(true)}
									className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
								>
									<Pencil className="h-4 w-4" />
									<span>تعديل البيانات</span>
								</button>
							)}
							{canArchive && (
								<button
									type="button"
									disabled={statusMutation.isPending}
									onClick={() => statusMutation.mutate(!patient.is_active)}
									className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-medium transition disabled:opacity-60 ${
										patient.is_active
											? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
											: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
									}`}
								>
									{statusMutation.isPending ? (
										<Loader2 className="h-4 w-4 animate-spin" />
									) : patient.is_active ? (
										<Archive className="h-4 w-4" />
									) : (
										<ArchiveRestore className="h-4 w-4" />
									)}
									<span>{patient.is_active ? "أرشفة الملف" : "إعادة تفعيل الملف"}</span>
								</button>
							)}
						</div>
					)}
				</div>

				{/* تنبيه سريري بارز للملاحظات الطبية والحساسيات */}
				{hasMedicalNotes && (
					<div
						role="alert"
						className="mt-5 flex items-start gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3.5 text-amber-950"
					>
						<div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-200/80 text-amber-900">
							<AlertTriangle className="h-4.5 w-4.5" />
						</div>
						<div className="min-w-0 flex-1">
							<p className="text-xs font-bold tracking-wide text-amber-900">
								تنبيه طبي وملاحظات / حساسيات مهمة
							</p>
							<p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed font-medium text-amber-950">
								{patient.medical_notes}
							</p>
						</div>
					</div>
				)}
			</section>

			{/* شريط التبويبات */}
			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
				<div className="flex overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-3 pt-2">
					{TABS.map((tab) => {
						const Icon = tab.icon;
						const isActive = activeTab === tab.key;
						return (
							<button
								key={tab.key}
								type="button"
								onClick={() => setActiveTab(tab.key)}
								className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
									isActive
										? "border-teal-600 text-teal-700"
										: "border-transparent text-slate-600 hover:text-slate-900"
								}`}
							>
								<Icon className="h-4 w-4" />
								<span>{tab.label}</span>
								{tab.key === "appointments" && canViewAppointments && (
									<span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">
										{patientAppointments.length}
									</span>
								)}
								{tab.key === "odontogram" && canViewOdontogram && plannedItemsCount > 0 && (
									<span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
										{plannedItemsCount}
									</span>
								)}
								{tab.key === "sessions" && canViewSessions && sessionsCount > 0 && (
									<span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
										{sessionsCount}
									</span>
								)}
								{tab.key === "billing" && canViewLedger && patientBalanceDueUsd > 0 && (
									<span
										className="rounded-full bg-rose-100 px-2 py-0.5 font-mono text-[10px] font-extrabold text-rose-800"
										dir="ltr"
									>
										{formatUsd(patientBalanceDueUsd)}
									</span>
								)}
							</button>
						);
					})}
				</div>

				{/* محتوى التبويب */}
				<div className="p-6">
					{activeTab === "medical" ? (
						<div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
							<div className="space-y-3">
								<h3 className="text-sm font-bold text-slate-900">المعلومات الشخصية</h3>
								<dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50 text-sm">
									<div className="flex items-center justify-between px-4 py-3">
										<dt className="text-slate-500">الاسم الكامل</dt>
										<dd className="font-semibold text-slate-900">{patient.full_name}</dd>
									</div>
									<div className="flex items-center justify-between px-4 py-3">
										<dt className="text-slate-500">رقم الهاتف</dt>
										<dd className="font-semibold text-slate-900" dir="ltr">
											{patient.phone}
										</dd>
									</div>
									<div className="flex items-center justify-between px-4 py-3">
										<dt className="text-slate-500">الجنس</dt>
										<dd className="font-medium text-slate-800">
											{getGenderLabel(patient.gender)}
										</dd>
									</div>
									<div className="flex items-center justify-between px-4 py-3">
										<dt className="text-slate-500">تاريخ الميلاد</dt>
										<dd className="font-medium text-slate-800" dir="ltr">
											{patient.birth_date || "غير محدد"}
										</dd>
									</div>
									<div className="flex items-center justify-between px-4 py-3">
										<dt className="text-slate-500">العمر المحسوب</dt>
										<dd className="font-medium text-slate-800">
											{formatAgeLabel(patient.birth_date)}
										</dd>
									</div>
								</dl>
							</div>

							<div className="space-y-3">
								<div className="flex items-center justify-between">
									<h3 className="text-sm font-bold text-slate-900">الملاحظات الطبية والحساسيات</h3>
									{canEdit && (
										<button
											type="button"
											onClick={() => setIsEditOpen(true)}
											className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
										>
											<Pencil className="h-3.5 w-3.5" />
											<span>تحديث</span>
										</button>
									)}
								</div>
								<div
									className={`min-h-[176px] rounded-xl border p-4 text-sm leading-relaxed ${
										hasMedicalNotes
											? "border-amber-200 bg-amber-50/50 text-slate-800"
											: "border-slate-200 bg-slate-50/50 text-slate-500"
									}`}
								>
									{hasMedicalNotes ? (
										<p className="whitespace-pre-wrap">{patient.medical_notes}</p>
									) : (
										<p>لا توجد ملاحظات طبية أو حساسيات مسجلة لهذا المريض حالياً.</p>
									)}
								</div>
							</div>
						</div>
					) : activeTab === "appointments" ? (
						<div className="space-y-4">
							<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
								<div>
									<h3 className="text-sm font-bold text-slate-900">
										سجل مواعيد المريض ({patientAppointments.length})
									</h3>
									<p className="mt-0.5 text-xs text-slate-500">
										المواعيد القادمة والسابقة مرتبة من الأحدث إلى الأقدم.
									</p>
								</div>

								{canBookAppointment && patient.is_active ? (
									<button
										type="button"
										onClick={() => setIsBookModalOpen(true)}
										className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
									>
										<Plus className="h-4 w-4" />
										<span>حجز موعد جديد للمريض</span>
									</button>
								) : canBookAppointment && !patient.is_active ? (
									<span className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
										يجب إعادة تفعيل ملف المريض قبل حجز موعد جديد.
									</span>
								) : null}
							</div>

							{isApptsLoading ? (
								<div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
									<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
									<span>جاري تحميل مواعيد المريض...</span>
								</div>
							) : isApptsError ? (
								<div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-8 text-center">
									<p className="text-sm font-semibold text-rose-600">
										{extractErrorMessage(apptsError, "تعذر جلب مواعيد المريض")}
									</p>
									<button
										type="button"
										onClick={() => refetchAppts()}
										className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
									>
										<RefreshCw className="h-3.5 w-3.5" />
										<span>إعادة المحاولة</span>
									</button>
								</div>
							) : patientAppointments.length === 0 ? (
								<div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center">
									<CalendarDays className="mx-auto mb-2.5 h-9 w-9 text-slate-300" />
									<p className="text-sm font-semibold text-slate-700">
										لا توجد مواعيد مسجلة لهذا المريض بعد
									</p>
								</div>
							) : (
								<div className="overflow-x-auto rounded-xl border border-slate-200">
									<table className="w-full min-w-[680px] text-right text-xs">
										<thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
											<tr>
												<th className="px-4 py-3">التاريخ</th>
												<th className="px-4 py-3">الوقت</th>
												<th className="px-4 py-3">الطبيب</th>
												{isMultiClinic && <th className="px-4 py-3">العيادة</th>}
												<th className="px-4 py-3">السبب</th>
												<th className="px-4 py-3">الحالة</th>
												<th className="px-4 py-3 text-left">إجراء</th>
											</tr>
										</thead>
										<tbody className="divide-y divide-slate-100 bg-white">
											{patientAppointments.map((appt) => {
												const meta = getStatusMeta(appt.status);
												const hasConflict = Boolean(appt.schedule_conflict_warning);
												return (
													<tr key={appt.id} className="hover:bg-slate-50/70">
														<td className="px-4 py-3 font-semibold text-slate-900">
															{formatArabicDateFull(appt.appointment_date)}
														</td>
														<td className="px-4 py-3 font-mono font-semibold text-slate-700">
															<span dir="ltr">
																{formatTimeHHMM(appt.start_time)}–{formatTimeHHMM(appt.end_time)}
															</span>
														</td>
														<td className="px-4 py-3 font-medium text-slate-800">
															د. {appt.doctor?.full_name || `#${appt.doctor_id}`}
														</td>
														{isMultiClinic && (
															<td className="px-4 py-3 text-slate-600">
																{appt.clinic?.name || "—"}
															</td>
														)}
														<td className="px-4 py-3 text-slate-600">
															{appt.reason || "—"}
														</td>
														<td className="px-4 py-3">
															<div className="flex flex-wrap items-center gap-1.5">
																<span
																	className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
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
														</td>
														<td className="px-4 py-3 text-left">
															<Link
																to={`/appointments?date=${appt.appointment_date}&appointmentId=${appt.id}`}
																className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-700 transition hover:bg-teal-100"
															>
																<ExternalLink className="h-3 w-3" />
																<span>عرض بالجدول</span>
															</Link>
														</td>
													</tr>
												);
											})}
										</tbody>
									</table>
								</div>
							)}
						</div>
					) : activeTab === "odontogram" ? (
						canViewOdontogram ? (
							<OdontogramTab patient={patient} />
						) : (
							<div className="py-12 text-center">
								<p className="text-sm font-semibold text-rose-600">
									لا تملك صلاحية عرض المخطط السني لهذا المريض.
								</p>
							</div>
						)
					) : activeTab === "sessions" ? (
						canViewSessions ? (
							<PatientSessionsTab patient={patient} />
						) : (
							<div className="py-12 text-center">
								<p className="text-sm font-semibold text-rose-600">
									لا تملك صلاحية عرض الجلسات العلاجية لهذا المريض.
								</p>
							</div>
						)
					) : canViewLedger ? (
						<PatientLedgerTab patient={patient} />
					) : (
						<div className="py-12 text-center">
							<p className="text-sm font-semibold text-rose-600">
								لا تملك صلاحية عرض الحسابات والدفعات لهذا المريض.
							</p>
						</div>
					)}
				</div>
			</div>

			{canEdit && (
				<PatientFormModal
					isOpen={isEditOpen}
					onClose={() => setIsEditOpen(false)}
					patient={patient}
					onSuccess={refreshPatient}
				/>
			)}

			{canBookAppointment && patient.is_active && (
				<AppointmentFormModal
					isOpen={isBookModalOpen}
					onClose={() => setIsBookModalOpen(false)}
					lockedPatient={patient}
					doctors={activeDoctors}
					clinics={activeClinics}
					onSuccess={() => refetchAppts()}
				/>
			)}
		</div>
	);
}
