import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	AlertTriangle,
	Ban,
	CalendarClock,
	CalendarOff,
	CalendarPlus,
	CheckCircle2,
	Copy,
	Loader2,
	Pencil,
	Plus,
	Save,
	Trash2,
	X,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { updateAppointmentStatus } from "../../shared/api/appointmentsApi";
import {
	createScheduleException,
	deleteScheduleException,
	getDoctorSchedules,
	getScheduleExceptions,
	saveDoctorWeeklySchedule,
	updateScheduleException,
} from "../../shared/api/doctorSchedulesApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { Role_DOCTOR } from "../../shared/constants/roles";
import RescheduleModal from "./RescheduleModal";
import {
	ARABIC_DAYS,
	STATUS_CANCELLED,
	formatArabicDateFull,
	formatTimeHHMM,
	getArabicDayName,
	getTodayLocal,
	intervalsOverlap,
	invalidateSchedulingQueries,
	timeToMinutes,
} from "./appointmentUtils";

const INPUT_CLASS =
	"w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 transition outline-none focus:border-teal-600 focus:ring-3 focus:ring-teal-100 disabled:bg-slate-50 disabled:text-slate-500";

const createEmptyWeeklyDraft = () =>
	ARABIC_DAYS.map((_, dayIndex) => ({
		day_of_week: dayIndex,
		enabled: false,
		shifts: [],
	}));

const shiftsToDraft = (shifts = []) => {
	const draft = createEmptyWeeklyDraft();
	for (const s of shifts) {
		if (s?.is_active === false) continue;
		const dow = Number(s.day_of_week);
		if (dow < 0 || dow > 6) continue;
		draft[dow].enabled = true;
		draft[dow].shifts.push({
			start_time: formatTimeHHMM(s.start_time) || "09:00",
			end_time: formatTimeHHMM(s.end_time) || "17:00",
			clinic_id: s.clinic_id ? String(s.clinic_id) : "",
		});
	}
	return draft;
};

export default function DoctorSchedulesModal({
	isOpen,
	onClose,
	doctors = [],
	clinics = [],
	initialDoctorId = "",
	defaultDate = "",
}) {
	const { user, system, canApi } = useAuth();
	const isDoctor = user?.role === Role_DOCTOR;
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const canEditWeekly = canApi("api/doctor-schedules", "putWeekly");
	const canManageExceptions = canApi("api/doctor-schedules", "postException");
	const queryClient = useQueryClient();
	const toast = useToast();

	const activeClinics = useMemo(
		() => clinics.filter((c) => c?.is_active !== false),
		[clinics],
	);

	const [activeTab, setActiveTab] = useState("weekly");
	const [selectedDoctorId, setSelectedDoctorId] = useState("");
	const [weeklyDraft, setWeeklyDraft] = useState(createEmptyWeeklyDraft);
	const [weeklyError, setWeeklyError] = useState("");

	// Exceptions tab state
	const [exceptionDoctorFilter, setExceptionDoctorFilter] = useState("");
	const [exceptionTypeFilter, setExceptionTypeFilter] = useState("");
	const [isExceptionFormOpen, setIsExceptionFormOpen] = useState(false);
	const [editingException, setEditingException] = useState(null);
	const [exDoctorId, setExDoctorId] = useState("");
	const [exDate, setExDate] = useState(getTodayLocal());
	const [exType, setExType] = useState("UNAVAILABLE");
	const [exFullDay, setExFullDay] = useState(true);
	const [exStartTime, setExStartTime] = useState("09:00");
	const [exEndTime, setExEndTime] = useState("13:00");
	const [exClinicId, setExClinicId] = useState("");
	const [exReason, setExReason] = useState("");
	const [exError, setExError] = useState("");

	// Affected appointments resolution state (Refinement #2)
	const [affectedPanel, setAffectedPanel] = useState(null); // { doctorId, exceptionDate, items: [], resolutions: {} }
	const [reschedulingAffectedAppt, setReschedulingAffectedAppt] = useState(null);
	const [cancellingAffectedId, setCancellingAffectedId] = useState(null);

	useEffect(() => {
		if (!isOpen) return;
		const resolvedDoc = isDoctor
			? String(user?.id || "")
			: initialDoctorId
				? String(initialDoctorId)
				: doctors[0]?.id
					? String(doctors[0].id)
					: "";
		setSelectedDoctorId(resolvedDoc);
		setExceptionDoctorFilter(isDoctor ? String(user?.id || "") : initialDoctorId ? String(initialDoctorId) : "");
		setExceptionTypeFilter("");
		setIsExceptionFormOpen(false);
		setEditingException(null);
		setWeeklyError("");
		setExError("");
		setExDate(defaultDate || getTodayLocal());
		setAffectedPanel(null);
		setReschedulingAffectedAppt(null);
	}, [isOpen, isDoctor, user?.id, initialDoctorId, doctors, defaultDate]);

	// Weekly schedule query
	const {
		data: weeklyData,
		isLoading: isWeeklyLoading,
		isError: isWeeklyError,
		error: weeklyQueryError,
	} = useQuery({
		queryKey: ["doctor-schedules", selectedDoctorId],
		queryFn: () => getDoctorSchedules({ doctor_id: selectedDoctorId }),
		enabled: isOpen && activeTab === "weekly" && Boolean(selectedDoctorId),
	});

	useEffect(() => {
		if (!weeklyData) return;
		const shifts = Array.isArray(weeklyData?.shifts) ? weeklyData.shifts : [];
		setWeeklyDraft(shiftsToDraft(shifts));
		setWeeklyError("");
	}, [weeklyData]);

	// Save weekly mutation
	const saveWeeklyMutation = useMutation({
		mutationFn: ({ docId, shifts }) => saveDoctorWeeklySchedule(docId, { shifts }),
		onSuccess: async () => {
			toast.success("تم حفظ الجدول الأسبوعي للطبيب بنجاح");
			await invalidateSchedulingQueries(queryClient);
		},
		onError: (err) => {
			const msg = extractErrorMessage(err, "تعذر حفظ الجدول الأسبوعي");
			setWeeklyError(msg);
			toast.error(msg);
		},
	});

	const handleToggleDay = (dayIdx) => {
		setWeeklyDraft((prev) =>
			prev.map((day) => {
				if (day.day_of_week !== dayIdx) return day;
				const nextEnabled = !day.enabled;
				return {
					...day,
					enabled: nextEnabled,
					shifts:
						nextEnabled && day.shifts.length === 0
							? [{ start_time: "09:00", end_time: "17:00", clinic_id: "" }]
							: day.shifts,
				};
			}),
		);
		setWeeklyError("");
	};

	const handleAddShift = (dayIdx) => {
		setWeeklyDraft((prev) =>
			prev.map((day) => {
				if (day.day_of_week !== dayIdx) return day;
				const last = day.shifts[day.shifts.length - 1];
				const nextStart = last?.end_time && last.end_time < "22:00" ? "16:00" : "09:00";
				const nextEnd = nextStart === "16:00" ? "21:00" : "17:00";
				return {
					...day,
					enabled: true,
					shifts: [...day.shifts, { start_time: nextStart, end_time: nextEnd, clinic_id: "" }],
				};
			}),
		);
		setWeeklyError("");
	};

	const handleUpdateShift = (dayIdx, shiftIdx, field, value) => {
		setWeeklyDraft((prev) =>
			prev.map((day) => {
				if (day.day_of_week !== dayIdx) return day;
				return {
					...day,
					shifts: day.shifts.map((s, idx) =>
						idx === shiftIdx ? { ...s, [field]: value } : s,
					),
				};
			}),
		);
		setWeeklyError("");
	};

	const handleRemoveShift = (dayIdx, shiftIdx) => {
		setWeeklyDraft((prev) =>
			prev.map((day) => {
				if (day.day_of_week !== dayIdx) return day;
				const nextShifts = day.shifts.filter((_, idx) => idx !== shiftIdx);
				return {
					...day,
					shifts: nextShifts,
					enabled: nextShifts.length > 0 ? day.enabled : false,
				};
			}),
		);
		setWeeklyError("");
	};

	const handleCopyToEnabledDays = (sourceDayIdx) => {
		const source = weeklyDraft[sourceDayIdx];
		if (!source || source.shifts.length === 0) return;
		const cloned = source.shifts.map((s) => ({ ...s }));
		setWeeklyDraft((prev) =>
			prev.map((day) => {
				if (day.day_of_week === sourceDayIdx || !day.enabled) return day;
				return { ...day, shifts: cloned.map((s) => ({ ...s })) };
			}),
		);
		toast.info(`تم نسخ ورديات يوم ${getArabicDayName(sourceDayIdx)} لبقية أيام الدوام المفعّلة`);
	};

	const handleSaveWeekly = () => {
		setWeeklyError("");
		const flatShifts = [];

		for (const day of weeklyDraft) {
			if (!day.enabled) continue;
			const dayLabel = getArabicDayName(day.day_of_week);
			if (day.shifts.length === 0) continue;

			const sorted = day.shifts.map((s) => ({
				start_time: s.start_time,
				end_time: s.end_time,
				clinic_id: s.clinic_id ? Number(s.clinic_id) : null,
			}));

			for (const s of sorted) {
				const sMin = timeToMinutes(s.start_time);
				const eMin = timeToMinutes(s.end_time);
				if (Number.isNaN(sMin) || Number.isNaN(eMin) || sMin >= eMin) {
					setWeeklyError(`في يوم ${dayLabel}: وقت النهاية يجب أن يكون بعد وقت البداية.`);
					return;
				}
			}

			const checkSorted = [...sorted].sort(
				(a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time),
			);
			for (let i = 1; i < checkSorted.length; i += 1) {
				const prev = checkSorted[i - 1];
				const cur = checkSorted[i];
				if (intervalsOverlap(prev.start_time, prev.end_time, cur.start_time, cur.end_time)) {
					setWeeklyError(
						`يوجد تداخل بين ورديات يوم ${dayLabel} (${prev.start_time}–${prev.end_time} و ${cur.start_time}–${cur.end_time}).`,
					);
					return;
				}
			}

			for (const s of sorted) {
				flatShifts.push({
					day_of_week: day.day_of_week,
					start_time: s.start_time,
					end_time: s.end_time,
					clinic_id: isMultiClinic ? s.clinic_id : null,
					is_active: true,
				});
			}
		}

		saveWeeklyMutation.mutate({ docId: selectedDoctorId, shifts: flatShifts });
	};

	// Exceptions query
	const exceptionParams = useMemo(() => {
		const p = {};
		if (!isDoctor && exceptionDoctorFilter) p.doctor_id = exceptionDoctorFilter;
		if (exceptionTypeFilter) p.type = exceptionTypeFilter;
		return p;
	}, [isDoctor, exceptionDoctorFilter, exceptionTypeFilter]);

	const {
		data: exceptionsList = [],
		isLoading: isExceptionsLoading,
		isError: isExceptionsError,
		error: exceptionsQueryError,
	} = useQuery({
		queryKey: ["schedule-exceptions", exceptionParams],
		queryFn: () => getScheduleExceptions(exceptionParams),
		enabled: isOpen && activeTab === "exceptions",
	});

	const openNewExceptionForm = () => {
		setEditingException(null);
		setExDoctorId(
			exceptionDoctorFilter || selectedDoctorId || (doctors[0]?.id ? String(doctors[0].id) : ""),
		);
		setExDate(defaultDate || getTodayLocal());
		setExType("UNAVAILABLE");
		setExFullDay(true);
		setExStartTime("09:00");
		setExEndTime("13:00");
		setExClinicId("");
		setExReason("");
		setExError("");
		setIsExceptionFormOpen(true);
	};

	const openEditExceptionForm = (ex) => {
		setEditingException(ex);
		setExDoctorId(String(ex.doctor_id));
		setExDate(ex.exception_date || getTodayLocal());
		setExType(ex.type || "UNAVAILABLE");
		const isFull = ex.start_time === null && ex.end_time === null;
		setExFullDay(ex.type === "UNAVAILABLE" ? isFull : false);
		setExStartTime(ex.start_time ? formatTimeHHMM(ex.start_time) : "09:00");
		setExEndTime(ex.end_time ? formatTimeHHMM(ex.end_time) : "13:00");
		setExClinicId(ex.clinic_id ? String(ex.clinic_id) : "");
		setExReason(ex.reason || "");
		setExError("");
		setIsExceptionFormOpen(true);
	};

	const saveExceptionMutation = useMutation({
		mutationFn: ({ id, payload }) =>
			id ? updateScheduleException(id, payload) : createScheduleException(payload),
		onSuccess: async (res, variables) => {
			toast.success(
				variables.id ? "تم تحديث الاستثناء بنجاح" : "تم إضافة الاستثناء بنجاح",
			);
			setIsExceptionFormOpen(false);
			setEditingException(null);
			await invalidateSchedulingQueries(queryClient);

			const affected = Array.isArray(res?.affected_appointments)
				? res.affected_appointments
				: [];
			if (affected.length > 0) {
				setAffectedPanel({
					doctorId: variables.payload.doctor_id,
					exceptionDate: variables.payload.exception_date,
					items: affected,
					resolutions: {},
				});
				toast.info(`يوجد ${affected.length} موعد متأثر بهذا الاعتذار — يرجى معالجتها`);
			}
		},
		onError: (err) => {
			const msg = extractErrorMessage(err, "تعذر حفظ الاستثناء");
			setExError(msg);
			toast.error(msg);
		},
	});

	const deleteExceptionMutation = useMutation({
		mutationFn: (id) => deleteScheduleException(id),
		onSuccess: async () => {
			toast.success("تم حذف الاستثناء بنجاح");
			await invalidateSchedulingQueries(queryClient);
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر حذف الاستثناء"));
		},
	});

	const cancelAffectedMutation = useMutation({
		mutationFn: (apptId) => updateAppointmentStatus(apptId, STATUS_CANCELLED),
		onMutate: (apptId) => setCancellingAffectedId(apptId),
		onSuccess: async (_, apptId) => {
			toast.success("تم إلغاء الموعد المتأثر بنجاح");
			setAffectedPanel((prev) =>
				prev
					? {
							...prev,
							resolutions: {
								...prev.resolutions,
								[apptId]: { status: "CANCELLED", label: "تم الإلغاء" },
							},
						}
					: prev,
			);
			await invalidateSchedulingQueries(queryClient);
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر إلغاء الموعد"));
		},
		onSettled: () => setCancellingAffectedId(null),
	});

	const handleSubmitException = (event) => {
		event.preventDefault();
		setExError("");

		if (!exDoctorId) {
			setExError("يرجى اختيار الطبيب.");
			return;
		}
		if (!exDate) {
			setExError("يرجى تحديد تاريخ الاستثناء.");
			return;
		}

		const isFullDay = exType === "UNAVAILABLE" && exFullDay;
		if (!isFullDay) {
			const sMin = timeToMinutes(exStartTime);
			const eMin = timeToMinutes(exEndTime);
			if (Number.isNaN(sMin) || Number.isNaN(eMin) || sMin >= eMin) {
				setExError("وقت النهاية يجب أن يكون بعد وقت البداية.");
				return;
			}
		}

		const payload = {
			doctor_id: Number(exDoctorId),
			clinic_id: exType === "EXTRA" && isMultiClinic && exClinicId ? Number(exClinicId) : null,
			exception_date: exDate,
			type: exType,
			start_time: isFullDay ? null : exStartTime,
			end_time: isFullDay ? null : exEndTime,
			reason: exReason.trim() || null,
		};

		saveExceptionMutation.mutate({ id: editingException?.id || null, payload });
	};

	const unresolvedAffectedCount = affectedPanel
		? affectedPanel.items.filter((a) => !affectedPanel.resolutions[a.id]).length
		: 0;

	return (
		<>
			<Modal
				isOpen={isOpen}
				onClose={onClose}
				title={isDoctor ? "جدول الدوام والاستثناءات" : "إدارة دوام الأطباء والاستثناءات"}
				subtitle="ضبط الورديات الأسبوعية الثابتة وتسجيل الإجازات والاعتذارات وساعات الدوام الإضافي."
				size="xl"
				zIndexClass="z-50"
				footer={
					<div className="flex w-full items-center justify-between gap-3">
						<span className="text-xs text-slate-500">
							{activeTab === "weekly" && canEditWeekly
								? "تؤثر التغييرات فوراً على تظليل شبكة المواعيد وفحص التعارض."
								: activeTab === "exceptions" && affectedPanel && unresolvedAffectedCount > 0
									? `المتبقي للمعالجة: ${unresolvedAffectedCount} موعد متأثر`
									: ""}
						</span>
						<div className="flex items-center gap-2">
							<button
								type="button"
								onClick={onClose}
								className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
							>
								إغلاق
							</button>
							{activeTab === "weekly" && canEditWeekly && selectedDoctorId && (
								<button
									type="button"
									disabled={saveWeeklyMutation.isPending || isWeeklyLoading}
									onClick={handleSaveWeekly}
									className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
								>
									{saveWeeklyMutation.isPending ? (
										<Loader2 className="h-4 w-4 animate-spin" />
									) : (
										<Save className="h-4 w-4" />
									)}
									<span>حفظ الجدول الأسبوعي</span>
								</button>
							)}
						</div>
					</div>
				}
			>
				<div className="space-y-5">
					{/* التبويبات */}
					<div className="flex border-b border-slate-200">
						<button
							type="button"
							onClick={() => setActiveTab("weekly")}
							className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
								activeTab === "weekly"
									? "border-teal-600 text-teal-700"
									: "border-transparent text-slate-500 hover:text-slate-900"
							}`}
						>
							<CalendarClock className="h-4 w-4" />
							<span>الجدول الأسبوعي الثابت</span>
						</button>
						<button
							type="button"
							onClick={() => setActiveTab("exceptions")}
							className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
								activeTab === "exceptions"
									? "border-teal-600 text-teal-700"
									: "border-transparent text-slate-500 hover:text-slate-900"
							}`}
						>
							<CalendarOff className="h-4 w-4" />
							<span>الاستثناءات اليومية (اعتذار / إضافي)</span>
							{affectedPanel && unresolvedAffectedCount > 0 && (
								<span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
									{unresolvedAffectedCount}
								</span>
							)}
						</button>
					</div>

					{/* تبويب 1: الجدول الأسبوعي الثابت */}
					{activeTab === "weekly" && (
						<div className="space-y-4">
							<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
								<div className="w-full sm:max-w-xs">
									<label htmlFor="sched-doctor-select" className="mb-1 block text-xs font-semibold text-slate-600">
										الطبيب
									</label>
									{isDoctor ? (
										<div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-bold text-slate-800">
											د. {user?.full_name}
										</div>
									) : (
										<select
											id="sched-doctor-select"
											value={selectedDoctorId}
											onChange={(e) => setSelectedDoctorId(e.target.value)}
											className={INPUT_CLASS}
										>
											{doctors.map((doc) => (
												<option key={doc.id} value={doc.id}>
													د. {doc.full_name}
												</option>
											))}
										</select>
									)}
								</div>

								{!canEditWeekly && (
									<div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-medium text-sky-800">
										وضع العرض فقط — تعديل الجدول الأسبوعي الثابت متاح لمدير النظام فقط.
									</div>
								)}
							</div>

							{isWeeklyLoading ? (
								<div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
									<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
									<span>جاري تحميل الجدول الأسبوعي...</span>
								</div>
							) : isWeeklyError ? (
								<div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
									{extractErrorMessage(weeklyQueryError, "تعذر جلب جدول الدوام")}
								</div>
							) : (
								<div className="space-y-2.5">
									{weeklyDraft.map((day) => {
										const dayLabel = getArabicDayName(day.day_of_week);
										return (
											<div
												key={day.day_of_week}
												className={`rounded-xl border p-3.5 transition ${
													day.enabled
														? "border-teal-200/80 bg-white"
														: "border-slate-200 bg-slate-50/70"
												}`}
											>
												<div className="flex flex-wrap items-center justify-between gap-2">
													<div className="flex items-center gap-3">
														<button
															type="button"
															disabled={!canEditWeekly}
															onClick={() => handleToggleDay(day.day_of_week)}
															className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-60 ${
																day.enabled ? "bg-teal-600" : "bg-slate-300"
															}`}
															aria-label={`تفعيل يوم ${dayLabel}`}
														>
															<span
																className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition ${
																	day.enabled ? "-translate-x-5.5" : "-translate-x-1"
																}`}
															/>
														</button>
														<span className="text-sm font-bold text-slate-900">{dayLabel}</span>
														<span
															className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
																day.enabled
																	? "bg-teal-50 text-teal-700"
																	: "bg-slate-200/80 text-slate-600"
															}`}
														>
															{day.enabled ? `${day.shifts.length} وردية` : "عطلة"}
														</span>
													</div>

													{canEditWeekly && day.enabled && (
														<div className="flex items-center gap-2">
															{day.shifts.length > 0 && (
																<button
																	type="button"
																	onClick={() => handleCopyToEnabledDays(day.day_of_week)}
																	className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
																	title="نسخ ورديات هذا اليوم لبقية أيام الدوام المفعّلة"
																>
																	<Copy className="h-3 w-3" />
																	<span>نسخ للباقي</span>
																</button>
															)}
															<button
																type="button"
																onClick={() => handleAddShift(day.day_of_week)}
																className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 transition hover:bg-teal-100"
															>
																<Plus className="h-3.5 w-3.5" />
																<span>إضافة وردية</span>
															</button>
														</div>
													)}
												</div>

												{day.enabled && day.shifts.length > 0 && (
													<div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
														{day.shifts.map((shift, shiftIdx) => (
															<div
																key={shiftIdx}
																className="flex flex-wrap items-center gap-2.5"
															>
																<div className="flex items-center gap-1.5">
																	<span className="text-xs text-slate-500">من</span>
																	<input
																		type="time"
																		dir="ltr"
																		disabled={!canEditWeekly}
																		value={shift.start_time}
																		onChange={(e) =>
																			handleUpdateShift(
																				day.day_of_week,
																				shiftIdx,
																				"start_time",
																				e.target.value,
																			)
																		}
																		className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-teal-600 disabled:bg-slate-50"
																	/>
																</div>
																<div className="flex items-center gap-1.5">
																	<span className="text-xs text-slate-500">إلى</span>
																	<input
																		type="time"
																		dir="ltr"
																		disabled={!canEditWeekly}
																		value={shift.end_time}
																		onChange={(e) =>
																			handleUpdateShift(
																				day.day_of_week,
																				shiftIdx,
																				"end_time",
																				e.target.value,
																			)
																		}
																		className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-teal-600 disabled:bg-slate-50"
																	/>
																</div>

																{isMultiClinic && (
																	<select
																		disabled={!canEditWeekly}
																		value={shift.clinic_id}
																		onChange={(e) =>
																			handleUpdateShift(
																				day.day_of_week,
																				shiftIdx,
																				"clinic_id",
																				e.target.value,
																			)
																		}
																		className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-teal-600 disabled:bg-slate-50"
																	>
																		<option value="">أي عيادة (عام)</option>
																		{activeClinics.map((c) => (
																			<option key={c.id} value={c.id}>
																				{c.name}
																			</option>
																		))}
																	</select>
																)}

																{canEditWeekly && (
																	<button
																		type="button"
																		onClick={() => handleRemoveShift(day.day_of_week, shiftIdx)}
																		className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
																		aria-label="حذف الوردية"
																	>
																		<Trash2 className="h-4 w-4" />
																	</button>
																)}
															</div>
														))}
													</div>
												)}
											</div>
										);
									})}
								</div>
							)}

							{weeklyError && (
								<div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
									{weeklyError}
								</div>
							)}
						</div>
					)}

					{/* تبويب 2: الاستثناءات اليومية */}
					{activeTab === "exceptions" && (
						<div className="space-y-4">
							{/* لوحة المواعيد المتأثرة فور حفظ اعتذار */}
							{affectedPanel && affectedPanel.items.length > 0 && (
								<div
									role="alert"
									className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-950"
								>
									<div className="flex flex-wrap items-start justify-between gap-3">
										<div className="flex items-start gap-2.5">
											<AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
											<div>
												<h4 className="text-sm font-bold text-amber-950">
													مواعيد متأثرة بهذا الاعتذار ({affectedPanel.exceptionDate})
												</h4>
												<p className="mt-0.5 text-xs text-amber-800">
													{unresolvedAffectedCount > 0
														? `المتبقي للمعالجة: ${unresolvedAffectedCount} من أصل ${affectedPanel.items.length} موعد. يمكنك نقلها أو إلغاؤها مباشرة.`
														: "تمت معالجة جميع المواعيد المتأثرة بنجاح."}
												</p>
											</div>
										</div>
										<button
											type="button"
											onClick={() => setAffectedPanel(null)}
											className="rounded-lg p-1 text-amber-700 hover:bg-amber-100"
											aria-label="إغلاق تنبيه المواعيد المتأثرة"
										>
											<X className="h-4 w-4" />
										</button>
									</div>

									<ul className="mt-3 divide-y divide-amber-200/70 rounded-xl border border-amber-200 bg-white">
										{affectedPanel.items.map((appt) => {
											const resolution = affectedPanel.resolutions[appt.id];
											const isCancelling = cancellingAffectedId === appt.id;
											return (
												<li
													key={appt.id}
													className={`flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
														resolution ? "bg-slate-50/70 opacity-80" : ""
													}`}
												>
													<div className="min-w-0 text-xs">
														<p className="font-bold text-slate-900">
															{appt.patient?.full_name || "مريض"}
														</p>
														<div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-slate-600">
															<span dir="ltr">
																{formatTimeHHMM(appt.start_time)}–{formatTimeHHMM(appt.end_time)}
															</span>
															{appt.patient?.phone && (
																<span dir="ltr">{appt.patient.phone}</span>
															)}
															{isMultiClinic && appt.clinic?.name && (
																<span>{appt.clinic.name}</span>
															)}
														</div>
													</div>

													{resolution ? (
														<span
															className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
																resolution.status === "RESCHEDULED"
																	? "bg-emerald-50 text-emerald-700 border border-emerald-200"
																	: "bg-slate-100 text-slate-600 border border-slate-300"
															}`}
														>
															<CheckCircle2 className="h-3.5 w-3.5" />
															<span>{resolution.label}</span>
														</span>
													) : (
														<div className="flex shrink-0 items-center gap-2">
															<button
																type="button"
																onClick={() =>
																	setReschedulingAffectedAppt({
																		...appt,
																		doctor_id: affectedPanel.doctorId,
																		clinic_id: appt.clinic?.id || appt.clinic_id,
																		patient_id: appt.patient?.id || appt.patient_id,
																	})
																}
																className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
															>
																<CalendarClock className="h-3.5 w-3.5" />
																<span>نقل الموعد</span>
															</button>
															<button
																type="button"
																disabled={isCancelling}
																onClick={() => cancelAffectedMutation.mutate(appt.id)}
																className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
															>
																{isCancelling ? (
																	<Loader2 className="h-3.5 w-3.5 animate-spin" />
																) : (
																	<Ban className="h-3.5 w-3.5" />
																)}
																<span>إلغاء</span>
															</button>
														</div>
													)}
												</li>
											);
										})}
									</ul>
								</div>
							)}

							{/* شريط الفلاتر وزر الإضافة */}
							<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
								<div className="flex flex-wrap items-center gap-2.5">
									{!isDoctor && (
										<select
											value={exceptionDoctorFilter}
											onChange={(e) => setExceptionDoctorFilter(e.target.value)}
											className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-teal-600"
										>
											<option value="">جميع الأطباء</option>
											{doctors.map((doc) => (
												<option key={doc.id} value={doc.id}>
													د. {doc.full_name}
												</option>
											))}
										</select>
									)}
									<select
										value={exceptionTypeFilter}
										onChange={(e) => setExceptionTypeFilter(e.target.value)}
										className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-teal-600"
									>
										<option value="">جميع الأنواع</option>
										<option value="UNAVAILABLE">اعتذار / إجازة</option>
										<option value="EXTRA">دوام إضافي</option>
									</select>
								</div>

								{canManageExceptions && !isExceptionFormOpen && (
									<button
										type="button"
										onClick={openNewExceptionForm}
										className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
									>
										<Plus className="h-4 w-4" />
										<span>إضافة استثناء جديد</span>
									</button>
								)}
							</div>

							{/* نموذج إضافة / تعديل استثناء */}
							{canManageExceptions && isExceptionFormOpen && (
								<form
									onSubmit={handleSubmitException}
									className="space-y-3.5 rounded-2xl border border-teal-200 bg-teal-50/40 p-4"
								>
									<div className="flex items-center justify-between">
										<h4 className="text-sm font-bold text-slate-900">
											{editingException ? "تعديل الاستثناء" : "إضافة استثناء يومي جديد"}
										</h4>
										<button
											type="button"
											onClick={() => {
												setIsExceptionFormOpen(false);
												setEditingException(null);
											}}
											className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700"
										>
											<X className="h-4 w-4" />
										</button>
									</div>

									{/* نوع الاستثناء */}
									<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
										<button
											type="button"
											onClick={() => setExType("UNAVAILABLE")}
											className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-right transition ${
												exType === "UNAVAILABLE"
													? "border-rose-400 bg-rose-50 text-rose-900 ring-2 ring-rose-200/70"
													: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
											}`}
										>
											<CalendarOff className="h-4.5 w-4.5 shrink-0 text-rose-600" />
											<div>
												<p className="text-xs font-bold">اعتذار / إجازة (UNAVAILABLE)</p>
												<p className="text-[11px] opacity-80">يوم كامل أو ساعات محددة</p>
											</div>
										</button>
										<button
											type="button"
											onClick={() => {
												setExType("EXTRA");
												setExFullDay(false);
											}}
											className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-right transition ${
												exType === "EXTRA"
													? "border-emerald-400 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-200/70"
													: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
											}`}
										>
											<CalendarPlus className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
											<div>
												<p className="text-xs font-bold">دوام إضافي (EXTRA)</p>
												<p className="text-[11px] opacity-80">ساعات عمل إضافية في هذا اليوم</p>
											</div>
										</button>
									</div>

									<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
										<div>
											<label className="mb-1 block text-xs font-semibold text-slate-700">
												الطبيب *
											</label>
											<select
												value={exDoctorId}
												onChange={(e) => setExDoctorId(e.target.value)}
												className={INPUT_CLASS}
											>
												<option value="">اختر الطبيب...</option>
												{doctors.map((doc) => (
													<option key={doc.id} value={doc.id}>
														د. {doc.full_name}
													</option>
												))}
											</select>
										</div>
										<div>
											<label className="mb-1 block text-xs font-semibold text-slate-700">
												التاريخ *
											</label>
											<input
												type="date"
												dir="ltr"
												value={exDate}
												onChange={(e) => setExDate(e.target.value)}
												className={`${INPUT_CLASS} text-left`}
											/>
										</div>
									</div>

									{exType === "UNAVAILABLE" && (
										<div className="flex flex-wrap items-center gap-3">
											<label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
												<input
													type="radio"
													name="ex-scope"
													checked={exFullDay}
													onChange={() => setExFullDay(true)}
													className="text-rose-600 focus:ring-rose-500"
												/>
												<span>اعتذار طوال اليوم</span>
											</label>
											<label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
												<input
													type="radio"
													name="ex-scope"
													checked={!exFullDay}
													onChange={() => setExFullDay(false)}
													className="text-rose-600 focus:ring-rose-500"
												/>
												<span>ساعات محددة</span>
											</label>
										</div>
									)}

									{(!exFullDay || exType === "EXTRA") && (
										<div
											className={`grid grid-cols-1 gap-3 ${
												exType === "EXTRA" && isMultiClinic ? "sm:grid-cols-3" : "sm:grid-cols-2"
											}`}
										>
											<div>
												<label className="mb-1 block text-xs font-semibold text-slate-700">
													من الساعة *
												</label>
												<input
													type="time"
													dir="ltr"
													value={exStartTime}
													onChange={(e) => setExStartTime(e.target.value)}
													className={`${INPUT_CLASS} text-left`}
												/>
											</div>
											<div>
												<label className="mb-1 block text-xs font-semibold text-slate-700">
													إلى الساعة *
												</label>
												<input
													type="time"
													dir="ltr"
													value={exEndTime}
													onChange={(e) => setExEndTime(e.target.value)}
													className={`${INPUT_CLASS} text-left`}
												/>
											</div>
											{exType === "EXTRA" && isMultiClinic && (
												<div>
													<label className="mb-1 block text-xs font-semibold text-slate-700">
														العيادة (اختياري)
													</label>
													<select
														value={exClinicId}
														onChange={(e) => setExClinicId(e.target.value)}
														className={INPUT_CLASS}
													>
														<option value="">أي عيادة (عام)</option>
														{activeClinics.map((c) => (
															<option key={c.id} value={c.id}>
																{c.name}
															</option>
														))}
													</select>
												</div>
											)}
										</div>
									)}

									<div>
										<label className="mb-1 block text-xs font-semibold text-slate-700">
											السبب (اختياري)
										</label>
										<input
											type="text"
											maxLength={200}
											value={exReason}
											onChange={(e) => setExReason(e.target.value)}
											placeholder="مثال: إجازة طارئة، مؤتمر طبي، دوام مسائي إضافي..."
											className={INPUT_CLASS}
										/>
									</div>

									{exError && (
										<p className="text-xs font-semibold text-rose-600">{exError}</p>
									)}

									<div className="flex justify-end gap-2">
										<button
											type="button"
											onClick={() => {
												setIsExceptionFormOpen(false);
												setEditingException(null);
											}}
											className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
										>
											إلغاء
										</button>
										<button
											type="submit"
											disabled={saveExceptionMutation.isPending}
											className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
										>
											{saveExceptionMutation.isPending && (
												<Loader2 className="h-3.5 w-3.5 animate-spin" />
											)}
											<span>{editingException ? "حفظ التعديل" : "حفظ الاستثناء"}</span>
										</button>
									</div>
								</form>
							)}

							{/* قائمة الاستثناءات */}
							{isExceptionsLoading ? (
								<div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
									<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
									<span>جاري تحميل الاستثناءات...</span>
								</div>
							) : isExceptionsError ? (
								<div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
									{extractErrorMessage(exceptionsQueryError, "تعذر جلب الاستثناءات")}
								</div>
							) : exceptionsList.length === 0 ? (
								<div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center">
									<CalendarOff className="mx-auto mb-2 h-8 w-8 text-slate-300" />
									<p className="text-sm font-semibold text-slate-600">
										لا توجد استثناءات مسجلة حالياً
									</p>
								</div>
							) : (
								<div className="overflow-x-auto rounded-xl border border-slate-200">
									<table className="w-full min-w-[600px] text-right text-xs">
										<thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
											<tr>
												<th className="px-4 py-3">التاريخ</th>
												<th className="px-4 py-3">الطبيب</th>
												<th className="px-4 py-3">النوع</th>
												<th className="px-4 py-3">الوقت</th>
												<th className="px-4 py-3">السبب</th>
												{canManageExceptions && <th className="px-4 py-3 text-left">إجراءات</th>}
											</tr>
										</thead>
										<tbody className="divide-y divide-slate-100 bg-white">
											{exceptionsList.map((ex) => {
												const isExtra = ex.type === "EXTRA";
												const isFullDayEx = ex.start_time === null && ex.end_time === null;
												return (
													<tr key={ex.id} className="hover:bg-slate-50/70">
														<td className="px-4 py-3">
															<p className="font-semibold text-slate-900">
																{formatArabicDateFull(ex.exception_date)}
															</p>
														</td>
														<td className="px-4 py-3 font-medium text-slate-800">
															د. {ex.doctor?.full_name || `#${ex.doctor_id}`}
														</td>
														<td className="px-4 py-3">
															<span
																className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
																	isExtra
																		? "border-emerald-200 bg-emerald-50 text-emerald-700"
																		: "border-rose-200 bg-rose-50 text-rose-700"
																}`}
															>
																{isExtra
																	? "دوام إضافي"
																	: isFullDayEx
																		? "اعتذار يوم كامل"
																		: "اعتذار جزئي"}
															</span>
														</td>
														<td className="px-4 py-3 text-slate-700">
															{isFullDayEx ? (
																"اليوم الكامل"
															) : (
																<span dir="ltr">
																	{formatTimeHHMM(ex.start_time)}–{formatTimeHHMM(ex.end_time)}
																</span>
															)}
															{isMultiClinic && ex.clinic?.name && (
																<span className="mt-0.5 block text-[11px] text-slate-500">
																	{ex.clinic.name}
																</span>
															)}
														</td>
														<td className="px-4 py-3 text-slate-600">
															{ex.reason || "—"}
														</td>
														{canManageExceptions && (
															<td className="px-4 py-3">
																<div className="flex items-center justify-end gap-1.5">
																	<button
																		type="button"
																		onClick={() => openEditExceptionForm(ex)}
																		className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
																		aria-label="تعديل الاستثناء"
																	>
																		<Pencil className="h-3.5 w-3.5" />
																	</button>
																	<button
																		type="button"
																		disabled={deleteExceptionMutation.isPending}
																		onClick={() => deleteExceptionMutation.mutate(ex.id)}
																		className="rounded-lg border border-rose-200 p-1.5 text-rose-600 transition hover:bg-rose-50 disabled:opacity-60"
																		aria-label="حذف الاستثناء"
																	>
																		<Trash2 className="h-3.5 w-3.5" />
																	</button>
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
					)}
				</div>
			</Modal>

			{/* نافذة نقل الموعد المتأثر فوق نافذة الدوام (z-[60]) */}
			<RescheduleModal
				isOpen={Boolean(reschedulingAffectedAppt)}
				onClose={() => setReschedulingAffectedAppt(null)}
				appointment={reschedulingAffectedAppt}
				doctors={doctors}
				clinics={clinics}
				zIndexClass="z-[60]"
				onSuccess={(res) => {
					const movedId = reschedulingAffectedAppt?.id;
					const newAppt = res?.appointment;
					if (movedId) {
						const label = newAppt
							? `تم النقل إلى ${newAppt.appointment_date} (${formatTimeHHMM(newAppt.start_time)})`
							: "تم النقل";
						setAffectedPanel((prev) =>
							prev
								? {
										...prev,
										resolutions: {
											...prev.resolutions,
											[movedId]: { status: "RESCHEDULED", label },
										},
									}
								: prev,
						);
					}
				}}
			/>
		</>
	);
}
