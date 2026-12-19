import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff, KeyRound, Loader2, Lock } from "lucide-react";
import { changeMyPassword } from "../../shared/api/usersApi";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { changePasswordSchema } from "./changePasswordSchema";

function PasswordInput({ id, label, registration, error, disabled, autoComplete }) {
	const [visible, setVisible] = useState(false);

	return (
		<div>
			<label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
				{label}
			</label>
			<div className="relative">
				<Lock className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
				<input
					id={id}
					type={visible ? "text" : "password"}
					dir="ltr"
					autoComplete={autoComplete}
					placeholder="••••••••"
					disabled={disabled}
					className={`w-full rounded-xl border bg-white py-2.5 pr-10 pl-10 text-left text-sm text-slate-900 transition outline-none placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500 ${
						error
							? "border-rose-300 focus:border-rose-500 focus:ring-3 focus:ring-rose-100"
							: "border-slate-200 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
					}`}
					{...registration}
				/>
				<button
					type="button"
					onClick={() => setVisible((prev) => !prev)}
					aria-label={visible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
					className="absolute top-1/2 left-3 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-600"
				>
					{visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
				</button>
			</div>
			{error && <p className="mt-1.5 text-xs font-medium text-rose-600">{error.message}</p>}
		</div>
	);
}

export default function ChangePasswordCard() {
	const toast = useToast();

	const {
		register,
		handleSubmit,
		reset,
		setError,
		formState: { errors },
	} = useForm({
		resolver: zodResolver(changePasswordSchema),
		defaultValues: {
			currentPassword: "",
			newPassword: "",
			confirmPassword: "",
		},
	});

	const mutation = useMutation({
		mutationFn: ({ currentPassword, newPassword }) =>
			changeMyPassword({ currentPassword, newPassword }),
		onSuccess: (data) => {
			toast.success(data?.message || "تم تحديث كلمة المرور بنجاح");
			reset();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر تحديث كلمة المرور"));
			if (Array.isArray(err?.errors)) {
				err.errors.forEach((item) => {
					if (item?.field === "currentPassword" || item?.field === "newPassword") {
						setError(item.field, { type: "server", message: item.message });
					}
				});
			}
		},
	});

	const onSubmit = (values) => {
		mutation.mutate(values);
	};

	return (
		<section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
			<div className="mb-5 flex items-center gap-3">
				<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
					<KeyRound className="h-5 w-5" />
				</div>
				<div>
					<h3 className="text-base font-bold text-slate-900">تغيير كلمة المرور</h3>
					<p className="text-xs text-slate-500">
						استخدم كلمة مرور قوية لا تقل عن 6 أحرف لحماية حسابك.
					</p>
				</div>
			</div>

			<form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
				<PasswordInput
					id="profile-current-password"
					label="كلمة المرور الحالية"
					autoComplete="current-password"
					registration={register("currentPassword")}
					error={errors.currentPassword}
					disabled={mutation.isPending}
				/>

				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<PasswordInput
						id="profile-new-password"
						label="كلمة المرور الجديدة"
						autoComplete="new-password"
						registration={register("newPassword")}
						error={errors.newPassword}
						disabled={mutation.isPending}
					/>
					<PasswordInput
						id="profile-confirm-password"
						label="تأكيد كلمة المرور الجديدة"
						autoComplete="new-password"
						registration={register("confirmPassword")}
						error={errors.confirmPassword}
						disabled={mutation.isPending}
					/>
				</div>

				<div className="flex justify-end pt-1">
					<button
						type="submit"
						disabled={mutation.isPending}
						className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 focus:ring-3 focus:ring-teal-100 disabled:cursor-not-allowed disabled:opacity-70"
					>
						{mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
						<span>حفظ كلمة المرور الجديدة</span>
					</button>
				</div>
			</form>
		</section>
	);
}
