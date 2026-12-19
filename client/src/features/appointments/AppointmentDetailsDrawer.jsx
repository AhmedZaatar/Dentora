import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
	AlertCircle,
	AlertTriangle,
	Building2,
	CalendarClock,
	CalendarDays,
	Clock,
	FolderOpen,
	Loader2,
	Pencil,
	Phone,
	Stethoscope,
	User,
	X,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { hasOpenModal } from "../../shared/components/Modal";
import {
	STATUS_ACTION_TONE_CLASSES,
	STATUS_CANCELLED,
	STATUS_COMPLETED,
	formatArabicDateFull,
	formatTimeHHMM,
	getAppointmentDurationMinutes,
	getPrimaryStatusAction,
	getSecondaryStatusActions,
	getStatusMeta,
} from "./appointmentUtils";

export default function AppointmentDetailsDrawer({
	appointment,
	onClose,
	onStatusChange,
	onEditClick,
	onRescheduleClick,
	isUpdatingStatus = false,
}) {
	const { user, system, canApi } = useAuth();
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const canUpdateStatus = canApi("api/appointments", "updateStatus");
	const canEdit = canApi("api/appointments", "put");
	const canReschedule = canApi("api/appointments", "reschedule");

	useEffect(() => {
		if (!appointment) return undefined;
		const handleKeyDown = (event) => {
			if (event.key === "Escape" && !hasOpenModal()) {
				onClose?.();
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [appointment, onClose]);

	if (!appointment) return null;

	const meta = getStatusMeta(appointment.status);
	const duration = getAppointmentDurationMinutes(appointment.start_time, appointment.end_time);
	const primaryAction = getPrimaryStatusAction(appointment, user?.role, canUpdateStatus);
	const secondaryActions = getSecondaryStatusActions(appointment, user?.role, canUpdateStatus);
	const hasMedicalNotes = Boolean(appointment.patient?.medical_notes?.trim());
	const hasConflictWarning = Boolean(appointment.schedule_conflict_warning);
	const conflictEx = appointment.schedule_conflict_exception;
	const canEditThis = canEdit && appointment.status !== STATUS_COMPLETED;
	const canRescheduleThis =
		canReschedule &&
		appointment.status !== STATUS_COMPLETED &&
		appointment.status !== STATUS_CANCELLED;

	return (
		<div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true">
			{/* خلفية التعتيم */}
			<div
				className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px] transition-opacity"
				onClick={() => onClose?.()}
				aria-hidden="true"
			/>

			{/* اللوحة الجانبية (تظهر من اليسار في RTL لتفادي القائمة الجانبية اليمنى) */}
			<aside className="relative z-10 flex h-full w-full max-w-md flex-col border-r border-slate-200 bg-white shadow-2xl">
				{/* الترويسة */}
				<div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
					<div className="min-w-0">
						<div className="flex flex-wrap items-center gap-2">
							<span
								className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${meta.badgeClass}`}
							>
								<span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
								<span>{meta.label}</span>
							</span>
							<span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
								#{appointment.id}
							</span>
						</div>
						<h3 className="mt-2 truncate text-lg font-bold text-slate-900">
							{appointment.patient?.full_name || "مريض"}
						</h3>
					</div>

					<button
						type="button"
						onClick={() => onClose?.()}
						aria-label="إغلاق لوحة التفاصيل"
						className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
					>
						<X className="h-5 w-5" />
					</button>
				</div>

				{/* المحتوى */}
				<div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
					{/* تنبيه تعارض اعتذار الطبيب */}
					{hasConflictWarning && (
						<div
							role="alert"
							className="rounded-xl border-2 border-rose-300 bg-rose-50 p-3.5 text-rose-950"
						>
							<div className="flex items-start gap-2.5">
								<AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
								<div className="min-w-0 flex-1">
									<p className="text-xs font-bold text-rose-900">
										تنبيه: الموعد واقع ضمن وقت اعتذار الطبيب
									</p>
									<p className="mt-1 text-xs leading-relaxed text-rose-800">
										{conflictEx?.start_time && conflictEx?.end_time
											? `اعتذار من ${formatTimeHHMM(conflictEx.start_time)} إلى ${formatTimeHHMM(conflictEx.end_time)}`
											: "اعتذار طوال اليوم"}
										{conflictEx?.reason ? ` — السبب: ${conflictEx.reason}` : ""}
									</p>
									{canRescheduleThis && (
										<button
											type="button"
											onClick={() => onRescheduleClick?.(appointment)}
											className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700"
										>
											<CalendarClock className="h-3.5 w-3.5" />
											<span>نقل الموعد الآن</span>
										</button>
									)}
								</div>
							</div>
						</div>
					)}

					{/* التنبيه الطبي للمريض */}
					{hasMedicalNotes && (
						<div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3.5 text-amber-950">
							<div className="flex items-start gap-2.5">
								<AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
								<div className="min-w-0 flex-1">
									<p className="text-xs font-bold text-amber-900">
										تنبيه طبي وملاحظات / حساسيات مهمة
									</p>
									<p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed font-medium">
										{appointment.patient.medical_notes}
									</p>
								</div>
							</div>
						</div>
					)}

					{/* أزرار تغيير الحالة السريعة بنقرة واحدة */}
					{(primaryAction || secondaryActions.length > 0) && (
						<section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
							<p className="text-xs font-bold text-slate-700">تحديث الحالة السريع</p>
							{primaryAction && (
								<button
									type="button"
									disabled={isUpdatingStatus}
									onClick={() => onStatusChange?.(appointment.id, primaryAction.status)}
									className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold shadow-xs transition disabled:opacity-60 ${
										STATUS_ACTION_TONE_CLASSES[primaryAction.tone] ||
										STATUS_ACTION_TONE_CLASSES.teal
									}`}
								>
									{isUpdatingStatus && <Loader2 className="h-4 w-4 animate-spin" />}
									<span>{primaryAction.label}</span>
								</button>
							)}
							{secondaryActions.length > 0 && (
								<div className="flex flex-wrap gap-2">
									{secondaryActions.map((action) => (
										<button
											key={action.status}
											type="button"
											disabled={isUpdatingStatus}
											onClick={() => onStatusChange?.(appointment.id, action.status)}
											className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-60 ${
												STATUS_ACTION_TONE_CLASSES[action.tone] ||
												STATUS_ACTION_TONE_CLASSES.slate
											}`}
										>
											{action.label}
										</button>
									))}
								</div>
							)}
						</section>
					)}

					{/* بيانات الموعد */}
					<section className="space-y-3">
						<h4 className="text-xs font-bold text-slate-500">تفاصيل الموعد</h4>
						<dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
							<div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
								<dt className="inline-flex items-center gap-1.5 text-slate-500">
									<CalendarDays className="h-4 w-4" />
									<span>التاريخ</span>
								</dt>
								<dd className="font-semibold text-slate-900">
									{formatArabicDateFull(appointment.appointment_date)}
								</dd>
							</div>
							<div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
								<dt className="inline-flex items-center gap-1.5 text-slate-500">
									<Clock className="h-4 w-4" />
									<span>الوقت</span>
								</dt>
								<dd className="font-semibold text-slate-900">
									<span dir="ltr" className="font-mono">
										{formatTimeHHMM(appointment.start_time)}–{formatTimeHHMM(appointment.end_time)}
									</span>
									{duration > 0 && (
										<span className="mr-1.5 text-xs font-normal text-slate-500">
											({duration} د)
										</span>
									)}
								</dd>
							</div>
							<div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
								<dt className="inline-flex items-center gap-1.5 text-slate-500">
									<Stethoscope className="h-4 w-4" />
									<span>الطبيب</span>
								</dt>
								<dd className="font-semibold text-slate-900">
									د. {appointment.doctor?.full_name || `#${appointment.doctor_id}`}
								</dd>
							</div>
							{isMultiClinic && (
								<div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
									<dt className="inline-flex items-center gap-1.5 text-slate-500">
										<Building2 className="h-4 w-4" />
										<span>العيادة</span>
									</dt>
									<dd className="font-semibold text-slate-900">
										{appointment.clinic?.name || "—"}
									</dd>
								</div>
							)}
						</dl>
					</section>

					{/* بيانات المريض */}
					<section className="space-y-2.5">
						<h4 className="text-xs font-bold text-slate-500">المريض</h4>
						<div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5">
							<div className="flex min-w-0 items-center gap-2.5">
								<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
									<User className="h-5 w-5" />
								</div>
								<div className="min-w-0">
									<p className="truncate text-sm font-bold text-slate-900">
										{appointment.patient?.full_name || "مريض"}
									</p>
									{appointment.patient?.phone && (
										<p className="mt-0.5 flex items-center gap-1 text-xs text-slate-600">
											<Phone className="h-3 w-3 text-slate-400" />
											<span dir="ltr">{appointment.patient.phone}</span>
										</p>
									)}
								</div>
							</div>
							<Link
								to={`/patients/${appointment.patient_id}`}
								className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-100"
							>
								<FolderOpen className="h-3.5 w-3.5" />
								<span>فتح الملف</span>
							</Link>
						</div>
					</section>

					{/* السبب والملاحظات */}
					<section className="space-y-2.5">
						<h4 className="text-xs font-bold text-slate-500">السبب والملاحظات</h4>
						<div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-xs">
							<div>
								<span className="font-semibold text-slate-500">سبب الزيارة: </span>
								<span className="font-semibold text-slate-900">
									{appointment.reason || "غير محدد"}
								</span>
							</div>
							{appointment.notes && (
								<div className="border-t border-slate-200 pt-2">
									<p className="font-semibold text-slate-500">ملاحظات:</p>
									<p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-800">
										{appointment.notes}
									</p>
								</div>
							)}
						</div>
					</section>
				</div>

				{/* التذييل */}
				{(canEditThis || canRescheduleThis) && (
					<div className="flex items-center gap-2.5 border-t border-slate-200 bg-slate-50/80 px-5 py-3.5">
						{canEditThis && (
							<button
								type="button"
								onClick={() => onEditClick?.(appointment)}
								className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
							>
								<Pencil className="h-4 w-4" />
								<span>تعديل الموعد</span>
							</button>
						)}
						{canRescheduleThis && (
							<button
								type="button"
								onClick={() => onRescheduleClick?.(appointment)}
								className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-teal-700"
							>
								<CalendarClock className="h-4 w-4" />
								<span>نقل / تأجيل</span>
							</button>
						)}
					</div>
				)}
			</aside>
		</div>
	);
}
