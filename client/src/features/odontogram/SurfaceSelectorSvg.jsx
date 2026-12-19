import { useId } from "react";
import { Lock } from "lucide-react";
import {
	TOOTH_SURFACES,
	getQuadrantSurfaceLayout,
	getSurfaceLabelAr,
	getToothMeta,
} from "./odontogramConstants";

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

export default function SurfaceSelectorSvg({
	toothNumber = null,
	selectedSurfaces = [],
	onChange,
	disabled = false,
	disabledMessage = "هذه الحالة السريرية تُطبّق على السن كاملاً تلقائياً",
}) {
	const reactId = useId();
	const safeUid = reactId.replace(/[^a-zA-Z0-9_-]/g, "");
	const hatchId = `surface-selector-hatch-${safeUid}`;

	const layout = getQuadrantSurfaceLayout(toothNumber);
	const toothMeta = getToothMeta(toothNumber);
	const selectedSet = new Set(Array.isArray(selectedSurfaces) ? selectedSurfaces : []);

	const cx = 68;
	const cy = 68;
	const rOuter = 48;
	const rInner = 19;

	const sectors = [
		{
			slot: "top",
			code: layout.top,
			labelPos: { x: cx, y: cy - 33 },
			path: buildSectorPath(cx, cy, rInner, rOuter, -135, -45),
		},
		{
			slot: "right",
			code: layout.right,
			labelPos: { x: cx + 33, y: cy },
			path: buildSectorPath(cx, cy, rInner, rOuter, -45, 45),
		},
		{
			slot: "bottom",
			code: layout.bottom,
			labelPos: { x: cx, y: cy + 33 },
			path: buildSectorPath(cx, cy, rInner, rOuter, 45, 135),
		},
		{
			slot: "left",
			code: layout.left,
			labelPos: { x: cx - 33, y: cy },
			path: buildSectorPath(cx, cy, rInner, rOuter, 135, 225),
		},
	];

	const toggleSurface = (code) => {
		if (disabled) return;
		const next = new Set(selectedSet);
		if (next.has(code)) {
			next.delete(code);
		} else {
			next.add(code);
		}
		onChange?.(TOOTH_SURFACES.filter((s) => next.has(s)));
	};

	const selectAll = () => {
		if (disabled) return;
		onChange?.([...TOOTH_SURFACES]);
	};

	const clearAll = () => {
		if (disabled) return;
		onChange?.([]);
	};

	return (
		<div className="space-y-2.5">
			<div className="flex items-center justify-between gap-2">
				<span className="text-xs font-bold text-slate-700">
					الأسطح التشريحية المستهدفة{" "}
					{!disabled && (
						<span className="font-normal text-slate-500">
							({selectedSet.size === 0 ? "السن كامل / اختياري" : selectedSurfaces.join("، ")})
						</span>
					)}
				</span>
				{!disabled && (
					<div className="flex items-center gap-1.5">
						<button
							type="button"
							onClick={selectAll}
							className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 transition hover:border-teal-300 hover:text-teal-700"
						>
							الكل
						</button>
						<button
							type="button"
							onClick={clearAll}
							disabled={selectedSet.size === 0}
							className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 transition hover:border-rose-200 hover:text-rose-700 disabled:opacity-40"
						>
							مسح
						</button>
					</div>
				)}
			</div>

			<div
				className={`relative flex flex-col items-center gap-3 rounded-xl border p-3 sm:flex-row ${
					disabled
						? "border-slate-200 bg-slate-100/80"
						: "border-slate-200 bg-slate-50/70"
				}`}
			>
				{/* Enlarged Interactive 5-Surface SVG Disc */}
				<div className="shrink-0" dir="ltr">
					<svg
						viewBox="0 0 136 136"
						className={`h-[124px] w-[124px] ${disabled ? "opacity-45" : ""}`}
					>
						<defs>
							<pattern
								id={hatchId}
								width="6"
								height="6"
								patternTransform="rotate(45)"
								patternUnits="userSpaceOnUse"
							>
								<rect width="6" height="6" fill="#ccfbf1" />
								<line x1="0" y1="0" x2="0" y2="6" stroke="#0d9488" strokeWidth="1.2" />
							</pattern>
						</defs>

						{/* Subtle directional micro-labels */}
						<text
							x={cx}
							y="11"
							textAnchor="middle"
							className="fill-slate-400 text-[9px] font-semibold"
						>
							{layout.top === "B" ? (toothMeta?.isAnterior ? "شفوي" : "دهليزي") : "لساني"}
						</text>
						<text
							x={cx}
							y="131"
							textAnchor="middle"
							className="fill-slate-400 text-[9px] font-semibold"
						>
							{layout.bottom === "B" ? (toothMeta?.isAnterior ? "شفوي" : "دهليزي") : toothMeta?.arch === "UPPER" ? "حنكي" : "لساني"}
						</text>

						{sectors.map(({ slot, code, labelPos, path }) => {
							const active = selectedSet.has(code);
							return (
								<g
									key={slot}
									onClick={() => toggleSurface(code)}
									className={disabled ? "cursor-not-allowed" : "cursor-pointer"}
								>
									<path
										d={path}
										fill={active ? `url(#${hatchId})` : "#ffffff"}
										stroke={active ? "#0f766e" : "#94a3b8"}
										strokeWidth={active ? 2 : 1.2}
										className={disabled ? "" : "transition hover:fill-teal-50"}
									>
										<title>{getSurfaceLabelAr(code, toothNumber)}</title>
									</path>
									<text
										x={labelPos.x}
										y={labelPos.y + 4}
										textAnchor="middle"
										className={`pointer-events-none font-mono text-[12px] font-bold ${
											active ? "fill-teal-900" : "fill-slate-600"
										}`}
									>
										{code}
									</text>
								</g>
							);
						})}

						{/* Center Surface (O) */}
						<g
							onClick={() => toggleSurface("O")}
							className={disabled ? "cursor-not-allowed" : "cursor-pointer"}
						>
							<circle
								cx={cx}
								cy={cy}
								r={rInner}
								fill={selectedSet.has("O") ? "#0d9488" : "#ffffff"}
								stroke={selectedSet.has("O") ? "#0f766e" : "#94a3b8"}
								strokeWidth={selectedSet.has("O") ? 2 : 1.2}
								className={disabled ? "" : "transition hover:fill-teal-50"}
							>
								<title>{getSurfaceLabelAr("O", toothNumber)}</title>
							</circle>
							<text
								x={cx}
								y={cy + 4}
								textAnchor="middle"
								className={`pointer-events-none font-mono text-[12px] font-bold ${
									selectedSet.has("O") ? "fill-white" : "fill-slate-600"
								}`}
							>
								O
							</text>
						</g>
					</svg>
				</div>

				{/* Quick Surface Toggle Pills */}
				<div className="flex flex-1 flex-wrap gap-1.5">
					{TOOTH_SURFACES.map((code) => {
						const active = selectedSet.has(code);
						return (
							<button
								key={code}
								type="button"
								disabled={disabled}
								onClick={() => toggleSurface(code)}
								className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
									active
										? "border-teal-600 bg-teal-600 text-white shadow-xs"
										: "border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50"
								}`}
							>
								<span>{getSurfaceLabelAr(code, toothNumber)}</span>
							</button>
						);
					})}

					{toothNumber && !disabled && (
						<p className="mt-1 w-full text-[10px] leading-relaxed text-slate-500">
							اتجاه القرص مضبوط تشريحياً للربع{" "}
							<span className="font-mono font-bold text-slate-700" dir="ltr">
								Q{toothMeta?.quadrant}
							</span>{" "}
							(السطح الإنسي M باتجاه خط المنتصف).
						</p>
					)}
				</div>

				{/* Whole-Tooth Only Lock Banner */}
				{disabled && (
					<div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white/95 px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs sm:absolute sm:inset-x-3 sm:bottom-3">
						<Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
						<span>{disabledMessage}</span>
					</div>
				)}
			</div>
		</div>
	);
}
