import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	Building2,
	CalendarClock,
	CalendarDays,
	CalendarRange,
	ChevronLeft,
	ChevronRight,
	Eye,
	EyeOff,
	LayoutGrid,
	List,
	Loader2,
	Plus,
	RefreshCw,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import {
	getAppointmentById,
	getAppointments,
	getAppointmentsSummary,
	updateAppointmentStatus,
} from "../../shared/api/appointmentsApi";
import { getClinics } from "../../shared/api/clinicsApi";
import { getDoctorsAvailability } from "../../shared/api/doctorSchedulesApi";
import { getActiveDoctors } from "../../shared/api/usersApi";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { Role_DOCTOR } from "../../shared/constants/roles";
import AppointmentDetailsDrawer from "./AppointmentDetailsDrawer";
import AppointmentFormModal from "./AppointmentFormModal";
import AppointmentsListView from "./AppointmentsListView";
import DailyTimeGrid from "./DailyTimeGrid";
import DoctorSchedulesModal from "./DoctorSchedulesModal";
import RescheduleModal from "./RescheduleModal";
import WeeklyAppointmentsView from "./WeeklyAppointmentsView";
import {
	STATUS_CANCELLED,
	STATUS_COMPLETED,
	STATUS_IN_PROGRESS,
	STATUS_SCHEDULED,
	STATUS_WAITING,
	addDays,
	formatArabicDateFull,
	formatArabicDateShort,
	getStatusMeta,
	getTodayLocal,
	getWeekBounds,
	invalidateSchedulingQueries,
	isValidDateString,
} from "./appointmentUtils";

const SUMMARY_FILTERS = [
	{ key: "", label: "الكل", summaryKey: "total", activeClass: "border-teal-500 bg-teal-50 text-teal-900 ring-2 ring-teal-200/70", countClass: "text-slate-900" },
	{ key: STATUS_SCHEDULED, label: "محجوز", summaryKey: "scheduled" },
	{ key: STATUS_WAITING, label: "في الانتظار", summaryKey: "waiting" },
	{ key: STATUS_IN_PROGRESS, label: "قيد المعالجة", summaryKey: "in_progress" },
	{ key: STATUS_COMPLETED, label: "مكتمل", summaryKey: "completed" },
	{ key: STATUS_CANCELLED, label: "ملغى", summaryKey: "cancelled" },
];

export default function AppointmentsPage() {
	const { user, system, canApi } = useAuth();
	const isDoctor = user?.role === Role_DOCTOR;
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const canBook = canApi("api/appointments", "post");
	const canUpdateStatus = canApi("api/appointments", "updateStatus");
	const canReschedule = canApi("api/appointments", "reschedule");

	const queryClient = useQueryClient();
	const toast = useToast();
	const [searchParams, setSearchParams] = useSearchParams();

	const initialUrlDate = searchParams.get("date");
	const initialAppointmentId = searchParams.get("appointmentId");

	const [selectedDate, setSelectedDate] = useState(() =>
		isValidDateString(initialUrlDate) ? initialUrlDate : getTodayLocal(),
	);
	const [viewMode, setViewMode] = useState("day_doctors"); // "day_doctors" | "day_clinics" | "week" | "list"
	const [doctorFilter, setDoctorFilter] = useState("");
	const [clinicFilter, setClinicFilter] = useState("");
	const [statusFilter, setStatusFilter] = useState("");
	const [showCancelled, setShowCancelled] = useState(false);

	// Modals & drawer state
	const [selectedAppointmentId, setSelectedAppointmentId] = useState(null);
	const [deepLinkedAppointment, setDeepLinkedAppointment] = useState(null);
	const [isFormOpen, setIsFormOpen] = useState(false);
	const [editingAppointment, setEditingAppointment] = useState(null);
	const [initialSlot, setInitialSlot] = useState(null);
	const [reschedulingAppointment, setReschedulingAppointment] = useState(null);
	const [isSchedulesOpen, setIsSchedulesOpen] = useState(false);
	const [busyAppointmentId, setBusyAppointmentId] = useState(null);

	// Guard against day_clinics view when system switches to single-clinic
	useEffect(() => {
		if (!isMultiClinic && viewMode === "day_clinics") {
			setViewMode("day_doctors");
		}
		if (!isMultiClinic && clinicFilter) {
			setClinicFilter("");
		}
	}, [isMultiClinic, viewMode, clinicFilter]);

	// Keep date synced if user navigates here with ?date=...
	useEffect(() => {
		if (isValidDateString(initialUrlDate) && initialUrlDate !== selectedDate) {
			setSelectedDate(initialUrlDate);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [initialUrlDate]);

	// Open drawer if deep-linked via ?appointmentId=...
	useEffect(() => {
		if (!initialAppointmentId) return;
		const numId = Number(initialAppointmentId);
		if (!Number.isInteger(numId) || numId <= 0) return;

		setSelectedAppointmentId(numId);
		getAppointmentById(numId)
			.then((appt) => {
				if (appt) {
					setDeepLinkedAppointment(appt);
					if (isValidDateString(appt.appointment_date)) {
						setSelectedDate(appt.appointment_date);
					}
				}
			})
			.catch(() => {
				// Ignore if inaccessible or missing
			})
			.finally(() => {
				const next = new URLSearchParams(searchParams);
				next.delete("appointmentId");
				setSearchParams(next, { replace: true });
			});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [initialAppointmentId]);

	// Fetch active doctors (allowed for ADMIN, RECEPTIONIST, and DOCTOR)
	const { data: doctorsData = [] } = useQuery({
		queryKey: ["users", "active-doctors"],
		queryFn: getActiveDoctors,
		staleTime: 60_000,
	});

	const doctors = useMemo(() => {
		if (Array.isArray(doctorsData)) return doctorsData;
		return [];
	}, [doctorsData]);

	const visibleDoctors = useMemo(() => {
		if (isDoctor) {
			const selfDoc = doctors.find((d) => Number(d.id) === Number(user?.id));
			if (selfDoc) return [selfDoc];
			return user ? [{ id: user.id, full_name: user.full_name, default_clinic_id: user.default_clinic_id }] : [];
		}
		if (doctorFilter) {
			return doctors.filter((d) => Number(d.id) === Number(doctorFilter));
		}
		return doctors;
	}, [isDoctor, doctors, user, doctorFilter]);

	// Fetch active clinics (used when multi-clinic is enabled)
	const { data: clinicsData } = useQuery({
		queryKey: ["clinics", "active"],
		queryFn: () => getClinics({ is_active: "true" }),
		staleTime: 60_000,
	});

	const activeClinics = useMemo(() => {
		const list = Array.isArray(clinicsData?.items) ? clinicsData.items : [];
		return list.filter((c) => c?.is_active !== false);
	}, [clinicsData]);

	const clinicsById = useMemo(() => {
		const map = new Map();
		for (const c of activeClinics) {
			map.set(Number(c.id), c);
		}
		return map;
	}, [activeClinics]);

	const visibleClinics = useMemo(() => {
		if (clinicFilter) {
			return activeClinics.filter((c) => Number(c.id) === Number(clinicFilter));
		}
		return activeClinics;
	}, [activeClinics, clinicFilter]);

	const weekBounds = useMemo(() => getWeekBounds(selectedDate), [selectedDate]);

	// Appointments query params
	const appointmentQueryParams = useMemo(() => {
		const params = {};
		if (viewMode === "week") {
			params.date_from = weekBounds.start;
			params.date_to = weekBounds.end;
		} else {
			params.date = selectedDate;
		}
		if (!isDoctor && doctorFilter) params.doctor_id = doctorFilter;
		if (isMultiClinic && clinicFilter) params.clinic_id = clinicFilter;
		return params;
	}, [viewMode, weekBounds, selectedDate, isDoctor, doctorFilter, isMultiClinic, clinicFilter]);

	const {
		data: appointmentsResponse,
		isLoading: isAppointmentsLoading,
		isError: isAppointmentsError,
		error: appointmentsError,
		isFetching: isAppointmentsFetching,
		refetch: refetchAppointments,
	} = useQuery({
		queryKey: ["appointments", appointmentQueryParams],
		queryFn: () => getAppointments(appointmentQueryParams),
	});

	const allAppointments = useMemo(() => {
		return Array.isArray(appointmentsResponse?.items) ? appointmentsResponse.items : [];
	}, [appointmentsResponse]);

	// Filter displayed appointments locally by status & cancelled toggle (so switching summary chips is instant!)
	const displayedAppointments = useMemo(() => {
		return allAppointments.filter((appt) => {
			if (statusFilter) {
				return appt.status === statusFilter;
			}
			if (!showCancelled && appt.status === STATUS_CANCELLED) {
				return false;
			}
			return true;
		});
	}, [allAppointments, statusFilter, showCancelled]);

	// Summary stats query (for selectedDate)
	const summaryParams = useMemo(() => {
		const p = { date: selectedDate };
		if (!isDoctor && doctorFilter) p.doctor_id = doctorFilter;
		if (isMultiClinic && clinicFilter) p.clinic_id = clinicFilter;
		return p;
	}, [selectedDate, isDoctor, doctorFilter, isMultiClinic, clinicFilter]);

	const { data: summaryData } = useQuery({
		queryKey: ["appointments-summary", summaryParams],
		queryFn: () => getAppointmentsSummary(summaryParams),
	});

	// Availability query for visual shading on Daily Grid
	const availabilityParams = useMemo(() => {
		const p = { date: selectedDate };
		if (!isDoctor && doctorFilter) p.doctor_id = doctorFilter;
		return p;
	}, [selectedDate, isDoctor, doctorFilter]);

	const { data: availabilityData } = useQuery({
		queryKey: ["doctor-availability", availabilityParams],
		queryFn: () => getDoctorsAvailability(availabilityParams),
		enabled: viewMode === "day_doctors" || viewMode === "day_clinics",
	});

	const availabilityByDoctorId = useMemo(() => {
		const map = new Map();
		const list = Array.isArray(availabilityData?.doctors) ? availabilityData.doctors : [];
		for (const entry of list) {
			const docId = Number(entry?.doctor?.id);
			const day = entry?.days?.find((d) => d.date === selectedDate) || entry?.days?.[0];
			if (docId && day) {
				map.set(docId, day);
			}
		}
		return map;
	}, [availabilityData, selectedDate]);

	// Keep drawer appointment synced with latest server data
	const selectedAppointment = useMemo(() => {
		if (!selectedAppointmentId) return null;
		const found = allAppointments.find((a) => Number(a.id) === Number(selectedAppointmentId));
		if (found) return found;
		if (deepLinkedAppointment && Number(deepLinkedAppointment.id) === Number(selectedAppointmentId)) {
			return deepLinkedAppointment;
		}
		return null;
	}, [selectedAppointmentId, allAppointments, deepLinkedAppointment]);

	// Status change mutation (1-Click Flow)
	const statusMutation = useMutation({
		mutationFn: ({ id, status }) => updateAppointmentStatus(id, status),
		onMutate: ({ id }) => setBusyAppointmentId(id),
		onSuccess: async (res, variables) => {
			const label = getStatusMeta(variables.status).label;
			toast.success(`تم تحديث حالة الموعد إلى «${label}»`);
			if (res?.appointment && Number(deepLinkedAppointment?.id) === Number(variables.id)) {
				setDeepLinkedAppointment(res.appointment);
			}
			await invalidateSchedulingQueries(queryClient);
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تحديث حالة الموعد"));
		},
		onSettled: () => setBusyAppointmentId(null),
	});

	const handleStepDate = (direction) => {
		const step = viewMode === "week" ? 7 : 1;
		setSelectedDate((prev) => addDays(prev, direction * step));
	};

	const handleSummaryFilterClick = (key) => {
		setStatusFilter((prev) => {
			const next = prev === key ? "" : key;
			if (next === STATUS_CANCELLED) {
				setShowCancelled(true);
			}
			return next;
		});
	};

	const handleSlotClick = (slot) => {
		setEditingAppointment(null);
		setInitialSlot(slot);
		setIsFormOpen(true);
	};

	const handleOpenNewBooking = () => {
		setEditingAppointment(null);
		setInitialSlot({
			date: selectedDate,
			start_time: "09:00",
			end_time: "09:30",
			doctor_id: doctorFilter ? Number(doctorFilter) : "",
			clinic_id: clinicFilter ? Number(clinicFilter) : "",
		});
		setIsFormOpen(true);
	};

	const handleQuickBookDay = (dateStr) => {
		setEditingAppointment(null);
		setInitialSlot({
			date: dateStr,
			start_time: "09:00",
			end_time: "09:30",
			doctor_id: doctorFilter ? Number(doctorFilter) : "",
			clinic_id: clinicFilter ? Number(clinicFilter) : "",
		});
		setIsFormOpen(true);
	};

	const handleEditFromDrawer = (appt) => {
		setEditingAppointment(appt);
		setInitialSlot(null);
		setIsFormOpen(true);
	};

	const handleRescheduleFromDrawer = (appt) => {
		setReschedulingAppointment(appt);
	};

	const dateHeading =
		viewMode === "week"
			? `${formatArabicDateShort(weekBounds.start)} — ${formatArabicDateShort(weekBounds.end)}`
			: formatArabicDateFull(selectedDate);

	const today = getTodayLocal();
	const isViewingToday = selectedDate === today;

	return (
		<div className="space-y-4">
			{/* الشريط العلوي السريع */}
			<section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
				<div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
					{/* التنقل بالتاريخ */}
					<div className="flex flex-wrap items-center gap-2">
						<div className="inline-flex items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
							<button
								type="button"
								onClick={() => handleStepDate(-1)}
								title={viewMode === "week" ? "الأسبوع السابق" : "اليوم السابق"}
								className="p-2 text-slate-600 transition hover:bg-white hover:text-slate-900"
								aria-label={viewMode === "week" ? "الأسبوع السابق" : "اليوم السابق"}
							>
								<ChevronRight className="h-4.5 w-4.5" />
							</button>
							<button
								type="button"
								onClick={() => setSelectedDate(today)}
								className={`border-x border-slate-200 px-3 py-2 text-xs font-bold transition ${
									isViewingToday
										? "bg-teal-600 text-white"
										: "bg-white text-slate-700 hover:bg-teal-50 hover:text-teal-700"
								}`}
							>
								اليوم
							</button>
							<button
								type="button"
								onClick={() => handleStepDate(1)}
								title={viewMode === "week" ? "الأسبوع التالي" : "اليوم التالي"}
								className="p-2 text-slate-600 transition hover:bg-white hover:text-slate-900"
								aria-label={viewMode === "week" ? "الأسبوع التالي" : "اليوم التالي"}
							>
								<ChevronLeft className="h-4.5 w-4.5" />
							</button>
						</div>

						<input
							type="date"
							dir="ltr"
							value={selectedDate}
							onChange={(e) => {
								if (isValidDateString(e.target.value)) {
									setSelectedDate(e.target.value);
								}
							}}
							aria-label="اختيار التاريخ"
							className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
						/>

						<div className="flex items-center gap-2 pr-1">
							<h2 className="text-base font-bold text-slate-900 sm:text-lg">{dateHeading}</h2>
							{isAppointmentsFetching && (
								<Loader2 className="h-4 w-4 animate-spin text-teal-600" />
							)}
						</div>
					</div>

					{/* أزرار الإجراءات الرئيسية */}
					<div className="flex flex-wrap items-center gap-2">
						<button
							type="button"
							onClick={() => setIsSchedulesOpen(true)}
							className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
						>
							<CalendarClock className="h-4 w-4 text-teal-600" />
							<span>{isDoctor ? "جدول الدوام والاستثناءات" : "دوام الأطباء والاستثناءات"}</span>
						</button>

						{canBook && (
							<button
								type="button"
								onClick={handleOpenNewBooking}
								className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
							>
								<Plus className="h-4 w-4" />
								<span>حجز موعد</span>
							</button>
						)}
					</div>
				</div>

				{/* مبدّل العرض + الفلاتر السريعة */}
				<div className="flex flex-col gap-3 border-t border-slate-100 pt-3 lg:flex-row lg:items-center lg:justify-between">
					{/* مبدّل العرض */}
					<div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
						<button
							type="button"
							onClick={() => setViewMode("day_doctors")}
							className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
								viewMode === "day_doctors"
									? "bg-white text-teal-700 shadow-xs ring-1 ring-slate-200"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							<LayoutGrid className="h-3.5 w-3.5" />
							<span>{isDoctor ? "يومي" : "يومي (الأطباء)"}</span>
						</button>

						{isMultiClinic && (
							<button
								type="button"
								onClick={() => setViewMode("day_clinics")}
								className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
									viewMode === "day_clinics"
										? "bg-white text-teal-700 shadow-xs ring-1 ring-slate-200"
										: "text-slate-600 hover:text-slate-900"
								}`}
							>
								<Building2 className="h-3.5 w-3.5" />
								<span>يومي (العيادات)</span>
							</button>
						)}

						<button
							type="button"
							onClick={() => setViewMode("week")}
							className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
								viewMode === "week"
									? "bg-white text-teal-700 shadow-xs ring-1 ring-slate-200"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							<CalendarRange className="h-3.5 w-3.5" />
							<span>أسبوعي</span>
						</button>

						<button
							type="button"
							onClick={() => setViewMode("list")}
							className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
								viewMode === "list"
									? "bg-white text-teal-700 shadow-xs ring-1 ring-slate-200"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							<List className="h-3.5 w-3.5" />
							<span>قائمة</span>
						</button>
					</div>

					{/* الفلاتر السريعة */}
					<div className="flex flex-wrap items-center gap-2">
						{!isDoctor && (
							<select
								value={doctorFilter}
								onChange={(e) => setDoctorFilter(e.target.value)}
								aria-label="فلترة حسب الطبيب"
								className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-teal-600"
							>
								<option value="">جميع الأطباء</option>
								{doctors.map((doc) => (
									<option key={doc.id} value={doc.id}>
										د. {doc.full_name}
									</option>
								))}
							</select>
						)}

						{isMultiClinic && (
							<select
								value={clinicFilter}
								onChange={(e) => setClinicFilter(e.target.value)}
								aria-label="فلترة حسب العيادة"
								className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-teal-600"
							>
								<option value="">جميع العيادات</option>
								{activeClinics.map((clinic) => (
									<option key={clinic.id} value={clinic.id}>
										{clinic.name}
									</option>
								))}
							</select>
						)}

						<button
							type="button"
							onClick={() => {
								setShowCancelled((prev) => {
									const next = !prev;
									if (!next && statusFilter === STATUS_CANCELLED) {
										setStatusFilter("");
									}
									return next;
								});
							}}
							className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
								showCancelled
									? "border-slate-400 bg-slate-100 text-slate-900"
									: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
							}`}
						>
							{showCancelled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
							<span>{showCancelled ? "إخفاء الملغاة" : "إظهار الملغاة"}</span>
						</button>
					</div>
				</div>
			</section>

			{/* شريط إحصائيات وفلاتر اليوم التفاعلي */}
			<section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
				{SUMMARY_FILTERS.map((item) => {
					const isActive = statusFilter === item.key;
					const meta = item.key ? getStatusMeta(item.key) : null;
					const count = Number(summaryData?.[item.summaryKey] ?? 0);
					const activeClass = item.activeClass || meta?.chipActiveClass || "border-teal-500 bg-teal-50";
					const countClass = item.countClass || meta?.statCountClass || "text-slate-900";

					return (
						<button
							key={item.key || "ALL"}
							type="button"
							onClick={() => handleSummaryFilterClick(item.key)}
							className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-right transition ${
								isActive
									? activeClass
									: "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
							}`}
						>
							<span className="inline-flex items-center gap-1.5 text-xs font-semibold">
								{meta && <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />}
								<span>{item.label}</span>
							</span>
							<span className={`text-lg font-bold tabular-nums ${countClass}`}>{count}</span>
						</button>
					);
				})}
			</section>

			{/* محتوى العرض */}
			{isAppointmentsLoading ? (
				<div className="flex min-h-[380px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500 shadow-sm">
					<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
					<span>جاري تحميل جدول المواعيد...</span>
				</div>
			) : isAppointmentsError ? (
				<div className="rounded-2xl border border-rose-200 bg-white px-6 py-14 text-center shadow-sm">
					<CalendarDays className="mx-auto mb-3 h-10 w-10 text-rose-300" />
					<p className="text-sm font-semibold text-rose-600">
						{extractErrorMessage(appointmentsError, "تعذر جلب المواعيد")}
					</p>
					<button
						type="button"
						onClick={() => refetchAppointments()}
						className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
					>
						<RefreshCw className="h-4 w-4" />
						<span>إعادة المحاولة</span>
					</button>
				</div>
			) : viewMode === "day_doctors" ? (
				<DailyTimeGrid
					selectedDate={selectedDate}
					mode="doctors"
					columns={visibleDoctors}
					appointments={displayedAppointments}
					availabilityByDoctorId={availabilityByDoctorId}
					selectedDoctorFilter={doctorFilter}
					selectedClinicFilter={clinicFilter}
					clinicsById={clinicsById}
					isMultiClinic={isMultiClinic}
					canBook={canBook}
					onSlotClick={handleSlotClick}
					onAppointmentClick={(appt) => setSelectedAppointmentId(appt.id)}
				/>
			) : viewMode === "day_clinics" && isMultiClinic ? (
				<DailyTimeGrid
					selectedDate={selectedDate}
					mode="clinics"
					columns={visibleClinics}
					appointments={displayedAppointments}
					availabilityByDoctorId={availabilityByDoctorId}
					selectedDoctorFilter={isDoctor ? String(user?.id || "") : doctorFilter}
					selectedClinicFilter={clinicFilter}
					clinicsById={clinicsById}
					isMultiClinic={isMultiClinic}
					canBook={canBook}
					onSlotClick={handleSlotClick}
					onAppointmentClick={(appt) => setSelectedAppointmentId(appt.id)}
				/>
			) : viewMode === "week" ? (
				<WeeklyAppointmentsView
					selectedDate={selectedDate}
					appointments={displayedAppointments}
					isMultiClinic={isMultiClinic}
					showDoctorName={!isDoctor && !doctorFilter}
					canBook={canBook}
					onSelectDay={(dayDate) => {
						setSelectedDate(dayDate);
						setViewMode("day_doctors");
					}}
					onQuickBookDay={handleQuickBookDay}
					onAppointmentClick={(appt) => setSelectedAppointmentId(appt.id)}
				/>
			) : (
				<AppointmentsListView
					appointments={displayedAppointments}
					isMultiClinic={isMultiClinic}
					showDoctorColumn={!isDoctor}
					userRole={user?.role}
					canUpdateStatus={canUpdateStatus}
					canReschedule={canReschedule}
					busyAppointmentId={busyAppointmentId}
					onPrimaryStatusClick={(appt, status) =>
						statusMutation.mutate({ id: appt.id, status })
					}
					onRescheduleClick={handleRescheduleFromDrawer}
					onAppointmentClick={(appt) => setSelectedAppointmentId(appt.id)}
				/>
			)}

			{/* اللوحة الجانبية لتفاصيل وإجراءات الموعد */}
			<AppointmentDetailsDrawer
				appointment={selectedAppointment}
				onClose={() => {
					setSelectedAppointmentId(null);
					setDeepLinkedAppointment(null);
				}}
				isUpdatingStatus={statusMutation.isPending && busyAppointmentId === selectedAppointment?.id}
				onStatusChange={(id, status) => statusMutation.mutate({ id, status })}
				onEditClick={handleEditFromDrawer}
				onRescheduleClick={handleRescheduleFromDrawer}
			/>

			{/* نافذة الحجز والتعديل */}
			{canBook && (
				<AppointmentFormModal
					isOpen={isFormOpen}
					onClose={() => {
						setIsFormOpen(false);
						setEditingAppointment(null);
						setInitialSlot(null);
					}}
					appointment={editingAppointment}
					initialSlot={initialSlot}
					doctors={doctors}
					clinics={activeClinics}
					zIndexClass="z-50"
					onSuccess={(res) => {
						const savedAppt = res?.appointment;
						if (savedAppt?.id && editingAppointment) {
							setSelectedAppointmentId(savedAppt.id);
							setDeepLinkedAppointment(savedAppt);
						}
					}}
				/>
			)}

			{/* نافذة النقل / التأجيل السريع */}
			{canReschedule && (
				<RescheduleModal
					isOpen={Boolean(reschedulingAppointment)}
					onClose={() => setReschedulingAppointment(null)}
					appointment={reschedulingAppointment}
					doctors={doctors}
					clinics={activeClinics}
					zIndexClass="z-[60]"
					onSuccess={(res) => {
						const movedAppt = res?.appointment;
						if (movedAppt?.appointment_date && movedAppt.appointment_date !== selectedDate && viewMode !== "week") {
							toast.info(`تم نقل الموعد إلى تاريخ ${movedAppt.appointment_date}`);
						}
						if (movedAppt && Number(deepLinkedAppointment?.id) === Number(movedAppt.id)) {
							setDeepLinkedAppointment(movedAppt);
						}
					}}
				/>
			)}

			{/* نافذة إدارة دوام الأطباء والاستثناءات */}
			<DoctorSchedulesModal
				isOpen={isSchedulesOpen}
				onClose={() => setIsSchedulesOpen(false)}
				doctors={doctors}
				clinics={activeClinics}
				initialDoctorId={isDoctor ? String(user?.id || "") : doctorFilter}
				defaultDate={selectedDate}
			/>
		</div>
	);
}
