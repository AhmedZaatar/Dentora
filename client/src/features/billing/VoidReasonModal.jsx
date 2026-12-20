import { useEffect, useState } from "react";
import { AlertTriangle, Ban, Loader2 } from "lucide-react";
import Modal from "../../shared/components/Modal";

export default function VoidReasonModal({
	isOpen,
	onClose,
	targetType = "invoice", // "invoice" | "payment"
	targetLabel = "",
	summaryText = "",
	isSubmitting = false,
	serverError = "",
	onConfirm,
	zIndexClass = "z-[60]",
}) {
	const [reason, setReason] = useState("");
	const [localError, setLocalError] = useState("");

	useEffect(() => {
		if (!isOpen) return;
		setReason("");
		setLocalError("");
	}, [isOpen]);

	const isInvoice = targetType === "invoice";
	const title = isInvoice ? "تأكيد إلغاء الفاتورة (VOID)" : "تأكيد إلغاء الحركة المالية (VOID)";

	const handleSubmit = (event) => {
		event.preventDefault();
		const trimmed = reason.trim();
		if (trimmed.length < 2) {
			setLocalError("يرجى كتابة سبب إلغاء واضح (حرفان على الأقل).");
			return;
		}
		if (trimmed.length > 255) {
			setLocalError("سبب الإلغاء طويل جداً (الحد الأقصى 255 حرفاً).");
			return;
		}
		setLocalError("");
		onConfirm?.(trimmed);
	};

	return (
		<Modal
			isOpen={isOpen}
			onClose={isSubmitting ? undefined : onClose}
			title={title}
			subtitle={targetLabel ? `العنصر المحدد: ${targetLabel}` : undefined}
			size="md"
			zIndexClass={zIndexClass}
			footer={
				<>
					<button
						type="button"
						onClick={onClose}
						disabled={isSubmitting}
						className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
					>
						تراجع
					</button>
					<button
						type="submit"
						form="void-reason-form"
						disabled={isSubmitting}
						className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-60"
					>
						{isSubmitting ? (
							<Loader2 className="h-3.5 w-3.5 animate-spin" />
						) : (
							<Ban className="h-3.5 w-3.5" />
						)}
						<span>{isInvoice ? "تأكيد إلغاء الفاتورة" : "تأكيد إلغاء الدفعة"}</span>
					</button>
				</>
			}
		>
			<form id="void-reason-form" onSubmit={handleSubmit} noValidate className="space-y-4">
				<div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs leading-relaxed text-rose-950">
					<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
						<AlertTriangle className="h-4.5 w-4.5" />
					</div>
					<div className="space-y-1">
						<p className="font-bold text-rose-900">تحذير محاسبي — إجراء غير قابل للتراجع</p>
						<p>
							{isInvoice
								? "سيتم وسم هذه الفاتورة كملغاة (VOID) وتصفير الرصيد المتبقي عليها مع حفظها في السجل المحاسبي لأغراض التدقيق."
								: "سيتم وسم هذا الإيصال كملغى (VOID) وإعادة احتساب رصيد الفاتورة المرتبطة ودفتر حساب المريض والصندوق فوراً."}
						</p>
						{summaryText && (
							<p className="pt-1 font-semibold text-rose-900">{summaryText}</p>
						)}
					</div>
				</div>

				<div>
					<div className="mb-1.5 flex items-center justify-between">
						<label htmlFor="void-reason-input" className="text-xs font-bold text-slate-800">
							سبب الإلغاء المحاسبي <span className="text-rose-600">*</span>
						</label>
						<span className="font-mono text-[11px] text-slate-400" dir="ltr">
							{reason.trim().length}/255
						</span>
					</div>
					<textarea
						id="void-reason-input"
						rows={3}
						maxLength={255}
						autoFocus
						value={reason}
						onChange={(e) => {
							setReason(e.target.value);
							if (localError) setLocalError("");
						}}
						placeholder={
							isInvoice
								? "مثال: إدخال خاطئ في بنود الفاتورة وإصدار فاتورة بديلة..."
								: "مثال: خطأ في تحديد العملة أو مبلغ الإيصال..."
						}
						className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-rose-500 focus:ring-3 focus:ring-rose-100"
					/>
					{(localError || serverError) && (
						<p className="mt-1.5 text-xs font-semibold text-rose-600">
							{localError || serverError}
						</p>
					)}
				</div>
			</form>
		</Modal>
	);
}
