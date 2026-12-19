import { useEffect } from "react";
import { X } from "lucide-react";

const SIZE_CLASSES = {
	sm: "max-w-md",
	md: "max-w-lg",
	lg: "max-w-2xl",
};

export default function Modal({ isOpen, onClose, title, subtitle, size = "md", children, footer }) {
	useEffect(() => {
		if (!isOpen) return undefined;

		const handleKeyDown = (event) => {
			if (event.key === "Escape") {
				onClose?.();
			}
		};

		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		window.addEventListener("keydown", handleKeyDown);

		return () => {
			document.body.style.overflow = previousOverflow;
			window.removeEventListener("keydown", handleKeyDown);
		};
	}, [isOpen, onClose]);

	if (!isOpen) return null;

	const maxWidthClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center p-4"
			role="dialog"
			aria-modal="true"
			aria-label={title || "نافذة منبثقة"}
		>
			{/* خلفية التعتيم */}
			<div
				className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px] transition-opacity"
				onClick={() => onClose?.()}
				aria-hidden="true"
			/>

			{/* محتوى النافذة */}
			<div
				className={`relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl ${maxWidthClass}`}
			>
				{/* الترويسة */}
				<div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
					<div className="min-w-0">
						<h3 className="text-base font-bold text-slate-900">{title}</h3>
						{subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
					</div>
					<button
						type="button"
						onClick={() => onClose?.()}
						aria-label="إغلاق النافذة"
						className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
					>
						<X className="h-5 w-5" />
					</button>
				</div>

				{/* الجسم */}
				<div className="overflow-y-auto px-6 py-5">{children}</div>

				{/* التذييل الاختياري */}
				{footer && (
					<div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5">
						{footer}
					</div>
				)}
			</div>
		</div>
	);
}
