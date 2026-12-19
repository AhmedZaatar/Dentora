import { useMemo } from "react";
import { AlertCircle, AlertTriangle, Plus } from "lucide-react";
import {
	formatArabicDateShort,
	formatTimeHHMM,
	getArabicDayName,
	getStatusMeta,
	getTodayLocal,
	getWeekBounds,
} from "./appointmentUtils";

export default function WeeklyAppointmentsView({
	selectedDate,
	appointments = [],
	isMultiClinic = false,
	showDoctorName = true,
	canBook = false,
	onSelectDay,
	onQuickBookDay,
	onAppointmentClick,
}) {
	const today = getTodayLocal();
	const { days } = useMemo(() => getWeekBounds(selectedDate), [selectedDate]);

	const appointmentsByDay = useMemo(() => {
		const map = new Map();
		for (const d of days) {
			map.set(d, []);
		}
		for (const appt of appointments) {
			if (map.has(appt.appointment_date)) {
				map.get(appt.appointment_date).push(appt);
			}
		}
		return map;
	}, [days, appointments]);

	return (
		<div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
			<div className="grid min-w-[980px] grid-cols-7 divide-x divide-x-reverse divide-slate-200">
				{days.map((dayDate) => {
					const isToday = dayDate === today;
					const isSelected = dayDate === selectedDate;
					const dayItems = appointmentsByDay.get(dayDate) || [];
					const activeCount = dayItems.filter((a) => a.status !== "CANCELLED").length;

					return (
						<div key={dayDate} className="flex min-h-[420px] flex-col">
							{/* ترويسة اليوم */}
							<div
								className={`flex items-center justify-between gap-1 border-b border-slate-200 px-3 py-2.5 ${
									isToday
										? "bg-teal-50/90"
										: isSelected
											? "bg-sky-50/70"
											: "bg-slate-50/70"
								}`}
							>
								<button
									type="button"
									onClick={() => onSelectDay?.(dayDate)}
									className="min-w-0 text-right transition hover:text-teal-700"
								>
									<p
										className={`text-xs font-bold ${
											isToday ? "text-teal-800" : "text-slate-900"
										}`}
									>
										{getArabicDayName(dayDate)}
									</p>
									<p className="text-[11px] font-medium text-slate-500">
										{formatArabicDateShort(dayDate)}
									</p>
								</button>

								<div className="flex shrink-0 items-center gap-1">
									<span
										className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
											isToday
												? "bg-teal-600 text-white"
												: "bg-slate-200/80 text-slate-700"
										}`}
									>
										{activeCount}
									</span>
									{canBook && (
										<button
											type="button"
											onClick={() => onQuickBookDay?.(dayDate)}
											title={`حجز موعد يوم ${getArabicDayName(dayDate)}`}
											className="rounded-md p-1 text-slate-500 transition hover:bg-teal-100 hover:text-teal-700"
										>
											<Plus className="h-3.5 w-3.5" />
										</button>
									)}
								</div>
							</div>

							{/* قائمة مواعيد اليوم */}
							<div className="flex-1 space-y-2 p-2">
								{dayItems.length === 0 ? (
									<div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-slate-200 text-[11px] text-slate-400">
										لا توجد مواعيد
									</div>
								) : (
									dayItems.map((appt) => {
										const meta = getStatusMeta(appt.status);
										const hasMedical = Boolean(appt.patient?.medical_notes?.trim());
										const hasConflict = Boolean(appt.schedule_conflict_warning);
										return (
											<button
												key={appt.id}
												type="button"
												onClick={() => onAppointmentClick?.(appt)}
												className={`w-full rounded-lg border px-2 py-1.5 text-right transition ${meta.weekCardClass} ${
													hasConflict ? "ring-1 ring-rose-500" : ""
												}`}
											>
												<div className="flex items-center justify-between gap-1">
													<span dir="ltr" className="font-mono text-[10px] font-bold text-slate-700">
														{formatTimeHHMM(appt.start_time)}
													</span>
													<div className="flex items-center gap-0.5">
														{hasConflict && (
															<AlertCircle
																className="h-3 w-3 text-rose-600"
																title="تعارض مع اعتذار الطبيب"
															/>
														)}
														{hasMedical && (
															<AlertTriangle
																className="h-3 w-3 text-amber-600"
																title="تنبيه طبي"
															/>
														)}
													</div>
												</div>
												<p
													className={`mt-0.5 truncate text-xs font-bold text-slate-900 ${
														appt.status === "CANCELLED" ? "line-through text-slate-500" : ""
													}`}
												>
													{appt.patient?.full_name || "مريض"}
												</p>
												{showDoctorName && appt.doctor?.full_name && (
													<p className="truncate text-[10px] text-slate-600">
														د. {appt.doctor.full_name}
													</p>
												)}
												{isMultiClinic && appt.clinic?.name && (
													<p className="truncate text-[10px] text-slate-500">
														{appt.clinic.name}
													</p>
												)}
											</button>
										);
									})
								)}
							</div>
						</div>
					);
				})}
			</div>
		</div>
	);
}
