import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

const ToastContext = createContext(null);

const TOAST_STYLES = {
	success: {
		container: "border-emerald-200 bg-emerald-50 text-emerald-900",
		iconClass: "text-emerald-600",
		Icon: CheckCircle2,
	},
	error: {
		container: "border-rose-200 bg-rose-50 text-rose-900",
		iconClass: "text-rose-600",
		Icon: AlertCircle,
	},
	info: {
		container: "border-sky-200 bg-sky-50 text-sky-900",
		iconClass: "text-sky-600",
		Icon: Info,
	},
};

export function extractErrorMessage(err, fallback = "حدث خطأ غير متوقع، يرجى المحاولة مرة أخرى") {
	if (!err) return fallback;
	const baseMessage = typeof err === "string" ? err : err?.message;
	const firstFieldError =
		Array.isArray(err?.errors) && err.errors.length > 0 ? err.errors[0]?.message : null;

	if (firstFieldError && (!baseMessage || baseMessage === "البيانات المدخلة غير صالحة")) {
		return firstFieldError;
	}
	return baseMessage || firstFieldError || fallback;
}

export function ToastProvider({ children }) {
	const [toasts, setToasts] = useState([]);
	const timersRef = useRef(new Map());

	const dismiss = useCallback((id) => {
		const timer = timersRef.current.get(id);
		if (timer) {
			clearTimeout(timer);
			timersRef.current.delete(id);
		}
		setToasts((prev) => prev.filter((item) => item.id !== id));
	}, []);

	const push = useCallback(
		(type, message, duration = 4500) => {
			if (!message) return;
			const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
			setToasts((prev) => [...prev.slice(-4), { id, type, message }]);

			const timer = setTimeout(() => {
				dismiss(id);
			}, duration);
			timersRef.current.set(id, timer);
		},
		[dismiss],
	);

	const toast = useMemo(
		() => ({
			success: (message, duration) => push("success", message, duration),
			error: (message, duration) => push("error", message, duration ?? 5500),
			info: (message, duration) => push("info", message, duration),
			dismiss,
		}),
		[push, dismiss],
	);

	return (
		<ToastContext.Provider value={toast}>
			{children}

			<div
				aria-live="polite"
				aria-atomic="false"
				className="pointer-events-none fixed bottom-5 left-5 z-50 flex w-[calc(100vw-2.5rem)] max-w-sm flex-col gap-2.5"
			>
				{toasts.map((item) => {
					const style = TOAST_STYLES[item.type] || TOAST_STYLES.info;
					const Icon = style.Icon;
					return (
						<div
							key={item.id}
							role={item.type === "error" ? "alert" : "status"}
							className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg transition ${style.container}`}
						>
							<Icon className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${style.iconClass}`} />
							<p className="min-w-0 flex-1 leading-relaxed font-medium">{item.message}</p>
							<button
								type="button"
								onClick={() => dismiss(item.id)}
								aria-label="إغلاق الإشعار"
								className="shrink-0 rounded-md p-0.5 opacity-60 transition hover:opacity-100"
							>
								<X className="h-4 w-4" />
							</button>
						</div>
					);
				})}
			</div>
		</ToastContext.Provider>
	);
}

export function useToast() {
	const context = useContext(ToastContext);
	if (!context) {
		throw new Error("useToast must be used within a ToastProvider");
	}
	return context;
}
