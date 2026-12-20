import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	FilePlus2,
	Loader2,
	Plus,
	Search,
	Trash2,
	User,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { createInvoice } from "../../shared/api/billingApi";
import { getClinics } from "../../shared/api/clinicsApi";
import { getPatients } from "../../shared/api/patientsApi";
import { getProcedures } from "../../shared/api/proceduresApi";
import { getActiveDoctors } from "../../shared/api/usersApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import useDebounce from "../../shared/hooks/useDebounce";
import { getTodayLocal } from "../appointments/appointmentUtils";
import { getToothMeta } from "../odontogram/odontogramConstants";
import {
	computeItemsSummaryClient,
	formatUsd,
	invalidateBillingAndClinicalQueries,
	isValidFdiToothNumber,
} from "./billingUtils";

const INPUT_CLASS =
	"w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-3 focus:ring-teal-100 disabled:bg-slate-50 disabled:text-slate-500";

const createEmptyItem = () => ({
	_uid: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
	procedure_id: "",
	description: "",
	tooth_number: "",
	quantity: 1,
	unit_price_usd: "",
	discount_usd: "0",
	notes: "",
});

export default function CreateInvoiceModal({
	isOpen,
	onClose,
	lockedPatient = null,
	linkedSession = null,
	onSuccess,
	zIndexClass = "z-50",
}) {
	const { user, system, canApi } = useAuth();
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const queryClient = useQueryClient();
	const toast = useToast();

	const [selectedPatient, setSelectedPatient] = useState(null);
	const [patientSearch, setPatientSearch] = useState("");
	const [isDropdownOpen, setIsDropdownOpen] = useState(false);

	const [clinicId, setClinicId] = useState("");
	const [doctorId, setDoctorId] = useState("");
	const [issueDate, setIssueDate] = useState(getTodayLocal());
	const [items, setItems] = useState([createEmptyItem()]);
	const [discountUsd, setDiscountUsd] = useState("0");
	const [notes, setNotes] = useState("");
	const [formError, setFormError] = useState("");

	const dropdownRef = useRef(null);

	const { data: proceduresData } = useQuery({
		queryKey: ["procedures", { is_active: "true" }],
		queryFn: () => getProcedures({ is_active: "true" }),
		enabled: isOpen && canApi("api/procedures", "get"),
		staleTime: 60_000,
	});

	const { data: doctorsData } = useQuery({
		queryKey: ["users", "active-doctors"],
		queryFn: getActiveDoctors,
		enabled: isOpen && canApi("api/users", "get"),
		staleTime: 60_000,
	});

	const { data: clinicsData } = useQuery({
		queryKey: ["clinics", "active"],
		queryFn: () => getClinics({ is_active: "true" }),
		enabled: isOpen && isMultiClinic && canApi("api/clinics", "get"),
		staleTime: 60_000,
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

	// Initialize modal
	useEffect(() => {
		if (!isOpen) return;

		setSelectedPatient(
			lockedPatient ||
				(linkedSession?.patient
					? { ...linkedSession.patient, id: linkedSession.patient.id || linkedSession.patient_id }
					: null),
		);
		setPatientSearch("");
		setIsDropdownOpen(false);
		setIssueDate(linkedSession?.session_date || getTodayLocal());
		setDoctorId(linkedSession?.doctor_id ? String(linkedSession.doctor_id) : "");

		const initialClinic =
			linkedSession?.clinic_id || user?.default_clinic_id || activeClinics[0]?.id || "";
		setClinicId(initialClinic ? String(initialClinic) : "");

		if (Array.isArray(linkedSession?.items) && linkedSession.items.length > 0) {
			setItems(
				linkedSession.items.map((it) => ({
					_uid: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
					procedure_id: it.procedure_id ? String(it.procedure_id) : "",
					description: it.description || it.procedure?.name || "",
					tooth_number: it.tooth_number ? String(it.tooth_number) : "",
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
				})),
			);
		} else {
			setItems([createEmptyItem()]);
		}

		setDiscountUsd("0");
		setNotes("");
		setFormError("");
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isOpen, lockedPatient, linkedSession]);

	useEffect(() => {
		if (!isOpen || !isMultiClinic || clinicId) return;
		const fallback =
			linkedSession?.clinic_id || user?.default_clinic_id || activeClinics[0]?.id;
		if (fallback) setClinicId(String(fallback));
	}, [isOpen, isMultiClinic, clinicId, linkedSession, user, activeClinics]);

	useEffect(() => {
		if (!isDropdownOpen) return undefined;
		const handleOutside = (e) => {
			if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
				setIsDropdownOpen(false);
			}
		};
		document.addEventListener("mousedown", handleOutside);
		return () => document.removeEventListener("mousedown", handleOutside);
	}, [isDropdownOpen]);

	const debouncedSearch = useDebounce(patientSearch, 300);

	const { data: patientsResult, isFetching: isSearchingPatients } = useQuery({
		queryKey: ["patients", "invoice-picker", debouncedSearch],
		queryFn: () => {
			const params = { is_active: "true", limit: 15 };
			if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
			return getPatients(params);
		},
		enabled: isOpen && !lockedPatient && !linkedSession && !selectedPatient,
	});

	const patientOptions = Array.isArray(patientsResult?.items) ? patientsResult.items : [];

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

	const removeRow = (uid) => {
		setItems((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r._uid !== uid)));
	};

	const summary = useMemo(
		() => computeItemsSummaryClient(items, discountUsd),
		[items, discountUsd],
	);

	const createMutation = useMutation({
		mutationFn: (payload) => createInvoice(payload),
		onSuccess: async (created) => {
			toast.success(`تم إصدار الفاتورة (${created?.invoice_number || ""}) بنجاح`);
			await invalidateBillingAndClinicalQueries(queryClient);
			await onSuccess?.(created);
			onClose?.();
		},
		onError: (err) => {
			const msg = extractErrorMessage(err, "تعذر إصدار الفاتورة");
			setFormError(msg);
			toast.error(msg);
		},
	});

	const handleSubmit = (event) => {
		event.preventDefault();
		setFormError("");

		if (!selectedPatient?.id) {
			setFormError("يرجى اختيار المريض أولاً.");
			return;
		}
		if (isMultiClinic && !clinicId) {
			setFormError("يرجى اختيار العيادة.");
			return;
		}
		if (items.length === 0) {
			setFormError("يجب أن تحتوي الفاتورة على بند واحد على الأقل.");
			return;
		}

		for (let i = 0; i < items.length; i += 1) {
			const row = items[i];
			const desc = row.description.trim();
			if (!row.procedure_id && !desc) {
				setFormError(`يرجى إدخال وصف العلاج أو اختيار إجراء من الدليل في البند رقم ${i + 1}.`);
				return;
			}
			if (!isValidFdiToothNumber(row.tooth_number)) {
				setFormError(`رقم السن في البند رقم ${i + 1} غير صالح وفق ترقيم FDI.`);
				return;
			}
			const qty = Number(row.quantity);
			if (!Number.isInteger(qty) || qty < 1) {
				setFormError(`الكمية في البند رقم ${i + 1} يجب أن تكون عدداً صحيحاً موجباً.`);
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
			setFormError("خصم البند لا يمكن أن يتجاوز إجمالي سعر السطر.");
			return;
		}
		if (summary.discountExceedsSubtotal) {
			setFormError("خصم الفاتورة الكلي لا يمكن أن يتجاوز المجموع الفرعي للبنود.");
			return;
		}

		const payload = {
			patient_id: Number(selectedPatient.id),
			session_id: linkedSession?.id ? Number(linkedSession.id) : null,
			doctor_id: doctorId ? Number(doctorId) : null,
			issue_date: issueDate || getTodayLocal(),
			discount_usd: Number(discountUsd || 0),
			notes: notes.trim() || null,
			items: items.map((row) => ({
				procedure_id: row.procedure_id ? Number(row.procedure_id) : null,
				tooth_number: String(row.tooth_number).trim() ? Number(row.tooth_number) : null,
				description: row.description.trim() || null,
				quantity: Number(row.quantity || 1),
				unit_price_usd:
					row.unit_price_usd !== "" ? Number(row.unit_price_usd) : undefined,
				discount_usd: Number(row.discount_usd || 0),
				notes: row.notes?.trim() || null,
			})),
		};

		if (isMultiClinic && clinicId) {
			payload.clinic_id = Number(clinicId);
		}

		createMutation.mutate(payload);
	};

	return (
		<Modal
			isOpen={isOpen}
			onClose={createMutation.isPending ? undefined : onClose}
			title="إصدار فاتورة جديدة"
			subtitle={
				linkedSession
					? `فاتورة مرتبطة بالجلسة العلاجية #${linkedSession.id}`
					: "أضف بنود الفاتورة من دليل العلاجات أو كبنود مخصصة بالدولار الأمريكي (USD)."
			}
			size="2xl"
			zIndexClass={zIndexClass}
			footer={
				<>
					<button
						type="button"
						onClick={onClose}
						disabled={createMutation.isPending}
						className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
					>
						إلغاء
					</button>
					<button
						type="submit"
						form="create-invoice-form"
						disabled={
							createMutation.isPending ||
							summary.hasLineError ||
							summary.discountExceedsSubtotal
						}
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-55"
					>
						{createMutation.isPending ? (
							<Loader2 className="h-4 w-4 animate-spin" />
						) : (
							<FilePlus2 className="h-4 w-4" />
						)}
						<span>إصدار الفاتورة ({formatUsd(summary.totalUsd)})</span>
					</button>
				</>
			}
		>
			<form id="create-invoice-form" onSubmit={handleSubmit} noValidate className="space-y-5">
				{/* بيانات الرأس: المريض، الطبيب، العيادة، التاريخ */}
				<div className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
					<div className={isMultiClinic ? "md:col-span-4" : "md:col-span-6"}>
						<label className="mb-1.5 block text-xs font-bold text-slate-800">
							المريض <span className="text-rose-500">*</span>
						</label>

						{selectedPatient ? (
							<div className="flex items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/60 px-3 py-2">
								<div className="flex min-w-0 items-center gap-2">
									<User className="h-4 w-4 shrink-0 text-teal-700" />
									<div className="min-w-0">
										<p className="truncate text-xs font-bold text-slate-900">
											{selectedPatient.full_name}
										</p>
										<p className="text-[11px] text-slate-600" dir="ltr">
											{selectedPatient.phone}
										</p>
									</div>
								</div>
								{!lockedPatient && !linkedSession && (
									<button
										type="button"
										onClick={() => {
											setSelectedPatient(null);
											setPatientSearch("");
											setIsDropdownOpen(true);
										}}
										className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
									>
										تغيير
									</button>
								)}
							</div>
						) : (
							<div ref={dropdownRef} className="relative">
								<Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
								<input
									type="text"
									value={patientSearch}
									onFocus={() => setIsDropdownOpen(true)}
									onChange={(e) => {
										setPatientSearch(e.target.value);
										setIsDropdownOpen(true);
									}}
									placeholder="ابحث باسم المريض أو الهاتف..."
									className={`${INPUT_CLASS} pr-9`}
								/>
								{isDropdownOpen && (
									<div className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
										{isSearchingPatients ? (
											<div className="flex items-center justify-center gap-2 py-5 text-xs text-slate-500">
												<Loader2 className="h-4 w-4 animate-spin text-teal-600" />
												<span>جاري البحث...</span>
											</div>
										) : patientOptions.length === 0 ? (
											<div className="py-4 text-center text-xs text-slate-500">
												لا يوجد مريض نشط مطابق
											</div>
										) : (
											<ul className="divide-y divide-slate-100">
												{patientOptions.map((p) => (
													<li key={p.id}>
														<button
															type="button"
															onClick={() => {
																setSelectedPatient(p);
																setIsDropdownOpen(false);
															}}
															className="flex w-full items-center justify-between px-3 py-2 text-right text-xs hover:bg-teal-50/60"
														>
															<div>
																<p className="font-bold text-slate-900">{p.full_name}</p>
																<p className="text-[11px] text-slate-500" dir="ltr">
																	{p.phone}
																</p>
															</div>
															<span className="font-mono text-[11px] text-slate-400">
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

					{isMultiClinic && (
						<div className="md:col-span-3">
							<label className="mb-1.5 block text-xs font-bold text-slate-800">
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

					<div className={isMultiClinic ? "md:col-span-3" : "md:col-span-3"}>
						<label className="mb-1.5 block text-xs font-bold text-slate-800">
							الطبيب المعالج <span className="font-normal text-slate-400">(اختياري)</span>
						</label>
						<select
							value={doctorId}
							onChange={(e) => setDoctorId(e.target.value)}
							className={INPUT_CLASS}
						>
							<option value="">— غير محدد —</option>
							{doctors.map((d) => (
								<option key={d.id} value={d.id}>
									د. {d.full_name}
								</option>
							))}
						</select>
					</div>

					<div className={isMultiClinic ? "md:col-span-2" : "md:col-span-3"}>
						<label className="mb-1.5 block text-xs font-bold text-slate-800">
							تاريخ الإصدار
						</label>
						<input
							type="date"
							dir="ltr"
							value={issueDate}
							onChange={(e) => setIssueDate(e.target.value)}
							className={`${INPUT_CLASS} text-left`}
						/>
					</div>
				</div>

				{/* محرر بنود الفاتورة */}
				<div className="space-y-3">
					<div className="flex items-center justify-between">
						<h4 className="text-xs font-bold text-slate-900">
							بنود الفاتورة ({items.length})
						</h4>
						<button
							type="button"
							onClick={addRow}
							className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-700 transition hover:bg-teal-100"
						>
							<Plus className="h-3.5 w-3.5" />
							<span>إضافة بند</span>
						</button>
					</div>

					<div className="space-y-2.5">
						{items.map((row, idx) => {
							const calc = summary.lines[idx];
							const toothValid = isValidFdiToothNumber(row.tooth_number);
							const toothMeta =
								toothValid && String(row.tooth_number).trim()
									? getToothMeta(Number(row.tooth_number))
									: null;

							return (
								<div
									key={row._uid}
									className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
								>
									<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
										<div className="sm:col-span-3">
											<label className="mb-1 block text-[11px] font-semibold text-slate-600">
												الإجراء من الدليل
											</label>
											<select
												value={row.procedure_id}
												onChange={(e) => handleSelectProcedure(row._uid, e.target.value)}
												className={INPUT_CLASS}
											>
												<option value="">— بند مخصص —</option>
												{procedures.map((proc) => (
													<option key={proc.id} value={proc.id}>
														{proc.name} ({formatUsd(proc.default_price)})
													</option>
												))}
											</select>
										</div>

										<div className="sm:col-span-3">
											<label className="mb-1 block text-[11px] font-semibold text-slate-600">
												الوصف <span className="text-rose-500">*</span>
											</label>
											<input
												type="text"
												maxLength={200}
												value={row.description}
												onChange={(e) =>
													updateRow(row._uid, { description: e.target.value })
												}
												placeholder="وصف العلاج أو الخدمة..."
												className={INPUT_CLASS}
											/>
										</div>

										<div className="sm:col-span-1">
											<label className="mb-1 block text-[11px] font-semibold text-slate-600">
												السن FDI
											</label>
											<input
												type="number"
												dir="ltr"
												value={row.tooth_number}
												onChange={(e) =>
													updateRow(row._uid, { tooth_number: e.target.value })
												}
												placeholder="—"
												title={toothMeta ? toothMeta.nameAr : "رقم السن FDI اختياري"}
												className={`${INPUT_CLASS} text-center font-mono ${
													!toothValid ? "border-rose-400 bg-rose-50" : ""
												}`}
											/>
										</div>

										<div className="sm:col-span-1">
											<label className="mb-1 block text-[11px] font-semibold text-slate-600">
												الكمية
											</label>
											<input
												type="number"
												min="1"
												step="1"
												dir="ltr"
												value={row.quantity}
												onChange={(e) => updateRow(row._uid, { quantity: e.target.value })}
												className={`${INPUT_CLASS} text-center font-mono`}
											/>
										</div>

										<div className="sm:col-span-2">
											<label className="mb-1 block text-[11px] font-semibold text-slate-600">
												سعر الوحدة ($)
											</label>
											<input
												type="number"
												min="0"
												step="0.01"
												dir="ltr"
												value={row.unit_price_usd}
												onChange={(e) =>
													updateRow(row._uid, { unit_price_usd: e.target.value })
												}
												placeholder="0.00"
												className={`${INPUT_CLASS} text-left font-mono`}
											/>
										</div>

										<div className="sm:col-span-1">
											<label className="mb-1 block text-[11px] font-semibold text-slate-600">
												خصم ($)
											</label>
											<input
												type="number"
												min="0"
												step="0.01"
												dir="ltr"
												value={row.discount_usd}
												onChange={(e) =>
													updateRow(row._uid, { discount_usd: e.target.value })
												}
												className={`${INPUT_CLASS} text-left font-mono`}
											/>
										</div>

										<div className="flex items-end justify-between gap-1.5 sm:col-span-1">
											<div className="min-w-0">
												<span className="mb-1 block text-[10px] font-semibold text-slate-500">
													الصافي
												</span>
												<span
													className="block truncate font-mono text-xs font-extrabold text-slate-900"
													dir="ltr"
												>
													{formatUsd(calc?.netLineUsd ?? 0)}
												</span>
											</div>
											<button
												type="button"
												disabled={items.length <= 1}
												onClick={() => removeRow(row._uid)}
												title="حذف البند"
												className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
											>
												<Trash2 className="h-4 w-4" />
											</button>
										</div>
									</div>

									{(calc?.lineError || !toothValid || toothMeta) && (
										<div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px]">
											{toothMeta && (
												<span className="font-medium text-teal-700">
													السن #{row.tooth_number}: {toothMeta.nameAr}
												</span>
											)}
											{!toothValid && (
												<span className="font-semibold text-rose-600">
													رقم السن غير صالح وفق FDI (مثال: 11–48 أو 51–85)
												</span>
											)}
											{calc?.lineError && (
												<span className="font-semibold text-rose-600">
													{calc.lineError}
												</span>
											)}
										</div>
									)}
								</div>
							);
						})}
					</div>
				</div>

				{/* الملاحظات والخصم الكلي وملخص الحساب */}
				<div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 md:grid-cols-12">
					<div className="md:col-span-7">
						<label className="mb-1.5 block text-xs font-bold text-slate-800">
							ملاحظات الفاتورة <span className="font-normal text-slate-400">(اختياري)</span>
						</label>
						<textarea
							rows={3}
							value={notes}
							onChange={(e) => setNotes(e.target.value)}
							placeholder="ملاحظات إضافية تظهر في الفاتورة المطبوعة..."
							className={INPUT_CLASS}
						/>
					</div>

					<div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 md:col-span-5">
						<div className="flex items-center justify-between text-xs">
							<span className="text-slate-600">المجموع الفرعي للبنود:</span>
							<strong className="font-mono text-slate-900" dir="ltr">
								{formatUsd(summary.subtotalUsd)}
							</strong>
						</div>

						<div className="flex items-center justify-between gap-3 text-xs">
							<label htmlFor="inv-overall-disc" className="text-slate-600">
								خصم الفاتورة الكلي ($):
							</label>
							<input
								id="inv-overall-disc"
								type="number"
								min="0"
								step="0.01"
								dir="ltr"
								value={discountUsd}
								onChange={(e) => setDiscountUsd(e.target.value)}
								className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-left font-mono text-xs font-bold text-slate-900 outline-none focus:border-teal-600"
							/>
						</div>

						{summary.discountExceedsSubtotal && (
							<p className="text-[11px] font-semibold text-rose-600">
								خصم الفاتورة يتجاوز المجموع الفرعي.
							</p>
						)}

						<div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm font-extrabold text-teal-800">
							<span>صافي الفاتورة النهائي:</span>
							<span className="font-mono text-base" dir="ltr">
								{formatUsd(summary.totalUsd)}
							</span>
						</div>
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
