import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Clock, Loader2, User } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import {
	checkAppointmentConflict,
	rescheduleAppointment,
} from "../../shared/api/appointmentsApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import useDebounce from "../../shared/hooks/useDebounce";
import ConflictStatusBanner from "./ConflictStatusBanner";
import {
	DURATION_OPTIONS,
	addMinutesToTime,
	formatTimeHHMM,
	getAppointmentDurationMinutes,
	getTodayLocal,
	invalidateSchedulingQueries,
	timeToMinutes,
} from "./appointmentUtils";

const INPUT_CLASS =
	"w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition outline-none focus:border-teal-600 focus:ring-3 focus:ring-teal-100 disabled:bg-slate-50";

export default function RescheduleModal({
	isOpen,
	onClose,
	appointment,
	doctors = [],
	clinics = [],
	onSuccess,
	zIndexClass = "z-[60]",
}) {
	const { system } = useAuth();
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const queryClient = useQueryClient();
	const toast = useToast();

	const activeClinics = useMemo(
		() => clinics.filter((c) => c?.is_active !== false),
		[clinics],
	);

	const [appointmentDate, setAppointmentDate] = useState(getTodayLocal());
	const [startTime, setStartTime] = useState("09:00");
	const [endTime, setEndTime] = useState("09:30");
	const [selectedDuration, setSelectedDuration] = useState(30);
	const [doctorId, setDoctorId] = useState("");
	const [clinicId, setClinicId] = useState("");
	const [allowOutsideSchedule, setAllowOutsideSchedule] = useState(false);
	const [formError, setFormError] = useState("");
	const [serverConflicts, setServerConflicts] = useState(null);
	const [serverWarnings, setServerWarnings] = useState(null);

	useEffect(() => {
		if (!isOpen || !appointment) return;
		const sTime = formatTimeHHMM(appointment.start_time) || "09:00";
		const eTime = formatTimeHHMM(appointment.end_time) || "09:30";
		const dur = getAppointmentDurationMinutes(sTime, eTime) || 30;
		const resolvedDocId = appointment.doctor_id ?? appointment.doctor?.id ?? "";
		const resolvedClinicId = appointment.clinic_id ?? appointment.clinic?.id ?? "";

		setAppointmentDate(appointment.appointment_date || getTodayLocal());
		setStartTime(sTime);
		setEndTime(eTime);
		setSelectedDuration(DURATION_OPTIONS.includes(dur) ? dur : null);
		setDoctorId(resolvedDocId ? String(resolvedDocId) : "");
		setClinicId(resolvedClinicId ? String(resolvedClinicId) : "");
		setAllowOutsideSchedule(false);
		setFormError("");
		setServerConflicts(null);
		setServerWarnings(null);
	}, [isOpen, appointment]);

	const clearOverrideState = () => {
		setAllowOutsideSchedule(false);
		setServerConflicts(null);
		setServerWarnings(null);
		setFormError("");
	};

	const timeRangeValid = useMemo(() => {
		const s = timeToMinutes(startTime);
		const e = timeToMinutes(endTime);
		return !Number.isNaN(s) && !Number.isNaN(e) && s < e;
	}, [startTime, endTime]);

	const rawCheckParams = useMemo(() => {
		if (!appointment?.id || !appointmentDate || !timeRangeValid || !doctorId) return null;
		if (isMultiClinic && !clinicId) return null;

		const params = {
			appointment_date: appointmentDate,
			start_time: startTime,
			end_time: endTime,
			doctor_id: Number(doctorId),
			exclude_id: Number(appointment.id),
		};
		const patientId = appointment.patient_id ?? appointment.patient?.id;
		if (patientId) params.patient_id = Number(patientId);
		if (isMultiClinic && clinicId) params.clinic_id = Number(clinicId);
		return params;
	}, [appointment, appointmentDate, timeRangeValid, doctorId, isMultiClinic, clinicId, startTime, endTime]);

	const checkKey = rawCheckParams ? JSON.stringify(rawCheckParams) : "";
	const debouncedCheckKey = useDebounce(checkKey, 350);
	const debouncedCheckParams = useMemo(
		() => (debouncedCheckKey ? JSON.parse(debouncedCheckKey) : null),
		[debouncedCheckKey],
	);
	const isWaitingForDebounce = Boolean(rawCheckParams) && checkKey !== debouncedCheckKey;

	const {
		data: conflictData,
		isFetching: isCheckingConflict,
		error: conflictCheckError,
	} = useQuery({
		queryKey: ["appointments", "check-conflict", "reschedule", debouncedCheckParams],
		queryFn: () => checkAppointmentConflict(debouncedCheckParams),
		enabled: isOpen && Boolean(debouncedCheckParams),
		staleTime: 0,
		retry: false,
	});

	const effectiveConflicts =
		serverConflicts ?? (conflictData?.has_conflict ? conflictData.conflicts : []);
	const effectiveHasConflict = effectiveConflicts.length > 0;
	const effectiveWarnings =
		serverWarnings ?? (conflictData?.has_schedule_warning ? conflictData.schedule_warnings : []);
	const effectiveHasWarning = !effectiveHasConflict && effectiveWarnings.length > 0;

	const rescheduleMutation = useMutation({
		mutationFn: (payload) => rescheduleAppointment(appointment.id, payload),
		onSuccess: async (result) => {
			toast.success("تم نقل الموعد وإعادة جدولته بنجاح");
			await invalidateSchedulingQueries(queryClient);
			await onSuccess?.(result);
			onClose?.();
		},
		onError: (err) => {
			if (err?.status === 409) {
				if (Array.isArray(err?.raw?.conflicts) && err.raw.conflicts.length > 0) {
					setServerConflicts(err.raw.conflicts);
				}
				if (err?.raw?.requires_override && Array.isArray(err?.raw?.schedule_warnings)) {
					setServerWarnings(err.raw.schedule_warnings);
					setFormError("يرجى تأكيد تجاوز جدول الدوام للمتابعة.");
					return;
				}
			}
			const msg = extractErrorMessage(err, "تعذر نقل الموعد");
			setFormError(msg);
			toast.error(msg);
		},
	});

	const handleSubmit = (event) => {
		event.preventDefault();
		setFormError("");
		if (!appointment?.id) return;
		if (!appointmentDate || !timeRangeValid) {
			setFormError("يرجى تحديد تاريخ ووقت صحيحين للموعد.");
			return;
		}
		if (!doctorId) {
			setFormError("يرجى اختيار الطبيب.");
			return;
		}
		if (isMultiClinic && !clinicId) {
			setFormError("يرجى اختيار العيادة.");
			return;
		}
		if (effectiveHasConflict) {
			setFormError("لا يمكن النقل لوجود تعارض صلب في الوقت.");
			return;
		}
		if (effectiveHasWarning && !allowOutsideSchedule) {
			setFormError("يرجى تفعيل خيار تجاوز جدول الدوام لإتمام النقل.");
			return;
		}

		const payload = {
			appointment_date: appointmentDate,
			start_time: startTime,
			end_time: endTime,
			allow_outside_schedule: allowOutsideSchedule,
		};
		if (doctorId) payload.doctor_id = Number(doctorId);
		if (isMultiClinic && clinicId) payload.clinic_id = Number(clinicId);

		rescheduleMutation.mutate(payload);
	};

	const isSaveDisabled =
		rescheduleMutation.isPending ||
		isWaitingForDebounce ||
		isCheckingConflict ||
		effectiveHasConflict ||
		(effectiveHasWarning && !allowOutsideSchedule);

	return (
		<Modal
			isOpen={isOpen && Boolean(appointment)}
			onClose={rescheduleMutation.isPending ? undefined : onClose}
			title="نقل / تأجيل الموعد"
			subtitle="اختر التاريخ والوقت الجديدين مع فحص التعارضات تلقائياً."
			size="md"
			zIndexClass={zIndexClass}
			footer={
				<>
					<button
						type="button"
						onClick={onClose}
						disabled={rescheduleMutation.isPending}
						className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
					>
						إلغاء
					</button>
					<button
						type="submit"
						form="reschedule-form"
						disabled={isSaveDisabled}
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-55"
					>
						{rescheduleMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
						<span>تأكيد النقل</span>
					</button>
				</>
			}
		>
			{appointment && (
				<form id="reschedule-form" onSubmit={handleSubmit} noValidate className="space-y-4">
					{/* ملخص الموعد الحالي */}
					<div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs text-slate-600">
						<div className="flex items-center gap-2 text-sm font-bold text-slate-900">
							<User className="h-4 w-4 text-teal-600" />
							<span>{appointment.patient?.full_name || "مريض"}</span>
						</div>
						<div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
							<span className="inline-flex items-center gap-1" dir="ltr">
								<CalendarDays className="h-3.5 w-3.5 text-slate-400" />
								{appointment.appointment_date}
							</span>
							<span className="inline-flex items-center gap-1" dir="ltr">
								<Clock className="h-3.5 w-3.5 text-slate-400" />
								{formatTimeHHMM(appointment.start_time)}–{formatTimeHHMM(appointment.end_time)}
							</span>
							{appointment.doctor?.full_name && <span>د. {appointment.doctor.full_name}</span>}
						</div>
					</div>

					{/* التاريخ والوقت */}
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<div className="sm:col-span-2">
							<label htmlFor="reschedule-date" className="mb-1.5 block text-sm font-medium text-slate-700">
								التاريخ الجديد <span className="text-rose-500">*</span>
							</label>
							<input
								id="reschedule-date"
								type="date"
								dir="ltr"
								value={appointmentDate}
								onChange={(e) => {
									setAppointmentDate(e.target.value);
									clearOverrideState();
								}}
								className={`${INPUT_CLASS} text-left`}
							/>
						</div>
						<div>
							<label htmlFor="reschedule-start" className="mb-1.5 block text-sm font-medium text-slate-700">
								من الساعة
							</label>
							<input
								id="reschedule-start"
								type="time"
								dir="ltr"
								value={startTime}
								onChange={(e) => {
									const nextStart = e.target.value;
									setStartTime(nextStart);
									if (nextStart) {
										const dur = selectedDuration || getAppointmentDurationMinutes(startTime, endTime) || 30;
										const nextEnd = addMinutesToTime(nextStart, dur);
										if (nextEnd && timeToMinutes(nextEnd) > timeToMinutes(nextStart)) {
											setEndTime(nextEnd);
										}
									}
									clearOverrideState();
								}}
								className={`${INPUT_CLASS} text-left`}
							/>
						</div>
						<div>
							<label htmlFor="reschedule-end" className="mb-1.5 block text-sm font-medium text-slate-700">
								إلى الساعة
							</label>
							<input
								id="reschedule-end"
								type="time"
								dir="ltr"
								value={endTime}
								onChange={(e) => {
									const nextEnd = e.target.value;
									setEndTime(nextEnd);
									const dur = getAppointmentDurationMinutes(startTime, nextEnd);
									setSelectedDuration(DURATION_OPTIONS.includes(dur) ? dur : null);
									clearOverrideState();
								}}
								className={`${INPUT_CLASS} text-left`}
							/>
						</div>
					</div>

					{/* أزرار المدة السريعة */}
					<div className="flex flex-wrap items-center gap-1.5">
						<span className="text-xs font-medium text-slate-500">مدة سريعة:</span>
						{DURATION_OPTIONS.map((minutes) => (
							<button
								key={minutes}
								type="button"
								onClick={() => {
									setSelectedDuration(minutes);
									const nextEnd = addMinutesToTime(startTime, minutes);
									if (nextEnd) setEndTime(nextEnd);
									clearOverrideState();
								}}
								className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
									selectedDuration === minutes
										? "border-teal-600 bg-teal-600 text-white"
										: "border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-300 hover:bg-teal-50"
								}`}
							>
								{minutes} د
							</button>
						))}
					</div>

					{/* الطبيب والعيادة */}
					<div className={`grid grid-cols-1 gap-3 ${isMultiClinic ? "sm:grid-cols-2" : ""}`}>
						<div>
							<label htmlFor="reschedule-doctor" className="mb-1.5 block text-sm font-medium text-slate-700">
								الطبيب
							</label>
							<select
								id="reschedule-doctor"
								value={doctorId}
								onChange={(e) => {
									setDoctorId(e.target.value);
									clearOverrideState();
								}}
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

						{isMultiClinic && (
							<div>
								<label htmlFor="reschedule-clinic" className="mb-1.5 block text-sm font-medium text-slate-700">
									العيادة
								</label>
								<select
									id="reschedule-clinic"
									value={clinicId}
									onChange={(e) => {
										setClinicId(e.target.value);
										clearOverrideState();
									}}
									className={INPUT_CLASS}
								>
									<option value="">اختر العيادة...</option>
									{activeClinics.map((clinic) => (
										<option key={clinic.id} value={clinic.id}>
											{clinic.name}
										</option>
									))}
								</select>
							</div>
						)}
					</div>

					{/* الفحص الحي */}
					<ConflictStatusBanner
						isChecking={isWaitingForDebounce || isCheckingConflict}
						canCheck={Boolean(rawCheckParams) && Boolean(conflictData)}
						hasHardConflict={effectiveHasConflict}
						conflicts={effectiveConflicts}
						hasScheduleWarning={effectiveHasWarning}
						scheduleWarnings={effectiveWarnings}
						scheduleNote={conflictData?.schedule_note}
						allowOutsideSchedule={allowOutsideSchedule}
						onToggleOverride={setAllowOutsideSchedule}
						errorMessage={
							conflictCheckError
								? extractErrorMessage(conflictCheckError, "تعذر التحقق من التعارضات حالياً")
								: null
						}
						idPrefix={`reschedule-${appointment.id}`}
					/>

					{formError && (
						<div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
							{formError}
						</div>
					)}
				</form>
			)}
		</Modal>
	);
}
