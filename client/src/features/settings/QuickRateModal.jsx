import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { updateCurrency } from "../../shared/api/currenciesApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { quickRateSchema } from "./currencySchemas";

export default function QuickRateModal({ isOpen, onClose, currency, onSuccess }) {
	const toast = useToast();

	const {
		register,
		handleSubmit,
		reset,
		formState: { errors },
	} = useForm({
		resolver: zodResolver(quickRateSchema),
		defaultValues: {
			exchange_rate_to_usd: "",
		},
	});

	useEffect(() => {
		if (isOpen && currency) {
			reset({
				exchange_rate_to_usd: Number(currency.exchange_rate_to_usd || 0),
			});
		}
	}, [isOpen, currency, reset]);

	const mutation = useMutation({
		mutationFn: ({ exchange_rate_to_usd }) =>
			updateCurrency(currency.code, { exchange_rate_to_usd: Number(exchange_rate_to_usd) }),
		onSuccess: async () => {
			toast.success(`تم تحديث سعر صرف ${currency?.name_ar || currency?.code} بنجاح`);
			await onSuccess?.();
			onClose?.();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تحديث سعر الصرف"));
		},
	});

	return (
		<Modal
			isOpen={isOpen}
			onClose={mutation.isPending ? undefined : onClose}
			title="تحديث سعر الصرف اليومي"
			subtitle={
				currency
					? `${currency.name_ar} (${currency.code}) — أدخل قيمة 1 دولار أمريكي بهذه العملة.`
					: ""
			}
			size="sm"
			footer={
				<>
					<button
						type="button"
						onClick={onClose}
						disabled={mutation.isPending}
						className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
					>
						إلغاء
					</button>
					<button
						type="submit"
						form="quick-rate-form"
						disabled={mutation.isPending}
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-70"
					>
						{mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
						<span>حفظ السعر</span>
					</button>
				</>
			}
		>
			<form
				id="quick-rate-form"
				onSubmit={handleSubmit((values) => mutation.mutate(values))}
				noValidate
				className="space-y-4"
			>
				<div>
					<label htmlFor="quick-rate-input" className="mb-1.5 block text-sm font-medium text-slate-700">
						1 USD يساوي ({currency?.symbol}) <span className="text-rose-500">*</span>
					</label>
					<input
						id="quick-rate-input"
						type="number"
						step="any"
						dir="ltr"
						autoFocus
						disabled={mutation.isPending}
						className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-left text-base font-semibold text-slate-900 transition outline-none placeholder:text-slate-400 disabled:bg-slate-50 ${
							errors.exchange_rate_to_usd
								? "border-rose-300 focus:border-rose-500 focus:ring-3 focus:ring-rose-100"
								: "border-slate-200 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
						}`}
						{...register("exchange_rate_to_usd")}
					/>
					{errors.exchange_rate_to_usd && (
						<p className="mt-1.5 text-xs font-medium text-rose-600">
							{errors.exchange_rate_to_usd.message}
						</p>
					)}
				</div>
			</form>
		</Modal>
	);
}
