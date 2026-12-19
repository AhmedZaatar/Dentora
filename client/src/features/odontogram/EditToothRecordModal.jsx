import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { updateToothRecord } from "../../shared/api/odontogramApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import SurfaceSelectorSvg from "./SurfaceSelectorSvg";
import {
	TOOTH_CONDITIONS_META,
	WHOLE_TOOTH_ONLY_SET,
	WRITABLE_RECORD_STATUSES,
	getToothMeta,
} from "./odontogramConstants";
import {
	formatUsdAmount,
	normalizeSurfacesClient,
	parseOptionalPriceUsd,
} from "./odontogramUtils";

export default function EditToothRecordModal({
	isOpen,
	onClose,
	record,
	procedures = [],
	doctors = [],
	appointments = [],
	isAdmin = false,
	onSuccess,
}) {
	const toast = useToast();

	const [conditionType, setConditionType] = useState("CARIES");
	const [recordStatus, setRecordStatus] = useState("EXISTING");
	const [surfaces, setSurfaces] = useState([]);
	const [procedureId, setProcedureId] = useState("");
	const [priceInput, setPriceInput] = useState("");
	const [doctorId, setDoctorId] = useState("");
	const [appointmentId, setAppointmentId] = useState("");
	const [notes, setNotes] = useState("");
	const [priceError, setPriceError] = useState("");

	useEffect(() => {
		if (!isOpen || !record) return;
		setConditionType(record.condition_type);
		setRecordStatus(record.record_status);
		setSurfaces(Array.isArray(record.surfaces) ? record.surfaces : []);
		setProcedureId(record.procedure_id ? String(record.procedure_id) : "");
		setPriceInput(
			record.estimated_price_usd !== null && record.estimated_price_usd !== undefined
				? String(record.estimated_price_usd)
				: "",
		);
		setDoctorId(record.doctor_id ? String(record.doctor_id) : "");
		setAppointmentId(record.appointment_id ? String(record.appointment_id) : "");
		setNotes(record.notes || "");
		setPriceError("");
	}, [isOpen, record]);

	const mutation = useMutation({
		mutationFn: (payload) => updateToothRecord(record.id, payload),
		onSuccess: async () => {
			toast.success("تم تعديل سجل السن بنجاح");
			await onSuccess?.();
			onClose?.();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تعديل سجل السن"));
		},
	});

	if (!record) return null;

	const toothMeta = getToothMeta(record.tooth_number);
	const isWholeToothOnly = WHOLE_TOOTH_ONLY_SET.has(conditionType);

	const handleSelectCondition = (code) => {
		setConditionType(code);
		if (WHOLE_TOOTH_ONLY_SET.has(code)) {
			setSurfaces([]);
		}
	};

	const handleProcedureChange = (nextId) => {
		setProcedureId(nextId);
		if (!nextId) return;
		const proc = procedures.find((p) => String(p.id) === nextId);
		if (proc && proc.default_price !== null && proc.default_price !== undefined) {
			setPriceInput(String(Number(proc.default_price)));
			setPriceError("");
		}
	};

	const handleSubmit = (e) => {
		e.preventDefault();
		const parsedPrice = parseOptionalPriceUsd(priceInput);
		if (!parsedPrice.valid) {
			setPriceError(parsedPrice.error);
			return;
		}
		setPriceError("");

		const payload = {
			condition_type: conditionType,
			record_status: recordStatus,
			surfaces: normalizeSurfacesClient(surfaces, conditionType),
			procedure_id: procedureId ? Number(procedureId) : null,
			estimated_price_usd: parsedPrice.value,
			appointment_id: appointmentId ? Number(appointmentId) : null,
			notes: notes.trim() ? notes.trim() : null,
		};

		if (isAdmin) {
			payload.doctor_id = doctorId ? Number(doctorId) : null;
		}

		mutation.mutate(payload);
	};

	return (
		<Modal
			isOpen={isOpen}
			onClose={onClose}
			title={`تعديل سجل السن ${record.tooth_number}`}
			subtitle={toothMeta?.nameAr || ""}
			size="lg"
			footer={
				<>
					<button
						type="button"
						onClick={onClose}
						disabled={mutation.isPending}
						className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
					>
						إلغاء
					</button>
					<button
						type="submit"
						form="edit-tooth-record-form"
						disabled={mutation.isPending}
						className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700 disabled:opacity-60"
					>
						{mutation.isPending ? (
							<Loader2 className="h-3.5 w-3.5 animate-spin" />
						) : (
							<Save className="h-3.5 w-3.5" />
						)}
						<span>حفظ التعديلات</span>
					</button>
				</>
			}
		>
			<form id="edit-tooth-record-form" onSubmit={handleSubmit} className="space-y-4">
				{/* 12 Clinical Conditions */}
				<div>
					<label className="mb-1.5 block text-xs font-bold text-slate-700">
						الحالة السريرية
					</label>
					<div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
						{TOOTH_CONDITIONS_META.map((cond) => {
							const active = conditionType === cond.code;
							return (
								<button
									key={cond.code}
									type="button"
									onClick={() => handleSelectCondition(cond.code)}
									className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-right text-[11px] font-semibold transition ${
										active
											? cond.activeBtnClass
											: "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
									}`}
								>
									<span className={`h-2 w-2 shrink-0 rounded-full ${cond.dotClass}`} />
									<span className="truncate">{cond.short_ar}</span>
								</button>
							);
						})}
					</div>
				</div>

				{/* Record Status */}
				<div>
					<label className="mb-1.5 block text-xs font-bold text-slate-700">
						حالة السجل
					</label>
					<div className="grid grid-cols-3 gap-2">
						{WRITABLE_RECORD_STATUSES.map((st) => {
							const active = recordStatus === st.code;
							return (
								<button
									key={st.code}
									type="button"
									onClick={() => setRecordStatus(st.code)}
									className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
										active
											? st.activeBtnClass
											: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
									}`}
								>
									{st.label_ar}
								</button>
							);
						})}
					</div>
				</div>

				{/* Interactive 5-Surface Selector */}
				<SurfaceSelectorSvg
					toothNumber={record.tooth_number}
					selectedSurfaces={surfaces}
					onChange={setSurfaces}
					disabled={isWholeToothOnly}
				/>

				{/* Procedure & Price */}
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<div>
						<label
							htmlFor="edit-procedure-id"
							className="mb-1.5 block text-xs font-bold text-slate-700"
						>
							الإجراء العلاجي (اختياري)
						</label>
						<select
							id="edit-procedure-id"
							value={procedureId}
							onChange={(e) => handleProcedureChange(e.target.value)}
							className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 transition outline-none focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
						>
							<option value="">بدون إجراء محدد</option>
							{procedures.map((proc) => (
								<option key={proc.id} value={String(proc.id)}>
									[{proc.category}] {proc.name} ({formatUsdAmount(proc.default_price)})
								</option>
							))}
						</select>
					</div>

					<div>
						<label
							htmlFor="edit-price-usd"
							className="mb-1.5 block text-xs font-bold text-slate-700"
						>
							السعر التقديري (USD)
						</label>
						<input
							id="edit-price-usd"
							type="number"
							min="0"
							step="0.01"
							dir="ltr"
							value={priceInput}
							onChange={(e) => {
								setPriceInput(e.target.value);
								if (priceError) setPriceError("");
							}}
							placeholder="اختياري — تلقائي عند وجود إجراء"
							className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 transition outline-none placeholder:text-right placeholder:font-normal placeholder:text-slate-400 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
						/>
						{priceError && <p className="mt-1 text-[11px] font-medium text-rose-600">{priceError}</p>}
					</div>
				</div>

				{/* Doctor (Admin only) & Appointment */}
				<div className={`grid grid-cols-1 gap-3 ${isAdmin ? "sm:grid-cols-2" : ""}`}>
					{isAdmin && (
						<div>
							<label
								htmlFor="edit-doctor-id"
								className="mb-1.5 block text-xs font-bold text-slate-700"
							>
								الطبيب المعالج
							</label>
							<select
								id="edit-doctor-id"
								value={doctorId}
								onChange={(e) => setDoctorId(e.target.value)}
								className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 transition outline-none focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
							>
								<option value="">بدون تحديد طبيب</option>
								{doctors.map((doc) => (
									<option key={doc.id} value={String(doc.id)}>
										د. {doc.full_name}
									</option>
								))}
							</select>
						</div>
					)}

					<div>
						<label
							htmlFor="edit-appointment-id"
							className="mb-1.5 block text-xs font-bold text-slate-700"
						>
							ربط بموعد (اختياري)
						</label>
						<select
							id="edit-appointment-id"
							value={appointmentId}
							onChange={(e) => setAppointmentId(e.target.value)}
							className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 transition outline-none focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
						>
							<option value="">بدون ربط بموعد</option>
							{appointments.map((appt) => (
								<option key={appt.id} value={String(appt.id)}>
									{appt.appointment_date} | {String(appt.start_time || "").slice(0, 5)} — د.{" "}
									{appt.doctor?.full_name || `#${appt.doctor_id}`}
								</option>
							))}
						</select>
					</div>
				</div>

				{/* Notes */}
				<div>
					<label htmlFor="edit-notes" className="mb-1.5 block text-xs font-bold text-slate-700">
						ملاحظات سريرية
					</label>
					<textarea
						id="edit-notes"
						rows={2}
						maxLength={5000}
						value={notes}
						onChange={(e) => setNotes(e.target.value)}
						placeholder="أضف وصفاً سريرياً أو ملاحظات متابعة..."
						className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
					/>
				</div>
			</form>
		</Modal>
	);
}
