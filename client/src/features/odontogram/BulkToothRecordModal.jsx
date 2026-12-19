import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Layers, Loader2, X } from "lucide-react";
import { bulkCreateToothRecords } from "../../shared/api/odontogramApi";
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

export default function BulkToothRecordModal({
	isOpen,
	onClose,
	patientId,
	toothNumbers = [],
	onChangeToothNumbers,
	procedures = [],
	doctors = [],
	appointments = [],
	isAdmin = false,
	currentUser = null,
	onSuccess,
}) {
	const toast = useToast();

	const [conditionType, setConditionType] = useState("CARIES");
	const [recordStatus, setRecordStatus] = useState("PLANNED");
	const [surfaces, setSurfaces] = useState([]);
	const [procedureId, setProcedureId] = useState("");
	const [priceInput, setPriceInput] = useState("");
	const [doctorId, setDoctorId] = useState("");
	const [appointmentId, setAppointmentId] = useState("");
	const [notes, setNotes] = useState("");
	const [priceError, setPriceError] = useState("");

	useEffect(() => {
		if (!isOpen) return;
		setConditionType("CARIES");
		setRecordStatus("PLANNED");
		setSurfaces([]);
		setProcedureId("");
		setPriceInput("");
		setDoctorId("");
		setAppointmentId("");
		setNotes("");
		setPriceError("");
	}, [isOpen]);

	const mutation = useMutation({
		mutationFn: (payload) => bulkCreateToothRecords(payload),
		onSuccess: async (res) => {
			const count = res?.count ?? toothNumbers.length;
			toast.success(`تم تسجيل الحالة على ${count} سن بنجاح`);
			await onSuccess?.();
			onClose?.();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تطبيق الحالة على الأسنان المحددة"));
		},
	});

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

	const handleRemoveTooth = (num) => {
		onChangeToothNumbers?.(toothNumbers.filter((n) => n !== num));
	};

	const handleSubmit = (e) => {
		e.preventDefault();
		if (toothNumbers.length === 0) {
			toast.error("يجب اختيار سن واحد على الأقل");
			return;
		}
		const parsedPrice = parseOptionalPriceUsd(priceInput);
		if (!parsedPrice.valid) {
			setPriceError(parsedPrice.error);
			return;
		}
		setPriceError("");

		const payload = {
			patient_id: Number(patientId),
			tooth_numbers: toothNumbers,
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
			title={`تطبيق جماعي على ${toothNumbers.length} سن`}
			subtitle="يتم إنشاء سجل مستقل لكل سن محدد ضمن معاملة قاعدة بيانات واحدة"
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
						form="bulk-tooth-record-form"
						disabled={mutation.isPending || toothNumbers.length === 0}
						className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-55"
					>
						{mutation.isPending ? (
							<Loader2 className="h-3.5 w-3.5 animate-spin" />
						) : (
							<Layers className="h-3.5 w-3.5" />
						)}
						<span>تطبيق على {toothNumbers.length} سن</span>
					</button>
				</>
			}
		>
			<form id="bulk-tooth-record-form" onSubmit={handleSubmit} className="space-y-4">
				{/* Selected Teeth Chips */}
				<div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3">
					<p className="mb-2 text-xs font-bold text-indigo-900">
						الأسنان المستهدفة ({toothNumbers.length})
					</p>
					{toothNumbers.length === 0 ? (
						<p className="text-xs text-rose-600">لم يبقَ أي سن محدد.</p>
					) : (
						<div className="flex flex-wrap gap-1.5">
							{toothNumbers.map((num) => (
								<span
									key={num}
									title={getToothMeta(num)?.nameAr || `#${num}`}
									className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-indigo-800"
								>
									<span className="font-mono">{num}</span>
									<span className="hidden text-[10px] font-medium text-slate-500 sm:inline">
										{getToothMeta(num)?.nameAr}
									</span>
									<button
										type="button"
										onClick={() => handleRemoveTooth(num)}
										aria-label={`إزالة السن ${num}`}
										className="rounded-full p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
									>
										<X className="h-3 w-3" />
									</button>
								</span>
							))}
						</div>
					)}
				</div>

				{/* 12 Conditions */}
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
						حالة السجلات الجديدة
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

				{/* Surfaces Selector */}
				<SurfaceSelectorSvg
					toothNumber={null}
					selectedSurfaces={surfaces}
					onChange={setSurfaces}
					disabled={isWholeToothOnly}
				/>

				{/* Procedure & Price per tooth */}
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<div>
						<label
							htmlFor="bulk-procedure-id"
							className="mb-1.5 block text-xs font-bold text-slate-700"
						>
							الإجراء العلاجي (اختياري)
						</label>
						<select
							id="bulk-procedure-id"
							value={procedureId}
							onChange={(e) => handleProcedureChange(e.target.value)}
							className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 transition outline-none focus:border-indigo-600 focus:ring-3 focus:ring-indigo-100"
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
							htmlFor="bulk-price-usd"
							className="mb-1.5 block text-xs font-bold text-slate-700"
						>
							السعر التقديري لكل سن (USD)
						</label>
						<input
							id="bulk-price-usd"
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
							className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 transition outline-none placeholder:text-right placeholder:font-normal placeholder:text-slate-400 focus:border-indigo-600 focus:ring-3 focus:ring-indigo-100"
						/>
						{priceError && <p className="mt-1 text-[11px] font-medium text-rose-600">{priceError}</p>}
					</div>
				</div>

				{/* Doctor & Appointment */}
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					{isAdmin ? (
						<div>
							<label
								htmlFor="bulk-doctor-id"
								className="mb-1.5 block text-xs font-bold text-slate-700"
							>
								الطبيب المعالج
							</label>
							<select
								id="bulk-doctor-id"
								value={doctorId}
								onChange={(e) => setDoctorId(e.target.value)}
								className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 transition outline-none focus:border-indigo-600 focus:ring-3 focus:ring-indigo-100"
							>
								<option value="">بدون تحديد طبيب</option>
								{doctors.map((doc) => (
									<option key={doc.id} value={String(doc.id)}>
										د. {doc.full_name}
									</option>
								))}
							</select>
						</div>
					) : (
						<div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
							<span>
								الطبيب المعالج:{" "}
								<strong className="text-slate-900">د. {currentUser?.full_name || "—"}</strong>
							</span>
						</div>
					)}

					<div>
						<label
							htmlFor="bulk-appointment-id"
							className="mb-1.5 block text-xs font-bold text-slate-700"
						>
							ربط بموعد (اختياري)
						</label>
						<select
							id="bulk-appointment-id"
							value={appointmentId}
							onChange={(e) => setAppointmentId(e.target.value)}
							className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 transition outline-none focus:border-indigo-600 focus:ring-3 focus:ring-indigo-100"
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
					<label htmlFor="bulk-notes" className="mb-1.5 block text-xs font-bold text-slate-700">
						ملاحظات سريرية مشتركة
					</label>
					<textarea
						id="bulk-notes"
						rows={2}
						maxLength={5000}
						value={notes}
						onChange={(e) => setNotes(e.target.value)}
						placeholder="ملاحظة تُضاف لجميع الأسنان المحددة..."
						className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-indigo-600 focus:ring-3 focus:ring-indigo-100"
					/>
				</div>
			</form>
		</Modal>
	);
}
