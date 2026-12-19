export default function StatusBadge({
	isActive,
	activeLabel = "نشط",
	inactiveLabel = "معطّل",
}) {
	if (isActive) {
		return (
			<span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
				<span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
				<span>{activeLabel}</span>
			</span>
		);
	}

	return (
		<span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
			<span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
			<span>{inactiveLabel}</span>
		</span>
	);
}
