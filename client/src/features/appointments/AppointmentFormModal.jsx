import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	AlertTriangle,
	CalendarDays,
	Clock,
	Loader2,
	Search,
	User,
	UserPlus,
	X,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import {
	checkAppointmentConflict,
	createAppointment,
	updateAppointment,
} from "../../shared/api/appointmentsApi";
import { createPatient, getPatients } from "../../shared/api/patientsApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import useDebounce from "../../shared/hooks/useDebounce";
import ConflictStatusBanner from "./ConflictStatusBanner";
import {
	DURATION_OPTIONS,
	STATUS_SCHEDULED,
	STATUS_WAITING,
	addMinutesToTime,
	formatTimeHHMM,
	getAppointmentDurationMinutes,
	getTodayLocal,
	invalidateSchedulingQueries,
	timeToMinutes,
} from "./appointmentUtils";

const INPUT_CLASS =
	"w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-3 focus:ring-teal-100 disabled:bg-slate-50 disabled:text-slate-500";

export default function AppointmentFormModal({
	isOpen,
	onClose,
	appointment = null,
	initialSlot = null,
	lockedPatient = null,
	doctors = [],
	clinics = [],
	onSuccess,
	zIndexClass = "z-50",
}) {
	const isEdit = Boolean(appointment);
	const { system, canApi } = useAuth();
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const canCreatePatient = canApi("api/patients", "post");
	const queryClient = useQueryClient();
	const toast = useToast();

	const activeClinics = useMemo(
		() => clinics.filter((c) => c?.is_active !== false),
		[clinics],
	);

	// Form state
	const [selectedPatient, setSelectedPatient] = useState(null);
	const [patientSearch, setPatientSearch] = useState("");
	const [isDropdownOpen, setIsDropdownOpen] = useState(false);
	const [showQuickCreate, setShowQuickCreate] = useState(false);
	const [quickName, setQuickName] = useState("");
	const [quickPhone, setQuickPhone] = useState("");
	const [quickGender, setQuickGender] = useState("");
	const [quickError, setQuickError] = useState("");

	const [doctorId, setDoctorId] = useState("");
	const [clinicId, setClinicId] = useState("");
	const [clinicTouched, setClinicTouched] = useState(false);
	const [appointmentDate, setAppointmentDate] = useState(getTodayLocal());
	const [startTime, setStartTime] = useState("09:00");
	const [endTime, setEndTime] = useState("09:30");
	const [selectedDuration, setSelectedDuration] = useState(30);
	const [initialStatus, setInitialStatus] = useState(STATUS_SCHEDULED);
	const [reason, setReason] = useState("");
	const [notes, setNotes] = useState("");
	const [allowOutsideSchedule, setAllowOutsideSchedule] = useState(false);
	const [formError, setFormError] = useState("");

	// Fallback 409 state (double safety net)
	const [serverConflicts, setServerConflicts] = useState(null);
	const [serverWarnings, setServerWarnings] = useState(null);

	const dropdownRef = useRef(null);

	// Initialize modal fields when opened
	useEffect(() => {
		if (!isOpen) return;

		setFormError("");
		setServerConflicts(null);
		setServerWarnings(null);
		setAllowOutsideSchedule(false);
		setShowQuickCreate(false);
		setQuickName("");
		setQuickPhone("");
		setQuickGender("");
		setQuickError("");
		setPatientSearch("");
		setIsDropdownOpen(false);

		if (appointment) {
			const sTime = formatTimeHHMM(appointment.start_time) || "09:00";
			const eTime = formatTimeHHMM(appointment.end_time) || "09:30";
			const dur = getAppointmentDurationMinutes(sTime, eTime);
			setSelectedPatient(
				appointment.patient
					? { ...appointment.patient, id: appointment.patient.id || appointment.patient_id }
					: null,
			);
			setDoctorId(appointment.doctor_id ? String(appointment.doctor_id) : "");
			setClinicId(appointment.clinic_id ? String(appointment.clinic_id) : "");
			setClinicTouched(true);
			setAppointmentDate(appointment.appointment_date || getTodayLocal());
			setStartTime(sTime);
			setEndTime(eTime);
			setSelectedDuration(DURATION_OPTIONS.includes(dur) ? dur : null);
			setInitialStatus(appointment.status || STATUS_SCHEDULED);
			setReason(appointment.reason || "");
			setNotes(appointment.notes || "");
		} else {
			const defaultDocId = initialSlot?.doctor_id
				? String(initialSlot.doctor_id)
				: doctors[0]?.id
					? String(doctors[0].id)
					: "";
			const defaultDocObj = doctors.find((d) => String(d.id) === defaultDocId);
			let defaultClinicId = "";
			if (initialSlot?.clinic_id) {
				defaultClinicId = String(initialSlot.clinic_id);
			} else if (
				defaultDocObj?.default_clinic_id &&
				activeClinics.some((c) => Number(c.id) === Number(defaultDocObj.default_clinic_id))
			) {
				defaultClinicId = String(defaultDocObj.default_clinic_id);
			} else if (activeClinics[0]?.id) {
				defaultClinicId = String(activeClinics[0].id);
			}

			const sTime = initialSlot?.start_time ? formatTimeHHMM(initialSlot.start_time) : "09:00";
			const eTime = initialSlot?.end_time
				? formatTimeHHMM(initialSlot.end_time)
				: addMinutesToTime(sTime, 30);
			const dur = getAppointmentDurationMinutes(sTime, eTime);

			setSelectedPatient(lockedPatient || null);
			setDoctorId(defaultDocId);
			setClinicId(defaultClinicId);
			setClinicTouched(Boolean(initialSlot?.clinic_id));
			setAppointmentDate(initialSlot?.date || getTodayLocal());
			setStartTime(sTime);
			setEndTime(eTime);
			setSelectedDuration(DURATION_OPTIONS.includes(dur) ? dur : 30);
			setInitialStatus(STATUS_SCHEDULED);
			setReason("");
			setNotes("");
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isOpen, appointment, initialSlot, lockedPatient]);

	// Close patient search dropdown on outside click
	useEffect(() => {
		if (!isDropdownOpen) return undefined;
		const handleClickOutside = (event) => {
			if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
				setIsDropdownOpen(false);
			}
		};
		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, [isDropdownOpen]);

	const debouncedPatientSearch = useDebounce(patientSearch, 300);

	const { data: patientSearchResult, isFetching: isSearchingPatients } = useQuery({
		queryKey: ["patients", "picker", debouncedPatientSearch],
		queryFn: () => {
			const params = { is_active: "true", limit: 15 };
			if (debouncedPatientSearch.trim()) params.search = debouncedPatientSearch.trim();
			return getPatients(params);
		},
		enabled: isOpen && !lockedPatient && !selectedPatient && !showQuickCreate,
	});

	const searchPatients = Array.isArray(patientSearchResult?.items)
		? patientSearchResult.items
		: [];

	// Reset override & server 409 state whenever scheduling key fields change
	const clearOverrideState = () => {
		setAllowOutsideSchedule(false);
		setServerConflicts(null);
		setServerWarnings(null);
	};

	const handleDoctorChange = (nextDocId) => {
		setDoctorId(nextDocId);
		clearOverrideState();

		if (isMultiClinic && !clinicTouched && nextDocId) {
			const docObj = doctors.find((d) => String(d.id) === String(nextDocId));
			if (
				docObj?.default_clinic_id &&
				activeClinics.some((c) => Number(c.id) === Number(docObj.default_clinic_id))
			) {
				setClinicId(String(docObj.default_clinic_id));
			}
		}
	};

	const handleClinicChange = (nextClinicId) => {
		setClinicId(nextClinicId);
		setClinicTouched(true);
		clearOverrideState();
	};

	const handleDateChange = (nextDate) => {
		setAppointmentDate(nextDate);
		clearOverrideState();
	};

	const handleStartTimeChange = (nextStart) => {
		setStartTime(nextStart);
		if (nextStart) {
			const dur = selectedDuration || getAppointmentDurationMinutes(startTime, endTime) || 30;
			const nextEnd = addMinutesToTime(nextStart, dur);
			if (nextEnd && timeToMinutes(nextEnd) > timeToMinutes(nextStart)) {
				setEndTime(nextEnd);
			}
		}
		clearOverrideState();
	};

	const handleEndTimeChange = (nextEnd) => {
		setEndTime(nextEnd);
		const dur = getAppointmentDurationMinutes(startTime, nextEnd);
		setSelectedDuration(DURATION_OPTIONS.includes(dur) ? dur : null);
		clearOverrideState();
	};

	const handleDurationChip = (minutes) => {
		setSelectedDuration(minutes);
		if (startTime) {
			const nextEnd = addMinutesToTime(startTime, minutes);
			if (nextEnd) {
				setEndTime(nextEnd);
			}
		}
		clearOverrideState();
	};

	// Live conflict & schedule check
	const timeRangeValid = useMemo(() => {
		const s = timeToMinutes(startTime);
		const e = timeToMinutes(endTime);
		return !Number.isNaN(s) && !Number.isNaN(e) && s < e;
	}, [startTime, endTime]);

	const rawCheckParams = useMemo(() => {
		if (!appointmentDate || !timeRangeValid || !doctorId) return null;
		if (isMultiClinic && !clinicId) return null;

		const params = {
			appointment_date: appointmentDate,
			start_time: startTime,
			end_time: endTime,
			doctor_id: Number(doctorId),
		};
		if (isMultiClinic && clinicId) params.clinic_id = Number(clinicId);
		if (selectedPatient?.id) params.patient_id = Number(selectedPatient.id);
		if (isEdit && appointment?.id) params.exclude_id = Number(appointment.id);
		return params;
	}, [
		appointmentDate,
		timeRangeValid,
		doctorId,
		isMultiClinic,
		clinicId,
		startTime,
		endTime,
		selectedPatient?.id,
		isEdit,
		appointment?.id,
	]);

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
		queryKey: ["appointments", "check-conflict", debouncedCheckParams],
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

	// Quick inline patient creation
	const quickCreatePatientMutation = useMutation({
		mutationFn: (payload) => createPatient(payload),
		onSuccess: async (created) => {
			toast.success("تم إنشاء ملف المريض واختياره للموعد");
			await queryClient.invalidateQueries({ queryKey: ["patients"] });
			setSelectedPatient(created);
			setShowQuickCreate(false);
			setQuickName("");
			setQuickPhone("");
			setQuickGender("");
			setQuickError("");
			setPatientSearch("");
			setIsDropdownOpen(false);
		},
		onError: (err) => {
			setQuickError(extractErrorMessage(err, "تعذر إنشاء ملف المريض"));
		},
	});

	const handleQuickCreatePatient = () => {
		const trimmedName = quickName.trim();
		const trimmedPhone = quickPhone.trim();
		if (trimmedName.length < 2) {
			setQuickError("يرجى إدخال اسم المريض الكامل (حرفان على الأقل)");
			return;
		}
		if (trimmedPhone.length < 5) {
			setQuickError("يرجى إدخال رقم هاتف صحيح (5 محارف على الأقل)");
			return;
		}
		setQuickError("");
		quickCreatePatientMutation.mutate({
			full_name: trimmedName,
			phone: trimmedPhone,
			gender: quickGender || null,
		});
	};

	// Main save appointment mutation
	const saveMutation = useMutation({
		mutationFn: (payload) =>
			isEdit ? updateAppointment(appointment.id, payload) : createAppointment(payload),
		onSuccess: async (result) => {
			toast.success(isEdit ? "تم تحديث الموعد بنجاح" : "تم حجز الموعد بنجاح");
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
			const msg = extractErrorMessage(
				err,
				isEdit ? "تعذر تعديل الموعد" : "تعذر حجز الموعد",
			);
			setFormError(msg);
			toast.error(msg);
		},
	});

	const handleSubmit = (event) => {
		event.preventDefault();
		setFormError("");

		if (!selectedPatient?.id) {
			setFormError("يرجى اختيار المريض أو إنشاء ملف مريض جديد.");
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
		if (!appointmentDate) {
			setFormError("يرجى تحديد تاريخ الموعد.");
			return;
		}
		if (!timeRangeValid) {
			setFormError("وقت النهاية يجب أن يكون بعد وقت البداية.");
			return;
		}
		if (effectiveHasConflict) {
			setFormError("لا يمكن الحفظ لوجود تعارض صلب في الوقت.");
			return;
		}
		if (effectiveHasWarning && !allowOutsideSchedule) {
			setFormError("يرجى تفعيل خيار تجاوز جدول الدوام لحفظ الموعد كحالة استثنائية.");
			return;
		}

		const payload = {
			patient_id: Number(selectedPatient.id),
			doctor_id: Number(doctorId),
			appointment_date: appointmentDate,
			start_time: startTime,
			end_time: endTime,
			reason: reason.trim() || null,
			notes: notes.trim() || null,
			allow_outside_schedule: allowOutsideSchedule,
		};

		if (isMultiClinic && clinicId) {
			payload.clinic_id = Number(clinicId);
		}
		if (!isEdit) {
			payload.status = initialStatus;
		}

		saveMutation.mutate(payload);
	};

	const isSaveDisabled =
		saveMutation.isPending ||
		quickCreatePatientMutation.isPending ||
		isWaitingForDebounce ||
		isCheckingConflict ||
		effectiveHasConflict ||
		(effectiveHasWarning && !allowOutsideSchedule);

	const hasSelectedMedicalNotes = Boolean(selectedPatient?.medical_notes?.trim());

	return (
		<Modal
			isOpen={isOpen}
			onClose={saveMutation.isPending ? undefined : onClose}
			title={isEdit ? "تعديل بيانات الموعد" : "حجز موعد جديد"}
			subtitle={
				isEdit
					? `موعد #${appointment?.id} — سيتم التحقق تلقائياً من التعارضات وجدول الدوام.`
					: "اختر المريض والوقت والطبيب — يمكنك إضافة مريض جديد دون مغادرة النافذة."
			}
			size="lg"
			zIndexClass={zIndexClass}
			footer={
				<>
					<button
						type="button"
						onClick={onClose}
						disabled={saveMutation.isPending}
						className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
					>
						إلغاء
					</button>
					<button
						type="submit"
						form="appointment-form"
						disabled={isSaveDisabled}
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-55"
					>
						{saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
						<span>{isEdit ? "حفظ التعديلات" : "تأكيد الحجز"}</span>
					</button>
				</>
			}
		>
			<form id="appointment-form" onSubmit={handleSubmit} noValidate className="space-y-4">
				{/* اختيار المريض + إضافة مريض فورية */}
				<div className="space-y-2">
					<div className="flex items-center justify-between gap-2">
						<label className="text-sm font-semibold text-slate-800">
							المريض <span className="text-rose-500">*</span>
						</label>
						{!lockedPatient && !selectedPatient && canCreatePatient && (
							<button
								type="button"
								onClick={() => {
									setShowQuickCreate((prev) => !prev);
									setQuickError("");
									setIsDropdownOpen(false);
								}}
								className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 transition hover:bg-teal-100"
							>
								{showQuickCreate ? (
									<>
										<Search className="h-3.5 w-3.5" />
										<span>العودة للبحث</span>
									</>
								) : (
									<>
										<UserPlus className="h-3.5 w-3.5" />
										<span>+ مريض جديد سريع</span>
									</>
								)}
							</button>
						)}
					</div>

					{selectedPatient ? (
						<div className="space-y-2">
							<div className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2.5">
								<div className="flex min-w-0 items-center gap-2.5">
									<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600/15 text-teal-800">
										<User className="h-4.5 w-4.5" />
									</div>
									<div className="min-w-0">
										<p className="truncate text-sm font-bold text-slate-900">
											{selectedPatient.full_name}
										</p>
										<p className="text-xs text-slate-600" dir="ltr">
											{selectedPatient.phone}
											{selectedPatient.id ? ` • #${selectedPatient.id}` : ""}
										</p>
									</div>
								</div>
								{!lockedPatient && (
									<button
										type="button"
										onClick={() => {
											setSelectedPatient(null);
											setPatientSearch("");
											setIsDropdownOpen(true);
											clearOverrideState();
										}}
										className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
									>
										تغيير
									</button>
								)}
							</div>

							{hasSelectedMedicalNotes && (
								<div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
									<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
									<p className="leading-relaxed">
										<strong className="font-bold">تنبيه طبي:</strong>{" "}
										{selectedPatient.medical_notes}
									</p>
								</div>
							)}
						</div>
					) : showQuickCreate ? (
						<div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/40 p-3.5">
							<div className="flex items-center justify-between">
								<p className="text-xs font-bold text-teal-900">
									إضافة مريض جديد سريع (سيتم اختياره تلقائياً)
								</p>
								<button
									type="button"
									onClick={() => setShowQuickCreate(false)}
									className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-slate-700"
									aria-label="إغلاق نموذج المريض السريع"
								>
									<X className="h-4 w-4" />
								</button>
							</div>
							<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
								<input
									type="text"
									value={quickName}
									onChange={(e) => setQuickName(e.target.value)}
									placeholder="الاسم الكامل *"
									className={INPUT_CLASS}
								/>
								<input
									type="text"
									dir="ltr"
									value={quickPhone}
									onChange={(e) => setQuickPhone(e.target.value)}
									placeholder="رقم الهاتف *"
									className={`${INPUT_CLASS} text-left`}
								/>
								<select
									value={quickGender}
									onChange={(e) => setQuickGender(e.target.value)}
									className={INPUT_CLASS}
								>
									<option value="">الجنس (اختياري)</option>
									<option value="MALE">ذكر</option>
									<option value="FEMALE">أنثى</option>
								</select>
							</div>
							{quickError && (
								<p className="text-xs font-medium text-rose-600">{quickError}</p>
							)}
							<div className="flex justify-end gap-2">
								<button
									type="button"
									onClick={() => setShowQuickCreate(false)}
									className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
								>
									إلغاء
								</button>
								<button
									type="button"
									disabled={quickCreatePatientMutation.isPending}
									onClick={handleQuickCreatePatient}
									className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
								>
									{quickCreatePatientMutation.isPending && (
										<Loader2 className="h-3.5 w-3.5 animate-spin" />
									)}
									<span>حفظ واختيار المريض</span>
								</button>
							</div>
						</div>
					) : (
						<div ref={dropdownRef} className="relative">
							<Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
							<input
								type="text"
								value={patientSearch}
								onFocus={() => setIsDropdownOpen(true)}
								onChange={(e) => {
									setPatientSearch(e.target.value);
									setIsDropdownOpen(true);
								}}
								placeholder="ابحث باسم المريض أو رقم الهاتف..."
								className={`${INPUT_CLASS} pr-10`}
							/>
							{isDropdownOpen && (
								<div className="absolute z-20 mt-1.5 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
									{isSearchingPatients ? (
										<div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
											<Loader2 className="h-4 w-4 animate-spin text-teal-600" />
											<span>جاري البحث...</span>
										</div>
									) : searchPatients.length === 0 ? (
										<div className="space-y-2 p-4 text-center text-xs text-slate-500">
											<p>لا يوجد مريض مطابق للبحث.</p>
											{canCreatePatient && (
												<button
													type="button"
													onClick={() => {
														const q = patientSearch.trim();
														if (/^\+?\d/.test(q)) setQuickPhone(q);
														else setQuickName(q);
														setShowQuickCreate(true);
														setIsDropdownOpen(false);
													}}
													className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-700"
												>
													<UserPlus className="h-3.5 w-3.5" />
													<span>إضافة «{patientSearch.trim() || "مريض جديد"}»</span>
												</button>
											)}
										</div>
									) : (
										<ul className="divide-y divide-slate-100">
											{searchPatients.map((p) => (
												<li key={p.id}>
													<button
														type="button"
														onClick={() => {
															setSelectedPatient(p);
															setIsDropdownOpen(false);
															clearOverrideState();
														}}
														className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-right transition hover:bg-teal-50/70"
													>
														<div className="min-w-0">
															<p className="flex items-center gap-1.5 truncate text-sm font-semibold text-slate-900">
																<span>{p.full_name}</span>
																{p.medical_notes?.trim() && (
																	<AlertTriangle
																		className="h-3.5 w-3.5 shrink-0 text-amber-500"
																		title="يوجد تنبيه طبي"
																	/>
																)}
															</p>
															<p className="text-xs text-slate-500" dir="ltr">
																{p.phone}
															</p>
														</div>
														<span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-500">
															#{p.id}
														</span>
													</button>
												</li>
											))}
										</ul>
									)}
								</div>
							)}
						</div>
					)}
				</div>

				{/* الطبيب والعيادة (التكيف التلقائي مع العيادة الواحدة) */}
				<div className={`grid grid-cols-1 gap-3.5 ${isMultiClinic ? "sm:grid-cols-2" : ""}`}>
					<div>
						<label htmlFor="appt-doctor" className="mb-1.5 block text-sm font-medium text-slate-700">
							الطبيب <span className="text-rose-500">*</span>
						</label>
						<select
							id="appt-doctor"
							value={doctorId}
							onChange={(e) => handleDoctorChange(e.target.value)}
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
							<label htmlFor="appt-clinic" className="mb-1.5 block text-sm font-medium text-slate-700">
								العيادة <span className="text-rose-500">*</span>
							</label>
							<select
								id="appt-clinic"
								value={clinicId}
								onChange={(e) => handleClinicChange(e.target.value)}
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

				{/* التاريخ والأوقات */}
				<div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
					<div>
						<label htmlFor="appt-date" className="mb-1.5 block text-sm font-medium text-slate-700">
							<span className="inline-flex items-center gap-1">
								<CalendarDays className="h-3.5 w-3.5 text-slate-400" />
								<span>التاريخ</span>
								<span className="text-rose-500">*</span>
							</span>
						</label>
						<input
							id="appt-date"
							type="date"
							dir="ltr"
							value={appointmentDate}
							onChange={(e) => handleDateChange(e.target.value)}
							className={`${INPUT_CLASS} text-left`}
						/>
					</div>

					<div>
						<label htmlFor="appt-start" className="mb-1.5 block text-sm font-medium text-slate-700">
							<span className="inline-flex items-center gap-1">
								<Clock className="h-3.5 w-3.5 text-slate-400" />
								<span>من الساعة</span>
								<span className="text-rose-500">*</span>
							</span>
						</label>
						<input
							id="appt-start"
							type="time"
							dir="ltr"
							value={startTime}
							onChange={(e) => handleStartTimeChange(e.target.value)}
							className={`${INPUT_CLASS} text-left`}
						/>
					</div>

					<div>
						<label htmlFor="appt-end" className="mb-1.5 block text-sm font-medium text-slate-700">
							<span className="inline-flex items-center gap-1">
								<Clock className="h-3.5 w-3.5 text-slate-400" />
								<span>إلى الساعة</span>
								<span className="text-rose-500">*</span>
							</span>
						</label>
						<input
							id="appt-end"
							type="time"
							dir="ltr"
							value={endTime}
							onChange={(e) => handleEndTimeChange(e.target.value)}
							className={`${INPUT_CLASS} text-left`}
						/>
					</div>
				</div>

				{/* أزرار المدة السريعة */}
				<div className="flex flex-wrap items-center gap-2">
					<span className="text-xs font-medium text-slate-500">مدة سريعة:</span>
					{DURATION_OPTIONS.map((minutes) => {
						const active = selectedDuration === minutes;
						return (
							<button
								key={minutes}
								type="button"
								onClick={() => handleDurationChip(minutes)}
								className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
									active
										? "border-teal-600 bg-teal-600 text-white shadow-xs"
										: "border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
								}`}
							>
								{minutes} د
							</button>
						);
					})}
					{!timeRangeValid && startTime && endTime && (
						<span className="text-xs font-medium text-rose-600">
							وقت النهاية يجب أن يكون بعد وقت البداية
						</span>
					)}
				</div>

				{/* محرك الفحص الحي للتعارض والدوام */}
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
					idPrefix={isEdit ? `edit-appt-${appointment?.id}` : "create-appt"}
				/>

				{/* دعم Walk-in عند إنشاء موعد جديد */}
				{!isEdit && (
					<div className="space-y-1.5">
						<span className="block text-sm font-medium text-slate-700">الحالة الابتدائية</span>
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
							<button
								type="button"
								onClick={() => setInitialStatus(STATUS_SCHEDULED)}
								className={`rounded-xl border px-3.5 py-2.5 text-right text-xs font-semibold transition ${
									initialStatus === STATUS_SCHEDULED
										? "border-sky-500 bg-sky-50 text-sky-900 ring-2 ring-sky-200/70"
										: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
								}`}
							>
								<p className="text-sm font-bold">محجوز مسبقاً</p>
								<p className="mt-0.5 text-[11px] font-normal opacity-80">
									حجز موعد قادم (SCHEDULED)
								</p>
							</button>
							<button
								type="button"
								onClick={() => setInitialStatus(STATUS_WAITING)}
								className={`rounded-xl border px-3.5 py-2.5 text-right text-xs font-semibold transition ${
									initialStatus === STATUS_WAITING
										? "border-amber-500 bg-amber-50 text-amber-900 ring-2 ring-amber-200/70"
										: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
								}`}
							>
								<p className="text-sm font-bold">في الانتظار الآن (Walk-in)</p>
								<p className="mt-0.5 text-[11px] font-normal opacity-80">
									المريض حاضر بالعيادة الآن (WAITING)
								</p>
							</button>
						</div>
					</div>
				)}

				{/* السبب والملاحظات */}
				<div className="grid grid-cols-1 gap-3.5">
					<div>
						<label htmlFor="appt-reason" className="mb-1.5 block text-sm font-medium text-slate-700">
							سبب الزيارة
						</label>
						<input
							id="appt-reason"
							type="text"
							maxLength={120}
							value={reason}
							onChange={(e) => setReason(e.target.value)}
							placeholder="مثال: فحص أولي، سحب عصب، تنظيف لثة، متابعة تقويم..."
							className={INPUT_CLASS}
						/>
					</div>

					<div>
						<label htmlFor="appt-notes" className="mb-1.5 block text-sm font-medium text-slate-700">
							ملاحظات إضافية
						</label>
						<textarea
							id="appt-notes"
							rows={2}
							value={notes}
							onChange={(e) => setNotes(e.target.value)}
							placeholder="أي ملاحظات خاصة للاستقبال أو الطبيب..."
							className={INPUT_CLASS}
						/>
					</div>
				</div>

				{formError && (
					<div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
						{formError}
					</div>
				)}
			</form>
		</Modal>
	);
}
