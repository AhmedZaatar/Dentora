import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	AlertTriangle,
	Archive,
	Ban,
	Building2,
	Calendar,
	ClipboardList,
	Eye,
	FilePlus2,
	FileText,
	Loader2,
	Pencil,
	Plus,
	RefreshCw,
	Stethoscope,
	Wallet,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { cancelSession, getSessions } from "../../shared/api/sessionsApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { Role_ADMIN, Role_DOCTOR } from "../../shared/constants/roles";
import { formatArabicDateFull } from "../appointments/appointmentUtils";
import {
	InvoiceStatus_VOID,
	OPEN_INVOICE_STATUSES,
	PaymentType_PAYMENT,
	SessionStatus_CANCELLED,
	SessionStatus_COMPLETED,
	SessionStatus_OPEN,
	formatUsd,
	getInvoiceStatusMeta,
	getSessionStatusMeta,
	invalidateBillingAndClinicalQueries,
} from "../billing/billingUtils";
import CreateInvoiceModal from "../billing/CreateInvoiceModal";
import InvoiceDetailsModal from "../billing/InvoiceDetailsModal";
import PaymentModal from "../billing/PaymentModal";
import SessionFormModal from "./SessionFormModal";

export default function PatientSessionsTab({ patient }) {
	const { user, system, canApi } = useAuth();
	const isMultiClinic = Boolean(system?.is_multi_clinic);
	const isAdmin = user?.role === Role_ADMIN;
	const isDoctor = user?.role === Role_DOCTOR;
	const isPatientActive = Boolean(patient?.is_active);
	const patientId = Number(patient?.id);

	const canCreateSession = canApi("api/sessions", "post") && isPatientActive;
	const canEditSessionApi = canApi("api/sessions", "put");
	const canCancelSessionApi = canApi("api/sessions", "cancel");
	const canCreateInvoice = canApi("api/billing", "createInvoice") && isPatientActive;
	const canCollectPayment = canApi("api/billing", "createPayment");

	const queryClient = useQueryClient();
	const toast = useToast();

	const [statusFilter, setStatusFilter] = useState("ALL");
	const [isFormOpen, setIsFormOpen] = useState(false);
	const [editingSession, setEditingSession] = useState(null);
	const [cancellingSession, setCancellingSession] = useState(null);
	const [cancelReason, setCancelReason] = useState("");

	const [viewingInvoiceId, setViewingInvoiceId] = useState(null);
	const [collectingInvoice, setCollectingInvoice] = useState(null);
	const [invoicingSession, setInvoicingSession] = useState(null);

	const {
		data,
		isLoading,
		isError,
		error,
		refetch,
	} = useQuery({
		queryKey: ["sessions", "patient", patientId],
		queryFn: () => getSessions({ patient_id: patientId, limit: 50 }),
		enabled: Boolean(patientId) && canApi("api/sessions", "get"),
	});

	const allSessions = useMemo(
		() => (Array.isArray(data?.items) ? data.items : []),
		[data],
	);

	const filteredSessions = useMemo(() => {
		if (statusFilter === "ALL") return allSessions;
		return allSessions.filter((s) => s.status === statusFilter);
	}, [allSessions, statusFilter]);

	const cancelMutation = useMutation({
		mutationFn: ({ id, reason }) =>
			cancelSession(id, reason?.trim() ? { reason: reason.trim() } : {}),
		onSuccess: async () => {
			toast.success("تم إلغاء الجلسة العلاجية بنجاح");
			setCancellingSession(null);
			setCancelReason("");
			await invalidateBillingAndClinicalQueries(queryClient);
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر إلغاء الجلسة العلاجية"));
		},
	});

	const canModifyThisSession = (sess) => {
		if (!isPatientActive || sess.status === SessionStatus_CANCELLED) return false;
		if (isAdmin) return true;
		if (isDoctor && Number(sess.doctor_id) === Number(user?.id)) return true;
		return false;
	};

	if (isLoading) {
		return (
			<div className="flex min-h-[260px] items-center justify-center gap-2 text-sm text-slate-500">
				<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
				<span>جاري تحميل الجلسات العلاجية للمريض...</span>
			</div>
		);
	}

	if (isError) {
		return (
			<div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-10 text-center">
				<p className="text-sm font-semibold text-rose-700">
					{extractErrorMessage(error, "تعذر جلب الجلسات العلاجية")}
				</p>
				<button
					type="button"
					onClick={() => refetch()}
					className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
				>
					<RefreshCw className="h-3.5 w-3.5" />
					<span>إعادة المحاولة</span>
				</button>
			</div>
		);
	}

	return (
		<div className="space-y-5">
			{/* تنبيه المريض المؤرشف */}
			{!isPatientActive && (
				<div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
					<Archive className="h-4.5 w-4.5 shrink-0 text-amber-700" />
					<span>
						الملف مؤرشف — سجل الجلسات للعرض فقط. أعد تفعيل ملف المريض لتسجيل أو تعديل الجلسات
						العلاجية.
					</span>
				</div>
			)}

			{/* الترويسة والفلاتر وزر جلسة جديدة */}
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex flex-wrap items-center gap-1.5">
					{[
						{ key: "ALL", label: `الكل (${allSessions.length})` },
						{ key: SessionStatus_COMPLETED, label: "مكتملة" },
						{ key: SessionStatus_OPEN, label: "مفتوحة" },
						{ key: SessionStatus_CANCELLED, label: "ملغاة" },
					].map((opt) => (
						<button
							key={opt.key}
							type="button"
							onClick={() => setStatusFilter(opt.key)}
							className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
								statusFilter === opt.key
									? "border-teal-600 bg-teal-600 text-white"
									: "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
							}`}
						>
							{opt.label}
						</button>
					))}
				</div>

				{canCreateSession && (
					<button
						type="button"
						onClick={() => {
							setEditingSession(null);
							setIsFormOpen(true);
						}}
						className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
					>
						<Plus className="h-4 w-4" />
						<span>جلسة علاجية جديدة</span>
					</button>
				)}
			</div>

			{/* قائمة الجلسات الزمنية */}
			{filteredSessions.length === 0 ? (
				<div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center">
					<ClipboardList className="mx-auto mb-2.5 h-10 w-10 text-slate-300" />
					<p className="text-sm font-semibold text-slate-700">
						لا توجد جلسات علاجية مسجلة مطابقة للفلتر
					</p>
					{canCreateSession && (
						<p className="mt-1 text-xs text-slate-500">
							اضغط «جلسة علاجية جديدة» لتوثيق التشخيص والعلاجات وإصدار الفاتورة تلقائياً.
						</p>
					)}
				</div>
			) : (
				<div className="space-y-4">
					{filteredSessions.map((sess) => {
						const sessMeta = getSessionStatusMeta(sess.status);
						const isCancelled = sess.status === SessionStatus_CANCELLED;
						const primaryInv = sess.invoice;
						const hasActiveInv =
							primaryInv && primaryInv.status !== InvoiceStatus_VOID;
						const invMeta = primaryInv ? getInvoiceStatusMeta(primaryInv.status) : null;
						const canPayInv =
							canCollectPayment &&
							hasActiveInv &&
							OPEN_INVOICE_STATUSES.includes(primaryInv.status) &&
							Number(primaryInv.remaining_usd || 0) > 0;
						const canIssueInvForSession =
							canCreateInvoice &&
							!isCancelled &&
							!hasActiveInv &&
							Array.isArray(sess.items) &&
							sess.items.length > 0;

						const allowEdit = canEditSessionApi && canModifyThisSession(sess);
						const allowCancel = canCancelSessionApi && canModifyThisSession(sess);

						const sessionTotal = (sess.items || []).reduce(
							(sum, it) => sum + Number(it.line_total_usd || 0),
							0,
						);

						return (
							<article
								key={sess.id}
								className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
									isCancelled ? "border-slate-200 opacity-70" : "border-slate-200"
								}`}
							>
								{/* رأس البطاقة */}
								<div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
									<div className="flex flex-wrap items-center gap-2.5">
										<span className="rounded-lg bg-teal-600/10 px-2.5 py-1 font-mono text-xs font-extrabold text-teal-800">
											جلسة #{sess.id}
										</span>
										<span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
											<Calendar className="h-3.5 w-3.5 text-slate-400" />
											<span>{formatArabicDateFull(sess.session_date)}</span>
										</span>
										<span
											className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${sessMeta.badgeClass}`}
										>
											<span className={`h-1.5 w-1.5 rounded-full ${sessMeta.dotClass}`} />
											<span>{sessMeta.label}</span>
										</span>
									</div>

									<div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
										<span className="inline-flex items-center gap-1 font-semibold text-slate-800">
											<Stethoscope className="h-3.5 w-3.5 text-teal-600" />
											<span>د. {sess.doctor?.full_name || `#${sess.doctor_id}`}</span>
										</span>
										{isMultiClinic && sess.clinic?.name && (
											<span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[11px] ring-1 ring-slate-200">
												<Building2 className="h-3 w-3 text-slate-400" />
												<span>{sess.clinic.name}</span>
											</span>
										)}
									</div>
								</div>

								{/* محتوى الجلسة */}
								<div className="space-y-4 p-5">
									{/* البيانات السريرية */}
									{(sess.chief_complaint || sess.diagnosis || sess.clinical_notes) && (
										<div className="grid grid-cols-1 gap-3 md:grid-cols-3">
											{sess.chief_complaint && (
												<div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
													<p className="text-[11px] font-bold text-slate-500">
														الشكوى الرئيسية
													</p>
													<p className="mt-1 text-xs leading-relaxed text-slate-800">
														{sess.chief_complaint}
													</p>
												</div>
											)}
											{sess.diagnosis && (
												<div className="rounded-xl border border-sky-100 bg-sky-50/50 p-3">
													<p className="text-[11px] font-bold text-sky-800">التشخيص</p>
													<p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
														{sess.diagnosis}
													</p>
												</div>
											)}
											{sess.clinical_notes && (
												<div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
													<p className="text-[11px] font-bold text-slate-500">
														الملاحظات السريرية
													</p>
													<p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
														{sess.clinical_notes}
													</p>
												</div>
											)}
										</div>
									)}

									{/* جدول البنود العلاجية */}
									{Array.isArray(sess.items) && sess.items.length > 0 && (
										<div className="overflow-x-auto rounded-xl border border-slate-200">
											<table className="w-full min-w-[540px] text-right text-xs">
												<thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
													<tr>
														<th className="px-3.5 py-2">البند / العلاج</th>
														<th className="px-3.5 py-2 text-center">السن FDI</th>
														<th className="px-3.5 py-2 text-center">الكمية</th>
														<th className="px-3.5 py-2">السعر ($)</th>
														<th className="px-3.5 py-2">الخصم ($)</th>
														<th className="px-3.5 py-2">الإجمالي ($)</th>
													</tr>
												</thead>
												<tbody className="divide-y divide-slate-100 bg-white">
													{sess.items.map((it) => (
														<tr key={it.id}>
															<td className="px-3.5 py-2">
																<p className="font-bold text-slate-900">
																	{it.description || it.procedure?.name}
																</p>
																{it.notes && (
																	<p className="text-[11px] text-slate-500">
																		{it.notes}
																	</p>
																)}
															</td>
															<td className="px-3.5 py-2 text-center">
																{it.tooth_number ? (
																	<span className="inline-flex rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 font-mono text-[11px] font-bold text-teal-800">
																		#{it.tooth_number}
																	</span>
																) : (
																	<span className="text-slate-400">—</span>
																)}
															</td>
															<td className="px-3.5 py-2 text-center font-mono">
																{it.quantity}
															</td>
															<td className="px-3.5 py-2 font-mono" dir="ltr">
																{formatUsd(it.unit_price_usd)}
															</td>
															<td className="px-3.5 py-2 font-mono text-slate-500" dir="ltr">
																{Number(it.discount_usd) > 0
																	? formatUsd(it.discount_usd)
																	: "—"}
															</td>
															<td
																className="px-3.5 py-2 font-mono font-bold text-slate-900"
																dir="ltr"
															>
																{formatUsd(it.line_total_usd)}
															</td>
														</tr>
													))}
												</tbody>
											</table>
										</div>
									)}

									{/* شريط الفاتورة المرتبطة والإجراءات السريعة */}
									<div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
										<div className="flex flex-wrap items-center gap-2 text-xs">
											{primaryInv ? (
												<div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
													<FileText className="h-3.5 w-3.5 text-teal-600" />
													<button
														type="button"
														onClick={() => setViewingInvoiceId(primaryInv.id)}
														className="font-mono font-bold text-teal-700 hover:underline"
														dir="ltr"
													>
														{primaryInv.invoice_number}
													</button>
													<span
														className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${invMeta.badgeClass}`}
													>
														{invMeta.label}
													</span>
													<span className="font-mono text-[11px] text-slate-700" dir="ltr">
														الإجمالي: <strong>{formatUsd(primaryInv.total_usd)}</strong>
														{primaryInv.status !== InvoiceStatus_VOID && (
															<>
																{" "}
																• المتبقي:{" "}
																<strong
																	className={
																		Number(primaryInv.remaining_usd) > 0
																			? "text-rose-700"
																			: "text-emerald-700"
																	}
																>
																	{formatUsd(primaryInv.remaining_usd)}
																</strong>
															</>
														)}
													</span>
												</div>
											) : (
												<span className="text-slate-500">
													لا توجد فاتورة مرتبطة
													{sessionTotal > 0 ? ` (قيمة البنود: ${formatUsd(sessionTotal)})` : ""}
												</span>
											)}
										</div>

										<div className="flex flex-wrap items-center gap-1.5">
											{primaryInv && (
												<button
													type="button"
													onClick={() => setViewingInvoiceId(primaryInv.id)}
													className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
												>
													<Eye className="h-3.5 w-3.5" />
													<span>عرض الفاتورة</span>
												</button>
											)}

											{canPayInv && (
												<button
													type="button"
													onClick={() => setCollectingInvoice(primaryInv)}
													className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-teal-700"
												>
													<Wallet className="h-3.5 w-3.5" />
													<span>تحصيل دفعة</span>
												</button>
											)}

											{canIssueInvForSession && (
												<button
													type="button"
													onClick={() => setInvoicingSession(sess)}
													className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-[11px] font-bold text-teal-800 hover:bg-teal-100"
												>
													<FilePlus2 className="h-3.5 w-3.5" />
													<span>إصدار فاتورة للجلسة</span>
												</button>
											)}

											{allowEdit && (
												<button
													type="button"
													onClick={() => {
														setEditingSession(sess);
														setIsFormOpen(true);
													}}
													className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
												>
													<Pencil className="h-3.5 w-3.5" />
													<span>تعديل</span>
												</button>
											)}

											{allowCancel && (
												<button
													type="button"
													onClick={() => {
														setCancelReason("");
														setCancellingSession(sess);
													}}
													className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
												>
													<Ban className="h-3.5 w-3.5" />
													<span>إلغاء</span>
												</button>
											)}
										</div>
									</div>
								</div>
							</article>
						);
					})}
				</div>
			)}

			{/* نافذة إنشاء / تعديل الجلسة */}
			<SessionFormModal
				isOpen={isFormOpen}
				onClose={() => {
					setIsFormOpen(false);
					setEditingSession(null);
				}}
				patient={patient}
				session={editingSession}
			/>

			{/* نافذة تفاصيل الفاتورة */}
			<InvoiceDetailsModal
				isOpen={Boolean(viewingInvoiceId)}
				onClose={() => setViewingInvoiceId(null)}
				invoiceId={viewingInvoiceId}
			/>

			{/* نافذة تحصيل دفعة مباشرة لفاتورة الجلسة */}
			<PaymentModal
				isOpen={Boolean(collectingInvoice)}
				onClose={() => setCollectingInvoice(null)}
				initialType={PaymentType_PAYMENT}
				lockedPatient={patient}
				lockedInvoice={collectingInvoice}
			/>

			{/* نافذة إصدار فاتورة لجلسة غير مفوترة */}
			<CreateInvoiceModal
				isOpen={Boolean(invoicingSession)}
				onClose={() => setInvoicingSession(null)}
				lockedPatient={patient}
				linkedSession={invoicingSession}
			/>

			{/* نافذة تأكيد إلغاء الجلسة */}
			<Modal
				isOpen={Boolean(cancellingSession)}
				onClose={cancelMutation.isPending ? undefined : () => setCancellingSession(null)}
				title={`تأكيد إلغاء الجلسة #${cancellingSession?.id || ""}`}
				size="sm"
				footer={
					<>
						<button
							type="button"
							onClick={() => setCancellingSession(null)}
							disabled={cancelMutation.isPending}
							className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
						>
							تراجع
						</button>
						<button
							type="button"
							disabled={cancelMutation.isPending}
							onClick={() =>
								cancelMutation.mutate({
									id: cancellingSession.id,
									reason: cancelReason,
								})
							}
							className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
						>
							{cancelMutation.isPending ? (
								<Loader2 className="h-3.5 w-3.5 animate-spin" />
							) : (
								<Ban className="h-3.5 w-3.5" />
							)}
							<span>تأكيد إلغاء الجلسة</span>
						</button>
					</>
				}
			>
				{cancellingSession && (
					<div className="space-y-3 text-xs">
						<div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
							<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
							<p className="leading-relaxed">
								سيتم تغيير حالة الجلسة إلى «ملغاة»، وإلغاء أي فاتورة غير مدفوعة مرتبطة بها تلقائياً.
								(في حال وجود دفعات نشطة على الفاتورة المرتبطة، يجب إلغاء الدفعات أولاً).
							</p>
						</div>

						<div>
							<label className="mb-1 block font-bold text-slate-700">
								سبب الإلغاء (اختياري)
							</label>
							<input
								type="text"
								maxLength={255}
								value={cancelReason}
								onChange={(e) => setCancelReason(e.target.value)}
								placeholder="مثال: إدخال مكرر..."
								className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-500"
							/>
						</div>
					</div>
				)}
			</Modal>
		</div>
	);
}
