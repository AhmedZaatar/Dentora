import { Link } from "react-router-dom";
import {
	AlertCircle,
	AlertTriangle,
	CalendarClock,
	CalendarDays,
	FolderOpen,
	Loader2,
} from "lucide-react";
import {
	STATUS_ACTION_TONE_CLASSES,
	formatTimeHHMM,
	getAppointmentDurationMinutes,
	getPrimaryStatusAction,
	getStatusMeta,
} from "./appointmentUtils";

export default function AppointmentsListView({
	appointments = [],
	isMultiClinic = false,
	showDoctorColumn = true,
	userRole,
	canUpdateStatus = false,
	canReschedule = false,
	busyAppointmentId = null,
	onPrimaryStatusClick,
	onRescheduleClick,
	onAppointmentClick,
}) {
	if (appointments.length === 0) {
		return (
			<div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
				<CalendarDays className="mx-auto mb-3 h-10 w-10 text-slate-300" />
				<p className="text-sm font-semibold text-slate-700">لا توجد مواعيد مطابقة للعرض</p>
				<p className="mt-1 text-xs text-slate-500">
					جرّب تغيير التاريخ أو الفلاتر، أو اضغط على «+ حجز موعد» لإضافة موعد جديد.
				</p>
			</div>
		);
	}

	return (
		<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
			<div className="overflow-x-auto">
				<table className="w-full min-w-[760px] text-right text-sm">
					<thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
						<tr>
							<th className="px-4 py-3.5">الوقت</th>
							<th className="px-4 py-3.5">المريض</th>
							{showDoctorColumn && <th className="px-4 py-3.5">الطبيب</th>}
							{isMultiClinic && <th className="px-4 py-3.5">العيادة</th>}
							<th className="px-4 py-3.5">السبب</th>
							<th className="px-4 py-3.5">الحالة</th>
							<th className="px-4 py-3.5 text-left">إجراءات سريعة</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-slate-100">
						{appointments.map((appt) => {
							const meta = getStatusMeta(appt.status);
							const duration = getAppointmentDurationMinutes(appt.start_time, appt.end_time);
							const hasMedical = Boolean(appt.patient?.medical_notes?.trim());
							const hasConflict = Boolean(appt.schedule_conflict_warning);
							const primaryAction = getPrimaryStatusAction(appt, userRole, canUpdateStatus);
							const isBusy = busyAppointmentId === appt.id;

							return (
								<tr
									key={appt.id}
									onClick={() => onAppointmentClick?.(appt)}
									className="cursor-pointer transition hover:bg-slate-50/80"
								>
									<td className="px-4 py-3.5 whitespace-nowrap">
										<p dir="ltr" className="w-fit font-mono text-xs font-bold text-slate-900">
											{formatTimeHHMM(appt.start_time)}–{formatTimeHHMM(appt.end_time)}
										</p>
										{duration > 0 && (
											<p className="text-[11px] text-slate-500">{duration} دقيقة</p>
										)}
									</td>

									<td className="px-4 py-3.5">
										<div className="flex items-center gap-1.5">
											<span className="font-semibold text-slate-900">
												{appt.patient?.full_name || "مريض"}
											</span>
											{hasMedical && (
												<span
													title={appt.patient?.medical_notes}
													className="inline-flex items-center gap-0.5 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
												>
													<AlertTriangle className="h-3 w-3" />
													<span>طبي</span>
												</span>
											)}
										</div>
										{appt.patient?.phone && (
											<p dir="ltr" className="w-fit text-xs text-slate-500">
												{appt.patient.phone}
											</p>
										)}
									</td>

									{showDoctorColumn && (
										<td className="px-4 py-3.5 text-xs font-medium text-slate-700">
											د. {appt.doctor?.full_name || `#${appt.doctor_id}`}
										</td>
									)}

									{isMultiClinic && (
										<td className="px-4 py-3.5 text-xs text-slate-600">
											{appt.clinic?.name || "—"}
										</td>
									)}

									<td className="max-w-[200px] truncate px-4 py-3.5 text-xs text-slate-600">
										{appt.reason || "—"}
									</td>

									<td className="px-4 py-3.5">
										<div className="flex flex-wrap items-center gap-1.5">
											<span
												className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
											>
												<span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
												<span>{meta.label}</span>
											</span>
											{hasConflict && (
												<span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
													<AlertCircle className="h-3 w-3" />
													<span>تعارض اعتذار</span>
												</span>
											)}
										</div>
									</td>

									<td
										className="px-4 py-3.5"
										onClick={(e) => e.stopPropagation()}
									>
										<div className="flex items-center justify-end gap-1.5">
											{primaryAction && (
												<button
													type="button"
													disabled={isBusy}
													onClick={() => onPrimaryStatusClick?.(appt, primaryAction.status)}
													className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
														STATUS_ACTION_TONE_CLASSES[primaryAction.tone] ||
														STATUS_ACTION_TONE_CLASSES.teal
													}`}
												>
													{isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
													<span>{primaryAction.label}</span>
												</button>
											)}

											{canReschedule &&
												appt.status !== "COMPLETED" &&
												appt.status !== "CANCELLED" && (
													<button
														type="button"
														onClick={() => onRescheduleClick?.(appt)}
														title="نقل الموعد"
														className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
													>
														<CalendarClock className="h-3.5 w-3.5" />
													</button>
												)}

											<Link
												to={`/patients/${appt.patient_id}`}
												title="فتح ملف المريض"
												className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
											>
												<FolderOpen className="h-3.5 w-3.5" />
											</Link>
										</div>
									</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</div>
		</div>
	);
}
