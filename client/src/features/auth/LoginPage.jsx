import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Stethoscope, User } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import LoadingScreen from "../../shared/components/LoadingScreen";
import { loginSchema } from "./loginSchema";

export default function LoginPage() {
	const { login, isAuthenticated, isLoading } = useAuth();
	const navigate = useNavigate();
	const location = useLocation();
	const [showPassword, setShowPassword] = useState(false);
	const [serverError, setServerError] = useState("");

	const {
		register,
		handleSubmit,
		setError,
		formState: { errors },
	} = useForm({
		resolver: zodResolver(loginSchema),
		defaultValues: {
			username: "",
			password: "",
		},
	});

	const loginMutation = useMutation({
		mutationFn: (credentials) => login(credentials),
		onSuccess: (session) => {
			const requestedPath = location.state?.from?.pathname;
			const fallbackPath = session?.navigation?.[0]?.path || "/dashboard";
			navigate(requestedPath && requestedPath !== "/login" ? requestedPath : fallbackPath, {
				replace: true,
			});
		},
		onError: (err) => {
			setServerError(err?.message || "تعذر تسجيل الدخول، يرجى المحاولة مرة أخرى");

			if (Array.isArray(err?.errors)) {
				err.errors.forEach((item) => {
					if (item?.field === "username" || item?.field === "password") {
						setError(item.field, { type: "server", message: item.message });
					}
				});
			}
		},
	});

	if (isLoading) {
		return <LoadingScreen />;
	}

	if (isAuthenticated) {
		return <Navigate to="/dashboard" replace />;
	}

	const onSubmit = (values) => {
		setServerError("");
		loginMutation.mutate(values);
	};

	return (
		<div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
			<div className="w-full max-w-md">
				{/* ترويسة الهوية البصرية */}
				<div className="mb-8 text-center">
					<div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-sm">
						<Stethoscope className="h-7 w-7" />
					</div>
					<h1 className="text-2xl font-bold tracking-tight text-slate-900">Dentora</h1>
					<p className="mt-1.5 text-sm text-slate-500">نظام إدارة العيادات والمراكز السنية</p>
				</div>

				{/* بطاقة تسجيل الدخول */}
				<div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
					<div className="mb-6">
						<h2 className="text-lg font-bold text-slate-900">تسجيل الدخول</h2>
						<p className="mt-1 text-sm text-slate-500">أدخل بيانات حسابك للوصول إلى لوحة التحكم</p>
					</div>

					{serverError && (
						<div
							role="alert"
							className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
						>
							<AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
							<span>{serverError}</span>
						</div>
					)}

					<form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
						{/* اسم المستخدم */}
						<div>
							<label htmlFor="username" className="mb-1.5 block text-sm font-medium text-slate-700">
								اسم المستخدم
							</label>
							<div className="relative">
								<User className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
								<input
									id="username"
									type="text"
									dir="ltr"
									autoComplete="username"
									placeholder="admin"
									disabled={loginMutation.isPending}
									className={`w-full rounded-xl border bg-white py-2.5 pr-10 pl-3.5 text-left text-sm text-slate-900 transition outline-none placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500 ${
										errors.username
											? "border-rose-300 focus:border-rose-500 focus:ring-3 focus:ring-rose-100"
											: "border-slate-200 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
									}`}
									{...register("username")}
								/>
							</div>
							{errors.username && (
								<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.username.message}</p>
							)}
						</div>

						{/* كلمة المرور */}
						<div>
							<label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-700">
								كلمة المرور
							</label>
							<div className="relative">
								<Lock className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
								<input
									id="password"
									type={showPassword ? "text" : "password"}
									dir="ltr"
									autoComplete="current-password"
									placeholder="••••••••"
									disabled={loginMutation.isPending}
									className={`w-full rounded-xl border bg-white py-2.5 pr-10 pl-10 text-left text-sm text-slate-900 transition outline-none placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500 ${
										errors.password
											? "border-rose-300 focus:border-rose-500 focus:ring-3 focus:ring-rose-100"
											: "border-slate-200 focus:border-teal-600 focus:ring-3 focus:ring-teal-100"
									}`}
									{...register("password")}
								/>
								<button
									type="button"
									onClick={() => setShowPassword((prev) => !prev)}
									aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
									className="absolute top-1/2 left-3 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-600"
								>
									{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
								</button>
							</div>
							{errors.password && (
								<p className="mt-1.5 text-xs font-medium text-rose-600">{errors.password.message}</p>
							)}
						</div>

						{/* زر الإرسال */}
						<button
							type="submit"
							disabled={loginMutation.isPending}
							className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 focus:ring-3 focus:ring-teal-100 disabled:cursor-not-allowed disabled:opacity-70"
						>
							{loginMutation.isPending ? (
								<>
									<Loader2 className="h-4 w-4 animate-spin" />
									<span>جاري تسجيل الدخول...</span>
								</>
							) : (
								<span>دخول</span>
							)}
						</button>
					</form>
				</div>

				<p className="mt-6 text-center text-xs text-slate-400">
					Dentora — منصة سحابية آمنة لإدارة العيادات السنية
				</p>
			</div>
		</div>
	);
}
