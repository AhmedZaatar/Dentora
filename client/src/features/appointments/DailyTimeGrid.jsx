import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, Building2, Plus } from "lucide-react";
import {
	addMinutesToTime,
	computeColumnLanes,
	formatTimeHHMM,
	getCurrentLocalMinutes,
	getStatusMeta,
	getTodayLocal,
	minutesToHHMM,
	timeToMinutes,
} from "./appointmentUtils";

const SLOT_MINUTES = 30;
const PX_PER_MINUTE = 2; // 60px per 30-minute slot
const SLOT_HEIGHT = SLOT_MINUTES * PX_PER_MINUTE;
const DEFAULT_START_MIN = 8 * 60; // 08:00
const DEFAULT_END_MIN = 22 * 60; // 22:00

export default function DailyTimeGrid({
	selectedDate,
	mode = "doctors", // "doctors" | "clinics"
	columns = [],
	appointments = [],
	availabilityByDoctorId,
	selectedDoctorFilter = "",
	selectedClinicFilter = "",
	clinicsById,
	isMultiClinic = false,
	canBook = false,
	onSlotClick,
	onAppointmentClick,
}) {
	const scrollContainerRef = useRef(null);
	const isToday = selectedDate === getTodayLocal();
	const [nowMinutes, setNowMinutes] = useState(getCurrentLocalMinutes);

	useEffect(() => {
		if (!isToday) return undefined;
		setNowMinutes(getCurrentLocalMinutes());
		const timer = setInterval(() => {
			setNowMinutes(getCurrentLocalMinutes());
		}, 60_000);
		return () => clearInterval(timer);
	}, [isToday]);

	// Dynamically expand timeline range if any appointment or shift falls outside 08:00 - 22:00
	const { startMin, endMin, slots } = useMemo(() => {
		let minM = DEFAULT_START_MIN;
		let maxM = DEFAULT_END_MIN;

		const expand = (startStr, endStr) => {
			const s = timeToMinutes(startStr);
			const e = timeToMinutes(endStr);
			if (!Number.isNaN(s)) minM = Math.min(minM, Math.floor(s / 30) * 30);
			if (!Number.isNaN(e)) maxM = Math.max(maxM, Math.ceil(e / 30) * 30);
		};

		for (const appt of appointments) {
			expand(appt.start_time, appt.end_time);
		}

		if (availabilityByDoctorId) {
			for (const day of availabilityByDoctorId.values()) {
				for (const ws of day?.weekly_slots || []) {
					expand(ws.start_time, ws.end_time);
				}
				for (const ex of day?.exceptions || []) {
					if (ex.start_time && ex.end_time) {
						expand(ex.start_time, ex.end_time);
					}
				}
			}
		}

		minM = Math.max(0, minM);
		maxM = Math.min(24 * 60, Math.max(minM + 60, maxM));

		const slotList = [];
		for (let m = minM; m < maxM; m += SLOT_MINUTES) {
			slotList.push(m);
		}

		return { startMin: minM, endMin: maxM, slots: slotList };
	}, [appointments, availabilityByDoctorId]);

	const totalHeight = (endMin - startMin) * PX_PER_MINUTE;

	// Smooth auto-scroll to current time (when viewing today) or earliest active shift
	useEffect(() => {
		const container = scrollContainerRef.current;
		if (!container) return;

		let targetMin = null;
		if (isToday && nowMinutes >= startMin && nowMinutes <= endMin) {
			targetMin = Math.max(startMin, nowMinutes - 90);
		} else if (availabilityByDoctorId) {
			let earliest = Infinity;
			for (const day of availabilityByDoctorId.values()) {
				for (const ws of day?.weekly_slots || []) {
					const s = timeToMinutes(ws.start_time);
					if (!Number.isNaN(s) && s < earliest) earliest = s;
				}
			}
			if (Number.isFinite(earliest)) {
				targetMin = Math.max(startMin, earliest - 30);
			}
		}

		if (targetMin !== null) {
			const top = Math.max(0, (targetMin - startMin) * PX_PER_MINUTE);
			container.scrollTo({ top, behavior: "smooth" });
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selectedDate, mode]);

	const appointmentsByColumn = useMemo(() => {
		const map = new Map();
		for (const col of columns) {
			map.set(Number(col.id), []);
		}
		for (const appt of appointments) {
			const colId = mode === "clinics" ? Number(appt.clinic_id) : Number(appt.doctor_id);
			if (map.has(colId)) {
				map.get(colId).push(appt);
			}
		}
		return map;
	}, [columns, appointments, mode]);

	const getColumnShading = (col) => {
		// In clinics mode with "All Doctors" filter, keep cells clean without mixing doctor schedules
		if (mode === "clinics" && !selectedDoctorFilter) {
			return {
				configured: false,
				isOffBase: false,
				day: null,
				weeklyBlocks: [],
				extraBlocks: [],
				unavailableBlocks: [],
				fullDayUnavailable: null,
			};
		}

		const targetDocId = mode === "clinics" ? Number(selectedDoctorFilter) : Number(col.id);
		const day = availabilityByDoctorId?.get(targetDocId) || null;

		if (!day || day.status === "UNCONFIGURED") {
			return {
				configured: false,
				isOffBase: false,
				day,
				weeklyBlocks: [],
				extraBlocks: [],
				unavailableBlocks: [],
				fullDayUnavailable: null,
			};
		}

		const colClinicId = mode === "clinics" ? Number(col.id) : null;

		const weeklyBlocks = (day.weekly_slots || [])
			.filter((ws) => {
				if (colClinicId === null) return true;
				return ws.clinic_id === null || Number(ws.clinic_id) === colClinicId;
			})
			.map((ws) => ({
				startMin: timeToMinutes(ws.start_time),
				endMin: timeToMinutes(ws.end_time),
				clinicId: ws.clinic_id,
			}))
			.filter((b) => !Number.isNaN(b.startMin) && !Number.isNaN(b.endMin) && b.startMin < b.endMin);

		const extraBlocks = (day.exceptions || [])
			.filter((ex) => {
				if (ex.type !== "EXTRA" || !ex.start_time || !ex.end_time) return false;
				if (colClinicId === null) return true;
				return ex.clinic_id === null || Number(ex.clinic_id) === colClinicId;
			})
			.map((ex) => ({
				id: ex.id,
				startMin: timeToMinutes(ex.start_time),
				endMin: timeToMinutes(ex.end_time),
				reason: ex.reason,
				clinicId: ex.clinic_id,
			}))
			.filter((b) => !Number.isNaN(b.startMin) && !Number.isNaN(b.endMin) && b.startMin < b.endMin);

		const unavailableExceptions = (day.exceptions || []).filter(
			(ex) => ex.type === "UNAVAILABLE",
		);
		const fullDayUnavailable =
			unavailableExceptions.find((ex) => ex.start_time === null && ex.end_time === null) || null;
		const unavailableBlocks = unavailableExceptions
			.filter((ex) => ex.start_time && ex.end_time)
			.map((ex) => ({
				id: ex.id,
				startMin: timeToMinutes(ex.start_time),
				endMin: timeToMinutes(ex.end_time),
				reason: ex.reason,
			}))
			.filter((b) => !Number.isNaN(b.startMin) && !Number.isNaN(b.endMin) && b.startMin < b.endMin);

		return {
			configured: true,
			isOffBase: true,
			day,
			weeklyBlocks,
			extraBlocks,
			unavailableBlocks,
			fullDayUnavailable,
		};
	};

	const handleSlotClickInternal = (col, slotMinutes, shading) => {
		if (!canBook || !onSlotClick) return;
		const startStr = minutesToHHMM(slotMinutes);
		const endStr = addMinutesToTime(startStr, 30);

		if (mode === "clinics") {
			onSlotClick({
				date: selectedDate,
				start_time: startStr,
				end_time: endStr,
				doctor_id: selectedDoctorFilter ? Number(selectedDoctorFilter) : "",
				clinic_id: Number(col.id),
			});
			return;
		}

		// Doctors mode: resolve best clinic pre-fill
		let clinicId = "";
		if (selectedClinicFilter) {
			clinicId = Number(selectedClinicFilter);
		} else {
			const matchingExtra = shading.extraBlocks.find(
				(b) => b.startMin <= slotMinutes && b.endMin > slotMinutes && b.clinicId,
			);
			const matchingWeekly = shading.weeklyBlocks.find(
				(b) => b.startMin <= slotMinutes && b.endMin > slotMinutes && b.clinicId,
			);
			if (matchingExtra?.clinicId) {
				clinicId = Number(matchingExtra.clinicId);
			} else if (matchingWeekly?.clinicId) {
				clinicId = Number(matchingWeekly.clinicId);
			} else if (col.default_clinic_id && clinicsById?.has(Number(col.default_clinic_id))) {
				clinicId = Number(col.default_clinic_id);
			}
		}

		onSlotClick({
			date: selectedDate,
			start_time: startStr,
			end_time: endStr,
			doctor_id: Number(col.id),
			clinic_id: clinicId,
		});
	};

	const nowLineTop =
		isToday && nowMinutes >= startMin && nowMinutes <= endMin
			? (nowMinutes - startMin) * PX_PER_MINUTE
			: null;

	const isSingleColumn = columns.length === 1;

	if (columns.length === 0) {
		return (
			<div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
				<p className="text-sm font-semibold text-slate-700">
					{mode === "clinics"
						? "لا توجد عيادات نشطة لعرضها في الشبكة الزمنية."
						: "لا يوجد أطباء نشطون لعرضهم في الشبكة الزمنية."}
				</p>
			</div>
		);
	}

	return (
		<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
			{/* دليل الألوان السريع */}
			<div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2 text-[11px] font-medium text-slate-600">
				<div className="flex flex-wrap items-center gap-x-4 gap-y-1">
					<span className="inline-flex items-center gap-1.5">
						<span className="h-3 w-3 rounded border border-slate-300 bg-white" />
						<span>دوام عادي</span>
					</span>
					<span className="inline-flex items-center gap-1.5">
						<span className="h-3 w-3 rounded border border-emerald-300 bg-emerald-100" />
						<span>دوام إضافي</span>
					</span>
					<span className="inline-flex items-center gap-1.5">
						<span className="h-3 w-3 rounded border border-rose-300 bg-rose-100" />
						<span>اعتذار / إجازة</span>
					</span>
					<span className="inline-flex items-center gap-1.5">
						<span className="h-3 w-3 rounded border border-slate-300 bg-slate-200" />
						<span>خارج الدوام</span>
					</span>
				</div>
				{canBook && (
					<span className="text-[11px] text-teal-700 font-semibold">
						انقر على أي خانة زمنية للحجز السريع (بما في ذلك الحالات الطارئة)
					</span>
				)}
			</div>

			{/* حاوية التمرير العمودي والأفقي */}
			<div
				ref={scrollContainerRef}
				className="max-h-[calc(100vh-280px)] min-h-[480px] overflow-auto"
			>
				<div className="flex min-w-max flex-col">
					{/* ترويسة الأعمدة (مثبتة بالأعلى) */}
					<div className="sticky top-0 z-30 flex border-b border-slate-200 bg-white shadow-xs">
						<div className="sticky right-0 z-40 flex w-18 shrink-0 items-center justify-center border-l border-slate-200 bg-slate-50 px-1 py-3 text-[11px] font-bold text-slate-500">
							الوقت
						</div>
						{columns.map((col) => {
							const colAppts = appointmentsByColumn.get(Number(col.id)) || [];
							const activeCount = colAppts.filter((a) => a.status !== "CANCELLED").length;
							const shading = getColumnShading(col);
							const day = shading.day;

							return (
								<div
									key={col.id}
									className={`flex flex-1 flex-col justify-center gap-1 border-l border-slate-200 px-3 py-2.5 last:border-l-0 ${
										isSingleColumn ? "min-w-[280px]" : "min-w-[220px]"
									}`}
								>
									<div className="flex items-center justify-between gap-2">
										<p className="flex items-center gap-1.5 truncate text-sm font-bold text-slate-900">
											{mode === "clinics" && (
												<Building2 className="h-4 w-4 shrink-0 text-teal-600" />
											)}
											<span className="truncate">
												{mode === "clinics" ? col.name : `د. ${col.full_name}`}
											</span>
										</p>
										<span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
											{activeCount}
										</span>
									</div>

									{/* تلميح حالة دوام الطبيب */}
									{mode === "doctors" && day && (
										<div className="flex flex-wrap items-center gap-1">
											{day.status === "UNCONFIGURED" && (
												<span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
													لم يُضبط الدوام
												</span>
											)}
											{day.status === "OFF" && (
												<span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
													يوم عطلة
												</span>
											)}
											{day.full_day_unavailable && (
												<span
													title={shading.fullDayUnavailable?.reason || "معتذر طوال اليوم"}
													className="rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700"
												>
													معتذر طوال اليوم
												</span>
											)}
											{day.status === "EXTRA_ONLY" && (
												<span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
													دوام إضافي فقط
												</span>
											)}
											{day.status === "AVAILABLE" && shading.extraBlocks.length > 0 && (
												<span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
													+ دوام إضافي
												</span>
											)}
										</div>
									)}

									{mode === "clinics" && selectedDoctorFilter && day?.status === "UNCONFIGURED" && (
										<span className="w-fit rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
											لم يُضبط دوام الطبيب
										</span>
									)}
								</div>
							);
						})}
					</div>

					{/* جسم الشبكة الزمنية */}
					<div className="relative flex" style={{ height: `${totalHeight}px` }}>
						{/* محور الأوقات العمودي */}
						<div className="sticky right-0 z-25 w-18 shrink-0 border-l border-slate-200 bg-slate-50/95 select-none">
							{slots.map((slotM) => {
								const isHour = slotM % 60 === 0;
								return (
									<div
										key={slotM}
										style={{ height: `${SLOT_HEIGHT}px` }}
										className={`relative flex justify-center border-b ${
											isHour ? "border-slate-200" : "border-slate-100"
										}`}
									>
										<span
											dir="ltr"
											className={`absolute -top-2.5 bg-slate-50 px-1 font-mono text-[11px] ${
												slotM === startMin ? "top-0.5" : ""
											} ${isHour ? "font-bold text-slate-700" : "font-normal text-slate-400"}`}
										>
											{minutesToHHMM(slotM)}
										</span>
									</div>
								);
							})}
						</div>

						{/* الأعمدة */}
						{columns.map((col) => {
							const shading = getColumnShading(col);
							const colAppts = appointmentsByColumn.get(Number(col.id)) || [];
							const positionedItems = computeColumnLanes(colAppts);

							return (
								<div
									key={col.id}
									className={`relative flex-1 border-l border-slate-200 last:border-l-0 ${
										isSingleColumn ? "min-w-[280px]" : "min-w-[220px]"
									} ${shading.isOffBase ? "bg-slate-100/80" : "bg-white"}`}
								>
									{/* طبقة التظليل البصري (pointer-events-none حتى تبقى كل الخانات قابلة للنقر) */}
									<div className="pointer-events-none absolute inset-0 z-0">
										{/* ساعات الدوام الأسبوعي العادي */}
										{shading.weeklyBlocks.map((block, idx) => {
											const top = Math.max(0, (block.startMin - startMin) * PX_PER_MINUTE);
											const height = Math.max(0, (block.endMin - block.startMin) * PX_PER_MINUTE);
											const blockClinicName =
												isMultiClinic && mode === "doctors" && block.clinicId
													? clinicsById?.get(Number(block.clinicId))?.name
													: null;
											return (
												<div
													key={`w-${idx}`}
													style={{ top: `${top}px`, height: `${height}px` }}
													className="absolute inset-x-0 bg-white"
												>
													{blockClinicName && (
														<span className="absolute top-1 left-2 rounded bg-slate-100/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
															{blockClinicName}
														</span>
													)}
												</div>
											);
										})}

										{/* ساعات الدوام الإضافي EXTRA */}
										{shading.extraBlocks.map((block, idx) => {
											const top = Math.max(0, (block.startMin - startMin) * PX_PER_MINUTE);
											const height = Math.max(0, (block.endMin - block.startMin) * PX_PER_MINUTE);
											return (
												<div
													key={`e-${block.id || idx}`}
													style={{ top: `${top}px`, height: `${height}px` }}
													className="absolute inset-x-0 border-y border-emerald-200/80 bg-emerald-50/85"
												>
													<div className="flex items-center justify-between gap-1 px-2 pt-1">
														<span className="rounded bg-emerald-200/70 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
															إضافي
														</span>
														{block.reason && (
															<span className="truncate text-[10px] font-medium text-emerald-800/80">
																{block.reason}
															</span>
														)}
													</div>
												</div>
											);
										})}

										{/* اعتذار طوال اليوم UNAVAILABLE */}
										{shading.fullDayUnavailable && (
											<div className="absolute inset-0 bg-rose-50/80">
												<div className="sticky top-20 mx-2 mt-3 rounded-lg border border-rose-200 bg-rose-100/85 px-2.5 py-1.5 text-center text-xs font-bold text-rose-800">
													اعتذار طوال اليوم
													{shading.fullDayUnavailable.reason && (
														<p className="mt-0.5 text-[11px] font-medium text-rose-700">
															{shading.fullDayUnavailable.reason}
														</p>
													)}
												</div>
											</div>
										)}

										{/* اعتذار جزئي UNAVAILABLE */}
										{!shading.fullDayUnavailable &&
											shading.unavailableBlocks.map((block, idx) => {
												const top = Math.max(0, (block.startMin - startMin) * PX_PER_MINUTE);
												const height = Math.max(0, (block.endMin - block.startMin) * PX_PER_MINUTE);
												return (
													<div
														key={`u-${block.id || idx}`}
														style={{ top: `${top}px`, height: `${height}px` }}
														className="absolute inset-x-0 border-y border-rose-200 bg-rose-50/90"
													>
														<div className="flex items-center justify-between gap-1 px-2 pt-1">
															<span className="rounded bg-rose-200/80 px-1.5 py-0.5 text-[10px] font-bold text-rose-900">
																اعتذار
															</span>
															{block.reason && (
																<span className="truncate text-[10px] font-medium text-rose-800">
																	{block.reason}
																</span>
															)}
														</div>
													</div>
												);
											})}
									</div>

									{/* طبقة خانات النقر للحجز السريع (فعّالة حتى على OFF و UNAVAILABLE للحالات الطارئة) */}
									<div className="relative z-10">
										{slots.map((slotM) => {
											const isHour = slotM % 60 === 0;
											const slotLabel = minutesToHHMM(slotM);
											return (
												<button
													key={slotM}
													type="button"
													disabled={!canBook}
													onClick={() => handleSlotClickInternal(col, slotM, shading)}
													style={{ height: `${SLOT_HEIGHT}px` }}
													aria-label={`حجز الساعة ${slotLabel}`}
													className={`group flex w-full items-center justify-center border-b transition ${
														isHour ? "border-slate-200/90" : "border-slate-100/90"
													} ${
														canBook
															? "cursor-pointer hover:bg-teal-500/12 focus:bg-teal-500/15 focus:outline-none"
															: "cursor-default"
													}`}
												>
													{canBook && (
														<span className="pointer-events-none inline-flex items-center gap-1 rounded-full bg-teal-600/90 px-2 py-0.5 text-[10px] font-bold text-white opacity-0 shadow-xs transition group-hover:opacity-100">
															<Plus className="h-3 w-3" />
															<span dir="ltr">{slotLabel}</span>
														</span>
													)}
												</button>
											);
										})}
									</div>

									{/* طبقة بطاقات المواعيد الذكية */}
									<div className="pointer-events-none absolute inset-0 z-20">
										{positionedItems.map(({ appointment: appt, startMin: aStart, endMin: aEnd, laneIndex, laneCount }) => {
											const meta = getStatusMeta(appt.status);
											const duration = aEnd - aStart;
											const top = (aStart - startMin) * PX_PER_MINUTE;
											const height = Math.max(26, duration * PX_PER_MINUTE) - 2;
											const isCompact = duration <= 20;
											const isDetailed = duration >= 50;
											const hasMedicalNotes = Boolean(appt.patient?.medical_notes?.trim());
											const hasConflictWarning = Boolean(appt.schedule_conflict_warning);

											const widthPct = 100 / laneCount;
											const rightPct = laneIndex * widthPct;

											return (
												<button
													key={appt.id}
													type="button"
													onClick={(e) => {
														e.stopPropagation();
														onAppointmentClick?.(appt);
													}}
													style={{
														top: `${top + 1}px`,
														height: `${height}px`,
														right: `calc(${rightPct}% + 3px)`,
														width: `calc(${widthPct}% - 6px)`,
													}}
													className={`pointer-events-auto absolute overflow-hidden rounded-lg border text-right shadow-xs transition focus:ring-2 focus:ring-teal-500 focus:outline-none ${
														meta.cardClass
													} ${hasConflictWarning ? "ring-2 ring-rose-500/80" : ""} ${
														isCompact ? "flex items-center px-2 py-0.5" : "flex flex-col justify-start px-2.5 py-1.5"
													}`}
												>
													{isCompact ? (
														<div className="flex w-full items-center justify-between gap-1 text-[11px]">
															<span className="flex min-w-0 items-center gap-1 truncate font-bold">
																{hasConflictWarning && (
																	<AlertCircle className="h-3 w-3 shrink-0 text-rose-600" />
																)}
																{hasMedicalNotes && (
																	<AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" />
																)}
																<span className="truncate">{appt.patient?.full_name || "مريض"}</span>
															</span>
															<span dir="ltr" className="shrink-0 font-mono text-[10px] opacity-80">
																{formatTimeHHMM(appt.start_time)}
															</span>
														</div>
													) : (
														<>
															<div className="flex w-full items-start justify-between gap-1">
																<p className="flex min-w-0 items-center gap-1 text-xs font-bold leading-tight">
																	{hasMedicalNotes && (
																		<AlertTriangle
																			className="h-3.5 w-3.5 shrink-0 text-amber-600"
																			title="توجد ملاحظات طبية"
																		/>
																	)}
																	<span
																		className={`truncate ${
																			appt.status === "CANCELLED" ? "line-through" : ""
																		}`}
																	>
																		{appt.patient?.full_name || "مريض"}
																	</span>
																</p>
																<span
																	dir="ltr"
																	className="shrink-0 font-mono text-[10px] font-semibold opacity-80"
																>
																	{formatTimeHHMM(appt.start_time)}
																</span>
															</div>

															<div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] leading-tight opacity-90">
																{appt.reason && (
																	<span className="truncate">{appt.reason}</span>
																)}
																{!appt.reason && mode === "clinics" && appt.doctor?.full_name && (
																	<span className="truncate">د. {appt.doctor.full_name}</span>
																)}
															</div>

															{(isDetailed || hasConflictWarning || (isMultiClinic && mode === "doctors")) && (
																<div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
																	{hasConflictWarning && (
																		<span className="inline-flex items-center gap-0.5 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
																			<AlertCircle className="h-2.5 w-2.5" />
																			<span>تعارض اعتذار</span>
																		</span>
																	)}
																	{isDetailed && mode === "clinics" && appt.doctor?.full_name && (
																		<span className="rounded bg-white/80 px-1.5 py-0.5 text-[9px] font-semibold text-slate-700">
																			د. {appt.doctor.full_name}
																		</span>
																	)}
																	{isDetailed && isMultiClinic && mode === "doctors" && appt.clinic?.name && (
																		<span className="rounded bg-white/80 px-1.5 py-0.5 text-[9px] font-semibold text-slate-700">
																			{appt.clinic.name}
																		</span>
																	)}
																</div>
															)}
														</>
													)}
												</button>
											);
										})}
									</div>
								</div>
							);
						})}

						{/* خط الوقت الحالي (الآن) */}
						{nowLineTop !== null && (
							<div
								style={{ top: `${nowLineTop}px` }}
								className="pointer-events-none absolute inset-x-0 z-25 flex items-center"
							>
								<div className="flex w-18 shrink-0 justify-center">
									<span
										dir="ltr"
										className="rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white shadow-sm"
									>
										{minutesToHHMM(nowMinutes)}
									</span>
								</div>
								<div className="relative flex-1">
									<span className="absolute -top-1 -right-1.5 h-2.5 w-2.5 rounded-full bg-rose-600 shadow-sm" />
									<div className="h-[2px] w-full bg-rose-500 shadow-xs" />
								</div>
							</div>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}
