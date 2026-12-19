import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { createClinic, updateClinic } from "../../shared/api/clinicsApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { clinicSchema } from "./clinicSchema";

export default function ClinicFormModal({ isOpen, onClose, clinic, onSuccess }) {
	const isEdit = Boolean(clinic);
	const toast = useToast();

	const {
		register,
		handleSubmit,
		reset,
		setError,
		formState: { errors },
	} = useForm({
		resolver: zodResolver(clinicSchema),
		defaultValues: {
			name: "",
		},
	});

	useEffect(() => {
		if (isOpen) {
			reset({ name: clinic?.name || "" });
		}
	}, [isOpen, clinic, reset]);

	const mutation = useMutation({
		mutationFn: (values) => (isEdit ? updateClinic(clinic.id, values) : createClinic(values)),
		onSuccess: async () => {
			toast.success(isEdit ? "تم تعديل بيانات العيادة بنجاح" : "تم إضافة العيادة بنجاح");
			await onSuccess?.();
			onClose?.();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, isEdit ? "تعذر تعديل العيادة" : "تعذر إضافة العيادة"));
			if (Array.isArray(err?.errors)) {
				err.errors.forEach((item) => {
					if (item?.field === "name") {
						setError("name", { type: "server", message: item.message });
					}
				});
			}
		},
	});

	const onSubmit = (values) => {
		mutation.mutate(values);
	};

	return (
		<Modal
			isOpen={isOpen}
			onClose={mutation.isPending ? undefined : onClose}
			title={isEdit ? "تعديل بيانات العيادة" : "إضافة عيادة جديدة"}
			subtitle={
				isEdit
					? "قم بتحديث اسم العيادة ليظهر في كافة أنحاء النظام."
					: "عند وجود أكثر من عيادة نشطة يتحول النظام تلقائياً إلى وضع المركز متعدد العيادات."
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
						form="clinic-form"
						disabled={mutation.isPending}
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-70"
					>
						{mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
						<span>{isEdit ? "حفظ التعديلات" : "إضافة العيادة"}</span>
					</button>
				</>
			}
		>
			<form id="clinic-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
				<div>
					<label htmlFor="clinic-name" className="mb-1.5 block text-sm font-medium text-slate-700">
						اسم العيادة <span className="text-rose-500">*</span>
					</label>
					<input
						id="clinic-name"
						type="text"
						placeholder="مثال: عيادة التقويم والتجميل"
						disabled={mutation.isPending}
						className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 transition outline-none placeholder:text-slate-400 disabled:bg-slate-50 ${
							errors.name
								? "border-rose-300 focus:border-rose-500 focus:ring-3 focus:ring-rose-100"
								: "border-slate-200 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
						}`}
						{...register("name")}
					/>
					{errors.name && (
						<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.name.message}</p>
					)}
				</div>
			</form>
		</Modal>
	);
}
