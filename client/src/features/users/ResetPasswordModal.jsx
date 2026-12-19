import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { resetUserPassword } from "../../shared/api/usersApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { resetPasswordSchema } from "./userSchemas";

export default function ResetPasswordModal({ isOpen, onClose, targetUser }) {
	const toast = useToast();

	const {
		register,
		handleSubmit,
		reset,
		formState: { errors },
	} = useForm({
		resolver: zodResolver(resetPasswordSchema),
		defaultValues: {
			new_password: "",
			confirm_password: "",
		},
	});

	useEffect(() => {
		if (isOpen) {
			reset({ new_password: "", confirm_password: "" });
		}
	}, [isOpen, reset]);

	const mutation = useMutation({
		mutationFn: ({ new_password }) => resetUserPassword(targetUser.id, new_password),
		onSuccess: (data) => {
			toast.success(data?.message || "تم إعادة تعيين كلمة المرور بنجاح");
			onClose?.();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر إعادة تعيين كلمة المرور"));
		},
	});

	const inputClass = (hasError) =>
		`w-full rounded-xl border bg-white px-3.5 py-2.5 text-left text-sm text-slate-900 transition outline-none placeholder:text-slate-400 disabled:bg-slate-50 ${
			hasError
				? "border-rose-300 focus:border-rose-500 focus:ring-3 focus:ring-rose-100"
				: "border-slate-200 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
		}`;

	return (
		<Modal
			isOpen={isOpen}
			onClose={mutation.isPending ? undefined : onClose}
			title="إعادة تعيين كلمة المرور"
			subtitle={
				targetUser
					? `تعيين كلمة مرور جديدة للمستخدم: ${targetUser.full_name} (@${targetUser.username})`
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
						form="reset-password-form"
						disabled={mutation.isPending}
						className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-70"
					>
						{mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
						<span>تحديث كلمة المرور</span>
					</button>
				</>
			}
		>
			<form
				id="reset-password-form"
				onSubmit={handleSubmit((values) => mutation.mutate(values))}
				noValidate
				className="space-y-4"
			>
				<div>
					<label htmlFor="reset-new-password" className="mb-1.5 block text-sm font-medium text-slate-700">
						كلمة المرور الجديدة <span className="text-rose-500">*</span>
					</label>
					<input
						id="reset-new-password"
						type="password"
						dir="ltr"
						autoComplete="new-password"
						placeholder="6 أحرف على الأقل"
						disabled={mutation.isPending}
						className={inputClass(errors.new_password)}
						{...register("new_password")}
					/>
					{errors.new_password && (
						<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.new_password.message}</p>
					)}
				</div>

				<div>
					<label
						htmlFor="reset-confirm-password"
						className="mb-1.5 block text-sm font-medium text-slate-700"
					>
						تأكيد كلمة المرور <span className="text-rose-500">*</span>
					</label>
					<input
						id="reset-confirm-password"
						type="password"
						dir="ltr"
						autoComplete="new-password"
						placeholder="أعد إدخال كلمة المرور"
						disabled={mutation.isPending}
						className={inputClass(errors.confirm_password)}
						{...register("confirm_password")}
					/>
					{errors.confirm_password && (
						<p className="mt-1.5 text-xs font-medium text-rose-600">
							{errors.confirm_password.message}
						</p>
					)}
				</div>
			</form>
		</Modal>
	);
}
