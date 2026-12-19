import { memo, useId, useState } from "react";
import { Check } from "lucide-react";
import {
	CONDITION_BY_CODE,
	Dentition_PRIMARY,
	STATUS_BY_CODE,
	ToothRecordStatus_COMPLETED,
	ToothRecordStatus_PLANNED,
	getQuadrantSurfaceLayout,
	getSurfaceLabelAr,
	getToothMeta,
} from "./odontogramConstants";
import { resolveToothVisualState } from "./odontogramUtils";

// Annular sector path helper for 5-surface disc centered at (cx, cy)
const buildSectorPath = (cx, cy, rInner, rOuter, startDeg, endDeg) => {
	const toRad = (deg) => (deg * Math.PI) / 180;
	const p1 = { x: cx + rOuter * Math.cos(toRad(startDeg)), y: cy + rOuter * Math.sin(toRad(startDeg)) };
	const p2 = { x: cx + rOuter * Math.cos(toRad(endDeg)), y: cy + rOuter * Math.sin(toRad(endDeg)) };
	const p3 = { x: cx + rInner * Math.cos(toRad(endDeg)), y: cy + rInner * Math.sin(toRad(endDeg)) };
	const p4 = { x: cx + rInner * Math.cos(toRad(startDeg)), y: cy + rInner * Math.sin(toRad(startDeg)) };
	return [
		`M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
		`A ${rOuter} ${rOuter} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
		`L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
		`A ${rInner} ${rInner} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
		"Z",
	].join(" ");
};

const getOverlayColor = (status, existingColor = "#dc2626") => {
	if (status === ToothRecordStatus_PLANNED) return "#d97706";
	if (status === ToothRecordStatus_COMPLETED) return "#0d9488";
	return existingColor;
};

/**
 * Generates clean anatomical tooth silhouette (crown + roots) in local coordinates
 * centered horizontally at x=32, crown spanning y=44..78, roots spanning y=6..46 (pointing UP).
 * For lower arch, rendered inside a vertical mirror transform.
 */
const getAnatomicalPaths = (morphology, position, isPrimary) => {
	switch (morphology) {
		case "MOLAR":
			return {
				crown: isPrimary
					? "M 14 54 C 13 66, 17 76, 23 76 C 27 76, 29 73, 32 73 C 35 73, 37 76, 41 76 C 47 76, 51 66, 50 54 C 49 47, 45 45, 32 45 C 19 45, 15 47, 14 54 Z"
					: "M 11 54 C 10 67, 14 78, 22 77 C 26 77, 29 73, 32 73 C 35 73, 38 77, 42 77 C 50 78, 54 67, 53 54 C 52 46, 46 44, 32 44 C 18 44, 12 46, 11 54 Z",
				roots: isPrimary
					? "M 17 47 C 14 34, 12 18, 17 11 C 20 8, 24 14, 27 32 C 29 38, 35 38, 37 32 C 40 14, 44 8, 47 11 C 52 18, 50 34, 47 47 Z"
					: "M 14 46 C 11 32, 10 14, 16 9 C 20 7, 23 16, 26 30 L 29 12 C 30 6, 34 6, 35 12 L 38 30 C 41 16, 44 7, 48 9 C 54 14, 53 32, 50 46 Z",
				canals: isPrimary
					? ["M 20 14 C 19 26, 21 38, 24 54", "M 44 14 C 45 26, 43 38, 40 54"]
					: ["M 18 13 C 17 26, 20 38, 24 54", "M 32 10 L 32 54", "M 46 13 C 47 26, 44 38, 40 54"],
				bridgeY: 60,
				crownBounds: { x: isPrimary ? 12 : 9, y: 42, w: isPrimary ? 40 : 46, h: 37 },
			};
		case "PREMOLAR":
			return {
				crown:
					"M 16 54 C 16 67, 20 77, 26 76 C 29 75, 31 72, 32 72 C 33 72, 35 75, 38 76 C 44 77, 48 67, 48 54 C 47 46, 42 44, 32 44 C 22 44, 17 46, 16 54 Z",
				roots:
					position === 4
						? "M 20 46 C 19 32, 19 16, 25 10 C 28 8, 30 16, 32 28 C 34 16, 36 8, 39 10 C 45 16, 45 32, 44 46 Z"
						: "M 21 46 C 21 30, 24 12, 32 8 C 40 12, 43 30, 43 46 Z",
				canals:
					position === 4
						? ["M 26 14 C 25 26, 27 38, 29 54", "M 38 14 C 39 26, 37 38, 35 54"]
						: ["M 32 12 L 32 55"],
				bridgeY: 60,
				crownBounds: { x: 14, y: 42, w: 36, h: 36 },
			};
		case "CANINE":
			return {
				crown:
					"M 17 55 C 17 64, 21 71, 32 79 C 43 71, 47 64, 47 55 C 46 46, 41 44, 32 44 C 23 44, 18 46, 17 55 Z",
				roots: "M 21 46 C 21 28, 25 9, 32 5 C 39 9, 43 28, 43 46 Z",
				canals: ["M 32 10 L 32 55"],
				bridgeY: 59,
				crownBounds: { x: 15, y: 42, w: 34, h: 38 },
			};
		case "INCISOR":
		default: {
			const isCentral = position === 1;
			const halfW = isCentral ? 16 : 13.5;
			return {
				crown: `M ${32 - halfW} 54 C ${32 - halfW} 65, ${32 - halfW + 2} 75, ${32 - halfW + 5} 76 L ${32 + halfW - 5} 76 C ${32 + halfW - 2} 75, ${32 + halfW} 65, ${32 + halfW} 54 C ${32 + halfW - 1} 46, ${32 + halfW - 5} 44, 32 44 C ${32 - halfW + 5} 44, ${32 - halfW + 1} 46, ${32 - halfW} 54 Z`,
				roots: `M ${32 - halfW + 5} 46 C ${32 - halfW + 5} 28, 27 12, 32 8 C 37 12, ${32 + halfW - 5} 28, ${32 + halfW - 5} 46 Z`,
				canals: ["M 32 12 L 32 55"],
				bridgeY: 59,
				crownBounds: { x: 32 - halfW - 2, y: 42, w: halfW * 2 + 4, h: 36 },
			};
		}
	}
};

function ToothSvgComponent({
	toothNumber,
	toothEntry = null,
	chartStatusFilter = "ALL",
	isSelected = false,
	isBulkMode = false,
	isBulkSelected = false,
	onSelectTooth,
	onToggleBulkTooth,
}) {
	const reactId = useId();
	const safeUid = reactId.replace(/[^a-zA-Z0-9_-]/g, "");
	const plannedHatchId = `tooth-planned-hatch-${safeUid}`;

	const [hoveredSurface, setHoveredSurface] = useState(null);

	const meta = getToothMeta(toothNumber);
	if (!meta) return null;

	const isUpper = meta.arch === "UPPER";
	const isPrimary = meta.dentition === Dentition_PRIMARY;
	const visual = resolveToothVisualState(toothEntry, chartStatusFilter);
	const layout = getQuadrantSurfaceLayout(toothNumber);
	const paths = getAnatomicalPaths(meta.morphology, meta.position, isPrimary);

	const discCy = isUpper ? 105 : 27;
	const rOuter = 20.5;
	const rInner = 8.5;

	const sectorDefs = [
		{ slot: "top", code: layout.top, path: buildSectorPath(32, discCy, rInner, rOuter, -135, -45) },
		{ slot: "right", code: layout.right, path: buildSectorPath(32, discCy, rInner, rOuter, -45, 45) },
		{ slot: "bottom", code: layout.bottom, path: buildSectorPath(32, discCy, rInner, rOuter, 45, 135) },
		{ slot: "left", code: layout.left, path: buildSectorPath(32, discCy, rInner, rOuter, 135, 225) },
	];

	const baseEnamelFill = isPrimary ? "#fffbeb" : "#ffffff";
	const baseRootFill = isPrimary ? "#fef3c7" : "#f8fafc";
	const baseStroke = visual.missingStatus ? "#94a3b8" : "#64748b";

	// Determine crown tint when a whole-tooth condition without specific surfaces is present
	const wholeCrownFill = visual.crownStatus
		? visual.crownStatus === ToothRecordStatus_PLANNED
			? `url(#${plannedHatchId})`
			: visual.crownStatus === ToothRecordStatus_COMPLETED
				? "#ccfbf1"
				: "#dbeafe"
		: visual.cariesWholeStatus
			? visual.cariesWholeStatus === ToothRecordStatus_PLANNED
				? `url(#${plannedHatchId})`
				: visual.cariesWholeStatus === ToothRecordStatus_COMPLETED
					? "#ccfbf1"
					: "#fee2e2"
			: visual.fillingWholeStatus
				? visual.fillingWholeStatus === ToothRecordStatus_PLANNED
					? `url(#${plannedHatchId})`
					: visual.fillingWholeStatus === ToothRecordStatus_COMPLETED
						? "#ccfbf1"
						: "#e0f2fe"
				: baseEnamelFill;

	const handleCardClick = () => {
		if (isBulkMode) {
			onToggleBulkTooth?.(toothNumber);
		} else {
			onSelectTooth?.(toothNumber, null);
		}
	};

	const handleSurfaceClick = (event, surfaceCode) => {
		event.stopPropagation();
		if (isBulkMode) {
			onToggleBulkTooth?.(toothNumber);
		} else {
			onSelectTooth?.(toothNumber, surfaceCode);
		}
	};

	const getSurfaceFill = (surfaceCode, isHovered) => {
		const sv = visual.surfaceVisuals[surfaceCode];
		if (sv) {
			return sv.usePlannedHatch ? `url(#${plannedHatchId})` : sv.fill;
		}
		if (visual.missingStatus) return "#f1f5f9";
		if (isHovered && !isBulkMode) return "#ccfbf1";
		return isPrimary ? "#fffef5" : "#f8fafc";
	};

	const getSurfaceStroke = (surfaceCode, isHovered) => {
		const sv = visual.surfaceVisuals[surfaceCode];
		if (sv) return sv.stroke;
		if (isHovered && !isBulkMode) return "#0d9488";
		return "#94a3b8";
	};

	const buildSurfaceTooltip = (surfaceCode) => {
		const sv = visual.surfaceVisuals[surfaceCode];
		const baseTitle = `${toothNumber} — ${getSurfaceLabelAr(surfaceCode, toothNumber)}`;
		if (!sv?.primaryRecord) return baseTitle;
		const condLabel = CONDITION_BY_CODE[sv.primaryRecord.condition_type]?.label_ar || sv.primaryRecord.condition_type;
		const statusLabel = STATUS_BY_CODE[sv.primaryRecord.record_status]?.label_ar || sv.primaryRecord.record_status;
		return `${baseTitle} | ${condLabel} (${statusLabel})`;
	};

	const containerStateClass = isBulkMode
		? isBulkSelected
			? "border-indigo-500 bg-indigo-50/90 ring-2 ring-indigo-300 shadow-xs"
			: "border-transparent bg-transparent hover:border-indigo-200 hover:bg-indigo-50/40"
		: isSelected
			? "border-teal-600 bg-teal-50/80 ring-2 ring-teal-200 shadow-xs"
			: "border-transparent bg-transparent hover:border-slate-200 hover:bg-slate-50";

	const dimClass = visual.isDimmedByFilter ? "opacity-35" : "opacity-100";

	const crownTransform = isUpper ? undefined : "translate(0, 132) scale(1, -1)";

	const renderCrownAndRoot = () => (
		<g transform={crownTransform} className={visual.missingStatus ? "opacity-30" : ""}>
			{/* Root shape */}
			{!visual.implantStatus && (
				<path
					d={paths.roots}
					fill={baseRootFill}
					stroke={baseStroke}
					strokeWidth="1.25"
					strokeDasharray={visual.missingStatus ? "3 2" : undefined}
					strokeLinejoin="round"
				/>
			)}

			{/* Implant screw replacing root */}
			{visual.implantStatus && (
				<g>
					{(() => {
						const impColor = getOverlayColor(visual.implantStatus, "#0369a1");
						const isPlanned = visual.implantStatus === ToothRecordStatus_PLANNED;
						return (
							<>
								<rect
									x="24"
									y="40"
									width="16"
									height="6"
									rx="1.5"
									fill={isPlanned ? "#fef3c7" : impColor}
									stroke={impColor}
									strokeWidth="1.2"
								/>
								<path
									d="M 26 40 L 27.5 11 L 32 7 L 36.5 11 L 38 40 Z"
									fill={isPlanned ? `url(#${plannedHatchId})` : "#e0f2fe"}
									stroke={impColor}
									strokeWidth="1.6"
									strokeDasharray={isPlanned ? "2.5 1.5" : undefined}
								/>
								{[15, 21, 27, 33].map((ty) => (
									<line
										key={ty}
										x1="23.5"
										y1={ty}
										x2="40.5"
										y2={ty - 1.5}
										stroke={impColor}
										strokeWidth="1.9"
										strokeLinecap="round"
									/>
								))}
							</>
						);
					})()}
				</g>
			)}

			{/* Root Canal endodontic lines */}
			{visual.rootCanalStatus && !visual.implantStatus && (
				<g>
					{(() => {
						const rcColor = getOverlayColor(visual.rootCanalStatus, "#e11d48");
						const isPlanned = visual.rootCanalStatus === ToothRecordStatus_PLANNED;
						return paths.canals.map((d, idx) => (
							<path
								key={idx}
								d={d}
								fill="none"
								stroke={rcColor}
								strokeWidth="2.3"
								strokeLinecap="round"
								strokeDasharray={isPlanned ? "3 2" : undefined}
							/>
						));
					})()}
				</g>
			)}

			{/* Crown body */}
			<path
				d={paths.crown}
				fill={wholeCrownFill}
				stroke={
					visual.crownStatus
						? getOverlayColor(visual.crownStatus, "#2563eb")
						: baseStroke
				}
				strokeWidth={visual.crownStatus ? "2.4" : "1.35"}
				strokeDasharray={
					visual.missingStatus || visual.crownStatus === ToothRecordStatus_PLANNED
						? "3 2"
						: undefined
				}
				strokeLinejoin="round"
			/>

			{/* Subtle pulp dot for Root Canal */}
			{visual.rootCanalStatus && !visual.implantStatus && (
				<circle
					cx="32"
					cy="54"
					r="2.6"
					fill={getOverlayColor(visual.rootCanalStatus, "#e11d48")}
				/>
			)}

			{/* Whole-tooth Veneer labial shield arc */}
			{visual.veneerWholeStatus && (
				<path
					d={`M ${paths.crownBounds.x + 6} 66 Q 32 76 ${paths.crownBounds.x + paths.crownBounds.w - 6} 66`}
					fill="none"
					stroke={getOverlayColor(visual.veneerWholeStatus, "#6366f1")}
					strokeWidth="3"
					strokeLinecap="round"
					strokeDasharray={visual.veneerWholeStatus === ToothRecordStatus_PLANNED ? "3 2" : undefined}
				/>
			)}

			{/* Bridge horizontal connector bar */}
			{visual.bridgeStatus && (
				<g>
					<line
						x1="1"
						y1={paths.bridgeY}
						x2="63"
						y2={paths.bridgeY}
						stroke={getOverlayColor(visual.bridgeStatus, "#4f46e5")}
						strokeWidth="3.2"
						strokeLinecap="round"
						strokeDasharray={visual.bridgeStatus === ToothRecordStatus_PLANNED ? "4 2" : undefined}
					/>
					<circle
						cx="32"
						cy={paths.bridgeY}
						r="3.2"
						fill="#ffffff"
						stroke={getOverlayColor(visual.bridgeStatus, "#4f46e5")}
						strokeWidth="2"
					/>
				</g>
			)}

			{/* Whole-tooth fracture jagged crack */}
			{visual.fractureWholeStatus && (
				<polyline
					points="24,48 31,56 26,64 36,71 33,77"
					fill="none"
					stroke={getOverlayColor(visual.fractureWholeStatus, "#ea580c")}
					strokeWidth="2.1"
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
			)}

			{/* Impacted indicator arc + tilt arrow */}
			{visual.impactedStatus && (
				<g>
					<path
						d="M 10 34 Q 32 18 54 34"
						fill="none"
						stroke={getOverlayColor(visual.impactedStatus, "#7c3aed")}
						strokeWidth="2"
						strokeDasharray="3 2"
					/>
					<polygon
						points="55,35 49,33 52,27"
						fill={getOverlayColor(visual.impactedStatus, "#7c3aed")}
					/>
				</g>
			)}
		</g>
	);

	return (
		<div
			role="button"
			tabIndex={0}
			onClick={handleCardClick}
			onKeyDown={(e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					handleCardClick();
				}
			}}
			title={`${toothNumber} — ${meta.nameAr}`}
			aria-label={`${toothNumber} — ${meta.nameAr}${visual.activeCount ? ` (${visual.activeCount} سجل)` : ""}`}
			className={`group relative flex w-[41px] shrink-0 cursor-pointer flex-col items-center rounded-xl border px-0.5 py-1 transition select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 sm:w-[44px] ${containerStateClass} ${dimClass}`}
		>
			{/* Bulk check badge */}
			{isBulkMode && isBulkSelected && (
				<span className="absolute -top-1.5 -right-1 z-20 flex h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs">
					<Check className="h-2.5 w-2.5 stroke-[3]" />
				</span>
			)}

			{/* Multi-record count badge */}
			{!isBulkMode && visual.activeCount > 1 && (
				<span
					title={`${visual.activeCount} سجلات نشطة`}
					className={`absolute -top-1.5 -right-1 z-20 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[9px] font-bold text-white shadow-xs ${
						visual.hasPlanned
							? "bg-amber-500"
							: visual.hasExisting
								? "bg-rose-500"
								: "bg-teal-600"
					}`}
				>
					{visual.activeCount}
				</span>
			)}

			{/* Single-record planned indicator dot */}
			{!isBulkMode && visual.activeCount === 1 && visual.hasPlanned && (
				<span className="absolute top-0.5 left-0.5 z-20 h-2 w-2 rounded-full bg-amber-500 ring-1 ring-white" />
			)}

			{/* Upper FDI Number */}
			{isUpper && (
				<span
					className={`mb-0.5 font-mono text-[11px] leading-none font-bold ${
						isBulkMode && isBulkSelected
							? "text-indigo-700"
							: isSelected
								? "text-teal-700"
								: isPrimary
									? "text-amber-700"
									: "text-slate-700"
					}`}
				>
					{toothNumber}
				</span>
			)}

			{/* Crisp Anatomical Tooth + 5-Surface SVG */}
			<svg viewBox="0 0 64 132" className="h-[78px] w-full overflow-visible sm:h-[84px]">
				<defs>
					<pattern
						id={plannedHatchId}
						width="6"
						height="6"
						patternTransform="rotate(45)"
						patternUnits="userSpaceOnUse"
					>
						<rect width="6" height="6" fill="#fef3c7" />
						<line x1="0" y1="0" x2="0" y2="6" stroke="#f59e0b" strokeWidth="2.4" />
					</pattern>
				</defs>

				{renderCrownAndRoot()}

				{/* 5-Surface Interactive Annular Disc */}
				<g>
					{sectorDefs.map(({ slot, code, path }) => {
						const sv = visual.surfaceVisuals[code];
						const isHovered = hoveredSurface === code;
						return (
							<path
								key={slot}
								d={path}
								fill={getSurfaceFill(code, isHovered)}
								stroke={getSurfaceStroke(code, isHovered)}
								strokeWidth={sv ? sv.strokeWidth : isHovered && !isBulkMode ? 1.5 : 0.9}
								onMouseEnter={() => setHoveredSurface(code)}
								onMouseLeave={() => setHoveredSurface(null)}
								onClick={(e) => handleSurfaceClick(e, code)}
								className="transition-colors"
							>
								<title>{buildSurfaceTooltip(code)}</title>
							</path>
						);
					})}

					{/* Center Occlusal / Incisal surface (O) */}
					<circle
						cx="32"
						cy={discCy}
						r={rInner}
						fill={getSurfaceFill("O", hoveredSurface === "O")}
						stroke={getSurfaceStroke("O", hoveredSurface === "O")}
						strokeWidth={
							visual.surfaceVisuals.O
								? visual.surfaceVisuals.O.strokeWidth
								: hoveredSurface === "O" && !isBulkMode
									? 1.5
									: 0.9
						}
						onMouseEnter={() => setHoveredSurface("O")}
						onMouseLeave={() => setHoveredSurface(null)}
						onClick={(e) => handleSurfaceClick(e, "O")}
						className="transition-colors"
					>
						<title>{buildSurfaceTooltip("O")}</title>
					</circle>

					{/* Tiny fracture crack marker on any fractured surface */}
					{sectorDefs.some(({ code }) => visual.surfaceVisuals[code]?.isFracture) && (
						<polyline
							points={`24,${discCy - 6} 30,${discCy} 27,${discCy + 5} 37,${discCy + 8}`}
							fill="none"
							stroke="#9a3412"
							strokeWidth="1.3"
							className="pointer-events-none"
						/>
					)}
				</g>

				{/* Extraction Bold X Overlay */}
				{visual.extractionStatus && (
					<g className="pointer-events-none">
						{(() => {
							const isPlanned = visual.extractionStatus === ToothRecordStatus_PLANNED;
							const xColor = isPlanned ? "#d97706" : "#dc2626";
							const y1 = isUpper ? 16 : 56;
							const y2 = isUpper ? 78 : 116;
							return (
								<>
									<line
										x1="10"
										y1={y1}
										x2="54"
										y2={y2}
										stroke="#ffffff"
										strokeWidth="5.4"
										strokeLinecap="round"
										opacity="0.7"
									/>
									<line
										x1="54"
										y1={y1}
										x2="10"
										y2={y2}
										stroke="#ffffff"
										strokeWidth="5.4"
										strokeLinecap="round"
										opacity="0.7"
									/>
									<line
										x1="10"
										y1={y1}
										x2="54"
										y2={y2}
										stroke={xColor}
										strokeWidth="3.2"
										strokeLinecap="round"
										strokeDasharray={isPlanned ? "5 3" : undefined}
									/>
									<line
										x1="54"
										y1={y1}
										x2="10"
										y2={y2}
										stroke={xColor}
										strokeWidth="3.2"
										strokeLinecap="round"
										strokeDasharray={isPlanned ? "5 3" : undefined}
									/>
								</>
							);
						})()}
					</g>
				)}
			</svg>

			{/* Lower FDI Number */}
			{!isUpper && (
				<span
					className={`mt-0.5 font-mono text-[11px] leading-none font-bold ${
						isBulkMode && isBulkSelected
							? "text-indigo-700"
							: isSelected
								? "text-teal-700"
								: isPrimary
									? "text-amber-700"
									: "text-slate-700"
					}`}
				>
					{toothNumber}
				</span>
			)}

			{/* Subtle hovered surface micro-label */}
			{hoveredSurface && !isBulkMode && (
				<span className="pointer-events-none absolute -bottom-5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-semibold text-white shadow">
					{getSurfaceLabelAr(hoveredSurface, toothNumber)}
				</span>
			)}
		</div>
	);
}

export default memo(ToothSvgComponent);
