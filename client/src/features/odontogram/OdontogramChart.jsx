import { useId, useMemo } from "react";
import { CheckSquare, Layers, Trash2, X } from "lucide-react";
import ToothSvg from "./ToothSvg";
import {
	DentitionMode_MIXED,
	Dentition_PERMANENT,
	Dentition_PRIMARY,
	LOWER_PERMANENT_LEFT_PATIENT_Q3,
	LOWER_PERMANENT_RIGHT_PATIENT_Q4,
	LOWER_PRIMARY_LEFT_PATIENT_Q7,
	LOWER_PRIMARY_RIGHT_PATIENT_Q8,
	ToothRecordStatus_COMPLETED,
	ToothRecordStatus_EXISTING,
	ToothRecordStatus_PLANNED,
	UPPER_PERMANENT_LEFT_PATIENT_Q2,
	UPPER_PERMANENT_RIGHT_PATIENT_Q1,
	UPPER_PRIMARY_LEFT_PATIENT_Q6,
	UPPER_PRIMARY_RIGHT_PATIENT_Q5,
	getToothMeta,
} from "./odontogramConstants";

const STATUS_FILTER_OPTIONS = [
	{ code: "ALL", label: "الكل" },
	{ code: ToothRecordStatus_EXISTING, label: "الحالات القائمة" },
	{ code: ToothRecordStatus_PLANNED, label: "الخطة العلاجية" },
	{ code: ToothRecordStatus_COMPLETED, label: "المنجز" },
];

export default function OdontogramChart({
	teethMap = {},
	dentitionMode = Dentition_PERMANENT,
	onDentitionModeChange,
	chartStatusFilter = "ALL",
	onChartStatusFilterChange,
	selectedTooth = null,
	onSelectTooth,
	canWrite = false,
	isBulkMode = false,
	onToggleBulkMode,
	bulkSelectedTeeth = [],
	onToggleBulkTooth,
	onSetBulkTeeth,
	onOpenBulkModal,
	summaryCounts = { existing_count: 0, planned_count: 0, completed_count: 0 },
}) {
	const legendReactId = useId();
	const legendHatchId = `legend-planned-hatch-${legendReactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

	const bulkSet = useMemo(() => new Set(bulkSelectedTeeth), [bulkSelectedTeeth]);

	const dentitionRecordCounts = useMemo(() => {
		let permanent = 0;
		let primary = 0;
		Object.values(teethMap || {}).forEach((entry) => {
			const activeLen = Array.isArray(entry?.active_records) ? entry.active_records.length : 0;
			if (activeLen === 0) return;
			if (entry.dentition === Dentition_PRIMARY) primary += activeLen;
			else if (entry.dentition === Dentition_PERMANENT) permanent += activeLen;
		});
		return { permanent, primary, total: permanent + primary };
	}, [teethMap]);

	const hasHiddenPermanentRecords =
		dentitionMode === Dentition_PRIMARY && dentitionRecordCounts.permanent > 0;
	const hasHiddenPrimaryRecords =
		dentitionMode === Dentition_PERMANENT && dentitionRecordCounts.primary > 0;

	const showPermanent =
		dentitionMode === Dentition_PERMANENT || dentitionMode === DentitionMode_MIXED;
	const showPrimary =
		dentitionMode === Dentition_PRIMARY || dentitionMode === DentitionMode_MIXED;

	const visibleUpperTeeth = useMemo(() => {
		const list = [];
		if (showPermanent) {
			list.push(...UPPER_PERMANENT_RIGHT_PATIENT_Q1, ...UPPER_PERMANENT_LEFT_PATIENT_Q2);
		}
		if (showPrimary) {
			list.push(...UPPER_PRIMARY_RIGHT_PATIENT_Q5, ...UPPER_PRIMARY_LEFT_PATIENT_Q6);
		}
		return list;
	}, [showPermanent, showPrimary]);

	const visibleLowerTeeth = useMemo(() => {
		const list = [];
		if (showPrimary) {
			list.push(...LOWER_PRIMARY_RIGHT_PATIENT_Q8, ...LOWER_PRIMARY_LEFT_PATIENT_Q7);
		}
		if (showPermanent) {
			list.push(...LOWER_PERMANENT_RIGHT_PATIENT_Q4, ...LOWER_PERMANENT_LEFT_PATIENT_Q3);
		}
		return list;
	}, [showPermanent, showPrimary]);

	const renderToothRow = (leftTeeth, rightTeeth, rowLabel, isPrimaryRow = false) => (
		<div className="flex flex-col items-center gap-1">
			{dentitionMode === DentitionMode_MIXED && (
				<span
					className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
						isPrimaryRow
							? "bg-amber-50 text-amber-800 border border-amber-200"
							: "bg-slate-100 text-slate-600"
					}`}
				>
					{rowLabel}
				</span>
			)}
			<div className="flex items-stretch justify-center gap-1 sm:gap-1.5">
				{/* Left side of screen = Patient's Right (Q1, Q4, Q5, Q8) aligned toward midline */}
				<div className="flex items-center justify-end gap-0.5 sm:gap-1">
					{leftTeeth.map((toothNum) => (
						<ToothSvg
							key={toothNum}
							toothNumber={toothNum}
							toothEntry={teethMap[String(toothNum)] || null}
							chartStatusFilter={chartStatusFilter}
							isSelected={selectedTooth === toothNum}
							isBulkMode={isBulkMode}
							isBulkSelected={bulkSet.has(toothNum)}
							onSelectTooth={onSelectTooth}
							onToggleBulkTooth={onToggleBulkTooth}
						/>
					))}
				</div>

				{/* Midline Divider */}
				<div className="relative mx-1 flex flex-col items-center justify-center sm:mx-2">
					<div className="h-full w-px bg-teal-400/70" />
				</div>

				{/* Right side of screen = Patient's Left (Q2, Q3, Q6, Q7) aligned toward midline */}
				<div className="flex items-center justify-start gap-0.5 sm:gap-1">
					{rightTeeth.map((toothNum) => (
						<ToothSvg
							key={toothNum}
							toothNumber={toothNum}
							toothEntry={teethMap[String(toothNum)] || null}
							chartStatusFilter={chartStatusFilter}
							isSelected={selectedTooth === toothNum}
							isBulkMode={isBulkMode}
							isBulkSelected={bulkSet.has(toothNum)}
							onSelectTooth={onSelectTooth}
							onToggleBulkTooth={onToggleBulkTooth}
						/>
					))}
				</div>
			</div>
		</div>
	);

	const totalStatusCount =
		Number(summaryCounts?.existing_count || 0) +
		Number(summaryCounts?.planned_count || 0) +
		Number(summaryCounts?.completed_count || 0);

	const getFilterCount = (code) => {
		if (code === "ALL") return totalStatusCount;
		if (code === ToothRecordStatus_EXISTING) return Number(summaryCounts?.existing_count || 0);
		if (code === ToothRecordStatus_PLANNED) return Number(summaryCounts?.planned_count || 0);
		if (code === ToothRecordStatus_COMPLETED) return Number(summaryCounts?.completed_count || 0);
		return 0;
	};

	return (
		<div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
			{/* Top Toolbar (RTL) */}
			<div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 p-4 lg:flex-row lg:items-center lg:justify-between">
				{/* Smart Dentition Switcher */}
				<div className="flex flex-wrap items-center gap-2">
					<div
						className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs"
						role="tablist"
						aria-label="نوع الأسنان"
					>
						<button
							type="button"
							role="tab"
							aria-selected={dentitionMode === Dentition_PERMANENT}
							onClick={() => onDentitionModeChange?.(Dentition_PERMANENT)}
							className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
								dentitionMode === Dentition_PERMANENT
									? "bg-teal-600 text-white shadow-xs"
									: "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
							}`}
						>
							<span>دائمة (32)</span>
							{dentitionRecordCounts.permanent > 0 && (
								<span
									className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
										dentitionMode === Dentition_PERMANENT
											? "bg-white/25 text-white"
											: "bg-teal-100 text-teal-800"
									}`}
								>
									{dentitionRecordCounts.permanent}
								</span>
							)}
						</button>

						<button
							type="button"
							role="tab"
							aria-selected={dentitionMode === Dentition_PRIMARY}
							onClick={() => onDentitionModeChange?.(Dentition_PRIMARY)}
							className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
								dentitionMode === Dentition_PRIMARY
									? "bg-amber-500 text-white shadow-xs"
									: "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
							}`}
						>
							<span>لبنية (20)</span>
							{dentitionRecordCounts.primary > 0 && (
								<span
									className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
										dentitionMode === Dentition_PRIMARY
											? "bg-white/25 text-white"
											: "bg-amber-100 text-amber-800"
									}`}
								>
									{dentitionRecordCounts.primary}
								</span>
							)}
						</button>

						<button
							type="button"
							role="tab"
							aria-selected={dentitionMode === DentitionMode_MIXED}
							onClick={() => onDentitionModeChange?.(DentitionMode_MIXED)}
							className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
								dentitionMode === DentitionMode_MIXED
									? "bg-slate-800 text-white shadow-xs"
									: "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
							}`}
						>
							<span>مختلطة (52)</span>
						</button>
					</div>

					{/* Bulk Selection Mode Toggle (Admin & Doctor with active patient only) */}
					{canWrite && (
						<button
							type="button"
							onClick={onToggleBulkMode}
							className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
								isBulkMode
									? "border-indigo-600 bg-indigo-600 text-white shadow-xs hover:bg-indigo-700"
									: "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
							}`}
						>
							<CheckSquare className="h-3.5 w-3.5" />
							<span>{isBulkMode ? "إنهاء التحديد المتعدد" : "تحديد عدة أسنان"}</span>
						</button>
					)}
				</div>

				{/* Instant Visual Status Filter */}
				<div className="flex flex-wrap items-center gap-1.5">
					{STATUS_FILTER_OPTIONS.map((opt) => {
						const active = chartStatusFilter === opt.code;
						const count = getFilterCount(opt.code);
						let activeClass = "border-slate-800 bg-slate-800 text-white";
						if (opt.code === ToothRecordStatus_EXISTING) {
							activeClass = "border-rose-600 bg-rose-600 text-white";
						} else if (opt.code === ToothRecordStatus_PLANNED) {
							activeClass = "border-amber-500 bg-amber-500 text-white";
						} else if (opt.code === ToothRecordStatus_COMPLETED) {
							activeClass = "border-emerald-600 bg-emerald-600 text-white";
						}
						return (
							<button
								key={opt.code}
								type="button"
								onClick={() => onChartStatusFilterChange?.(opt.code)}
								className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition ${
									active
										? activeClass
										: "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100"
								}`}
							>
								<span>{opt.label}</span>
								<span
									className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
										active ? "bg-white/25 text-white" : "bg-slate-100 text-slate-600"
									}`}
								>
									{count}
								</span>
							</button>
						);
					})}
				</div>
			</div>

			{/* Subtle alert when hidden dentition has active records */}
			{(hasHiddenPermanentRecords || hasHiddenPrimaryRecords) && (
				<div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/75 px-4 py-2 text-xs text-amber-900">
					<span>
						{hasHiddenPrimaryRecords
							? `توجد ${dentitionRecordCounts.primary} سجلات نشطة في الأسنان اللبنية غير المعروضة حالياً.`
							: `توجد ${dentitionRecordCounts.permanent} سجلات نشطة في الأسنان الدائمة غير المعروضة حالياً.`}
					</span>
					<button
						type="button"
						onClick={() =>
							onDentitionModeChange?.(
								hasHiddenPrimaryRecords ? Dentition_PRIMARY : Dentition_PERMANENT,
							)
						}
						className="font-bold text-amber-900 underline decoration-amber-500 underline-offset-2 hover:text-amber-950"
					>
						عرضها الآن
					</button>
				</div>
			)}

			{/* Active Bulk Mode Toolbar */}
			{canWrite && isBulkMode && (
				<div className="space-y-2.5 border-b border-indigo-200 bg-indigo-50/75 px-4 py-3">
					<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
						<div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
							<Layers className="h-4 w-4 text-indigo-600" />
							<span>
								وضع التحديد المتعدد نشط — تم اختيار{" "}
								<span className="rounded bg-indigo-600 px-1.5 py-0.5 font-mono text-[11px] text-white">
									{bulkSelectedTeeth.length}
								</span>{" "}
								/ 32 سناً (انقر على الأسنان مباشرة للتحديد أو الإلغاء)
							</span>
						</div>

						<div className="flex flex-wrap items-center gap-1.5">
							<button
								type="button"
								onClick={() => onSetBulkTeeth?.(visibleUpperTeeth.slice(0, 32))}
								className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
							>
								القوس العلوي
							</button>
							<button
								type="button"
								onClick={() => onSetBulkTeeth?.(visibleLowerTeeth.slice(0, 32))}
								className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
							>
								القوس السفلي
							</button>
							<button
								type="button"
								disabled={bulkSelectedTeeth.length === 0}
								onClick={() => onSetBulkTeeth?.([])}
								className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-45"
							>
								<Trash2 className="h-3 w-3" />
								<span>مسح</span>
							</button>
							<button
								type="button"
								disabled={bulkSelectedTeeth.length === 0}
								onClick={onOpenBulkModal}
								className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
							>
								<Layers className="h-3.5 w-3.5" />
								<span>تطبيق حالة / خطة على المحدد</span>
							</button>
						</div>
					</div>

					{bulkSelectedTeeth.length > 0 && (
						<div className="flex flex-wrap items-center gap-1.5">
							{bulkSelectedTeeth.map((num) => (
								<button
									key={num}
									type="button"
									onClick={() => onToggleBulkTooth?.(num)}
									title={getToothMeta(num)?.nameAr || `#${num}`}
									className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-800 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
								>
									<span>{num}</span>
									<X className="h-3 w-3 opacity-60" />
								</button>
							))}
						</div>
					)}
				</div>
			)}

			{/* Dental Arch SVG Grid — STRICTLY dir="ltr" per international medical charting standard */}
			<div className="overflow-x-auto px-3 py-5 sm:px-5">
				<div dir="ltr" className="mx-auto min-w-[700px] max-w-[820px] space-y-3">
					{/* Upper Arch Header */}
					<div className="grid grid-cols-3 items-center px-2">
						<div className="flex items-center justify-start">
							<span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
								يمين المريض
							</span>
						</div>
						<div className="text-center">
							<span className="text-xs font-bold tracking-wide text-slate-700">
								الفك العلوي
							</span>
						</div>
						<div className="flex items-center justify-end">
							<span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
								يسار المريض
							</span>
						</div>
					</div>

					{/* Upper Arch Rows */}
					<div className="space-y-4">
						{showPermanent &&
							renderToothRow(
								UPPER_PERMANENT_RIGHT_PATIENT_Q1,
								UPPER_PERMANENT_LEFT_PATIENT_Q2,
								"الأسنان الدائمة العلوية (Q1 | Q2)",
								false,
							)}
						{showPrimary &&
							renderToothRow(
								UPPER_PRIMARY_RIGHT_PATIENT_Q5,
								UPPER_PRIMARY_LEFT_PATIENT_Q6,
								"الأسنان اللبنية العلوية (Q5 | Q6)",
								true,
							)}
					</div>

					{/* Horizontal Occlusal Plane Separator */}
					<div className="relative flex items-center py-2">
						<div className="h-px flex-1 bg-gradient-to-r from-slate-200 via-teal-400 to-slate-200" />
						<span className="mx-3 rounded-full border border-teal-200 bg-teal-50 px-3 py-0.5 text-[10px] font-bold text-teal-800">
							خط الإطباق | خط المنتصف
						</span>
						<div className="h-px flex-1 bg-gradient-to-r from-slate-200 via-teal-400 to-slate-200" />
					</div>

					{/* Lower Arch Rows */}
					<div className="space-y-4">
						{showPrimary &&
							renderToothRow(
								LOWER_PRIMARY_RIGHT_PATIENT_Q8,
								LOWER_PRIMARY_LEFT_PATIENT_Q7,
								"الأسنان اللبنية السفلية (Q8 | Q7)",
								true,
							)}
						{showPermanent &&
							renderToothRow(
								LOWER_PERMANENT_RIGHT_PATIENT_Q4,
								LOWER_PERMANENT_LEFT_PATIENT_Q3,
								"الأسنان الدائمة السفلية (Q4 | Q3)",
								false,
							)}
					</div>

					{/* Lower Arch Footer */}
					<div className="grid grid-cols-3 items-center px-2 pt-1">
						<div className="flex items-center justify-start">
							<span className="text-[10px] font-semibold text-slate-400">
								يمين المريض (Q4 / Q8)
							</span>
						</div>
						<div className="text-center">
							<span className="text-xs font-bold tracking-wide text-slate-700">
								الفك السفلي
							</span>
						</div>
						<div className="flex items-center justify-end">
							<span className="text-[10px] font-semibold text-slate-400">
								يسار المريض (Q3 / Q7)
							</span>
						</div>
					</div>
				</div>
			</div>

			{/* Compact Clinical Legend (RTL) */}
			<div className="border-t border-slate-200 bg-slate-50/70 px-4 py-3">
				<div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-[11px] text-slate-600">
					{/* Status Indicators */}
					<div className="flex flex-wrap items-center gap-3">
						<span className="font-bold text-slate-700">دليل الحالة:</span>
						<span className="inline-flex items-center gap-1.5">
							<span className="h-3 w-3 rounded-sm border border-rose-700 bg-rose-500" />
							<span>تسوس قائم</span>
						</span>
						<span className="inline-flex items-center gap-1.5">
							<span className="h-3 w-3 rounded-sm border border-sky-700 bg-sky-500" />
							<span>حشوة قائمة</span>
						</span>
						<span className="inline-flex items-center gap-1.5">
							<span className="h-3 w-3 rounded-sm border border-orange-700 bg-orange-400" />
							<span>كسر</span>
						</span>
						<span className="inline-flex items-center gap-1.5">
							<svg className="h-3.5 w-3.5 rounded-sm border border-amber-600" viewBox="0 0 14 14">
								<defs>
									<pattern
										id={legendHatchId}
										width="5"
										height="5"
										patternTransform="rotate(45)"
										patternUnits="userSpaceOnUse"
									>
										<rect width="5" height="5" fill="#fef3c7" />
										<line x1="0" y1="0" x2="0" y2="5" stroke="#f59e0b" strokeWidth="2" />
									</pattern>
								</defs>
								<rect width="14" height="14" fill={`url(#${legendHatchId})`} />
							</svg>
							<span>خطة علاجية (مخطط كهرماني)</span>
						</span>
						<span className="inline-flex items-center gap-1.5">
							<span className="h-3 w-3 rounded-sm border border-emerald-700 bg-emerald-500" />
							<span>منجز</span>
						</span>
					</div>

					{/* Whole-Tooth Clinical Symbols */}
					<div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500">
						<span className="font-bold text-slate-700">رموز السن:</span>
						<span className="font-medium text-red-600">✕ قلع</span>
						<span className="font-medium text-slate-500">┄ مفقود</span>
						<span className="font-medium text-pink-700">│ معالجة لبية</span>
						<span className="font-medium text-blue-700">▢ تاج</span>
						<span className="font-medium text-cyan-800">⊞ زرعة</span>
						<span className="font-medium text-indigo-700">═ جسر</span>
						<span className="font-medium text-violet-700">↷ منطمر</span>
					</div>
				</div>
			</div>
		</div>
	);
}
