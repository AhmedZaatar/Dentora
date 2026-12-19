import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { createPatient, updatePatient } from "../../shared/api/patientsApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { patientSchema } from "./patientSchema";

export default function PatientFormModal({ isOpen, onClose, patient, onSuccess }) {
	const isEdit = Boolean(patient);
	const toast = useToast();

	const {
		register,
		handleSubmit,
		reset,
		setError,
		formState: { errors },
	} = useForm({
		resolver: zodResolver(patientSchema),
		defaultValues: {
			full_name: "",
			phone: "",
			gender: "",
			birth_date: "",
			medical_notes: "",
		},
	});

	useEffect(() => {
		if (!isOpen) return;
		if (patient) {
			reset({
				full_name: patient.full_name || "",
				phone: patient.phone || "",
				gender: patient.gender || "",
				birth_date: patient.birth_date || "",
				medical_notes: patient.medical_notes || "",
			});
		} else {
			reset({
				full_name: "",
				phone: "",
				gender: "",
				birth_date: "",
				medical_notes: "",
			});
		}
	}, [isOpen, patient, reset]);

	const mutation = useMutation({
		mutationFn: (payload) => (isEdit ? updatePatient(patient.id, payload) : createPatient(payload)),
		onSuccess: async (saved) => {
			toast.success(isEdit ? "تم تحديث ملف المريض بنجاح" : "تم إضافة ملف المريض بنجاح");
			await onSuccess?.(saved);
			onClose?.();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, isEdit ? "تعذر تحديث ملف المريض" : "تعذر إضافة المريض"));
			if (Array.isArray(err?.errors)) {
				err.errors.forEach((item) => {
					if (["full_name", "phone", "gender", "birth_date", "medical_notes"].includes(item?.field)) {
						setError(item.field, { type: "server", message: item.message });
					}
				});
			}
		},
	});

	const onSubmit = (values) => {
		mutation.mutate({
			full_name: values.full_name,
			phone: values.phone,
			gender: values.gender ? values.gender : null,
			birth_date: values.birth_date ? values.birth_date : null,
			medical_notes: values.medical_notes?.trim() ? values.medical_notes.trim() : null,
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
			title={isEdit ? "تعديل بيانات المريض" : "إضافة مريض جديد"}
			subtitle="أدخل البيانات الشخصية والطبية الأساسية للمريض."
			size="lg"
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
						form="patient-form"
						disabled={mutation.isPending}
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-70"
					>
						{mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
						<span>{isEdit ? "حفظ التعديلات" : "إنشاء الملف"}</span>
					</button>
				</>
			}
		>
			<form id="patient-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<div>
						<label htmlFor="patient-name" className="mb-1.5 block text-sm font-medium text-slate-700">
							الاسم الكامل <span className="text-rose-500">*</span>
						</label>
						<input
							id="patient-name"
							type="text"
							placeholder="محمد خالد الحسن"
							disabled={mutation.isPending}
							className={inputClass(errors.full_name)}
							{...register("full_name")}
						/>
						{errors.full_name && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.full_name.message}</p>
						)}
					</div>

					<div>
						<label htmlFor="patient-phone" className="mb-1.5 block text-sm font-medium text-slate-700">
							رقم الهاتف <span className="text-rose-500">*</span>
						</label>
						<input
							id="patient-phone"
							type="text"
							dir="ltr"
							placeholder="09xxxxxxxx"
							disabled={mutation.isPending}
							className={`${inputClass(errors.phone)} text-left`}
							{...register("phone")}
						/>
						{errors.phone && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.phone.message}</p>
						)}
					</div>

					<div>
						<label htmlFor="patient-gender" className="mb-1.5 block text-sm font-medium text-slate-700">
							الجنس
						</label>
						<select
							id="patient-gender"
							disabled={mutation.isPending}
							className={inputClass(errors.gender)}
							{...register("gender")}
						>
							<option value="">غير محدد</option>
							<option value="MALE">ذكر</option>
							<option value="FEMALE">أنثى</option>
						</select>
						{errors.gender && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.gender.message}</p>
						)}
					</div>

					<div>
						<label htmlFor="patient-birthdate" className="mb-1.5 block text-sm font-medium text-slate-700">
							تاريخ الميلاد
						</label>
						<input
							id="patient-birthdate"
							type="date"
							dir="ltr"
							disabled={mutation.isPending}
							className={`${inputClass(errors.birth_date)} text-left`}
							{...register("birth_date")}
						/>
						{errors.birth_date && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.birth_date.message}</p>
						)}
					</div>

					<div className="sm:col-span-2">
						<label htmlFor="patient-notes" className="mb-1.5 block text-sm font-medium text-slate-700">
							الملاحظات الطبية والحساسيات
						</label>
						<textarea
							id="patient-notes"
							rows={3}
							placeholder="مثال: حساسية تجاه البنسلين، ارتفاع ضغط الدم، سكري..."
							disabled={mutation.isPending}
							className={inputClass(errors.medical_notes)}
							{...register("medical_notes")}
						/>
						{errors.medical_notes && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">
								{errors.medical_notes.message}
							</p>
						)}
					</div>
				</div>
			</form>
		</Modal>
	);
}
