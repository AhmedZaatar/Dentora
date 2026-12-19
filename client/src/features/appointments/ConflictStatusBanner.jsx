import { AlertCircle, AlertTriangle, CheckCircle2, Info, Loader2 } from "lucide-react";
import { formatTimeHHMM } from "./appointmentUtils";

export default function ConflictStatusBanner({
	isChecking = false,
	canCheck = false,
	hasHardConflict = false,
	conflicts = [],
	hasScheduleWarning = false,
	scheduleWarnings = [],
	scheduleNote = null,
	allowOutsideSchedule = false,
	onToggleOverride,
	errorMessage = null,
	idPrefix = "override-schedule",
}) {
	if (isChecking) {
		return (
			<div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-600">
				<Loader2 className="h-4 w-4 shrink-0 animate-spin text-teal-600" />
				<span>جاري التحقق من التوافر والتعارضات...</span>
			</div>
		);
	}

	if (hasHardConflict && conflicts.length > 0) {
		return (
			<div
				role="alert"
				className="rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-rose-950"
			>
				<div className="flex items-start gap-2.5">
					<AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
					<div className="min-w-0 flex-1 space-y-1.5">
						<p className="text-sm font-bold text-rose-900">
							يتعذر الحفظ لوجود تعارض صلب في الوقت
						</p>
						<ul className="space-y-1 text-xs leading-relaxed text-rose-800">
							{conflicts.map((conflict, idx) => {
								const range =
									conflict.start_time && conflict.end_time
										? `${formatTimeHHMM(conflict.start_time)}–${formatTimeHHMM(conflict.end_time)}`
										: "";
								const details = [
									conflict.patient?.full_name ? `المريض: ${conflict.patient.full_name}` : null,
									conflict.doctor?.full_name ? `د. ${conflict.doctor.full_name}` : null,
									conflict.clinic?.name ? conflict.clinic.name : null,
									range ? `(${range})` : null,
								]
									.filter(Boolean)
									.join(" • ");

								return (
									<li
										key={conflict.appointment_id || idx}
										className="rounded-lg bg-white/70 px-2.5 py-1.5 border border-rose-200/70"
									>
										<p className="font-semibold text-rose-900">{conflict.message}</p>
										{details && <p className="mt-0.5 text-[11px] text-rose-700">{details}</p>}
									</li>
								);
							})}
						</ul>
						<p className="text-[11px] font-medium text-rose-700">
							يرجى تغيير الوقت أو الطبيب أو العيادة للمتابعة.
						</p>
					</div>
				</div>
			</div>
		);
	}

	if (hasScheduleWarning && scheduleWarnings.length > 0) {
		const checkboxId = `${idPrefix}-allow-outside`;
		return (
			<div
				role="alert"
				className="rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-amber-950"
			>
				<div className="flex items-start gap-2.5">
					<AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
					<div className="min-w-0 flex-1 space-y-2">
						<p className="text-sm font-bold text-amber-900">
							تنبيه جدول الدوام (يتطلب تأكيداً صريحاً)
						</p>
						<ul className="space-y-1 text-xs leading-relaxed text-amber-900">
							{scheduleWarnings.map((warning, idx) => (
								<li key={`${warning.code || "w"}-${idx}`} className="font-medium">
									• {warning.message}
								</li>
							))}
						</ul>

						<label
							htmlFor={checkboxId}
							className={`mt-2 flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
								allowOutsideSchedule
									? "border-amber-500 bg-amber-100/90 text-amber-950"
									: "border-amber-300 bg-white/80 text-amber-900 hover:bg-amber-100/50"
							}`}
						>
							<input
								id={checkboxId}
								type="checkbox"
								checked={Boolean(allowOutsideSchedule)}
								onChange={(e) => onToggleOverride?.(e.target.checked)}
								className="h-4 w-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
							/>
							<span>تجاوز جدول الدوام وحفظ الموعد كحالة استثنائية</span>
						</label>
					</div>
				</div>
			</div>
		);
	}

	if (errorMessage) {
		return (
			<div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
				<AlertCircle className="h-4 w-4 shrink-0" />
				<span>{errorMessage}</span>
			</div>
		);
	}

	if (!canCheck) {
		return null;
	}

	if (scheduleNote?.code === "UNCONFIGURED") {
		return (
			<div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
				<Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
				<div>
					<p className="font-semibold">لا يوجد تعارض في الوقت.</p>
					<p className="mt-0.5 text-sky-700">
						لم يُضبط جدول دوام لهذا الطبيب بعد — الحجز متاح بشكل طبيعي.
					</p>
				</div>
			</div>
		);
	}

	return (
		<div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
			<CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
			<span>الوقت متاح وضمن جدول الدوام ولا يوجد أي تعارض.</span>
		</div>
	);
}
