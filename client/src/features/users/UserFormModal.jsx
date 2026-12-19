import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { getClinics } from "../../shared/api/clinicsApi";
import { createUser, updateUser } from "../../shared/api/usersApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import {
	Role_ADMIN,
	Role_DOCTOR,
	Role_RECEPTIONIST,
	ROLE_LABELS_AR,
} from "../../shared/constants/roles";
import { createUserSchema, editUserSchema } from "./userSchemas";

const ROLE_OPTIONS = [Role_ADMIN, Role_DOCTOR, Role_RECEPTIONIST];

export default function UserFormModal({ isOpen, onClose, editingUser, currentUserId, onSuccess }) {
	const isEdit = Boolean(editingUser);
	const isSelf = isEdit && Number(editingUser?.id) === Number(currentUserId);
	const toast = useToast();

	const { data: clinicsData } = useQuery({
		queryKey: ["clinics"],
		queryFn: () => getClinics(),
		enabled: isOpen,
	});
	const clinics = Array.isArray(clinicsData?.items) ? clinicsData.items : [];

	const {
		register,
		handleSubmit,
		reset,
		setError,
		formState: { errors },
	} = useForm({
		resolver: zodResolver(isEdit ? editUserSchema : createUserSchema),
		defaultValues: {
			full_name: "",
			username: "",
			password: "",
			phone: "",
			role: Role_RECEPTIONIST,
			default_clinic_id: "",
		},
	});

	useEffect(() => {
		if (!isOpen) return;
		if (editingUser) {
			reset({
				full_name: editingUser.full_name || "",
				username: editingUser.username || "",
				phone: editingUser.phone || "",
				role: editingUser.role || Role_RECEPTIONIST,
				default_clinic_id: editingUser.default_clinic_id
					? String(editingUser.default_clinic_id)
					: "",
			});
		} else {
			reset({
				full_name: "",
				username: "",
				password: "",
				phone: "",
				role: Role_RECEPTIONIST,
				default_clinic_id: clinics[0]?.id ? String(clinics[0].id) : "",
			});
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isOpen, editingUser, reset]);

	const mutation = useMutation({
		mutationFn: (payload) =>
			isEdit ? updateUser(editingUser.id, payload) : createUser(payload),
		onSuccess: async () => {
			toast.success(isEdit ? "تم تعديل بيانات المستخدم بنجاح" : "تم إنشاء المستخدم بنجاح");
			await onSuccess?.();
			onClose?.();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, isEdit ? "تعذر تعديل المستخدم" : "تعذر إنشاء المستخدم"));
			if (Array.isArray(err?.errors)) {
				err.errors.forEach((item) => {
					if (
						["full_name", "username", "password", "phone", "role", "default_clinic_id"].includes(
							item?.field,
						)
					) {
						setError(item.field, { type: "server", message: item.message });
					}
				});
			}
		},
	});

	const onSubmit = (values) => {
		const payload = {
			full_name: values.full_name,
			username: values.username.toLowerCase(),
			phone: values.phone ? values.phone.trim() : null,
			role: isSelf ? Role_ADMIN : values.role,
			default_clinic_id: values.default_clinic_id ? Number(values.default_clinic_id) : null,
		};
		if (!isEdit) {
			payload.password = values.password;
		}
		mutation.mutate(payload);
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
			title={isEdit ? "تعديل بيانات المستخدم" : "إضافة مستخدم جديد"}
			subtitle={
				isEdit
					? `تعديل الحساب: @${editingUser?.username}`
					: "أدخل بيانات الموظف وحدد دوره الوظيفي وعيادته الافتراضية."
			}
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
						form="user-form"
						disabled={mutation.isPending}
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-70"
					>
						{mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
						<span>{isEdit ? "حفظ التعديلات" : "إنشاء الحساب"}</span>
					</button>
				</>
			}
		>
			<form id="user-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
					{/* الاسم الكامل */}
					<div>
						<label htmlFor="user-full-name" className="mb-1.5 block text-sm font-medium text-slate-700">
							الاسم الكامل <span className="text-rose-500">*</span>
						</label>
						<input
							id="user-full-name"
							type="text"
							placeholder="د. أحمد العلي"
							disabled={mutation.isPending}
							className={inputClass(errors.full_name)}
							{...register("full_name")}
						/>
						{errors.full_name && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.full_name.message}</p>
						)}
					</div>

					{/* اسم المستخدم */}
					<div>
						<label htmlFor="user-username" className="mb-1.5 block text-sm font-medium text-slate-700">
							اسم المستخدم <span className="text-rose-500">*</span>
						</label>
						<input
							id="user-username"
							type="text"
							dir="ltr"
							placeholder="dr.ahmad"
							disabled={mutation.isPending}
							className={`${inputClass(errors.username)} text-left`}
							{...register("username")}
						/>
						{errors.username && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.username.message}</p>
						)}
					</div>

					{/* رقم الهاتف */}
					<div>
						<label htmlFor="user-phone" className="mb-1.5 block text-sm font-medium text-slate-700">
							رقم الهاتف
						</label>
						<input
							id="user-phone"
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

					{/* الدور الوظيفي */}
					<div>
						<label htmlFor="user-role" className="mb-1.5 block text-sm font-medium text-slate-700">
							الدور الوظيفي <span className="text-rose-500">*</span>
						</label>
						<select
							id="user-role"
							disabled={mutation.isPending || isSelf}
							className={inputClass(errors.role)}
							{...register("role")}
						>
							{ROLE_OPTIONS.map((roleKey) => (
								<option key={roleKey} value={roleKey}>
									{ROLE_LABELS_AR[roleKey]}
								</option>
							))}
						</select>
						{isSelf && (
							<p className="mt-1 text-[11px] text-slate-500">
								لا يمكنك تغيير دور حسابك الشخصي عن مدير النظام.
							</p>
						)}
						{errors.role && (
							<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.role.message}</p>
						)}
					</div>

					{/* العيادة الافتراضية */}
					<div className={isEdit ? "sm:col-span-2" : ""}>
						<label htmlFor="user-clinic" className="mb-1.5 block text-sm font-medium text-slate-700">
							العيادة الافتراضية
						</label>
						<select
							id="user-clinic"
							disabled={mutation.isPending}
							className={inputClass(errors.default_clinic_id)}
							{...register("default_clinic_id")}
						>
							<option value="">بدون عيادة محددة</option>
							{clinics.map((clinic) => (
								<option key={clinic.id} value={String(clinic.id)}>
									{clinic.name} {!clinic.is_active ? "(معطّلة)" : ""}
								</option>
							))}
						</select>
					</div>

					{/* كلمة المرور (عند الإنشاء فقط) */}
					{!isEdit && (
						<div>
							<label htmlFor="user-password" className="mb-1.5 block text-sm font-medium text-slate-700">
								كلمة المرور <span className="text-rose-500">*</span>
							</label>
							<input
								id="user-password"
								type="password"
								dir="ltr"
								autoComplete="new-password"
								placeholder="6 أحرف على الأقل"
								disabled={mutation.isPending}
								className={`${inputClass(errors.password)} text-left`}
								{...register("password")}
							/>
							{errors.password && (
								<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.password.message}</p>
							)}
						</div>
					)}
				</div>
			</form>
		</Modal>
	);
}
