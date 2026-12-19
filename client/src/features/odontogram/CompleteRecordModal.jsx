import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Loader2 } from "lucide-react";
import { updateToothRecordStatus } from "../../shared/api/odontogramApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import {
	CONDITION_BY_CODE,
	ToothRecordStatus_COMPLETED,
	getToothMeta,
} from "./odontogramConstants";
import { formatUsdAmount, parseOptionalPriceUsd } from "./odontogramUtils";

export default function CompleteRecordModal({
	isOpen,
	onClose,
	record,
	appointments = [],
	onSuccess,
}) {
	const toast = useToast();
	const [priceInput, setPriceInput] = useState("");
	const [appointmentId, setAppointmentId] = useState("");
	const [notes, setNotes] = useState("");
	const [priceError, setPriceError] = useState("");

	useEffect(() => {
		if (!isOpen || !record) return;
		const initialPrice =
			record.estimated_price_usd !== null && record.estimated_price_usd !== undefined
				? String(record.estimated_price_usd)
				: record.procedure?.default_price !== null && record.procedure?.default_price !== undefined
					? String(record.procedure.default_price)
					: "";
		setPriceInput(initialPrice);
		setAppointmentId(record.appointment_id ? String(record.appointment_id) : "");
		setNotes(record.notes || "");
		setPriceError("");
	}, [isOpen, record]);

	const mutation = useMutation({
		mutationFn: (payload) => updateToothRecordStatus(record.id, payload),
		onSuccess: async () => {
			toast.success("تم تأكيد إنجاز البند العلاجي بنجاح");
			await onSuccess?.();
			onClose?.();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تحديث حالة البند إلى منجز"));
		},
	});

	if (!record) return null;

	const toothMeta = getToothMeta(record.tooth_number);
	const condMeta = CONDITION_BY_CODE[record.condition_type];

	const handleSubmit = (e) => {
		e.preventDefault();
		const parsedPrice = parseOptionalPriceUsd(priceInput);
		if (!parsedPrice.valid) {
			setPriceError(parsedPrice.error);
			return;
		}
		setPriceError("");

		mutation.mutate({
			record_status: ToothRecordStatus_COMPLETED,
			estimated_price_usd: parsedPrice.value,
			appointment_id: appointmentId ? Number(appointmentId) : null,
			notes: notes.trim() ? notes.trim() : null,
		});
	};

	return (
		<Modal
			isOpen={isOpen}
			onClose={onClose}
			title="تأكيد إنجاز الإجراء العلاجي"
			subtitle="يمكنك مراجعة السعر النهائي أو إضافة ملاحظة قبل التحويل إلى «منجز»"
			size="md"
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
						form="complete-record-form"
						disabled={mutation.isPending}
						className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
					>
						{mutation.isPending ? (
							<Loader2 className="h-3.5 w-3.5 animate-spin" />
						) : (
							<CheckCircle2 className="h-3.5 w-3.5" />
						)}
						<span>تأكيد الإنجاز ✓</span>
					</button>
				</>
			}
		>
			<form id="complete-record-form" onSubmit={handleSubmit} className="space-y-4">
				{/* Record Summary */}
				<div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div className="font-bold text-emerald-950">
							السن{" "}
							<span className="rounded bg-white px-1.5 py-0.5 font-mono text-emerald-800 shadow-2xs">
								{record.tooth_number}
							</span>{" "}
							— {toothMeta?.nameAr || `#${record.tooth_number}`}
						</div>
						<span className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
							{condMeta?.label_ar || record.condition_type}
						</span>
					</div>
					<div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-emerald-900">
						{Array.isArray(record.surfaces) && record.surfaces.length > 0 && (
							<span>
								الأسطح:{" "}
								<strong className="font-mono" dir="ltr">
									{record.surfaces.join(", ")}
								</strong>
							</span>
						)}
						{record.procedure?.name && (
							<span>
								الإجراء: <strong>{record.procedure.name}</strong> (
								<span dir="ltr">{formatUsdAmount(record.procedure.default_price)}</span>)
							</span>
						)}
					</div>
				</div>

				{/* Final Price USD */}
				<div>
					<label
						htmlFor="complete-price-usd"
						className="mb-1.5 block text-xs font-bold text-slate-700"
					>
						السعر النهائي بالدولار الأمريكي (USD)
					</label>
					<input
						id="complete-price-usd"
						type="number"
						min="0"
						step="0.01"
						dir="ltr"
						value={priceInput}
						onChange={(e) => {
							setPriceInput(e.target.value);
							if (priceError) setPriceError("");
						}}
						placeholder="اتركه فارغاً للاعتماد على السعر الافتراضي للإجراء"
						className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 transition outline-none placeholder:text-right placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-600 focus:ring-3 focus:ring-emerald-100"
					/>
					{priceError && <p className="mt-1 text-xs font-medium text-rose-600">{priceError}</p>}
					<p className="mt-1 text-[11px] text-slate-500">
						إذا تُرك الحقل فارغاً يُرسل <span className="font-mono">null</span> ليلتقط الخادم السعر الافتراضي تلقائياً عند وجود إجراء مرتبط.
					</p>
				</div>

				{/* Optional Appointment Link */}
				{appointments.length > 0 && (
					<div>
						<label
							htmlFor="complete-appointment-id"
							className="mb-1.5 block text-xs font-bold text-slate-700"
						>
							ربط بموعد (اختياري)
						</label>
						<select
							id="complete-appointment-id"
							value={appointmentId}
							onChange={(e) => setAppointmentId(e.target.value)}
							className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 transition outline-none focus:border-emerald-600 focus:ring-3 focus:ring-emerald-100"
						>
							<option value="">بدون ربط بموعد محدد</option>
							{appointments.map((appt) => (
								<option key={appt.id} value={String(appt.id)}>
									{appt.appointment_date} | {String(appt.start_time || "").slice(0, 5)} — د.{" "}
									{appt.doctor?.full_name || `#${appt.doctor_id}`}
									{appt.reason ? ` (${appt.reason})` : ""}
								</option>
							))}
						</select>
					</div>
				)}

				{/* Notes */}
				<div>
					<label
						htmlFor="complete-notes"
						className="mb-1.5 block text-xs font-bold text-slate-700"
					>
						ملاحظات الإنجاز (اختياري)
					</label>
					<textarea
						id="complete-notes"
						rows={3}
						maxLength={5000}
						value={notes}
						onChange={(e) => setNotes(e.target.value)}
						placeholder="تفاصيل المادة المستخدمة أو أي توصيات بعد الجلسة..."
						className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs leading-relaxed text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-emerald-600 focus:ring-3 focus:ring-emerald-100"
					/>
				</div>
			</form>
		</Modal>
	);
}
