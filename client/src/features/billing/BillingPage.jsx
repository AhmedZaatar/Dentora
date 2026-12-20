import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
	ArrowUpRight,
	Coins,
	FilePlus2,
	FileText,
	Plus,
	Receipt,
	Wallet,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { voidInvoice, voidPayment } from "../../shared/api/billingApi";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import {
	InvoiceStatus_UNPAID,
	PaymentType_PAYMENT,
	PaymentType_REFUND,
	formatOriginalAmount,
	formatUsd,
	invalidateBillingAndClinicalQueries,
} from "./billingUtils";
import CashboxTab from "./CashboxTab";
import CreateInvoiceModal from "./CreateInvoiceModal";
import InvoiceDetailsModal from "./InvoiceDetailsModal";
import InvoicesTab from "./InvoicesTab";
import PaymentModal from "./PaymentModal";
import PaymentsTab from "./PaymentsTab";
import VoidReasonModal from "./VoidReasonModal";

const TABS = [
	{ key: "cashbox", label: "الصندوق اليومي والتقارير", icon: Coins },
	{ key: "invoices", label: "الفواتير", icon: FileText },
	{ key: "payments", label: "سجل الدفعات والإيصالات", icon: Receipt },
];

export default function BillingPage() {
	const { canApi } = useAuth();
	const [searchParams, setSearchParams] = useSearchParams();
	const queryClient = useQueryClient();
	const toast = useToast();

	const canCreateInvoice = canApi("api/billing", "createInvoice");
	const canCreatePayment = canApi("api/billing", "createPayment");
	const canCreateRefund = canApi("api/billing", "createRefund");

	const initialTab = TABS.some((t) => t.key === searchParams.get("tab"))
		? searchParams.get("tab")
		: "cashbox";

	const [activeTab, setActiveTab] = useState(initialTab);
	const [invoicesInitialStatus, setInvoicesInitialStatus] = useState("");

	// Modals state
	const [paymentModalState, setPaymentModalState] = useState({
		isOpen: false,
		type: PaymentType_PAYMENT,
		lockedPatient: null,
		lockedInvoice: null,
	});
	const [isCreateInvoiceOpen, setIsCreateInvoiceOpen] = useState(false);
	const [viewingInvoiceId, setViewingInvoiceId] = useState(null);
	const [voidingInvoice, setVoidingInvoice] = useState(null);
	const [voidingPayment, setVoidingPayment] = useState(null);
	const [voidError, setVoidError] = useState("");

	const handleTabChange = (tabKey) => {
		setActiveTab(tabKey);
		const next = new URLSearchParams(searchParams);
		next.set("tab", tabKey);
		setSearchParams(next, { replace: true });
	};

	const voidInvoiceMutation = useMutation({
		mutationFn: ({ id, reason }) => voidInvoice(id, reason),
		onSuccess: async () => {
			toast.success("تم إلغاء الفاتورة (VOID) بنجاح");
			setVoidingInvoice(null);
			setVoidError("");
			await invalidateBillingAndClinicalQueries(queryClient);
		},
		onError: (err) => {
			const msg = extractErrorMessage(err, "تعذر إلغاء الفاتورة");
			setVoidError(msg);
			toast.error(msg);
		},
	});

	const voidPaymentMutation = useMutation({
		mutationFn: ({ id, reason }) => voidPayment(id, reason),
		onSuccess: async () => {
			toast.success("تم إلغاء الإيصال (VOID) وتحديث الصندوق والأرصدة");
			setVoidingPayment(null);
			setVoidError("");
			await invalidateBillingAndClinicalQueries(queryClient);
		},
		onError: (err) => {
			const msg = extractErrorMessage(err, "تعذر إلغاء الإيصال");
			setVoidError(msg);
			toast.error(msg);
		},
	});

	return (
		<div className="space-y-6">
			{/* ترويسة الصفحة + شريط الإجراءات السريعة */}
			<div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
				<div className="flex items-start gap-3.5">
					<div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
						<Wallet className="h-6 w-6" />
					</div>
					<div>
						<h2 className="text-lg font-bold text-slate-900">
							المحاسبة والصندوق متعدد العملات
						</h2>
						<p className="mt-1 text-xs text-slate-500 sm:text-sm">
							جرد الصندوق الفعلي لكل عملة، إدارة الفواتير والذمم بالدولار (USD)، وتحصيل الدفعات
							بأسعار صرف مثبّتة لحظياً.
						</p>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2.5">
					{canCreatePayment && (
						<button
							type="button"
							onClick={() =>
								setPaymentModalState({
									isOpen: true,
									type: PaymentType_PAYMENT,
									lockedPatient: null,
									lockedInvoice: null,
								})
							}
							className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
						>
							<Plus className="h-4 w-4" />
							<span>تحصيل دفعة</span>
						</button>
					)}

					{canCreateInvoice && (
						<button
							type="button"
							onClick={() => setIsCreateInvoiceOpen(true)}
							className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
						>
							<FilePlus2 className="h-4 w-4 text-teal-600" />
							<span>فاتورة جديدة</span>
						</button>
					)}

					{canCreateRefund && (
						<button
							type="button"
							onClick={() =>
								setPaymentModalState({
									isOpen: true,
									type: PaymentType_REFUND,
									lockedPatient: null,
									lockedInvoice: null,
								})
							}
							className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
						>
							<ArrowUpRight className="h-4 w-4" />
							<span>تسجيل استرداد</span>
						</button>
					)}
				</div>
			</div>

			{/* حاوية التبويبات الثلاثة */}
			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
				<div className="flex overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-4 pt-2">
					{TABS.map((tab) => {
						const Icon = tab.icon;
						const active = activeTab === tab.key;
						return (
							<button
								key={tab.key}
								type="button"
								onClick={() => handleTabChange(tab.key)}
								className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition ${
									active
										? "border-teal-600 text-teal-700"
										: "border-transparent text-slate-600 hover:text-slate-900"
								}`}
							>
								<Icon className="h-4 w-4" />
								<span>{tab.label}</span>
							</button>
						);
					})}
				</div>

				<div className="p-5 sm:p-6">
					{activeTab === "cashbox" ? (
						<CashboxTab
							onNavigateToUnpaidInvoices={() => {
								setInvoicesInitialStatus(InvoiceStatus_UNPAID);
								handleTabChange("invoices");
							}}
						/>
					) : activeTab === "invoices" ? (
						<InvoicesTab
							initialStatusFilter={invoicesInitialStatus}
							onOpenInvoiceDetails={(id) => setViewingInvoiceId(id)}
							onOpenCollectPayment={(inv) =>
								setPaymentModalState({
									isOpen: true,
									type: PaymentType_PAYMENT,
									lockedPatient: inv.patient || null,
									lockedInvoice: inv,
								})
							}
							onRequestVoidInvoice={(inv) => {
								setVoidError("");
								setVoidingInvoice(inv);
							}}
						/>
					) : (
						<PaymentsTab
							onOpenInvoiceDetails={(id) => setViewingInvoiceId(id)}
							onRequestVoidPayment={(pay) => {
								setVoidError("");
								setVoidingPayment(pay);
							}}
						/>
					)}
				</div>
			</div>

			{/* النوافذ المنبثقة */}
			<PaymentModal
				isOpen={paymentModalState.isOpen}
				onClose={() =>
					setPaymentModalState((prev) => ({
						...prev,
						isOpen: false,
					}))
				}
				initialType={paymentModalState.type}
				lockedPatient={paymentModalState.lockedPatient}
				lockedInvoice={paymentModalState.lockedInvoice}
			/>

			<CreateInvoiceModal
				isOpen={isCreateInvoiceOpen}
				onClose={() => setIsCreateInvoiceOpen(false)}
			/>

			<InvoiceDetailsModal
				isOpen={Boolean(viewingInvoiceId)}
				onClose={() => setViewingInvoiceId(null)}
				invoiceId={viewingInvoiceId}
			/>

			<VoidReasonModal
				isOpen={Boolean(voidingInvoice)}
				onClose={() => setVoidingInvoice(null)}
				targetType="invoice"
				targetLabel={voidingInvoice?.invoice_number || ""}
				summaryText={
					voidingInvoice ? `إجمالي الفاتورة: ${formatUsd(voidingInvoice.total_usd)}` : ""
				}
				isSubmitting={voidInvoiceMutation.isPending}
				serverError={voidError}
				onConfirm={(reason) =>
					voidInvoiceMutation.mutate({ id: voidingInvoice.id, reason })
				}
			/>

			<VoidReasonModal
				isOpen={Boolean(voidingPayment)}
				onClose={() => setVoidingPayment(null)}
				targetType="payment"
				targetLabel={voidingPayment?.receipt_number || ""}
				summaryText={
					voidingPayment
						? `المبلغ: ${formatOriginalAmount(
								voidingPayment.amount_original,
								voidingPayment.currency_code,
								voidingPayment.currency?.symbol,
							)} (${formatUsd(voidingPayment.amount_usd)})`
						: ""
				}
				isSubmitting={voidPaymentMutation.isPending}
				serverError={voidError}
				onConfirm={(reason) =>
					voidPaymentMutation.mutate({ id: voidingPayment.id, reason })
				}
			/>
		</div>
	);
}
