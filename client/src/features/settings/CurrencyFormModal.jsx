import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Lock } from "lucide-react";
import { createCurrency, updateCurrency } from "../../shared/api/currenciesApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { createCurrencySchema, editCurrencySchema, isBaseCurrency } from "./currencySchemas";

export default function CurrencyFormModal({ isOpen, onClose, currency, onSuccess }) {
	const isEdit = Boolean(currency);
	const isBase = isEdit && isBaseCurrency(currency);
	const toast = useToast();

	const {
		register,
		handleSubmit,
		reset,
		setError,
		formState: { errors },
	} = useForm({
		resolver: zodResolver(isEdit ? editCurrencySchema : createCurrencySchema),
		defaultValues: {
			code: "",
			name_ar: "",
			symbol: "",
			exchange_rate_to_usd: "",
		},
	});

	useEffect(() => {
		if (!isOpen) return;
		if (currency) {
			reset({
				code: currency.code || "",
				name_ar: currency.name_ar || "",
				symbol: currency.symbol || "",
				exchange_rate_to_usd: isBaseCurrency(currency)
					? 1
					: Number(currency.exchange_rate_to_usd || 0),
			});
		} else {
			reset({
				code: "",
				name_ar: "",
				symbol: "",
				exchange_rate_to_usd: "",
			});
		}
	}, [isOpen, currency, reset]);

	const mutation = useMutation({
		mutationFn: (payload) =>
			isEdit ? updateCurrency(currency.code, payload) : createCurrency(payload),
		onSuccess: async () => {
			toast.success(isEdit ? "تم تحديث بيانات العملة بنجاح" : "تم إضافة العملة بنجاح");
			await onSuccess?.();
			onClose?.();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, isEdit ? "تعذر تعديل العملة" : "تعذر إضافة العملة"));
			if (Array.isArray(err?.errors)) {
				err.errors.forEach((item) => {
					if (["code", "name_ar", "symbol", "exchange_rate_to_usd"].includes(item?.field)) {
						setError(item.field, { type: "server", message: item.message });
					}
				});
			}
		},
	});

	const onSubmit = (values) => {
		if (isEdit) {
			const payload = {
				name_ar: values.name_ar,
				symbol: values.symbol,
			};
			if (!isBase) {
				payload.exchange_rate_to_usd = Number(values.exchange_rate_to_usd);
			}
			mutation.mutate(payload);
		} else {
			mutation.mutate({
				code: values.code.toUpperCase(),
				name_ar: values.name_ar,
				symbol: values.symbol,
				exchange_rate_to_usd: Number(values.exchange_rate_to_usd),
			});
		}
	};

	const inputClass = (hasError) =>
		`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 transition outline-none placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500 ${
			hasError
				? "border-rose-300 focus:border-rose-500 focus:ring-3 focus:ring-rose-100"
				: "border-slate-200 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
		}`;

	return (
		<Modal
			isOpen={isOpen}
			onClose={mutation.isPending ? undefined : onClose}
			title={isEdit ? `تعديل عملة (${currency.code})` : "إضافة عملة جديدة"}
			subtitle={
				isBase
					? "USD هي عملة الأساس في النظام وسعر صرفها مثبّت دائماً على 1."
					: "يُدخل سعر الصرف مقابل 1 دولار أمريكي (1 USD)."
			}
			size="md"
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
						form="currency-form"
						disabled={mutation.isPending}
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-70"
					>
						{mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
						<span>{isEdit ? "حفظ التعديلات" : "إضافة العملة"}</span>
					</button>
				</>
			}
		>
			<form id="currency-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
					{!isEdit && (
						<div>
							<label htmlFor="currency-code" className="mb-1.5 block text-sm font-medium text-slate-700">
								رمز العملة (Code) <span className="text-rose-500">*</span>
							</label>
							<input
								id="currency-code"
								type="text"
								dir="ltr"
								placeholder="TRY"
								disabled={mutation.isPending}
								className={`${inputClass(errors.code)} text-left uppercase`}
								{...register("code")}
							/>
							{errors.code && (
								<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.code.message}</p>
							)}
						</div>
					)}

					<div>
						<label htmlFor="currency-symbol" className="mb-1.5 block text-sm font-medium text-slate-700">
							رمز العرض <span className="text-rose-500">*</span>
						</label>
						<input
							id="currency-symbol"
							type="text"
							placeholder="₺"
							disabled={mutation.isPending}
							className={inputClass(errors.symbol)}
							{...register("symbol")}
						/>
						{errors.symbol && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.symbol.message}</p>
						)}
					</div>

					<div className={isEdit ? "" : "sm:col-span-2"}>
						<label htmlFor="currency-name" className="mb-1.5 block text-sm font-medium text-slate-700">
							اسم العملة بالعربية <span className="text-rose-500">*</span>
						</label>
						<input
							id="currency-name"
							type="text"
							placeholder="مثال: ليرة تركية"
							disabled={mutation.isPending}
							className={inputClass(errors.name_ar)}
							{...register("name_ar")}
						/>
						{errors.name_ar && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.name_ar.message}</p>
						)}
					</div>

					<div className="sm:col-span-2">
						<label htmlFor="currency-rate" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700">
							<span>سعر الصرف مقابل 1 دولار أمريكي</span>
							{isBase && <Lock className="h-3.5 w-3.5 text-slate-400" />}
							{!isBase && <span className="text-rose-500">*</span>}
						</label>
						<input
							id="currency-rate"
							type="number"
							step="any"
							dir="ltr"
							placeholder="مثال: 15000"
							disabled={mutation.isPending || isBase}
							className={`${inputClass(errors.exchange_rate_to_usd)} text-left`}
							{...register("exchange_rate_to_usd")}
						/>
						{isBase && (
							<p className="mt-1.5 text-xs text-slate-500">
								عملة الأساس (USD) مقفلة ولا يمكن تغيير سعر صرفها عن 1.
							</p>
						)}
						{errors.exchange_rate_to_usd && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">
								{errors.exchange_rate_to_usd.message}
							</p>
						)}
					</div>
				</div>
			</form>
		</Modal>
	);
}
