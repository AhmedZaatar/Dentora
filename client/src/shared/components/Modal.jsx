import { useEffect, useId } from "react";
import { X } from "lucide-react";

const SIZE_CLASSES = {
	sm: "max-w-md",
	md: "max-w-lg",
	lg: "max-w-2xl",
	xl: "max-w-4xl",
	"2xl": "max-w-5xl",
};

const openModalStack = [];
let savedBodyOverflow = "";

export const hasOpenModal = () => openModalStack.length > 0;

export default function Modal({
	isOpen,
	onClose,
	title,
	subtitle,
	size = "md",
	zIndexClass = "z-50",
	children,
	footer,
}) {
	const modalId = useId();

	useEffect(() => {
		if (!isOpen) return undefined;

		if (openModalStack.length === 0) {
			savedBodyOverflow = document.body.style.overflow;
			document.body.style.overflow = "hidden";
		}
		openModalStack.push(modalId);

		const handleKeyDown = (event) => {
			if (event.key === "Escape" && openModalStack[openModalStack.length - 1] === modalId) {
				event.stopPropagation();
				onClose?.();
			}
		};

		window.addEventListener("keydown", handleKeyDown);

		return () => {
			window.removeEventListener("keydown", handleKeyDown);
			const idx = openModalStack.lastIndexOf(modalId);
			if (idx !== -1) {
				openModalStack.splice(idx, 1);
			}
			if (openModalStack.length === 0) {
				document.body.style.overflow = savedBodyOverflow;
			}
		};
	}, [isOpen, onClose, modalId]);

	if (!isOpen) return null;

	const maxWidthClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

	return (
		<div
			className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-4`}
			role="dialog"
			aria-modal="true"
			aria-label={title || "نافذة منبثقة"}
		>
			{/* خلفية التعتيم */}
			<div
				className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px] transition-opacity"
				onClick={(event) => {
					event.stopPropagation();
					onClose?.();
				}}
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
