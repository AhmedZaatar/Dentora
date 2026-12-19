import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	AlertTriangle,
	Archive,
	Ban,
	Eye,
	Loader2,
	RefreshCw,
	Trash2,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { getAppointments } from "../../shared/api/appointmentsApi";
import { getCurrencies } from "../../shared/api/currenciesApi";
import {
	deleteToothRecord,
	getOdontogramMeta,
	getPatientOdontogram,
	getToothHistory,
	updateToothRecordStatus,
} from "../../shared/api/odontogramApi";
import { getProcedures } from "../../shared/api/proceduresApi";
import { getActiveDoctors } from "../../shared/api/usersApi";
import Modal from "../../shared/components/Modal";
import { extractErrorMessage, useToast } from "../../shared/components/ToastProvider";
import { Role_ADMIN, Role_DOCTOR, Role_RECEPTIONIST } from "../../shared/constants/roles";
import BulkToothRecordModal from "./BulkToothRecordModal";
import CompleteRecordModal from "./CompleteRecordModal";
import EditToothRecordModal from "./EditToothRecordModal";
import OdontogramChart from "./OdontogramChart";
import ToothInspectorPanel from "./ToothInspectorPanel";
import TreatmentPlanPanel from "./TreatmentPlanPanel";
import {
	CONDITION_BY_CODE,
	DentitionMode_MIXED,
	Dentition_PERMANENT,
	ToothRecordStatus_CANCELLED,
	getToothMeta,
} from "./odontogramConstants";
import { getToothDentition } from "./odontogramUtils";

export default function OdontogramTab({ patient }) {
	const { user, canApi } = useAuth();
	const queryClient = useQueryClient();
	const toast = useToast();
	const chartTopRef = useRef(null);

	const patientId = Number(patient?.id);
	const isPatientActive = Boolean(patient?.is_active);
	const isAdmin = user?.role === Role_ADMIN;
	const isDoctor = user?.role === Role_DOCTOR;
	const isReceptionist = user?.role === Role_RECEPTIONIST;

	const canViewOdontogram = canApi("api/odontogram", "getPatient");
	const canWriteApi = canApi("api/odontogram", "createRecord");
	const canWrite = canWriteApi && isPatientActive;

	const [dentitionMode, setDentitionMode] = useState(Dentition_PERMANENT);
	const [initializedForPatientId, setInitializedForPatientId] = useState(null);
	const [chartStatusFilter, setChartStatusFilter] = useState("ALL");
	const [includeCancelled, setIncludeCancelled] = useState(false);

	const [selectedTooth, setSelectedTooth] = useState(null);
	const [clickedSurfaceSignal, setClickedSurfaceSignal] = useState(null);

	const [isBulkMode, setIsBulkMode] = useState(false);
	const [bulkSelectedTeeth, setBulkSelectedTeeth] = useState([]);
	const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);

	const [completingRecord, setCompletingRecord] = useState(null);
	const [editingRecord, setEditingRecord] = useState(null);
	const [cancellingRecord, setCancellingRecord] = useState(null);
	const [deletingRecord, setDeletingRecord] = useState(null);

	// 1. Static Meta (cached forever)
	useQuery({
		queryKey: ["odontogram", "meta"],
		queryFn: getOdontogramMeta,
		enabled: canApi("api/odontogram", "meta"),
		staleTime: Infinity,
	});

	// 2. Main Patient Odontogram Query
	const {
		data: odontogramData,
		isLoading,
		isError,
		error,
		refetch,
	} = useQuery({
		queryKey: ["odontogram", "patient", patientId, { include_cancelled: includeCancelled }],
		queryFn: () =>
			getPatientOdontogram(patientId, {
				include_cancelled: includeCancelled ? "true" : "false",
			}),
		enabled: Boolean(patientId) && canViewOdontogram,
	});

	// 3. Selected Tooth Complete History
	const {
		data: toothHistoryData,
		isLoading: isHistoryLoading,
		isError: isHistoryError,
		error: historyError,
		refetch: refetchHistory,
	} = useQuery({
		queryKey: ["odontogram", "tooth", patientId, selectedTooth],
		queryFn: () => getToothHistory(patientId, selectedTooth),
		enabled:
			Boolean(patientId) &&
			Boolean(selectedTooth) &&
			!isBulkMode &&
			canApi("api/odontogram", "getTooth"),
	});

	// 4. Write-Only Queries (Strictly gated per RBAC & active patient status)
	const { data: proceduresData } = useQuery({
		queryKey: ["procedures", { is_active: "true" }],
		queryFn: () => getProcedures({ is_active: "true" }),
		enabled: canWrite && canApi("api/procedures", "get"),
		staleTime: 60_000,
	});

	const { data: patientAppointmentsData } = useQuery({
		queryKey: ["appointments", "patient", String(patientId)],
		queryFn: () => getAppointments({ patient_id: String(patientId) }),
		enabled: Boolean(patientId) && canWrite && canApi("api/appointments", "get"),
	});

	const { data: activeDoctorsData } = useQuery({
		queryKey: ["users", "active-doctors"],
		queryFn: getActiveDoctors,
		enabled: canWrite && isAdmin && canApi("api/users", "get"),
		staleTime: 60_000,
	});

	// 5. Active Currencies (Available for all roles including Receptionist for cost preview)
	const { data: currenciesData } = useQuery({
		queryKey: ["currencies", { is_active: "true" }],
		queryFn: () => getCurrencies({ is_active: "true" }),
		enabled: canApi("api/currencies", "get"),
		staleTime: 60_000,
	});

	const procedures = Array.isArray(proceduresData) ? proceduresData : [];
	const patientAppointments = Array.isArray(patientAppointmentsData?.items)
		? patientAppointmentsData.items
		: [];
	const activeDoctors = Array.isArray(activeDoctorsData) ? activeDoctorsData : [];
	const activeCurrencies = Array.isArray(currenciesData) ? currenciesData : [];

	// Reset local selection when switching patient
	useEffect(() => {
		setInitializedForPatientId(null);
		setSelectedTooth(null);
		setClickedSurfaceSignal(null);
		setIsBulkMode(false);
		setBulkSelectedTeeth([]);
		setChartStatusFilter("ALL");
	}, [patientId]);

	// Smart auto-init dentition mode from server's patient.suggested_dentition
	useEffect(() => {
		const suggested = odontogramData?.patient?.suggested_dentition;
		if (!suggested || initializedForPatientId === patientId) return;
		setDentitionMode(suggested);
		setInitializedForPatientId(patientId);
	}, [odontogramData?.patient?.suggested_dentition, initializedForPatientId, patientId]);

	const refreshAllOdontogram = useCallback(async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["odontogram", "patient", patientId] }),
			queryClient.invalidateQueries({ queryKey: ["odontogram", "tooth", patientId] }),
		]);
	}, [queryClient, patientId]);

	const cancelMutation = useMutation({
		mutationFn: (id) =>
			updateToothRecordStatus(id, { record_status: ToothRecordStatus_CANCELLED }),
		onSuccess: async () => {
			toast.success("تم إلغاء السجل السريري بنجاح");
			setCancellingRecord(null);
			await refreshAllOdontogram();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر إلغاء السجل السريري"));
		},
	});

	const deleteMutation = useMutation({
		mutationFn: (id) => deleteToothRecord(id),
		onSuccess: async () => {
			toast.success("تم حذف السجل السريري نهائياً");
			setDeletingRecord(null);
			await refreshAllOdontogram();
		},
		onError: (err) => {
			toast.error(extractErrorMessage(err, "تعذر حذف السجل السريري"));
		},
	});

	const handleSelectTooth = useCallback(
		(toothNumber, surfaceCode = null) => {
			if (isBulkMode) {
				setBulkSelectedTeeth((prev) => {
					if (prev.includes(toothNumber)) {
						return prev.filter((n) => n !== toothNumber);
					}
					if (prev.length >= 32) {
						toast.info("الحد الأقصى للإضافة الجماعية هو 32 سناً");
						return prev;
					}
					return [...prev, toothNumber];
				});
				return;
			}
			setSelectedTooth(toothNumber);
			if (surfaceCode) {
				setClickedSurfaceSignal({
					toothNumber,
					surface: surfaceCode,
					seq: Date.now() + Math.random(),
				});
			} else {
				setClickedSurfaceSignal(null);
			}
		},
		[isBulkMode, toast],
	);

	const handleToggleBulkTooth = useCallback(
		(toothNumber) => {
			setBulkSelectedTeeth((prev) => {
				if (prev.includes(toothNumber)) {
					return prev.filter((n) => n !== toothNumber);
				}
				if (prev.length >= 32) {
					toast.info("الحد الأقصى للإضافة الجماعية هو 32 سناً");
					return prev;
				}
				return [...prev, toothNumber];
			});
		},
		[toast],
	);

	const handleToggleBulkMode = () => {
		setIsBulkMode((prev) => {
			const next = !prev;
			if (next) {
				setSelectedTooth(null);
				setClickedSurfaceSignal(null);
			} else {
				setBulkSelectedTeeth([]);
			}
			return next;
		});
	};

	const handleNavigateToTooth = useCallback(
		(toothNumber) => {
			const num = Number(toothNumber);
			if (!num) return;

			if (isBulkMode) {
				setIsBulkMode(false);
				setBulkSelectedTeeth([]);
			}

			const targetDentition = getToothDentition(num);
			if (
				targetDentition &&
				dentitionMode !== DentitionMode_MIXED &&
				dentitionMode !== targetDentition
			) {
				setDentitionMode(targetDentition);
			}

			setSelectedTooth(num);
			setClickedSurfaceSignal(null);
			chartTopRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
		},
		[isBulkMode, dentitionMode],
	);

	if (isLoading) {
		return (
			<div className="flex min-h-[320px] items-center justify-center gap-2 text-sm text-slate-500">
				<Loader2 className="h-5 w-5 animate-spin text-teal-600" />
				<span>جاري تحميل المخطط السني التفاعلي...</span>
			</div>
		);
	}

	if (isError || !odontogramData) {
		return (
			<div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-10 text-center">
				<p className="text-sm font-semibold text-rose-700">
					{extractErrorMessage(error, "تعذر تحميل بيانات المخطط السني")}
				</p>
				<button
					type="button"
					onClick={() => refetch()}
					className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
				>
					<RefreshCw className="h-4 w-4" />
					<span>إعادة المحاولة</span>
				</button>
			</div>
		);
	}

	const teethMap = odontogramData.teeth_map || {};
	const records = Array.isArray(odontogramData.records) ? odontogramData.records : [];
	const summary = odontogramData.treatment_plan_summary || {};
	const showInspector = Boolean(selectedTooth) && !isBulkMode;

	return (
		<div ref={chartTopRef} className="space-y-6">
			{/* Archived Patient Read-Only Banner */}
			{!isPatientActive && (
				<div
					role="status"
					className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900"
				>
					<Archive className="h-4.5 w-4.5 shrink-0 text-amber-700" />
					<span>
						الملف مؤرشف — المخطط للعرض فقط. أعد تفعيل ملف المريض لإضافة أو تعديل السجلات السريرية.
					</span>
				</div>
			)}

			{/* Subtle Receptionist Read-Only Indicator */}
			{isPatientActive && isReceptionist && (
				<div className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs font-medium text-sky-900">
					<div className="flex items-center gap-2">
						<Eye className="h-4 w-4 shrink-0 text-sky-600" />
						<span>
							وضع العرض فقط — يمكنك تصفح المخطط السني وتاريخ كل سن وتكلفة الخطة العلاجية بالعملات النشطة.
						</span>
					</div>
				</div>
			)}

			{/* Main Interactive Chart + Inspector Panel */}
			<div
				className={`grid grid-cols-1 items-start gap-6 ${
					showInspector ? "xl:grid-cols-12" : ""
				}`}
			>
				<div className={showInspector ? "xl:col-span-7 2xl:col-span-8" : ""}>
					<OdontogramChart
						teethMap={teethMap}
						dentitionMode={dentitionMode}
						onDentitionModeChange={setDentitionMode}
						chartStatusFilter={chartStatusFilter}
						onChartStatusFilterChange={setChartStatusFilter}
						selectedTooth={selectedTooth}
						onSelectTooth={handleSelectTooth}
						canWrite={canWrite}
						isBulkMode={isBulkMode}
						onToggleBulkMode={handleToggleBulkMode}
						bulkSelectedTeeth={bulkSelectedTeeth}
						onToggleBulkTooth={handleToggleBulkTooth}
						onSetBulkTeeth={setBulkSelectedTeeth}
						onOpenBulkModal={() => setIsBulkModalOpen(true)}
						summaryCounts={{
							existing_count: summary.existing_count || 0,
							planned_count: summary.planned_count || 0,
							completed_count: summary.completed_count || 0,
						}}
					/>
				</div>

				{showInspector && (
					<div className="xl:col-span-5 2xl:col-span-4 xl:sticky xl:top-20">
						<ToothInspectorPanel
							patientId={patientId}
							toothNumber={selectedTooth}
							clickedSurfaceSignal={clickedSurfaceSignal}
							historyData={toothHistoryData}
							isHistoryLoading={isHistoryLoading}
							isHistoryError={isHistoryError}
							historyError={historyError}
							onRetryHistory={() => refetchHistory()}
							canWrite={canWrite}
							isAdmin={isAdmin}
							isDoctor={isDoctor}
							currentUser={user}
							procedures={procedures}
							doctors={activeDoctors}
							appointments={patientAppointments}
							onClose={() => {
								setSelectedTooth(null);
								setClickedSurfaceSignal(null);
							}}
							onRecordCreated={refreshAllOdontogram}
							onCompleteRecord={(rec) => setCompletingRecord(rec)}
							onEditRecord={(rec) => setEditingRecord(rec)}
							onCancelRecord={(rec) => setCancellingRecord(rec)}
							onDeleteRecord={(rec) => setDeletingRecord(rec)}
						/>
					</div>
				)}
			</div>

			{/* Treatment Plan Summary, Multi-Currency Preview & Full Clinical Log */}
			<TreatmentPlanPanel
				summary={summary}
				records={records}
				currencies={activeCurrencies}
				includeCancelled={includeCancelled}
				onToggleIncludeCancelled={setIncludeCancelled}
				canWrite={canWrite}
				isDoctor={isDoctor}
				onNavigateToTooth={handleNavigateToTooth}
				onCompleteRecord={(rec) => setCompletingRecord(rec)}
				onEditRecord={(rec) => setEditingRecord(rec)}
				onCancelRecord={(rec) => setCancellingRecord(rec)}
				onDeleteRecord={(rec) => setDeletingRecord(rec)}
			/>

			{/* Modals (Write Mode Only) */}
			{canWrite && (
				<>
					<CompleteRecordModal
						isOpen={Boolean(completingRecord)}
						onClose={() => setCompletingRecord(null)}
						record={completingRecord}
						appointments={patientAppointments}
						onSuccess={refreshAllOdontogram}
					/>

					<EditToothRecordModal
						isOpen={Boolean(editingRecord)}
						onClose={() => setEditingRecord(null)}
						record={editingRecord}
						procedures={procedures}
						doctors={activeDoctors}
						appointments={patientAppointments}
						isAdmin={isAdmin}
						onSuccess={refreshAllOdontogram}
					/>

					<BulkToothRecordModal
						isOpen={isBulkModalOpen}
						onClose={() => setIsBulkModalOpen(false)}
						patientId={patientId}
						toothNumbers={bulkSelectedTeeth}
						onChangeToothNumbers={setBulkSelectedTeeth}
						procedures={procedures}
						doctors={activeDoctors}
						appointments={patientAppointments}
						isAdmin={isAdmin}
						currentUser={user}
						onSuccess={async () => {
							await refreshAllOdontogram();
							setIsBulkMode(false);
							setBulkSelectedTeeth([]);
						}}
					/>

					{/* Cancel Record Confirmation Modal */}
					<Modal
						isOpen={Boolean(cancellingRecord)}
						onClose={() => setCancellingRecord(null)}
						title="تأكيد إلغاء السجل السريري"
						size="sm"
						footer={
							<>
								<button
									type="button"
									onClick={() => setCancellingRecord(null)}
									disabled={cancelMutation.isPending}
									className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
								>
									تراجع
								</button>
								<button
									type="button"
									disabled={cancelMutation.isPending}
									onClick={() => cancelMutation.mutate(cancellingRecord.id)}
									className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600 disabled:opacity-60"
								>
									{cancelMutation.isPending ? (
										<Loader2 className="h-3.5 w-3.5 animate-spin" />
									) : (
										<Ban className="h-3.5 w-3.5" />
									)}
									<span>تأكيد الإلغاء</span>
								</button>
							</>
						}
					>
						{cancellingRecord && (
							<div className="flex items-start gap-3 text-xs leading-relaxed text-slate-700">
								<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
									<AlertTriangle className="h-4.5 w-4.5" />
								</div>
								<p>
									سيتم تغيير حالة سجل{" "}
									<strong>
										{CONDITION_BY_CODE[cancellingRecord.condition_type]?.label_ar ||
											cancellingRecord.condition_type}
									</strong>{" "}
									على السن{" "}
									<strong className="font-mono">{cancellingRecord.tooth_number}</strong> (
									{getToothMeta(cancellingRecord.tooth_number)?.nameAr}) إلى{" "}
									<strong>«ملغى»</strong>، ويُستبعد من العرض البصري وتكلفة الخطة مع بقائه في السجل التاريخي.
								</p>
							</div>
						)}
					</Modal>

					{/* Delete Record Confirmation Modal */}
					<Modal
						isOpen={Boolean(deletingRecord)}
						onClose={() => setDeletingRecord(null)}
						title="تأكيد حذف السجل نهائياً"
						size="sm"
						footer={
							<>
								<button
									type="button"
									onClick={() => setDeletingRecord(null)}
									disabled={deleteMutation.isPending}
									className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
								>
									تراجع
								</button>
								<button
									type="button"
									disabled={deleteMutation.isPending}
									onClick={() => deleteMutation.mutate(deletingRecord.id)}
									className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
								>
									{deleteMutation.isPending ? (
										<Loader2 className="h-3.5 w-3.5 animate-spin" />
									) : (
										<Trash2 className="h-3.5 w-3.5" />
									)}
									<span>حذف نهائياً</span>
								</button>
							</>
						}
					>
						{deletingRecord && (
							<div className="flex items-start gap-3 text-xs leading-relaxed text-slate-700">
								<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
									<Trash2 className="h-4.5 w-4.5" />
								</div>
								<p>
									هل أنت متأكد من حذف سجل{" "}
									<strong>
										{CONDITION_BY_CODE[deletingRecord.condition_type]?.label_ar ||
											deletingRecord.condition_type}
									</strong>{" "}
									على السن{" "}
									<strong className="font-mono">{deletingRecord.tooth_number}</strong> (
									{getToothMeta(deletingRecord.tooth_number)?.nameAr}) نهائياً؟ لا يمكن التراجع عن هذا الإجراء.
								</p>
							</div>
						)}
					</Modal>
				</>
			)}
		</div>
	);
}
