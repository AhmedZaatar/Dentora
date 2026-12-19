import { useMemo, useState } from "react";
import {
	Activity,
	Ban,
	CheckCircle2,
	ClipboardList,
	Coins,
	ListChecks,
	Pencil,
	Trash2,
} from "lucide-react";
import {
	CONDITION_BY_CODE,
	STATUS_BY_CODE,
	ToothRecordStatus_CANCELLED,
	ToothRecordStatus_COMPLETED,
	ToothRecordStatus_EXISTING,
	ToothRecordStatus_PLANNED,
	getToothMeta,
} from "./odontogramConstants";
import {
	formatClinicalDateTime,
	formatMoneyByCurrency,
	formatUsdAmount,
	isBaseUsdCurrency,
} from "./odontogramUtils";

export default function TreatmentPlanPanel({
	summary = {},
	records = [],
	currencies = [],
	includeCancelled = false,
	onToggleIncludeCancelled,
	canWrite = false,
	isDoctor = false,
	onNavigateToTooth,
	onCompleteRecord,
	onEditRecord,
	onCancelRecord,
	onDeleteRecord,
}) {
	const [activeSubTab, setActiveSubTab] = useState("plan");
	const [logStatusFilter, setLogStatusFilter] = useState("ALL");
	const [selectedCurrencyCode, setSelectedCurrencyCode] = useState("USD");

	const activeCurrencies = useMemo(() => {
		const list = Array.isArray(currencies) ? currencies.filter((c) => c?.is_active !== false) : [];
		const hasUsd = list.some((c) => c.code === "USD" || c.is_base);
		if (!hasUsd) {
			return [
				{ code: "USD", name_ar: "دولار أمريكي", symbol: "$", exchange_rate_to_usd: 1, is_base: true },
				...list,
			];
		}
		return list;
	}, [currencies]);

	const selectedCurrency = useMemo(() => {
		return (
			activeCurrencies.find((c) => c.code === selectedCurrencyCode) ||
			activeCurrencies.find((c) => isBaseUsdCurrency(c)) ||
			activeCurrencies[0]
		);
	}, [activeCurrencies, selectedCurrencyCode]);

	const showSecondaryCurrency = selectedCurrency && !isBaseUsdCurrency(selectedCurrency);

	const plannedItems = Array.isArray(summary?.planned_items) ? summary.planned_items : [];
	const existingCount = Number(summary?.existing_count || 0);
	const plannedCount = Number(summary?.planned_count || 0);
	const plannedTotalUsd = Number(summary?.planned_total_usd || 0);
	const completedCount = Number(summary?.completed_count || 0);
	const completedTotalUsd = Number(summary?.completed_total_usd || 0);

	// Map planned item id to full record (so CompleteRecordModal gets full info including appointment_id/procedure)
	const fullRecordById = useMemo(() => {
		const map = new Map();
		records.forEach((rec) => map.set(rec.id, rec));
		return map;
	}, [records]);

	const filteredLogRecords = useMemo(() => {
		if (logStatusFilter === "ALL") return records;
		return records.filter((r) => r.record_status === logStatusFilter);
	}, [records, logStatusFilter]);

	const renderPriceCell = (amountUsd, { showDash = true } = {}) => {
		const isEmpty = amountUsd === null || amountUsd === undefined || amountUsd === "";
		if (isEmpty && showDash) {
			return <span className="text-slate-400">—</span>;
		}
		return (
			<div className="flex flex-col items-start">
				<span className="font-mono font-bold text-slate-900" dir="ltr">
					{formatUsdAmount(amountUsd)}
				</span>
				{showSecondaryCurrency && (
					<span className="font-mono text-[10px] font-semibold text-sky-700" dir="ltr">
						≈ {formatMoneyByCurrency(amountUsd, selectedCurrency)}
					</span>
				)}
			</div>
		);
	};

	const renderToothButton = (toothNumber) => {
		const meta = getToothMeta(toothNumber);
		return (
			<button
				type="button"
				onClick={() => onNavigateToTooth?.(Number(toothNumber))}
				title="الانتقال إلى هذا السن في المخطط"
				className="group inline-flex items-center gap-2 rounded-lg px-1.5 py-1 text-right transition hover:bg-teal-50"
			>
				<span className="inline-flex h-7 min-w-[30px] items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-1.5 font-mono text-xs font-extrabold text-slate-800 transition group-hover:border-teal-300 group-hover:bg-teal-600 group-hover:text-white">
					{toothNumber}
				</span>
				<span className="text-xs font-semibold text-slate-700 group-hover:text-teal-800">
					{meta?.nameAr || `#${toothNumber}`}
				</span>
			</button>
		);
	};

	return (
		<div className="space-y-4">
			{/* Summary KPI Cards */}
			<div className="grid grid-cols-1 gap-3 md:grid-cols-3">
				<div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-white p-4 shadow-sm">
					<div>
						<p className="text-xs font-semibold text-slate-500">الحالات القائمة</p>
						<p className="mt-1 text-2xl font-extrabold text-rose-600">{existingCount}</p>
						<p className="mt-0.5 text-[11px] text-slate-500">حالة سريرية مرصودة حالياً</p>
					</div>
					<div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
						<Activity className="h-5 w-5" />
					</div>
				</div>

				<div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
					<div className="min-w-0">
						<p className="text-xs font-semibold text-slate-500">
							الخطة العلاجية ({plannedCount} بند)
						</p>
						<p className="mt-1 font-mono text-2xl font-extrabold text-amber-600" dir="ltr">
							{formatUsdAmount(plannedTotalUsd)}
						</p>
						{showSecondaryCurrency ? (
							<p className="mt-0.5 font-mono text-xs font-bold text-sky-700" dir="ltr">
								≈ {formatMoneyByCurrency(plannedTotalUsd, selectedCurrency)}
							</p>
						) : (
							<p className="mt-0.5 text-[11px] text-slate-500">إجمالي التكلفة المتوقعة</p>
						)}
					</div>
					<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
						<ListChecks className="h-5 w-5" />
					</div>
				</div>

				<div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
					<div className="min-w-0">
						<p className="text-xs font-semibold text-slate-500">
							العلاجات المنجزة ({completedCount} بند)
						</p>
						<p className="mt-1 font-mono text-2xl font-extrabold text-emerald-600" dir="ltr">
							{formatUsdAmount(completedTotalUsd)}
						</p>
						{showSecondaryCurrency ? (
							<p className="mt-0.5 font-mono text-xs font-bold text-sky-700" dir="ltr">
								≈ {formatMoneyByCurrency(completedTotalUsd, selectedCurrency)}
							</p>
						) : (
							<p className="mt-0.5 text-[11px] text-slate-500">إجمالي قيمة الأعمال المنجزة</p>
						)}
					</div>
					<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
						<CheckCircle2 className="h-5 w-5" />
					</div>
				</div>
			</div>

			{/* Active Currencies Quick Preview Bar */}
			{activeCurrencies.length > 1 && (
				<div className="flex flex-col gap-2 rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
					<div className="flex items-center gap-2 text-xs font-bold text-sky-900">
						<Coins className="h-4 w-4 text-sky-600" />
						<span>معاينة تكلفة الخطة العلاجية بالعملات النشطة:</span>
					</div>
					<div className="flex flex-wrap items-center gap-1.5">
						{activeCurrencies.map((curr) => {
							const active = selectedCurrency?.code === curr.code;
							const isUsd = isBaseUsdCurrency(curr);
							return (
								<button
									key={curr.code}
									type="button"
									onClick={() => setSelectedCurrencyCode(curr.code)}
									className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition ${
										active
											? "border-sky-700 bg-sky-700 text-white shadow-xs"
											: "border-sky-200 bg-white text-sky-800 hover:bg-sky-100"
									}`}
								>
									<span>{curr.name_ar}</span>
									<span className="font-mono text-[10px] opacity-85" dir="ltr">
										({curr.symbol})
									</span>
									{!isUsd && (
										<span
											className={`font-mono text-[10px] ${
												active ? "text-sky-100" : "text-slate-500"
											}`}
											dir="ltr"
										>
											1$={Number(curr.exchange_rate_to_usd).toLocaleString("en-US", {
												maximumFractionDigits: 4,
											})}
										</span>
									)}
								</button>
							);
						})}
					</div>
				</div>
			)}

			{/* Sub-Tabs Container */}
			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
				<div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
					<div className="flex items-center gap-1">
						<button
							type="button"
							onClick={() => setActiveSubTab("plan")}
							className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold transition ${
								activeSubTab === "plan"
									? "border-amber-500 text-amber-800"
									: "border-transparent text-slate-600 hover:text-slate-900"
							}`}
						>
							<ListChecks className="h-4 w-4" />
							<span>الخطة العلاجية</span>
							<span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
								{plannedItems.length}
							</span>
						</button>

						<button
							type="button"
							onClick={() => setActiveSubTab("log")}
							className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold transition ${
								activeSubTab === "log"
									? "border-teal-600 text-teal-700"
									: "border-transparent text-slate-600 hover:text-slate-900"
							}`}
						>
							<ClipboardList className="h-4 w-4" />
							<span>السجل السريري الكامل</span>
							<span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold text-slate-700">
								{records.length}
							</span>
						</button>
					</div>

					{/* Cancelled Toggle (visible in Full Log tab) */}
					{activeSubTab === "log" && (
						<label className="mb-2 inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 sm:mb-0">
							<input
								type="checkbox"
								checked={includeCancelled}
								onChange={(e) => {
									const checked = e.target.checked;
									onToggleIncludeCancelled?.(checked);
									if (!checked && logStatusFilter === ToothRecordStatus_CANCELLED) {
										setLogStatusFilter("ALL");
									}
								}}
								className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
							/>
							<span>إظهار السجلات الملغاة</span>
						</label>
					)}
				</div>

				{/* Sub-Tab 1: Planned Treatment Plan */}
				{activeSubTab === "plan" ? (
					plannedItems.length === 0 ? (
						<div className="px-6 py-12 text-center">
							<ListChecks className="mx-auto mb-2.5 h-9 w-9 text-slate-300" />
							<p className="text-sm font-semibold text-slate-700">
								لا توجد بنود في الخطة العلاجية حالياً
							</p>
							<p className="mt-1 text-xs text-slate-500">
								{canWrite
									? "انقر على أي سن في المخطط أعلاه لإضافة بند بحالة «خطة علاجية»."
									: "ستظهر هنا البنود المقترحة وتكلفتها فور إضافتها من قبل الطبيب."}
							</p>
						</div>
					) : (
						<div className="overflow-x-auto">
							<table className="w-full min-w-[740px] text-right text-xs">
								<thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
									<tr>
										<th className="px-4 py-3">السن</th>
										<th className="px-4 py-3">الحالة والأسطح</th>
										<th className="px-4 py-3">الإجراء العلاجي</th>
										<th className="px-4 py-3">التكلفة التقديرية</th>
										<th className="px-4 py-3">ملاحظات</th>
										{canWrite && <th className="px-4 py-3 text-left">إجراء سريع</th>}
									</tr>
								</thead>
								<tbody className="divide-y divide-slate-100 bg-white">
									{plannedItems.map((item) => {
										const condMeta = CONDITION_BY_CODE[item.condition_type];
										const fullRec = fullRecordById.get(item.id) || {
											...item,
											record_status: ToothRecordStatus_PLANNED,
										};
										return (
											<tr key={item.id} className="transition hover:bg-amber-50/40">
												<td className="px-4 py-2.5">{renderToothButton(item.tooth_number)}</td>
												<td className="px-4 py-2.5">
													<div className="flex flex-wrap items-center gap-1.5">
														<span
															className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
																condMeta?.badgeClass || "border-slate-200 bg-slate-50 text-slate-700"
															}`}
														>
															<span
																className={`h-1.5 w-1.5 rounded-full ${condMeta?.dotClass || "bg-slate-400"}`}
															/>
															<span>{condMeta?.label_ar || item.condition_type}</span>
														</span>
														{Array.isArray(item.surfaces) && item.surfaces.length > 0 && (
															<span
																className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700"
																dir="ltr"
															>
																{item.surfaces.join("·")}
															</span>
														)}
													</div>
												</td>
												<td className="px-4 py-2.5">
													{item.procedure ? (
														<div>
															<p className="font-semibold text-slate-800">{item.procedure.name}</p>
															<p className="text-[10px] text-slate-500">{item.procedure.category}</p>
														</div>
													) : (
														<span className="text-slate-400">—</span>
													)}
												</td>
												<td className="px-4 py-2.5">
													{renderPriceCell(item.estimated_price_usd)}
												</td>
												<td className="max-w-[220px] px-4 py-2.5 text-slate-600">
													<p className="line-clamp-2">{item.notes || "—"}</p>
												</td>
												{canWrite && (
													<td className="px-4 py-2.5 text-left">
														<button
															type="button"
															onClick={() => onCompleteRecord?.(fullRec)}
															className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-emerald-700"
														>
															<CheckCircle2 className="h-3.5 w-3.5" />
															<span>تم التنفيذ ✓</span>
														</button>
													</td>
												)}
											</tr>
										);
									})}
								</tbody>
							</table>
						</div>
					)
				) : (
					/* Sub-Tab 2: Full Clinical Log */
					<div className="space-y-0">
						{/* Status filter bar */}
						<div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-white px-4 py-2.5">
							{[
								{ code: "ALL", label: "الكل" },
								{ code: ToothRecordStatus_EXISTING, label: "حالة قائمة" },
								{ code: ToothRecordStatus_PLANNED, label: "خطة علاجية" },
								{ code: ToothRecordStatus_COMPLETED, label: "منجز" },
								...(includeCancelled
									? [{ code: ToothRecordStatus_CANCELLED, label: "ملغى" }]
									: []),
							].map((opt) => {
								const active = logStatusFilter === opt.code;
								return (
									<button
										key={opt.code}
										type="button"
										onClick={() => setLogStatusFilter(opt.code)}
										className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
											active
												? "border-teal-600 bg-teal-600 text-white"
												: "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
										}`}
									>
										{opt.label}
									</button>
								);
							})}
						</div>

						{filteredLogRecords.length === 0 ? (
							<div className="px-6 py-12 text-center">
								<ClipboardList className="mx-auto mb-2.5 h-9 w-9 text-slate-300" />
								<p className="text-sm font-semibold text-slate-700">
									لا توجد سجلات سريرية مطابقة للفلتر المحدد
								</p>
							</div>
						) : (
							<div className="overflow-x-auto">
								<table className="w-full min-w-[820px] text-right text-xs">
									<thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
										<tr>
											<th className="px-4 py-3">السن</th>
											<th className="px-4 py-3">الحالة والأسطح</th>
											<th className="px-4 py-3">حالة السجل</th>
											<th className="px-4 py-3">الإجراء</th>
											<th className="px-4 py-3">الطبيب</th>
											<th className="px-4 py-3">التكلفة</th>
											<th className="px-4 py-3">التاريخ</th>
											{canWrite && <th className="px-4 py-3 text-left">إجراءات</th>}
										</tr>
									</thead>
									<tbody className="divide-y divide-slate-100 bg-white">
										{filteredLogRecords.map((rec) => {
											const condMeta = CONDITION_BY_CODE[rec.condition_type];
											const statusMeta = STATUS_BY_CODE[rec.record_status];
											const isCancelled = rec.record_status === ToothRecordStatus_CANCELLED;
											const isPlanned = rec.record_status === ToothRecordStatus_PLANNED;
											const isCompleted = rec.record_status === ToothRecordStatus_COMPLETED;
											const canDeleteThis = canWrite && !(isDoctor && isCompleted);

											return (
												<tr
													key={rec.id}
													className={`transition ${
														isCancelled ? "bg-slate-50/80 opacity-65" : "hover:bg-slate-50/70"
													}`}
												>
													<td className="px-4 py-2.5">{renderToothButton(rec.tooth_number)}</td>
													<td className="px-4 py-2.5">
														<div className="flex flex-wrap items-center gap-1.5">
															<span
																className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
																	condMeta?.badgeClass || "border-slate-200 bg-slate-50 text-slate-700"
																}`}
															>
																<span
																	className={`h-1.5 w-1.5 rounded-full ${condMeta?.dotClass || "bg-slate-400"}`}
																/>
																<span>{condMeta?.label_ar || rec.condition_type}</span>
															</span>
															{Array.isArray(rec.surfaces) && rec.surfaces.length > 0 && (
																<span
																	className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700"
																	dir="ltr"
																>
																	{rec.surfaces.join("·")}
																</span>
															)}
														</div>
													</td>
													<td className="px-4 py-2.5">
														<span
															className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
																statusMeta?.badgeClass || "border-slate-200 bg-slate-100 text-slate-600"
															}`}
														>
															{statusMeta?.label_ar || rec.record_status}
														</span>
													</td>
													<td className="px-4 py-2.5 font-medium text-slate-700">
														{rec.procedure?.name || "—"}
													</td>
													<td className="px-4 py-2.5 text-slate-600">
														{rec.doctor?.full_name ? `د. ${rec.doctor.full_name}` : "—"}
													</td>
													<td className="px-4 py-2.5">
														{renderPriceCell(rec.estimated_price_usd)}
													</td>
													<td className="px-4 py-2.5 text-[11px] text-slate-500">
														{formatClinicalDateTime(
															isCompleted && rec.completed_at ? rec.completed_at : rec.created_at,
														)}
													</td>
													{canWrite && (
														<td className="px-4 py-2.5">
															<div className="flex items-center justify-end gap-1">
																{isPlanned && (
																	<button
																		type="button"
																		title="إنجاز"
																		onClick={() => onCompleteRecord?.(rec)}
																		className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white transition hover:bg-emerald-700"
																	>
																		<CheckCircle2 className="h-3 w-3" />
																	</button>
																)}
																<button
																	type="button"
																	disabled={isCancelled}
																	title={isCancelled ? "لا يمكن تعديل سجل ملغى" : "تعديل"}
																	onClick={() => onEditRecord?.(rec)}
																	className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-35"
																>
																	<Pencil className="h-3 w-3" />
																</button>
																{!isCancelled && (
																	<button
																		type="button"
																		title="إلغاء السجل"
																		onClick={() => onCancelRecord?.(rec)}
																		className="inline-flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-800 transition hover:bg-amber-100"
																	>
																		<Ban className="h-3 w-3" />
																	</button>
																)}
																{canDeleteThis && (
																	<button
																		type="button"
																		title="حذف السجل"
																		onClick={() => onDeleteRecord?.(rec)}
																		className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 transition hover:bg-rose-100"
																	>
																		<Trash2 className="h-3 w-3" />
																	</button>
																)}
															</div>
														</td>
													)}
												</tr>
											);
										})}
									</tbody>
								</table>
							</div>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
