import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	AlertTriangle,
	ArrowDownLeft,
	ArrowUpRight,
	Calculator,
	CheckCircle2,
	Coins,
	FileText,
	Loader2,
	Search,
	Sparkles,
	User,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { createPayment, getInvoices, getPatientLedger } from "../../shared/api/billingApi";
import { getClinics } from "../../shared/api/clinicsApi";
import { getCurrencies } from "../../shared/api/currenciesApi";
import { getPatients } from "../../shared/api/patientsApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import useDebounce from "../../shared/hooks/useDebounce";
import { getTodayLocal } from "../appointments/appointmentUtils";
import {
	ALL_PAYMENT_METHODS,
	InvoiceStatus_VOID,
	OPEN_INVOICE_STATUSES,
	PaymentMethod_CASH,
	PaymentType_PAYMENT,
	PaymentType_REFUND,
	centsToNumber,
	computeFullRemainingInCurrency,
	computePaymentConversionPreview,
	formatOriginalAmount,
	formatSnapshotRate,
	formatUsd,
	getPaymentMethodMeta,
	invalidateBillingAndClinicalQueries,
	toCents,
} from "./billingUtils";

const INPUT_CLASS =
	"w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-3 focus:ring-teal-100 disabled:bg-slate-50 disabled:text-slate-500";

export default function PaymentModal({
	isOpen,
	onClose,
	initialType = PaymentType_PAYMENT,
	lockedPatient = null,
	lockedInvoice = null,
	onSuccess,
	zIndexClass = "z-50",
}) {
	const { user, system, canApi } = useAuth();
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const canCreateRefund = canApi("api/billing", "createRefund");
	const queryClient = useQueryClient();
	const toast = useToast();

	const [paymentType, setPaymentType] = useState(PaymentType_PAYMENT);
	const [selectedPatient, setSelectedPatient] = useState(null);
	const [patientSearch, setPatientSearch] = useState("");
	const [isPatientDropdownOpen, setIsPatientDropdownOpen] = useState(false);

	const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
	const [currencyCode, setCurrencyCode] = useState("USD");
	const [amountOriginal, setAmountOriginal] = useState("");
	const [paymentMethod, setPaymentMethod] = useState(PaymentMethod_CASH);
	const [clinicId, setClinicId] = useState("");
	const [paymentDate, setPaymentDate] = useState(getTodayLocal());
	const [notes, setNotes] = useState("");
	const [formError, setFormError] = useState("");

	const dropdownRef = useRef(null);

	// Active Currencies
	const { data: currenciesData } = useQuery({
		queryKey: ["currencies", { is_active: "true" }],
		queryFn: () => getCurrencies({ is_active: "true" }),
		enabled: isOpen && canApi("api/currencies", "get"),
		staleTime: 60_000,
	});

	const activeCurrencies = useMemo(() => {
		const list = Array.isArray(currenciesData)
			? currenciesData.filter((c) => c?.is_active !== false)
			: [];
		if (!list.some((c) => c.code === "USD" || c.is_base)) {
			return [
				{
					code: "USD",
					name_ar: "دولار أمريكي",
					symbol: "$",
					exchange_rate_to_usd: 1,
					is_base: true,
					is_active: true,
				},
				...list,
			];
		}
		return list;
	}, [currenciesData]);

	// Active Clinics (only when multi-clinic and no inherited invoice clinic)
	const { data: clinicsData } = useQuery({
		queryKey: ["clinics", "active"],
		queryFn: () => getClinics({ is_active: "true" }),
		enabled: isOpen && isMultiClinic && canApi("api/clinics", "get"),
		staleTime: 60_000,
	});

	const activeClinics = useMemo(
		() => (Array.isArray(clinicsData?.items) ? clinicsData.items : []),
		[clinicsData],
	);

	// Initialize form state when modal opens
	useEffect(() => {
		if (!isOpen) return;

		const safeType =
			initialType === PaymentType_REFUND && canCreateRefund
				? PaymentType_REFUND
				: PaymentType_PAYMENT;

		const derivedPatient =
			lockedPatient ||
			(lockedInvoice?.patient
				? { ...lockedInvoice.patient, id: lockedInvoice.patient.id || lockedInvoice.patient_id }
				: null);

		setPaymentType(safeType);
		setSelectedPatient(derivedPatient);
		setPatientSearch("");
		setIsPatientDropdownOpen(false);
		setSelectedInvoiceId(lockedInvoice?.id ? String(lockedInvoice.id) : "");
		setCurrencyCode("USD");

		if (
			lockedInvoice &&
			safeType === PaymentType_PAYMENT &&
			Number(lockedInvoice.remaining_usd || 0) > 0
		) {
			setAmountOriginal(Number(lockedInvoice.remaining_usd).toFixed(2));
		} else {
			setAmountOriginal("");
		}

		setPaymentMethod(PaymentMethod_CASH);
		setPaymentDate(getTodayLocal());
		setNotes("");
		setFormError("");

		const defaultClinic =
			lockedInvoice?.clinic_id ||
			user?.default_clinic_id ||
			activeClinics[0]?.id ||
			"";
		setClinicId(defaultClinic ? String(defaultClinic) : "");
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isOpen, initialType, lockedPatient, lockedInvoice, canCreateRefund]);

	// Auto-fill clinic default once clinics load if still empty
	useEffect(() => {
		if (!isOpen || !isMultiClinic || clinicId) return;
		const fallback =
			lockedInvoice?.clinic_id || user?.default_clinic_id || activeClinics[0]?.id;
		if (fallback) setClinicId(String(fallback));
	}, [isOpen, isMultiClinic, clinicId, lockedInvoice, user, activeClinics]);

	// Outside click for patient search dropdown
	useEffect(() => {
		if (!isPatientDropdownOpen) return undefined;
		const handleOutside = (e) => {
			if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
				setIsPatientDropdownOpen(false);
			}
		};
		document.addEventListener("mousedown", handleOutside);
		return () => document.removeEventListener("mousedown", handleOutside);
	}, [isPatientDropdownOpen]);

	const debouncedSearch = useDebounce(patientSearch, 300);

	const { data: patientsResult, isFetching: isSearchingPatients } = useQuery({
		queryKey: ["patients", "billing-picker", debouncedSearch],
		queryFn: () => {
			const params = { limit: 15 };
			if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
			return getPatients(params);
		},
		enabled: isOpen && !lockedPatient && !lockedInvoice && !selectedPatient,
	});

	const patientOptions = Array.isArray(patientsResult?.items) ? patientsResult.items : [];

	// Load patient's invoices when not locked to a single invoice
	const effectivePatientId = selectedPatient?.id ? Number(selectedPatient.id) : null;

	const { data: patientInvoicesResult, isFetching: isLoadingInvoices } = useQuery({
		queryKey: ["invoices", "patient-picker", effectivePatientId],
		queryFn: () => getInvoices({ patient_id: effectivePatientId, limit: 50 }),
		enabled: isOpen && Boolean(effectivePatientId) && !lockedInvoice,
	});

	// Load patient's ledger summary when recording a REFUND to display net_paid_usd cap
	const { data: patientLedgerData } = useQuery({
		queryKey: ["patient-ledger", effectivePatientId],
		queryFn: () => getPatientLedger(effectivePatientId),
		enabled:
			isOpen &&
			Boolean(effectivePatientId) &&
			paymentType === PaymentType_REFUND &&
			canApi("api/billing", "getPatientLedger"),
	});

	const candidateInvoices = useMemo(() => {
		if (lockedInvoice) return [lockedInvoice];
		const all = Array.isArray(patientInvoicesResult?.items) ? patientInvoicesResult.items : [];
		if (paymentType === PaymentType_REFUND) {
			return all.filter(
				(inv) => inv.status !== InvoiceStatus_VOID && Number(inv.paid_usd || 0) > 0,
			);
		}
		return all.filter(
			(inv) =>
				OPEN_INVOICE_STATUSES.includes(inv.status) && Number(inv.remaining_usd || 0) > 0,
		);
	}, [lockedInvoice, patientInvoicesResult, paymentType]);

	const activeInvoice = useMemo(() => {
		if (lockedInvoice) return lockedInvoice;
		if (!selectedInvoiceId) return null;
		return candidateInvoices.find((inv) => String(inv.id) === String(selectedInvoiceId)) || null;
	}, [lockedInvoice, selectedInvoiceId, candidateInvoices]);

	const selectedCurrency = useMemo(() => {
		return (
			activeCurrencies.find((c) => c.code === currencyCode) ||
			activeCurrencies.find((c) => c.code === "USD" || c.is_base) ||
			activeCurrencies[0]
		);
	}, [activeCurrencies, currencyCode]);

	// Live conversion & 1-cent foreign currency rounding tolerance check
	const conversion = useMemo(
		() => computePaymentConversionPreview(amountOriginal, selectedCurrency),
		[amountOriginal, selectedCurrency],
	);

	const invoiceValidation = useMemo(() => {
		if (!activeInvoice) {
			if (paymentType === PaymentType_REFUND && patientLedgerData?.summary && conversion.valid) {
				const netPaidCents = toCents(patientLedgerData.summary.net_paid_usd);
				const exceedsNetPaid = conversion.amountUsdCents > netPaidCents;
				return {
					exceedsLimit: exceedsNetPaid,
					limitWarning: exceedsNetPaid
						? `مبلغ الاسترداد (${formatUsd(conversion.amountUsd)}) يتجاوز صافي ما دفعه المريض (${formatUsd(patientLedgerData.summary.net_paid_usd)}).`
						: "",
					coversWithTolerance: false,
					expectedRemainingUsd: null,
				};
			}
			return {
				exceedsLimit: false,
				limitWarning: "",
				coversWithTolerance: false,
				expectedRemainingUsd: null,
			};
		}

		if (paymentType === PaymentType_PAYMENT) {
			const remainingCents = toCents(activeInvoice.remaining_usd);
			// Server allows +0.01 USD (1 cent) rounding tolerance strictly for foreign currencies on open invoices
			const toleranceCents = !conversion.isBase && remainingCents > 0 ? 1 : 0;
			const exceedsRemaining =
				conversion.valid && conversion.amountUsdCents > remainingCents + toleranceCents;
			const coversWithTolerance =
				conversion.valid &&
				!conversion.isBase &&
				conversion.amountUsdCents > remainingCents &&
				conversion.amountUsdCents <= remainingCents + toleranceCents;

			const expectedRemCents = Math.max(0, remainingCents - conversion.amountUsdCents);

			return {
				exceedsLimit: exceedsRemaining,
				limitWarning: exceedsRemaining
					? `المكافئ بالدولار (${formatUsd(conversion.amountUsd)}) يتجاوز الرصيد المتبقي على الفاتورة (${formatUsd(activeInvoice.remaining_usd)}).`
					: "",
				coversWithTolerance,
				expectedRemainingUsd: centsToNumber(expectedRemCents),
			};
		}

		// REFUND linked to invoice
		const invoicePaidCents = toCents(activeInvoice.paid_usd);
		const netPaidCents = patientLedgerData?.summary
			? toCents(patientLedgerData.summary.net_paid_usd)
			: invoicePaidCents;
		const exceedsInvoicePaid = conversion.valid && conversion.amountUsdCents > invoicePaidCents;
		const exceedsPatientNet = conversion.valid && conversion.amountUsdCents > netPaidCents;

		return {
			exceedsLimit: exceedsInvoicePaid || exceedsPatientNet,
			limitWarning: exceedsInvoicePaid
				? `مبلغ الاسترداد (${formatUsd(conversion.amountUsd)}) يتجاوز المبلغ المدفوع على هذه الفاتورة (${formatUsd(activeInvoice.paid_usd)}).`
				: exceedsPatientNet
					? `مبلغ الاسترداد يتجاوز صافي المبالغ المدفوعة في حساب المريض (${formatUsd(patientLedgerData?.summary?.net_paid_usd)}).`
					: "",
			coversWithTolerance: false,
			expectedRemainingUsd: centsToNumber(
				Math.min(
					toCents(activeInvoice.total_usd),
					toCents(activeInvoice.remaining_usd) + conversion.amountUsdCents,
				),
			),
		};
	}, [activeInvoice, paymentType, conversion, patientLedgerData]);

	// Smart 1-click full settle amount in selected currency
	const quickSettleOriginalValue = useMemo(() => {
		if (
			paymentType !== PaymentType_PAYMENT ||
			!activeInvoice ||
			Number(activeInvoice.remaining_usd || 0) <= 0 ||
			!selectedCurrency
		) {
			return "";
		}
		return computeFullRemainingInCurrency(activeInvoice.remaining_usd, selectedCurrency);
	}, [paymentType, activeInvoice, selectedCurrency]);

	const handleTypeSwitch = (nextType) => {
		if (nextType === PaymentType_REFUND && !canCreateRefund) return;
		setPaymentType(nextType);
		setFormError("");
		if (!lockedInvoice) {
			setSelectedInvoiceId("");
		}
	};

	const saveMutation = useMutation({
		mutationFn: (payload) => createPayment(payload),
		onSuccess: async (result) => {
			const isRef = paymentType === PaymentType_REFUND;
			toast.success(
				isRef
					? `تم تسجيل سند الاسترداد (${result?.payment?.receipt_number || ""}) بنجاح`
					: `تم تحصيل الدفعة (${result?.payment?.receipt_number || ""}) بنجاح`,
			);
			await invalidateBillingAndClinicalQueries(queryClient);
			await onSuccess?.(result);
			onClose?.();
		},
		onError: (err) => {
			const msg = extractErrorMessage(err, "تعذر تسجيل الحركة المالية");
			setFormError(msg);
			toast.error(msg);
		},
	});

	const handleSubmit = (event) => {
		event.preventDefault();
		setFormError("");

		if (!effectivePatientId) {
			setFormError("يرجى اختيار المريض أولاً.");
			return;
		}
		if (!selectedCurrency?.code) {
			setFormError("يرجى اختيار عملة الدفع.");
			return;
		}
		if (!conversion.valid) {
			setFormError(
				conversion.tooSmallUsd
					? "المبلغ المدخل ضئيل جداً ويعادل أقل من 0.01 دولار وفق سعر الصرف الحالي."
					: "يرجى إدخال مبلغ صحيح أكبر من الصفر.",
			);
			return;
		}
		if (invoiceValidation.exceedsLimit) {
			setFormError(invoiceValidation.limitWarning);
			return;
		}
		const inheritedClinicId = activeInvoice?.clinic_id || null;
		if (isMultiClinic && !inheritedClinicId && !clinicId) {
			setFormError("يرجى اختيار العيادة لتسجيل الحركة في صندوقها.");
			return;
		}

		const payload = {
			patient_id: effectivePatientId,
			invoice_id: activeInvoice?.id ? Number(activeInvoice.id) : null,
			payment_type: paymentType,
			payment_method: paymentMethod,
			currency_code: selectedCurrency.code,
			amount_original: Number(amountOriginal),
			payment_date: paymentDate || getTodayLocal(),
			notes: notes.trim() || null,
		};

		if (isMultiClinic && !inheritedClinicId && clinicId) {
			payload.clinic_id = Number(clinicId);
		}

		saveMutation.mutate(payload);
	};

	const isRefundMode = paymentType === PaymentType_REFUND;
	const isSubmitDisabled =
		saveMutation.isPending ||
		!effectivePatientId ||
		!conversion.valid ||
		conversion.tooSmallUsd ||
		invoiceValidation.exceedsLimit;

	return (
		<Modal
			isOpen={isOpen}
			onClose={saveMutation.isPending ? undefined : onClose}
			title={isRefundMode ? "تسجيل سند استرداد نقدي" : "تحصيل دفعة مالية متعددة العملات"}
			subtitle="يتم تثبيت سعر الصرف آلياً كـ Snapshot لحظة الحفظ لضمان دقة الصندوق ودفتر الأستاذ."
			size="lg"
			zIndexClass={zIndexClass}
			footer={
				<>
					<button
						type="button"
						onClick={onClose}
						disabled={saveMutation.isPending}
						className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
					>
						إلغاء
					</button>
					<button
						type="submit"
						form="payment-modal-form"
						disabled={isSubmitDisabled}
						className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold text-white shadow-xs transition disabled:cursor-not-allowed disabled:opacity-55 ${
							isRefundMode
								? "bg-rose-600 hover:bg-rose-700"
								: "bg-teal-600 hover:bg-teal-700"
						}`}
					>
						{saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
						<span>
							{isRefundMode ? "تأكيد تسجيل الاسترداد" : "تأكيد تحصيل الدفعة"}
						</span>
					</button>
				</>
			}
		>
			<form id="payment-modal-form" onSubmit={handleSubmit} noValidate className="space-y-4">
				{/* تبديل نوع الحركة (يظهر لمدير النظام فقط) */}
				{canCreateRefund && (
					<div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
						<button
							type="button"
							onClick={() => handleTypeSwitch(PaymentType_PAYMENT)}
							className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
								!isRefundMode
									? "bg-teal-600 text-white shadow-xs"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							<ArrowDownLeft className="h-4 w-4" />
							<span>تحصيل دفعة (PAYMENT)</span>
						</button>
						<button
							type="button"
							onClick={() => handleTypeSwitch(PaymentType_REFUND)}
							className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
								isRefundMode
									? "bg-rose-600 text-white shadow-xs"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							<ArrowUpRight className="h-4 w-4" />
							<span>تسجيل استرداد (REFUND)</span>
						</button>
					</div>
				)}

				{/* اختيار المريض */}
				<div className="space-y-1.5">
					<label className="block text-xs font-bold text-slate-800">
						المريض <span className="text-rose-500">*</span>
					</label>

					{selectedPatient ? (
						<div className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/60 px-3.5 py-2.5">
							<div className="flex min-w-0 items-center gap-2.5">
								<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600/15 text-teal-800">
									<User className="h-4.5 w-4.5" />
								</div>
								<div className="min-w-0">
									<p className="truncate text-sm font-bold text-slate-900">
										{selectedPatient.full_name}
									</p>
									<p className="text-xs text-slate-600" dir="ltr">
										{selectedPatient.phone || ""} • #{selectedPatient.id}
									</p>
								</div>
							</div>

							{!lockedPatient && !lockedInvoice && (
								<button
									type="button"
									onClick={() => {
										setSelectedPatient(null);
										setSelectedInvoiceId("");
										setPatientSearch("");
										setIsPatientDropdownOpen(true);
									}}
									className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
								>
									تغيير
								</button>
							)}
						</div>
					) : (
						<div ref={dropdownRef} className="relative">
							<Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
							<input
								type="text"
								value={patientSearch}
								onFocus={() => setIsPatientDropdownOpen(true)}
								onChange={(e) => {
									setPatientSearch(e.target.value);
									setIsPatientDropdownOpen(true);
								}}
								placeholder="ابحث باسم المريض أو رقم الهاتف..."
								className={`${INPUT_CLASS} pr-10`}
							/>
							{isPatientDropdownOpen && (
								<div className="absolute z-20 mt-1.5 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
									{isSearchingPatients ? (
										<div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
											<Loader2 className="h-4 w-4 animate-spin text-teal-600" />
											<span>جاري البحث...</span>
										</div>
									) : patientOptions.length === 0 ? (
										<div className="py-5 text-center text-xs text-slate-500">
											لا يوجد مريض مطابق للبحث
										</div>
									) : (
										<ul className="divide-y divide-slate-100">
											{patientOptions.map((p) => (
												<li key={p.id}>
													<button
														type="button"
														onClick={() => {
															setSelectedPatient(p);
															setSelectedInvoiceId("");
															setIsPatientDropdownOpen(false);
														}}
														className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-right transition hover:bg-teal-50/60"
													>
														<div className="min-w-0">
															<p className="truncate text-sm font-semibold text-slate-900">
																{p.full_name}
																{p.is_active === false && (
																	<span className="mr-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700">
																		مؤرشف
																	</span>
																)}
															</p>
															<p className="text-xs text-slate-500" dir="ltr">
																{p.phone}
															</p>
														</div>
														<span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-500">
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

				{/* ربط الفاتورة (مقفلة أو اختيارية) */}
				{effectivePatientId && (
					<div className="space-y-1.5">
						<label className="block text-xs font-bold text-slate-800">
							الفاتورة المرتبطة{" "}
							<span className="font-normal text-slate-500">(اختياري)</span>
						</label>

						{lockedInvoice ? (
							<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs">
								<div className="flex items-center gap-2 font-bold text-sky-950">
									<FileText className="h-4 w-4 text-sky-600" />
									<span dir="ltr">{lockedInvoice.invoice_number}</span>
								</div>
								<div className="flex flex-wrap items-center gap-3 font-mono text-xs">
									<span className="text-slate-600">
										الإجمالي: <strong>{formatUsd(lockedInvoice.total_usd)}</strong>
									</span>
									<span className="text-emerald-700">
										المدفوع: <strong>{formatUsd(lockedInvoice.paid_usd)}</strong>
									</span>
									<span className="text-rose-700">
										المتبقي: <strong>{formatUsd(lockedInvoice.remaining_usd)}</strong>
									</span>
								</div>
							</div>
						) : (
							<select
								value={selectedInvoiceId}
								onChange={(e) => setSelectedInvoiceId(e.target.value)}
								disabled={isLoadingInvoices}
								className={INPUT_CLASS}
							>
								<option value="">
									{isRefundMode
										? "— استرداد من الرصيد العام للمريض (دون ربط بفاتورة) —"
										: "— دفعة عامة على حساب المريض (دون ربط بفاتورة محددة) —"}
								</option>
								{candidateInvoices.map((inv) => (
									<option key={inv.id} value={inv.id}>
										{inv.invoice_number} ({inv.issue_date}) — الإجمالي:{" "}
										{formatUsd(inv.total_usd)} |{" "}
										{isRefundMode
											? `المدفوع: ${formatUsd(inv.paid_usd)}`
											: `المتبقي: ${formatUsd(inv.remaining_usd)}`}
									</option>
								))}
							</select>
						)}

						{isRefundMode && patientLedgerData?.summary && (
							<p className="text-[11px] font-medium text-slate-500">
								صافي المبالغ المدفوعة في حساب المريض:{" "}
								<strong className="font-mono text-slate-800" dir="ltr">
									{formatUsd(patientLedgerData.summary.net_paid_usd)}
								</strong>
								{Number(patientLedgerData.summary.credit_balance_usd) > 0 && (
									<>
										{" "}
										• رصيد دائن للمريض:{" "}
										<strong className="font-mono text-emerald-700" dir="ltr">
											{formatUsd(patientLedgerData.summary.credit_balance_usd)}
										</strong>
									</>
								)}
							</p>
						)}
					</div>
				)}

				{/* اختيار العملة النشطة */}
				<div className="space-y-2">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
							<Coins className="h-3.5 w-3.5 text-teal-600" />
							<span>عملة الدفع</span>
						</label>
						{selectedCurrency && !conversion.isBase && (
							<span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sky-800" dir="ltr">
								1 USD = {formatSnapshotRate(selectedCurrency.exchange_rate_to_usd)}{" "}
								{selectedCurrency.code}
							</span>
						)}
					</div>

					<div className="flex flex-wrap gap-2">
						{activeCurrencies.map((curr) => {
							const isSelected = selectedCurrency?.code === curr.code;
							return (
								<button
									key={curr.code}
									type="button"
									onClick={() => setCurrencyCode(curr.code)}
									className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
										isSelected
											? "border-teal-600 bg-teal-600 text-white shadow-xs"
											: "border-slate-200 bg-white text-slate-700 hover:border-teal-200 hover:bg-teal-50/50"
									}`}
								>
									<span>{curr.name_ar}</span>
									<span
										className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
											isSelected
												? "bg-white/20 text-white"
												: "bg-slate-100 text-slate-700"
										}`}
										dir="ltr"
									>
										{curr.code} ({curr.symbol})
									</span>
								</button>
							);
						})}
					</div>
				</div>

				{/* حقل المبلغ + زر السداد السريع الذكي */}
				<div className="space-y-2">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<label htmlFor="pay-amount-orig" className="text-xs font-bold text-slate-800">
							المبلغ بالعملة المختارة ({selectedCurrency?.name_ar || currencyCode}){" "}
							<span className="text-rose-500">*</span>
						</label>

						{quickSettleOriginalValue && (
							<button
								type="button"
								onClick={() => setAmountOriginal(quickSettleOriginalValue)}
								className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-100"
							>
								<Sparkles className="h-3.5 w-3.5 text-emerald-600" />
								<span>
									سداد كامل المتبقي بهذه العملة (
									<span className="font-mono" dir="ltr">
										{formatOriginalAmount(
											quickSettleOriginalValue,
											selectedCurrency?.code,
											selectedCurrency?.symbol,
										)}
									</span>
									)
								</span>
							</button>
						)}
					</div>

					<div className="relative">
						<input
							id="pay-amount-orig"
							type="number"
							step="any"
							min="0"
							dir="ltr"
							value={amountOriginal}
							onChange={(e) => setAmountOriginal(e.target.value)}
							placeholder={`0.00 (${selectedCurrency?.code || "USD"})`}
							className={`${INPUT_CLASS} pl-16 text-left font-mono text-base font-bold`}
						/>
						<span
							dir="ltr"
							className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-600"
						>
							{selectedCurrency?.symbol || selectedCurrency?.code || "$"}
						</span>
					</div>
				</div>

				{/* حاسبة التحويل الحية الفورية */}
				{amountOriginal !== "" && (
					<div
						className={`rounded-xl border p-3.5 text-xs ${
							invoiceValidation.exceedsLimit || conversion.tooSmallUsd
								? "border-rose-200 bg-rose-50/70"
								: "border-slate-200 bg-slate-50/80"
						}`}
					>
						<div className="mb-2 flex items-center gap-1.5 font-bold text-slate-800">
							<Calculator className="h-4 w-4 text-teal-600" />
							<span>معاينة التحويل وتثبيت سعر الصرف (Snapshot)</span>
						</div>

						<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
							<div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2">
								<p className="text-[11px] text-slate-500">المكافئ المعتمد بالدولار</p>
								<p className="mt-0.5 font-mono text-sm font-extrabold text-teal-700" dir="ltr">
									{formatUsd(conversion.amountUsd)}
								</p>
							</div>

							<div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2">
								<p className="text-[11px] text-slate-500">سعر الصرف المثبّت</p>
								<p className="mt-0.5 font-mono text-xs font-bold text-slate-800" dir="ltr">
									{conversion.isBase
										? "1.00 (عملة الأساس)"
										: `1$ = ${formatSnapshotRate(conversion.rate)} ${selectedCurrency?.code}`}
								</p>
							</div>

							{activeInvoice && (
								<div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2">
									<p className="text-[11px] text-slate-500">
										المتبقي على الفاتورة بعد الحركة
									</p>
									<p
										className={`mt-0.5 font-mono text-sm font-extrabold ${
											invoiceValidation.expectedRemainingUsd === 0
												? "text-emerald-700"
												: "text-slate-900"
										}`}
										dir="ltr"
									>
										{formatUsd(invoiceValidation.expectedRemainingUsd ?? 0)}
									</p>
								</div>
							)}
						</div>

						{invoiceValidation.coversWithTolerance && (
							<div className="mt-2.5 flex items-center gap-1.5 text-xs font-bold text-emerald-700">
								<CheckCircle2 className="h-4 w-4 shrink-0" />
								<span>
									هذا المبلغ يغطي الرصيد المتبقي بالكامل (ضمن تسامح تقريب العملة الأجنبية
									0.01 USD) وستُسدّد الفاتورة كلياً.
								</span>
							</div>
						)}

						{conversion.tooSmallUsd && (
							<p className="mt-2 font-semibold text-rose-600">
								المبلغ المدخل يعادل أقل من 0.01 USD وفق سعر الصرف الحالي.
							</p>
						)}

						{invoiceValidation.exceedsLimit && (
							<div className="mt-2 flex items-start gap-1.5 font-semibold text-rose-700">
								<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
								<span>{invoiceValidation.limitWarning}</span>
							</div>
						)}
					</div>
				)}

				{/* طريقة الدفع + التاريخ + العيادة */}
				<div
					className={`grid grid-cols-1 gap-3.5 ${
						isMultiClinic && !activeInvoice?.clinic_id ? "sm:grid-cols-3" : "sm:grid-cols-2"
					}`}
				>
					<div>
						<label htmlFor="pay-method" className="mb-1.5 block text-xs font-bold text-slate-800">
							طريقة الدفع
						</label>
						<select
							id="pay-method"
							value={paymentMethod}
							onChange={(e) => setPaymentMethod(e.target.value)}
							className={INPUT_CLASS}
						>
							{ALL_PAYMENT_METHODS.map((m) => {
								const meta = getPaymentMethodMeta(m);
								return (
									<option key={m} value={m}>
										{meta.label} ({meta.enLabel})
									</option>
								);
							})}
						</select>
					</div>

					<div>
						<label htmlFor="pay-date" className="mb-1.5 block text-xs font-bold text-slate-800">
							تاريخ الحركة
						</label>
						<input
							id="pay-date"
							type="date"
							dir="ltr"
							value={paymentDate}
							onChange={(e) => setPaymentDate(e.target.value)}
							className={`${INPUT_CLASS} text-left`}
						/>
					</div>

					{isMultiClinic && !activeInvoice?.clinic_id && (
						<div>
							<label
								htmlFor="pay-clinic"
								className="mb-1.5 block text-xs font-bold text-slate-800"
							>
								العيادة <span className="text-rose-500">*</span>
							</label>
							<select
								id="pay-clinic"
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

				{/* ملاحظات */}
				<div>
					<label htmlFor="pay-notes" className="mb-1.5 block text-xs font-bold text-slate-800">
						ملاحظات الإيصال <span className="font-normal text-slate-500">(اختياري)</span>
					</label>
					<textarea
						id="pay-notes"
						rows={2}
						value={notes}
						onChange={(e) => setNotes(e.target.value)}
						placeholder="أي تفاصيل إضافية مثل رقم الحوالة أو ملاحظة للمريض..."
						className={INPUT_CLASS}
					/>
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
