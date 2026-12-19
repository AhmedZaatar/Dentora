import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { createProcedure, updateProcedure } from "../../shared/api/proceduresApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { DEFAULT_PROCEDURE_CATEGORIES, procedureSchema } from "./procedureSchema";

export default function ProcedureFormModal({ isOpen, onClose, procedure, onSuccess }) {
	const isEdit = Boolean(procedure);
	const toast = useToast();

	const {
		register,
		handleSubmit,
		reset,
		setError,
		formState: { errors },
	} = useForm({
		resolver: zodResolver(procedureSchema),
		defaultValues: {
			name: "",
			category: "",
			default_price: "",
		},
	});

	useEffect(() => {
		if (!isOpen) return;
		if (procedure) {
			reset({
				name: procedure.name || "",
				category: procedure.category || "",
				default_price: Number(procedure.default_price ?? 0),
			});
		} else {
			reset({
				name: "",
				category: "",
				default_price: "",
			});
		}
	}, [isOpen, procedure, reset]);

	const mutation = useMutation({
		mutationFn: (payload) =>
			isEdit ? updateProcedure(procedure.id, payload) : createProcedure(payload),
		onSuccess: async () => {
			toast.success(isEdit ? "تم تعديل الإجراء العلاجي بنجاح" : "تم إضافة الإجراء العلاجي بنجاح");
			await onSuccess?.();
			onClose?.();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, isEdit ? "تعذر تعديل الإجراء" : "تعذر إضافة الإجراء"));
			if (Array.isArray(err?.errors)) {
				err.errors.forEach((item) => {
					if (["name", "category", "default_price"].includes(item?.field)) {
						setError(item.field, { type: "server", message: item.message });
					}
				});
			}
		},
	});

	const onSubmit = (values) => {
		mutation.mutate({
			name: values.name,
			category: values.category,
			default_price: Number(values.default_price),
		});
	};

	const inputClass = (hasError) =>
		`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 transition outline-none placeholder:text-slate-400 disabled:bg-slate-50 ${
			hasError
				? "border-rose-300 focus:border-rose-500 focus:ring-3 focus:ring-rose-100"
				: "border-slate-200 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
		}`;

	return (
		<Modal
			isOpen={isOpen}
			onClose={mutation.isPending ? undefined : onClose}
			title={isEdit ? "تعديل إجراء علاجي" : "إضافة إجراء علاجي جديد"}
			subtitle="يُحدد السعر الافتراضي بالدولار الأمريكي (USD)."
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
						form="procedure-form"
						disabled={mutation.isPending}
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-70"
					>
						{mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
						<span>{isEdit ? "حفظ التعديلات" : "إضافة الإجراء"}</span>
					</button>
				</>
			}
		>
			<form id="procedure-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
				<div>
					<label htmlFor="procedure-name" className="mb-1.5 block text-sm font-medium text-slate-700">
						اسم الإجراء العلاجي <span className="text-rose-500">*</span>
					</label>
					<input
						id="procedure-name"
						type="text"
						placeholder="مثال: حشوة تجميلية ضوئية"
						disabled={mutation.isPending}
						className={inputClass(errors.name)}
						{...register("name")}
					/>
					{errors.name && (
						<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.name.message}</p>
					)}
				</div>

				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<div>
						<label htmlFor="procedure-category" className="mb-1.5 block text-sm font-medium text-slate-700">
							التصنيف <span className="text-rose-500">*</span>
						</label>
						<input
							id="procedure-category"
							type="text"
							list="procedure-categories"
							placeholder="اختر أو اكتب تصنيفاً"
							disabled={mutation.isPending}
							className={inputClass(errors.category)}
							{...register("category")}
						/>
						<datalist id="procedure-categories">
							{DEFAULT_PROCEDURE_CATEGORIES.map((cat) => (
								<option key={cat} value={cat} />
							))}
						</datalist>
						{errors.category && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.category.message}</p>
						)}
					</div>

					<div>
						<label htmlFor="procedure-price" className="mb-1.5 block text-sm font-medium text-slate-700">
							السعر الافتراضي (USD) <span className="text-rose-500">*</span>
						</label>
						<input
							id="procedure-price"
							type="number"
							step="0.01"
							min="0"
							dir="ltr"
							placeholder="40.00"
							disabled={mutation.isPending}
							className={`${inputClass(errors.default_price)} text-left`}
							{...register("default_price")}
						/>
						{errors.default_price && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">
								{errors.default_price.message}
							</p>
						)}
					</div>
				</div>
			</form>
		</Modal>
	);
}
