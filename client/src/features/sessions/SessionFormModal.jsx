import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	CheckCircle2,
	ClipboardList,
	Download,
	FileText,
	ListChecks,
	Loader2,
	Lock,
	Plus,
	Stethoscope,
	Trash2,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getAppointments } from "../../shared/api/appointmentsApi";
import { getClinics } from "../../shared/api/clinicsApi";
import { getPatientOdontogram } from "../../shared/api/odontogramApi";
import { getProcedures } from "../../shared/api/proceduresApi";
import { createSession, updateSession } from "../../shared/api/sessionsApi";
import { getActiveDoctors } from "../../shared/api/usersApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { Role_DOCTOR } from "../../shared/constants/roles";
import {
	STATUS_CANCELLED as APPT_STATUS_CANCELLED,
	STATUS_COMPLETED as APPT_STATUS_COMPLETED,
	formatTimeHHMM,
	getTodayLocal,
} from "../appointments/appointmentUtils";
import {
	InvoiceStatus_VOID,
	SessionStatus_COMPLETED,
	SessionStatus_OPEN,
	computeItemsSummaryClient,
	formatUsd,
	invalidateBillingAndClinicalQueries,
	isValidFdiToothNumber,
} from "../billing/billingUtils";
import { CONDITION_BY_CODE, getToothMeta } from "../odontogram/odontogramConstants";

const INPUT_CLASS =
	"w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-3 focus:ring-teal-100 disabled:bg-slate-50 disabled:text-slate-500";

const createEmptyItem = () => ({
	_uid: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
	procedure_id: "",
	tooth_record_id: null,
	tooth_number: "",
	description: "",
	quantity: 1,
	unit_price_usd: "",
	discount_usd: "0",
	notes: "",
});

export default function SessionFormModal({
	isOpen,
	onClose,
	patient,
	session = null,
	onSuccess,
	zIndexClass = "z-50",
}) {
	const isEdit = Boolean(session);
	const { user, system, canApi } = useAuth();
	const isDoctor = user?.role === Role_DOCTOR;
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const queryClient = useQueryClient();
	const toast = useToast();

	const patientId = Number(patient?.id);

	// Active (non-VOID) invoice linked to this session in edit mode
	const activeLinkedInvoice = useMemo(() => {
		if (!isEdit || !session) return null;
		const primary = session.invoice;
		if (primary && primary.status !== InvoiceStatus_VOID) return primary;
		if (Array.isArray(session.invoices)) {
			return session.invoices.find((inv) => inv.status !== InvoiceStatus_VOID) || null;
		}
		return null;
	}, [isEdit, session]);

	// Lock items editing ONLY when linked active invoice actually has active payments (paid_usd > 0 or non-void payments)
	const isItemsLocked = useMemo(() => {
		if (!activeLinkedInvoice) return false;
		const hasPaidAmount = Number(activeLinkedInvoice.paid_usd || 0) > 0;
		const hasNonVoidPayments =
			Array.isArray(activeLinkedInvoice.payments) &&
			activeLinkedInvoice.payments.some((p) => !p.is_void);
		return hasPaidAmount || hasNonVoidPayments;
	}, [activeLinkedInvoice]);

	// Form state
	const [sessionDate, setSessionDate] = useState(getTodayLocal());
	const [status, setStatus] = useState(SessionStatus_COMPLETED);
	const [doctorId, setDoctorId] = useState("");
	const [clinicId, setClinicId] = useState("");
	const [appointmentId, setAppointmentId] = useState("");
	const [chiefComplaint, setChiefComplaint] = useState("");
	const [diagnosis, setDiagnosis] = useState("");
	const [clinicalNotes, setClinicalNotes] = useState("");

	const [items, setItems] = useState([]);
	const [showPlanPicker, setShowPlanPicker] = useState(false);
	const [selectedPlanIds, setSelectedPlanIds] = useState([]);

	// Atomic options (Create mode)
	const [completeToothRecords, setCompleteToothRecords] = useState(true);
	const [completeAppointment, setCompleteAppointment] = useState(false);
	const [autoCreateInvoice, setAutoCreateInvoice] = useState(true);
	const [invoiceDiscountUsd, setInvoiceDiscountUsd] = useState("0");
	const [invoiceNotes, setInvoiceNotes] = useState("");

	const [formError, setFormError] = useState("");

	// Supporting queries
	const { data: proceduresData } = useQuery({
		queryKey: ["procedures", { is_active: "true" }],
		queryFn: () => getProcedures({ is_active: "true" }),
		enabled: isOpen && canApi("api/procedures", "get"),
		staleTime: 60_000,
	});

	const { data: doctorsData } = useQuery({
		queryKey: ["users", "active-doctors"],
		queryFn: getActiveDoctors,
		enabled: isOpen && !isDoctor && canApi("api/users", "get"),
		staleTime: 60_000,
	});

	const { data: clinicsData } = useQuery({
		queryKey: ["clinics", "active"],
		queryFn: () => getClinics({ is_active: "true" }),
		enabled: isOpen && isMultiClinic && canApi("api/clinics", "get"),
		staleTime: 60_000,
	});

	const { data: appointmentsData } = useQuery({
		queryKey: ["appointments", "patient", String(patientId)],
		queryFn: () => getAppointments({ patient_id: String(patientId) }),
		enabled: isOpen && Boolean(patientId) && canApi("api/appointments", "get"),
	});

	// Shared cache with OdontogramTab (zero duplicate requests)
	const { data: odontogramData, isLoading: isLoadingPlan } = useQuery({
		queryKey: ["odontogram", "patient", patientId, { include_cancelled: false }],
		queryFn: () => getPatientOdontogram(patientId, { include_cancelled: "false" }),
		enabled: isOpen && Boolean(patientId) && canApi("api/odontogram", "getPatient"),
	});

	const procedures = useMemo(
		() => (Array.isArray(proceduresData) ? proceduresData : []),
		[proceduresData],
	);
	const doctors = useMemo(
		() => (Array.isArray(doctorsData) ? doctorsData : []),
		[doctorsData],
	);
	const activeClinics = useMemo(
		() => (Array.isArray(clinicsData?.items) ? clinicsData.items : []),
		[clinicsData],
	);
	const patientAppointments = useMemo(() => {
		const list = Array.isArray(appointmentsData?.items) ? appointmentsData.items : [];
		return list.filter((a) => a.status !== APPT_STATUS_CANCELLED);
	}, [appointmentsData]);

	const plannedItems = useMemo(() => {
		return Array.isArray(odontogramData?.treatment_plan_summary?.planned_items)
			? odontogramData.treatment_plan_summary.planned_items
			: [];
	}, [odontogramData]);

	// Initialize form state when modal opens
	useEffect(() => {
		if (!isOpen) return;

		setFormError("");
		setShowPlanPicker(false);
		setSelectedPlanIds([]);

		if (session) {
			setSessionDate(session.session_date || getTodayLocal());
			setStatus(
				session.status === SessionStatus_OPEN
					? SessionStatus_OPEN
					: SessionStatus_COMPLETED,
			);
			setDoctorId(session.doctor_id ? String(session.doctor_id) : "");
			setClinicId(session.clinic_id ? String(session.clinic_id) : "");
			setAppointmentId(session.appointment_id ? String(session.appointment_id) : "");
			setChiefComplaint(session.chief_complaint || "");
			setDiagnosis(session.diagnosis || "");
			setClinicalNotes(session.clinical_notes || "");
			setItems(
				Array.isArray(session.items)
					? session.items.map((it) => ({
							_uid: `${it.id || Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
							procedure_id: it.procedure_id ? String(it.procedure_id) : "",
							tooth_record_id: it.tooth_record_id ? Number(it.tooth_record_id) : null,
							tooth_number: it.tooth_number ? String(it.tooth_number) : "",
							description: it.description || it.procedure?.name || "",
							quantity: it.quantity ?? 1,
							unit_price_usd:
								it.unit_price_usd !== null && it.unit_price_usd !== undefined
									? String(it.unit_price_usd)
									: "0",
							discount_usd:
								it.discount_usd !== null && it.discount_usd !== undefined
									? String(it.discount_usd)
									: "0",
							notes: it.notes || "",
						}))
					: [],
			);
			setCompleteToothRecords(true);
			setCompleteAppointment(false);
			setAutoCreateInvoice(false);
			setInvoiceDiscountUsd("0");
			setInvoiceNotes("");
		} else {
			setSessionDate(getTodayLocal());
			setStatus(SessionStatus_COMPLETED);
			setDoctorId(
				isDoctor
					? String(user?.id || "")
					: doctors[0]?.id
						? String(doctors[0].id)
						: "",
			);
			const defaultClinic = user?.default_clinic_id || activeClinics[0]?.id || "";
			setClinicId(defaultClinic ? String(defaultClinic) : "");
			setAppointmentId("");
			setChiefComplaint("");
			setDiagnosis("");
			setClinicalNotes("");
			setItems([]);
			setCompleteToothRecords(true);
			setCompleteAppointment(false);
			setAutoCreateInvoice(true);
			setInvoiceDiscountUsd("0");
			setInvoiceNotes("");
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isOpen, session]);

	// Auto-default doctor/clinic when lists finish loading in create mode
	useEffect(() => {
		if (!isOpen || isEdit) return;
		if (!isDoctor && !doctorId && doctors[0]?.id) {
			setDoctorId(String(doctors[0].id));
		}
		if (isMultiClinic && !clinicId) {
			const fallback = user?.default_clinic_id || activeClinics[0]?.id;
			if (fallback) setClinicId(String(fallback));
		}
	}, [isOpen, isEdit, isDoctor, doctorId, doctors, isMultiClinic, clinicId, user, activeClinics]);

	// Track already imported tooth_record_ids to prevent duplicates
	const importedToothRecordIds = useMemo(() => {
		return new Set(
			items
				.map((it) => Number(it.tooth_record_id))
				.filter((id) => Number.isInteger(id) && id > 0),
		);
	}, [items]);

	const selectedAppointmentObj = useMemo(() => {
		if (!appointmentId) return null;
		return patientAppointments.find((a) => String(a.id) === String(appointmentId)) || null;
	}, [appointmentId, patientAppointments]);

	const canCompleteSelectedAppointment =
		!isEdit &&
		Boolean(selectedAppointmentObj) &&
		selectedAppointmentObj.status !== APPT_STATUS_COMPLETED &&
		selectedAppointmentObj.status !== APPT_STATUS_CANCELLED;

	const updateRow = (uid, patch) => {
		setItems((prev) => prev.map((row) => (row._uid === uid ? { ...row, ...patch } : row)));
	};

	const handleSelectProcedure = (uid, procIdStr) => {
		if (!procIdStr) {
			updateRow(uid, { procedure_id: "" });
			return;
		}
		const proc = procedures.find((p) => String(p.id) === String(procIdStr));
		if (!proc) return;
		updateRow(uid, {
			procedure_id: String(proc.id),
			description: proc.name || "",
			unit_price_usd:
				proc.default_price !== null && proc.default_price !== undefined
					? String(proc.default_price)
					: "0",
		});
	};

	const addRow = () => setItems((prev) => [...prev, createEmptyItem()]);
	const removeRow = (uid) => setItems((prev) => prev.filter((r) => r._uid !== uid));

	const togglePlanItemSelection = (planId) => {
		if (importedToothRecordIds.has(Number(planId))) return;
		setSelectedPlanIds((prev) =>
			prev.includes(planId) ? prev.filter((id) => id !== planId) : [...prev, planId],
		);
	};

	const importPlanItemsToSession = (idsToImport) => {
		const targetIds = idsToImport.filter(
			(id) => !importedToothRecordIds.has(Number(id)),
		);
		if (targetIds.length === 0) return;

		const toAdd = plannedItems
			.filter((pi) => targetIds.includes(pi.id))
			.map((pi) => {
				const condLabel =
					CONDITION_BY_CODE[pi.condition_type]?.label_ar || pi.condition_type;
				const defaultDesc =
					pi.procedure?.name || `${condLabel} — سن #${pi.tooth_number}`;
				const price =
					pi.estimated_price_usd !== null && pi.estimated_price_usd !== undefined
						? pi.estimated_price_usd
						: pi.procedure?.default_price ?? 0;

				return {
					_uid: `plan_${pi.id}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
					procedure_id: pi.procedure?.id ? String(pi.procedure.id) : "",
					tooth_record_id: Number(pi.id),
					tooth_number: String(pi.tooth_number),
					description: defaultDesc,
					quantity: 1,
					unit_price_usd: String(price),
					discount_usd: "0",
					notes: pi.notes || "",
				};
			});

		setItems((prev) => [...prev, ...toAdd]);
		setSelectedPlanIds([]);
		setShowPlanPicker(false);
		toast.success(`تم استيراد ${toAdd.length} بند من الخطة العلاجية`);
	};

	const summary = useMemo(
		() =>
			computeItemsSummaryClient(
				items,
				!isEdit && autoCreateInvoice ? invoiceDiscountUsd : 0,
			),
		[items, isEdit, autoCreateInvoice, invoiceDiscountUsd],
	);

	const saveMutation = useMutation({
		mutationFn: (payload) =>
			isEdit ? updateSession(session.id, payload) : createSession(payload),
		onSuccess: async (result) => {
			if (isEdit) {
				toast.success("تم تحديث بيانات الجلسة العلاجية بنجاح");
			} else if (result?.invoice) {
				toast.success(
					`تم حفظ الجلسة وإصدار الفاتورة (${result.invoice.invoice_number}) تلقائياً`,
				);
			} else {
				toast.success("تم تسجيل الجلسة العلاجية بنجاح");
			}
			await invalidateBillingAndClinicalQueries(queryClient);
			await onSuccess?.(result);
			onClose?.();
		},
		onError: (err) => {
			const msg = extractErrorMessage(
				err,
				isEdit ? "تعذر تعديل الجلسة العلاجية" : "تعذر حفظ الجلسة العلاجية",
			);
			setFormError(msg);
			toast.error(msg);
		},
	});

	const handleSubmit = (event) => {
		event.preventDefault();
		setFormError("");

		const effectiveDoctorId = isDoctor ? Number(user?.id) : Number(doctorId);
		if (!isEdit && !effectiveDoctorId) {
			setFormError("يرجى تحديد الطبيب المعالج للجلسة.");
			return;
		}
		if (isMultiClinic && !clinicId && !selectedAppointmentObj?.clinic_id) {
			setFormError("يرجى اختيار العيادة.");
			return;
		}

		// Validate items when editable
		if (!isItemsLocked) {
			// Prevent saving empty items [] if session has an active non-VOID invoice
			if (isEdit && activeLinkedInvoice && items.length === 0) {
				setFormError(
					"لا يمكن إفراغ جميع بنود الجلسة لوجود فاتورة نشطة مرتبطة بها؛ أبقِ بنداً واحداً على الأقل أو ألغِ الفاتورة أولاً.",
				);
				return;
			}

			for (let i = 0; i < items.length; i += 1) {
				const row = items[i];
				if (!row.procedure_id && !row.description.trim()) {
					setFormError(
						`يرجى إدخال وصف العلاج أو اختيار إجراء من الدليل في البند رقم ${i + 1}.`,
					);
					return;
				}
				if (!isValidFdiToothNumber(row.tooth_number)) {
					setFormError(`رقم السن في البند رقم ${i + 1} غير صالح وفق ترقيم FDI.`);
					return;
				}
				const qty = Number(row.quantity);
				if (!Number.isInteger(qty) || qty < 1) {
					setFormError(`الكمية في البند رقم ${i + 1} يجب أن تكون 1 على الأقل.`);
					return;
				}
				if (row.unit_price_usd === "" && !row.procedure_id) {
					setFormError(`يرجى تحديد سعر الوحدة بالدولار في البند رقم ${i + 1}.`);
					return;
				}
				if (Number(row.unit_price_usd) < 0 || Number(row.discount_usd || 0) < 0) {
					setFormError(`القيم المالية في البند رقم ${i + 1} لا يمكن أن تكون سالبة.`);
					return;
				}
			}

			if (summary.hasLineError) {
				setFormError("خصم أحد البنود يتجاوز إجمالي السطر.");
				return;
			}
			if (!isEdit && autoCreateInvoice && items.length > 0 && summary.discountExceedsSubtotal) {
				setFormError("خصم الفاتورة يتجاوز المجموع الفرعي لبنود الجلسة.");
				return;
			}
		}

		const formattedItems = items.map((row) => ({
			procedure_id: row.procedure_id ? Number(row.procedure_id) : null,
			tooth_record_id: row.tooth_record_id ? Number(row.tooth_record_id) : null,
			tooth_number: String(row.tooth_number).trim() ? Number(row.tooth_number) : null,
			description: row.description.trim() || null,
			quantity: Number(row.quantity || 1),
			unit_price_usd: row.unit_price_usd !== "" ? Number(row.unit_price_usd) : undefined,
			discount_usd: Number(row.discount_usd || 0),
			notes: row.notes?.trim() || null,
		}));

		if (isEdit) {
			const payload = {
				session_date: sessionDate || getTodayLocal(),
				status,
				appointment_id: appointmentId ? Number(appointmentId) : null,
				chief_complaint: chiefComplaint.trim() || null,
				diagnosis: diagnosis.trim() || null,
				clinical_notes: clinicalNotes.trim() || null,
			};
			if (isMultiClinic && clinicId) {
				payload.clinic_id = Number(clinicId);
			}
			// Only send items when not locked by active payments
			if (!isItemsLocked) {
				payload.items = formattedItems;
				payload.complete_tooth_records = completeToothRecords;
			}
			saveMutation.mutate(payload);
		} else {
			const payload = {
				patient_id: patientId,
				doctor_id: effectiveDoctorId,
				appointment_id: appointmentId ? Number(appointmentId) : null,
				session_date: sessionDate || getTodayLocal(),
				chief_complaint: chiefComplaint.trim() || null,
				diagnosis: diagnosis.trim() || null,
				clinical_notes: clinicalNotes.trim() || null,
				status,
				items: formattedItems,
				complete_tooth_records: completeToothRecords,
				complete_appointment: canCompleteSelectedAppointment ? completeAppointment : false,
				auto_create_invoice: autoCreateInvoice && formattedItems.length > 0,
				invoice_discount_usd:
					autoCreateInvoice && formattedItems.length > 0
						? Number(invoiceDiscountUsd || 0)
						: 0,
				invoice_notes:
					autoCreateInvoice && formattedItems.length > 0
						? invoiceNotes.trim() || null
						: null,
			};
			if (isMultiClinic && clinicId) {
				payload.clinic_id = Number(clinicId);
			}
			saveMutation.mutate(payload);
		}
	};

	const availablePlanCount = plannedItems.filter(
		(p) => !importedToothRecordIds.has(Number(p.id)),
	).length;

	return (
		<Modal
			isOpen={isOpen}
			onClose={saveMutation.isPending ? undefined : onClose}
			title={isEdit ? `تعديل الجلسة العلاجية #${session?.id}` : "تسجيل جلسة علاجية جديدة"}
			subtitle={`المريض: ${patient?.full_name || ""} — يمكنك استيراد البنود مباشرة من الخطة العلاجية وإصدار الفاتورة ذرياً.`}
			size="2xl"
			zIndexClass={zIndexClass}
			footer={
				<>
					<button
						type="button"
						onClick={onClose}
						disabled={saveMutation.isPending}
						className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
					>
						إلغاء
					</button>
					<button
						type="submit"
						form="session-form"
						disabled={
							saveMutation.isPending ||
							(!isItemsLocked && summary.hasLineError) ||
							(!isEdit &&
								autoCreateInvoice &&
								items.length > 0 &&
								summary.discountExceedsSubtotal)
						}
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-55"
					>
						{saveMutation.isPending ? (
							<Loader2 className="h-4 w-4 animate-spin" />
						) : (
							<ClipboardList className="h-4 w-4" />
						)}
						<span>{isEdit ? "حفظ تعديلات الجلسة" : "حفظ الجلسة العلاجية"}</span>
					</button>
				</>
			}
		>
			<form id="session-form" onSubmit={handleSubmit} noValidate className="space-y-5">
				{/* البيانات الأساسية للجلسة */}
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
					<div>
						<label className="mb-1 block text-xs font-bold text-slate-800">
							تاريخ الجلسة <span className="text-rose-500">*</span>
						</label>
						<input
							type="date"
							dir="ltr"
							value={sessionDate}
							onChange={(e) => setSessionDate(e.target.value)}
							className={`${INPUT_CLASS} text-left`}
						/>
					</div>

					<div>
						<label className="mb-1 block text-xs font-bold text-slate-800">حالة الجلسة</label>
						<select
							value={status}
							onChange={(e) => setStatus(e.target.value)}
							className={INPUT_CLASS}
						>
							<option value={SessionStatus_COMPLETED}>مكتملة (COMPLETED)</option>
							<option value={SessionStatus_OPEN}>مفتوحة / قيد المتابعة (OPEN)</option>
						</select>
					</div>

					<div>
						<label className="mb-1 block text-xs font-bold text-slate-800">
							الطبيب المعالج <span className="text-rose-500">*</span>
						</label>
						{isDoctor || isEdit ? (
							<div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">
								<Stethoscope className="h-3.5 w-3.5 text-teal-600" />
								<span className="truncate">
									د.{" "}
									{isEdit
										? session?.doctor?.full_name || `#${session?.doctor_id}`
										: user?.full_name}
								</span>
							</div>
						) : (
							<select
								value={doctorId}
								onChange={(e) => setDoctorId(e.target.value)}
								className={INPUT_CLASS}
							>
								<option value="">اختر الطبيب...</option>
								{doctors.map((d) => (
									<option key={d.id} value={d.id}>
										د. {d.full_name}
									</option>
								))}
							</select>
						)}
					</div>

					{isMultiClinic && (
						<div>
							<label className="mb-1 block text-xs font-bold text-slate-800">
								العيادة <span className="text-rose-500">*</span>
							</label>
							<select
								value={clinicId}
								onChange={(e) => setClinicId(e.target.value)}
								className={INPUT_CLASS}
							>
								<option value="">اختر العيادة...</option>
								{activeClinics.map((c) => (
									<option key={c.id} value={c.id}>
										{c.name}
									</option>
								))}
							</select>
						</div>
					)}
				</div>

				{/* ربط اختياري بموعد للمريض */}
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<div>
						<label className="mb-1 block text-xs font-bold text-slate-800">
							ربط بموعد مسجل <span className="font-normal text-slate-400">(اختياري)</span>
						</label>
						<select
							value={appointmentId}
							onChange={(e) => {
								setAppointmentId(e.target.value);
								if (!e.target.value) setCompleteAppointment(false);
							}}
							className={INPUT_CLASS}
						>
							<option value="">— بدون ربط بموعد —</option>
							{patientAppointments.map((appt) => (
								<option key={appt.id} value={appt.id}>
									{appt.appointment_date} ({formatTimeHHMM(appt.start_time)}) — د.{" "}
									{appt.doctor?.full_name || `#${appt.doctor_id}`} [{appt.status}]
								</option>
							))}
						</select>
					</div>

					<div>
						<label className="mb-1 block text-xs font-bold text-slate-800">
							الشكوى الرئيسية <span className="font-normal text-slate-400">(اختياري)</span>
						</label>
						<input
							type="text"
							maxLength={255}
							value={chiefComplaint}
							onChange={(e) => setChiefComplaint(e.target.value)}
							placeholder="مثال: ألم حاد في الرحى السفلية اليمنى مع حساسية للبارد..."
							className={INPUT_CLASS}
						/>
					</div>
				</div>

				{/* التشخيص والملاحظات السريرية */}
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<div>
						<label className="mb-1 block text-xs font-bold text-slate-800">
							التشخيص السريري
						</label>
						<textarea
							rows={2}
							value={diagnosis}
							onChange={(e) => setDiagnosis(e.target.value)}
							placeholder="التشخيص الطبي للجلسة..."
							className={INPUT_CLASS}
						/>
					</div>
					<div>
						<label className="mb-1 block text-xs font-bold text-slate-800">
							الملاحظات السريرية وتفاصيل العمل
						</label>
						<textarea
							rows={2}
							value={clinicalNotes}
							onChange={(e) => setClinicalNotes(e.target.value)}
							placeholder="تفاصيل التخدير، المواد المستخدمة، التوصيات للجلسة القادمة..."
							className={INPUT_CLASS}
						/>
					</div>
				</div>

				{/* قسم بنود العلاج المنفذة + استيراد من الخطة العلاجية */}
				<div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div>
							<h4 className="text-xs font-bold text-slate-900">
								بنود العلاج المنفذة في الجلسة ({items.length})
							</h4>
							<p className="text-[11px] text-slate-500">
								استورد البنود المخططة من المخطط السني أو أضف بنوداً من دليل العلاجات.
							</p>
						</div>

						{!isItemsLocked && (
							<div className="flex flex-wrap items-center gap-2">
								<button
									type="button"
									onClick={() => setShowPlanPicker((prev) => !prev)}
									className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
								>
									<ListChecks className="h-3.5 w-3.5 text-amber-700" />
									<span>استيراد من الخطة العلاجية</span>
									<span className="rounded-full bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950">
										{availablePlanCount}
									</span>
								</button>

								<button
									type="button"
									onClick={addRow}
									className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 transition hover:bg-teal-100"
								>
									<Plus className="h-3.5 w-3.5" />
									<span>إضافة بند</span>
								</button>
							</div>
						)}
					</div>

					{/* تنبيه قفل البنود في وضع التعديل إذا وُجدت دفعات نشطة على الفاتورة */}
					{isItemsLocked && (
						<div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs text-amber-950">
							<Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
							<div>
								<p className="font-bold">تم قفل تعديل بنود الجلسة لوجود دفعات نشطة على الفاتورة</p>
								<p className="mt-0.5 text-[11px] text-amber-900">
									الفاتورة المرتبطة (
									<span className="font-mono font-bold" dir="ltr">
										{activeLinkedInvoice?.invoice_number}
									</span>
									) تحتوي على مبالغ مدفوعة ({formatUsd(activeLinkedInvoice?.paid_usd)}). يمكنك تعديل
									التشخيص والملاحظات السريرية وحالة الجلسة وحفظها بحرية دون المساس بالبنود المالية.
								</p>
							</div>
						</div>
					)}

					{/* لوحة استيراد بنود الخطة العلاجية (PLANNED) */}
					{!isItemsLocked && showPlanPicker && (
						<div className="space-y-3 rounded-xl border border-amber-200 bg-white p-3.5 shadow-xs">
							<div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
								<span className="text-xs font-bold text-amber-950">
									بنود الخطة العلاجية المخططة للمريض (PLANNED)
								</span>
								{selectedPlanIds.length > 0 && (
									<button
										type="button"
										onClick={() => importPlanItemsToSession(selectedPlanIds)}
										className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1 text-xs font-bold text-white hover:bg-amber-700"
									>
										<Download className="h-3.5 w-3.5" />
										<span>استيراد المحدد ({selectedPlanIds.length})</span>
									</button>
								)}
							</div>

							{isLoadingPlan ? (
								<div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
									<Loader2 className="h-4 w-4 animate-spin text-amber-600" />
									<span>جاري جلب بنود الخطة العلاجية...</span>
								</div>
							) : plannedItems.length === 0 ? (
								<p className="py-5 text-center text-xs text-slate-500">
									لا توجد بنود بحالة «خطة علاجية (PLANNED)» في المخطط السني لهذا المريض.
								</p>
							) : (
								<div className="max-h-52 space-y-1.5 overflow-y-auto">
									{plannedItems.map((pi) => {
										const alreadyImported = importedToothRecordIds.has(Number(pi.id));
										const checked = selectedPlanIds.includes(pi.id);
										const condLabel =
											CONDITION_BY_CODE[pi.condition_type]?.label_ar ||
											pi.condition_type;
										const toothMeta = getToothMeta(pi.tooth_number);
										const price =
											pi.estimated_price_usd ?? pi.procedure?.default_price ?? 0;

										return (
											<div
												key={pi.id}
												className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs transition ${
													alreadyImported
														? "border-emerald-200 bg-emerald-50/50 opacity-80"
														: checked
															? "border-amber-400 bg-amber-50/60"
															: "border-slate-200 bg-slate-50/40 hover:bg-slate-50"
												}`}
											>
												<label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
													<input
														type="checkbox"
														disabled={alreadyImported}
														checked={alreadyImported || checked}
														onChange={() => togglePlanItemSelection(pi.id)}
														className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 disabled:opacity-50"
													/>
													<span className="inline-flex h-6 min-w-[28px] shrink-0 items-center justify-center rounded bg-slate-200/80 px-1.5 font-mono text-[11px] font-extrabold text-slate-800">
														{pi.tooth_number}
													</span>
													<div className="min-w-0">
														<p className="truncate font-bold text-slate-900">
															{pi.procedure?.name || condLabel}
															<span className="mr-1.5 font-normal text-slate-500">
																({toothMeta?.nameAr || `#${pi.tooth_number}`})
															</span>
														</p>
														<p className="text-[11px] text-slate-500">
															{condLabel}
															{Array.isArray(pi.surfaces) && pi.surfaces.length > 0
																? ` • أسطح: ${pi.surfaces.join("·")}`
																: ""}
														</p>
													</div>
												</label>

												<div className="flex shrink-0 items-center gap-2">
													<span className="font-mono font-bold text-slate-800" dir="ltr">
														{formatUsd(price)}
													</span>
													{alreadyImported ? (
														<span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
															<CheckCircle2 className="h-3 w-3" />
															<span>مستورد</span>
														</span>
													) : (
														<button
															type="button"
															onClick={() => importPlanItemsToSession([pi.id])}
															className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-50"
														>
															إضافة
														</button>
													)}
												</div>
											</div>
										);
									})}
								</div>
							)}
						</div>
					)}

					{/* قائمة البنود المضافة */}
					{items.length === 0 ? (
						<div className="rounded-xl border border-dashed border-slate-300 bg-white py-6 text-center text-xs text-slate-500">
							لم يتم إضافة بنود علاجية بعد — يمكنك حفظ الجلسة كملاحظة سريرية فقط أو إضافة بنود من
							الدليل / الخطة العلاجية.
						</div>
					) : (
						<div className="space-y-2.5">
							{items.map((row, idx) => {
								const calc = summary.lines[idx];
								const toothValid = isValidFdiToothNumber(row.tooth_number);
								const isLinkedRecord = Boolean(row.tooth_record_id);

								return (
									<div
										key={row._uid}
										className={`rounded-xl border p-3 ${
											isLinkedRecord
												? "border-amber-200 bg-amber-50/30"
												: "border-slate-200 bg-white"
										}`}
									>
										{isLinkedRecord && (
											<div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold text-amber-800">
												<ListChecks className="h-3.5 w-3.5" />
												<span>
													بند مرتبط بسجل المخطط السني #{row.tooth_record_id} (السن #{row.tooth_number})
												</span>
											</div>
										)}

										<div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
											<div className="sm:col-span-3">
												<label className="mb-1 block text-[10px] font-semibold text-slate-500">
													الإجراء
												</label>
												<select
													disabled={isItemsLocked}
													value={row.procedure_id}
													onChange={(e) => handleSelectProcedure(row._uid, e.target.value)}
													className={INPUT_CLASS}
												>
													<option value="">— مخصص —</option>
													{procedures.map((proc) => (
														<option key={proc.id} value={proc.id}>
															{proc.name} ({formatUsd(proc.default_price)})
														</option>
													))}
												</select>
											</div>

											<div className="sm:col-span-3">
												<label className="mb-1 block text-[10px] font-semibold text-slate-500">
													الوصف
												</label>
												<input
													type="text"
													disabled={isItemsLocked}
													maxLength={200}
													value={row.description}
													onChange={(e) =>
														updateRow(row._uid, { description: e.target.value })
													}
													placeholder="وصف العلاج..."
													className={INPUT_CLASS}
												/>
											</div>

											<div className="sm:col-span-1">
												<label className="mb-1 block text-[10px] font-semibold text-slate-500">
													السن
												</label>
												<input
													type="number"
													dir="ltr"
													disabled={isItemsLocked || isLinkedRecord}
													value={row.tooth_number}
													onChange={(e) =>
														updateRow(row._uid, { tooth_number: e.target.value })
													}
													placeholder="—"
													className={`${INPUT_CLASS} text-center font-mono ${
														!toothValid ? "border-rose-400 bg-rose-50" : ""
													}`}
												/>
											</div>

											<div className="sm:col-span-1">
												<label className="mb-1 block text-[10px] font-semibold text-slate-500">
													الكمية
												</label>
												<input
													type="number"
													min="1"
													step="1"
													dir="ltr"
													disabled={isItemsLocked}
													value={row.quantity}
													onChange={(e) =>
														updateRow(row._uid, { quantity: e.target.value })
													}
													className={`${INPUT_CLASS} text-center font-mono`}
												/>
											</div>

											<div className="sm:col-span-2">
												<label className="mb-1 block text-[10px] font-semibold text-slate-500">
													السعر ($)
												</label>
												<input
													type="number"
													min="0"
													step="0.01"
													dir="ltr"
													disabled={isItemsLocked}
													value={row.unit_price_usd}
													onChange={(e) =>
														updateRow(row._uid, { unit_price_usd: e.target.value })
													}
													className={`${INPUT_CLASS} text-left font-mono`}
												/>
											</div>

											<div className="sm:col-span-1">
												<label className="mb-1 block text-[10px] font-semibold text-slate-500">
													خصم ($)
												</label>
												<input
													type="number"
													min="0"
													step="0.01"
													dir="ltr"
													disabled={isItemsLocked}
													value={row.discount_usd}
													onChange={(e) =>
														updateRow(row._uid, { discount_usd: e.target.value })
													}
													className={`${INPUT_CLASS} text-left font-mono`}
												/>
											</div>

											<div className="flex items-end justify-between gap-1 sm:col-span-1">
												<div className="min-w-0">
													<span className="mb-1 block text-[10px] font-semibold text-slate-500">
														الإجمالي
													</span>
													<span
														className="block truncate font-mono text-xs font-extrabold text-slate-900"
														dir="ltr"
													>
														{formatUsd(calc?.netLineUsd ?? 0)}
													</span>
												</div>
												{!isItemsLocked && (
													<button
														type="button"
														onClick={() => removeRow(row._uid)}
														title="حذف البند"
														className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
													>
														<Trash2 className="h-4 w-4" />
													</button>
												)}
											</div>
										</div>
									</div>
								);
							})}

							<div className="flex items-center justify-end gap-2 pt-1 text-xs font-bold text-slate-800">
								<span>إجمالي بنود الجلسة:</span>
								<span className="font-mono text-sm font-extrabold text-teal-800" dir="ltr">
									{formatUsd(summary.subtotalUsd)}
								</span>
							</div>
						</div>
					)}
				</div>

				{/* خيارات التكامل الذري عند الإنشاء */}
				{!isEdit && (
					<div className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
						<h4 className="flex items-center gap-1.5 text-xs font-bold text-teal-950">
							<FileText className="h-4 w-4 text-teal-700" />
							<span>خيارات التكامل الذري عند حفظ الجلسة</span>
						</h4>

						<div className="space-y-2.5 text-xs">
							<label className="flex cursor-pointer items-center gap-2.5 font-semibold text-slate-800">
								<input
									type="checkbox"
									checked={completeToothRecords}
									onChange={(e) => setCompleteToothRecords(e.target.checked)}
									className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
								/>
								<span>
									إتمام بنود المخطط السني المرتبطة تلقائياً (تحويلها من PLANNED إلى COMPLETED)
								</span>
							</label>

							{canCompleteSelectedAppointment && (
								<label className="flex cursor-pointer items-center gap-2.5 font-semibold text-slate-800">
									<input
										type="checkbox"
										checked={completeAppointment}
										onChange={(e) => setCompleteAppointment(e.target.checked)}
										className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
									/>
									<span>إنهاء الموعد المرتبط تلقائياً (تغيير حالته إلى «مكتمل»)</span>
								</label>
							)}

							<label className="flex cursor-pointer items-center gap-2.5 font-semibold text-slate-800">
								<input
									type="checkbox"
									checked={autoCreateInvoice}
									onChange={(e) => setAutoCreateInvoice(e.target.checked)}
									className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
								/>
								<span>إصدار فاتورة تلقائياً للجلسة عند وجود بنود علاجية</span>
							</label>

							{autoCreateInvoice && items.length > 0 && (
								<div className="mt-2 grid grid-cols-1 gap-3 rounded-xl border border-teal-200/80 bg-white p-3 sm:grid-cols-3">
									<div>
										<label className="mb-1 block text-[11px] font-semibold text-slate-600">
											خصم إضافي على الفاتورة ($)
										</label>
										<input
											type="number"
											min="0"
											step="0.01"
											dir="ltr"
											value={invoiceDiscountUsd}
											onChange={(e) => setInvoiceDiscountUsd(e.target.value)}
											className={`${INPUT_CLASS} text-left font-mono`}
										/>
									</div>
									<div>
										<label className="mb-1 block text-[11px] font-semibold text-slate-600">
											ملاحظات الفاتورة (اختياري)
										</label>
										<input
											type="text"
											value={invoiceNotes}
											onChange={(e) => setInvoiceNotes(e.target.value)}
											placeholder="تظهر في الفاتورة..."
											className={INPUT_CLASS}
										/>
									</div>
									<div className="flex flex-col justify-center rounded-lg bg-teal-50 px-3 py-2 text-left">
										<span className="text-right text-[11px] font-semibold text-teal-800">
											صافي الفاتورة المتوقع:
										</span>
										<span
											className="mt-0.5 font-mono text-base font-extrabold text-teal-900"
											dir="ltr"
										>
											{formatUsd(summary.totalUsd)}
										</span>
									</div>
								</div>
							)}
						</div>
					</div>
				)}

				{formError && (
					<div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
						{formError}
					</div>
				)}
			</form>
		</Modal>
	);
}
