import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
	Ban,
	CheckCircle2,
	Clock,
	History,
	Loader2,
	Pencil,
	PlusCircle,
	RefreshCw,
	Trash2,
	UserRound,
	X,
} from "lucide-react";
import { createToothRecord } from "../../shared/api/odontogramApi";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import SurfaceSelectorSvg from "./SurfaceSelectorSvg";
import {
	CONDITION_BY_CODE,
	Dentition_PRIMARY,
	STATUS_BY_CODE,
	TOOTH_CONDITIONS_META,
	ToothRecordStatus_CANCELLED,
	ToothRecordStatus_COMPLETED,
	ToothRecordStatus_PLANNED,
	WHOLE_TOOTH_ONLY_SET,
	WRITABLE_RECORD_STATUSES,
	getToothMeta,
} from "./odontogramConstants";
import {
	formatClinicalDateTime,
	formatUsdAmount,
	normalizeSurfacesClient,
	parseOptionalPriceUsd,
} from "./odontogramUtils";

export default function ToothInspectorPanel({
	patientId,
	toothNumber,
	clickedSurfaceSignal = null,
	historyData = null,
	isHistoryLoading = false,
	isHistoryError = false,
	historyError = null,
	onRetryHistory,
	canWrite = false,
	isAdmin = false,
	isDoctor = false,
	currentUser = null,
	procedures = [],
	doctors = [],
	appointments = [],
	onClose,
	onRecordCreated,
	onCompleteRecord,
	onEditRecord,
	onCancelRecord,
	onDeleteRecord,
}) {
	const toast = useToast();
	const meta = getToothMeta(toothNumber);

	const [conditionType, setConditionType] = useState("CARIES");
	const [recordStatus, setRecordStatus] = useState("EXISTING");
	const [surfaces, setSurfaces] = useState([]);
	const [procedureId, setProcedureId] = useState("");
	const [priceInput, setPriceInput] = useState("");
	const [doctorId, setDoctorId] = useState("");
	const [appointmentId, setAppointmentId] = useState("");
	const [notes, setNotes] = useState("");
	const [priceError, setPriceError] = useState("");

	// Reset local form surfaces cleanly when switching teeth
	useEffect(() => {
		setSurfaces([]);
		setPriceError("");
	}, [toothNumber]);

	// Mirror clicked surface from the SVG odontogram straight into the enlarged selector
	useEffect(() => {
		if (!clickedSurfaceSignal || clickedSurfaceSignal.toothNumber !== toothNumber) return;
		const { surface } = clickedSurfaceSignal;
		if (!surface) return;

		setConditionType((prev) => (WHOLE_TOOTH_ONLY_SET.has(prev) ? "CARIES" : prev));
		setSurfaces((prev) => {
			const next = new Set(prev);
			if (next.has(surface)) {
				next.delete(surface);
			} else {
				next.add(surface);
			}
			return Array.from(next);
		});
	}, [clickedSurfaceSignal, toothNumber]);

	const createMutation = useMutation({
		mutationFn: (payload) => createToothRecord(payload),
		onSuccess: async () => {
			toast.success(`تم تسجيل الحالة على السن ${toothNumber} بنجاح`);
			setSurfaces([]);
			setProcedureId("");
			setPriceInput("");
			setNotes("");
			setPriceError("");
			await onRecordCreated?.();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر إضافة سجل السن"));
		},
	});

	if (!meta) return null;

	const isWholeToothOnly = WHOLE_TOOTH_ONLY_SET.has(conditionType);
	const historyRecords = Array.isArray(historyData?.records) ? historyData.records : [];

	const handleSelectCondition = (code) => {
		setConditionType(code);
		if (WHOLE_TOOTH_ONLY_SET.has(code)) {
			setSurfaces([]);
		}
	};

	const handleProcedureChange = (nextId) => {
		setProcedureId(nextId);
		if (!nextId) {
			return;
		}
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
			patient_id: Number(patientId),
			tooth_number: Number(toothNumber),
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

		createMutation.mutate(payload);
	};

	return (
		<aside className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
			{/* Header */}
			<div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-gradient-to-l from-teal-50 via-white to-white px-4 py-3.5">
				<div className="flex items-start gap-3 min-w-0">
					<div
						className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-mono text-base font-extrabold shadow-xs ${
							meta.dentition === Dentition_PRIMARY
								? "border border-amber-300 bg-amber-100 text-amber-900"
								: "border border-teal-200 bg-teal-600 text-white"
						}`}
					>
						{meta.number}
					</div>
					<div className="min-w-0">
						<h3 className="text-sm font-bold leading-snug text-slate-900">
							{meta.nameAr} — <span className="font-mono">{meta.number}</span>
						</h3>
						<p className="mt-0.5 text-[11px] font-medium text-slate-500">
							{meta.quadrantLabelAr}
						</p>
					</div>
				</div>
				<button
					type="button"
					onClick={onClose}
					aria-label="إغلاق لوحة فحص السن"
					className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
				>
					<X className="h-4.5 w-4.5" />
				</button>
			</div>

			<div className="max-h-[calc(100vh-14rem)] space-y-5 overflow-y-auto p-4">
				{/* Quick Clinical Entry Form (Admin & Doctor + active patient only) */}
				{canWrite && (
					<form onSubmit={handleSubmit} className="space-y-3.5 border-b border-slate-200 pb-5">
						<div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
							<PlusCircle className="h-4 w-4 text-teal-600" />
							<span>تسجيل حالة / خطة علاجية سريعة</span>
						</div>

						{/* 12 Conditions Grid */}
						<div className="grid grid-cols-3 gap-1.5">
							{TOOTH_CONDITIONS_META.map((cond) => {
								const active = conditionType === cond.code;
								return (
									<button
										key={cond.code}
										type="button"
										onClick={() => handleSelectCondition(cond.code)}
										className={`flex items-center gap-1.5 rounded-xl border px-2 py-1.5 text-right text-[11px] font-semibold transition ${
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

						{/* Status Segmented Control */}
						<div className="grid grid-cols-3 gap-1.5">
							{WRITABLE_RECORD_STATUSES.map((st) => {
								const active = recordStatus === st.code;
								return (
									<button
										key={st.code}
										type="button"
										onClick={() => setRecordStatus(st.code)}
										className={`rounded-xl border px-2 py-1.5 text-[11px] font-bold transition ${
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

						{/* Enlarged 5-Surface Interactive Picker */}
						<SurfaceSelectorSvg
							toothNumber={toothNumber}
							selectedSurfaces={surfaces}
							onChange={setSurfaces}
							disabled={isWholeToothOnly}
						/>

						{/* Optional Procedure & Price USD */}
						<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
							<div>
								<label
									htmlFor="inspector-procedure-id"
									className="mb-1 block text-[11px] font-bold text-slate-700"
								>
									إجراء من الدليل (اختياري)
								</label>
								<select
									id="inspector-procedure-id"
									value={procedureId}
									onChange={(e) => handleProcedureChange(e.target.value)}
									className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 transition outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
								>
									<option value="">بدون إجراء</option>
									{procedures.map((proc) => (
										<option key={proc.id} value={String(proc.id)}>
											[{proc.category}] {proc.name} ({formatUsdAmount(proc.default_price)})
										</option>
									))}
								</select>
							</div>

							<div>
								<label
									htmlFor="inspector-price-usd"
									className="mb-1 block text-[11px] font-bold text-slate-700"
								>
									السعر التقديري ($)
								</label>
								<input
									id="inspector-price-usd"
									type="number"
									min="0"
									step="0.01"
									dir="ltr"
									value={priceInput}
									onChange={(e) => {
										setPriceInput(e.target.value);
										if (priceError) setPriceError("");
									}}
									placeholder="تلقائي / اختياري"
									className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 transition outline-none placeholder:text-right placeholder:font-normal placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
								/>
								{priceError && (
									<p className="mt-1 text-[10px] font-medium text-rose-600">{priceError}</p>
								)}
							</div>
						</div>

						{/* Doctor (Admin only) & Appointment */}
						<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
							{isAdmin ? (
								<div>
									<label
										htmlFor="inspector-doctor-id"
										className="mb-1 block text-[11px] font-bold text-slate-700"
									>
										الطبيب المعالج
									</label>
									<select
										id="inspector-doctor-id"
										value={doctorId}
										onChange={(e) => setDoctorId(e.target.value)}
										className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 transition outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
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
								<div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">
									<UserRound className="h-3.5 w-3.5 shrink-0 text-teal-600" />
									<span className="truncate">
										الطبيب: <strong className="text-slate-800">د. {currentUser?.full_name || "—"}</strong>
									</span>
								</div>
							)}

							<div>
								<label
									htmlFor="inspector-appointment-id"
									className="mb-1 block text-[11px] font-bold text-slate-700"
								>
									ربط بموعد (اختياري)
								</label>
								<select
									id="inspector-appointment-id"
									value={appointmentId}
									onChange={(e) => setAppointmentId(e.target.value)}
									className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 transition outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
								>
									<option value="">بدون ربط</option>
									{appointments.map((appt) => (
										<option key={appt.id} value={String(appt.id)}>
											{appt.appointment_date} ({String(appt.start_time || "").slice(0, 5)})
										</option>
									))}
								</select>
							</div>
						</div>

						{/* Notes */}
						<div>
							<label
								htmlFor="inspector-notes"
								className="mb-1 block text-[11px] font-bold text-slate-700"
							>
								ملاحظات سريرية
							</label>
							<textarea
								id="inspector-notes"
								rows={2}
								maxLength={5000}
								value={notes}
								onChange={(e) => setNotes(e.target.value)}
								placeholder="ملاحظة سريرية سريعة..."
								className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
							/>
						</div>

						<button
							type="submit"
							disabled={createMutation.isPending}
							className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700 disabled:opacity-60"
						>
							{createMutation.isPending ? (
								<Loader2 className="h-4 w-4 animate-spin" />
							) : (
								<PlusCircle className="h-4 w-4" />
							)}
							<span>إضافة السجل للسن {toothNumber}</span>
						</button>
					</form>
				)}

				{/* Complete Chronological Tooth History */}
				<div className="space-y-3">
					<div className="flex items-center justify-between gap-2">
						<div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
							<History className="h-4 w-4 text-slate-500" />
							<span>تاريخ السن الكامل ({historyRecords.length})</span>
						</div>
					</div>

					{isHistoryLoading ? (
						<div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
							<Loader2 className="h-4 w-4 animate-spin text-teal-600" />
							<span>جاري تحميل تاريخ السن...</span>
						</div>
					) : isHistoryError ? (
						<div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-5 text-center">
							<p className="text-xs font-semibold text-rose-700">
								{extractErrorMessage(historyError, "تعذر تحميل تاريخ السن")}
							</p>
							<button
								type="button"
								onClick={onRetryHistory}
								className="mt-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
							>
								<RefreshCw className="h-3 w-3" />
								<span>إعادة المحاولة</span>
							</button>
						</div>
					) : historyRecords.length === 0 ? (
						<div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center">
							<p className="text-xs font-medium text-slate-500">
								لا توجد سجلات سريرية مسجلة لهذا السن بعد.
							</p>
						</div>
					) : (
						<div className="space-y-2.5">
							{historyRecords.map((rec) => {
								const condMeta = CONDITION_BY_CODE[rec.condition_type];
								const statusMeta = STATUS_BY_CODE[rec.record_status];
								const isCancelled = rec.record_status === ToothRecordStatus_CANCELLED;
								const isPlanned = rec.record_status === ToothRecordStatus_PLANNED;
								const isCompleted = rec.record_status === ToothRecordStatus_COMPLETED;
								const canDeleteThis = canWrite && !(isDoctor && isCompleted);

								return (
									<div
										key={rec.id}
										className={`rounded-xl border p-3 text-xs transition ${
											isCancelled
												? "border-slate-200 bg-slate-50 opacity-65"
												: isPlanned
													? "border-amber-200 bg-amber-50/35"
													: isCompleted
														? "border-emerald-200 bg-emerald-50/25"
														: "border-slate-200 bg-white"
										}`}
									>
										<div className="flex flex-wrap items-center justify-between gap-1.5">
											<div className="flex flex-wrap items-center gap-1.5">
												<span
													className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
														condMeta?.badgeClass || "border-slate-200 bg-slate-50 text-slate-700"
													}`}
												>
													<span className={`h-1.5 w-1.5 rounded-full ${condMeta?.dotClass || "bg-slate-400"}`} />
													<span>{condMeta?.label_ar || rec.condition_type}</span>
												</span>
												<span
													className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
														statusMeta?.badgeClass || "border-slate-200 bg-slate-100 text-slate-600"
													}`}
												>
													{statusMeta?.label_ar || rec.record_status}
												</span>
											</div>

											{rec.estimated_price_usd !== null && rec.estimated_price_usd !== undefined && (
												<span className="font-mono text-[11px] font-bold text-teal-700" dir="ltr">
													{formatUsdAmount(rec.estimated_price_usd)}
												</span>
											)}
										</div>

										<div className="mt-2 space-y-1 text-[11px] text-slate-600">
											{Array.isArray(rec.surfaces) && rec.surfaces.length > 0 && (
												<p>
													الأسطح:{" "}
													<span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-800" dir="ltr">
														{rec.surfaces.join(" · ")}
													</span>
												</p>
											)}
											{rec.procedure?.name && (
												<p>
													الإجراء: <strong className="text-slate-800">{rec.procedure.name}</strong>
												</p>
											)}
											{rec.doctor?.full_name && (
												<p>
													الطبيب: <strong className="text-slate-800">د. {rec.doctor.full_name}</strong>
												</p>
											)}
											{rec.notes && (
												<p className="whitespace-pre-wrap rounded-lg bg-slate-50 px-2.5 py-1.5 text-slate-700">
													{rec.notes}
												</p>
											)}
											<p className="inline-flex items-center gap-1 text-[10px] text-slate-400">
												<Clock className="h-3 w-3" />
												<span>
													{isCompleted && rec.completed_at
														? `أُنجز في ${formatClinicalDateTime(rec.completed_at)}`
														: `سُجّل في ${formatClinicalDateTime(rec.created_at)}`}
												</span>
											</p>
										</div>

										{/* Action Buttons (Admin & Doctor + active patient only) */}
										{canWrite && (
											<div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2">
												{isPlanned && (
													<button
														type="button"
														onClick={() => onCompleteRecord?.(rec)}
														className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white transition hover:bg-emerald-700"
													>
														<CheckCircle2 className="h-3 w-3" />
														<span>إنجاز ✓</span>
													</button>
												)}

												<button
													type="button"
													disabled={isCancelled}
													title={isCancelled ? "لا يمكن تعديل سجل ملغى" : "تعديل السجل"}
													onClick={() => onEditRecord?.(rec)}
													className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-40"
												>
													<Pencil className="h-3 w-3" />
													<span>تعديل</span>
												</button>

												{!isCancelled && (
													<button
														type="button"
														onClick={() => onCancelRecord?.(rec)}
														className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800 transition hover:bg-amber-100"
													>
														<Ban className="h-3 w-3" />
														<span>إلغاء</span>
													</button>
												)}

												{canDeleteThis && (
													<button
														type="button"
														onClick={() => onDeleteRecord?.(rec)}
														className="mr-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700 transition hover:bg-rose-100"
													>
														<Trash2 className="h-3 w-3" />
														<span>حذف</span>
													</button>
												)}
											</div>
										)}
									</div>
								);
							})}
						</div>
					)}
				</div>
			</div>
		</aside>
	);
}
