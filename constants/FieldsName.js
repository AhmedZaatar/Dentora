// Clinic Fields
export const Clinic_ID = "id";
export const Clinic_Name = "name";
export const Clinic_IsActive = "is_active";

// User Fields
export const User_ID = "id";
export const User_FullName = "full_name";
export const User_Username = "username";
export const User_PasswordHash = "password_hash";
export const User_Phone = "phone";
export const User_Role = "role";
export const User_DefaultClinicID = "default_clinic_id";
export const User_IsActive = "is_active";

// Currency Fields
export const Currency_Code = "code";
export const Currency_NameAr = "name_ar";
export const Currency_Symbol = "symbol";
export const Currency_ExchangeRateToUsd = "exchange_rate_to_usd";
export const Currency_IsBase = "is_base";
export const Currency_IsActive = "is_active";

// Procedure Fields
export const Procedure_ID = "id";
export const Procedure_Name = "name";
export const Procedure_Category = "category";
export const Procedure_DefaultPrice = "default_price";
export const Procedure_IsActive = "is_active";

// Patient Fields
export const Patient_ID = "id";
export const Patient_FullName = "full_name";
export const Patient_Phone = "phone";
export const Patient_Gender = "gender";
export const Patient_BirthDate = "birth_date";
export const Patient_MedicalNotes = "medical_notes";
export const Patient_IsActive = "is_active";

export const Gender_MALE = "MALE";
export const Gender_FEMALE = "FEMALE";
export const allGenders_Patient = [Gender_MALE, Gender_FEMALE];

// Appointment Fields
export const Appointment_ID = "id";
export const Appointment_PatientID = "patient_id";
export const Appointment_DoctorID = "doctor_id";
export const Appointment_ClinicID = "clinic_id";
export const Appointment_Date = "appointment_date";
export const Appointment_StartTime = "start_time";
export const Appointment_EndTime = "end_time";
export const Appointment_Status = "status";
export const Appointment_Reason = "reason";
export const Appointment_Notes = "notes";
export const Appointment_CreatedBy = "created_by";

export const AppointmentStatus_SCHEDULED = "SCHEDULED";
export const AppointmentStatus_WAITING = "WAITING";
export const AppointmentStatus_IN_PROGRESS = "IN_PROGRESS";
export const AppointmentStatus_COMPLETED = "COMPLETED";
export const AppointmentStatus_CANCELLED = "CANCELLED";

export const allStatuses_Appointment = [
	AppointmentStatus_SCHEDULED,
	AppointmentStatus_WAITING,
	AppointmentStatus_IN_PROGRESS,
	AppointmentStatus_COMPLETED,
	AppointmentStatus_CANCELLED,
];

export const activeStatuses_Appointment = [
	AppointmentStatus_SCHEDULED,
	AppointmentStatus_WAITING,
	AppointmentStatus_IN_PROGRESS,
];

// DoctorSchedule Fields
export const DoctorSchedule_ID = "id";
export const DoctorSchedule_DoctorID = "doctor_id";
export const DoctorSchedule_ClinicID = "clinic_id";
export const DoctorSchedule_DayOfWeek = "day_of_week";
export const DoctorSchedule_StartTime = "start_time";
export const DoctorSchedule_EndTime = "end_time";
export const DoctorSchedule_IsActive = "is_active";

// DoctorScheduleException Fields
export const DoctorScheduleException_ID = "id";
export const DoctorScheduleException_DoctorID = "doctor_id";
export const DoctorScheduleException_ClinicID = "clinic_id";
export const DoctorScheduleException_ExceptionDate = "exception_date";
export const DoctorScheduleException_Type = "type";
export const DoctorScheduleException_StartTime = "start_time";
export const DoctorScheduleException_EndTime = "end_time";
export const DoctorScheduleException_Reason = "reason";
export const DoctorScheduleException_CreatedBy = "created_by";

export const ExceptionType_UNAVAILABLE = "UNAVAILABLE";
export const ExceptionType_EXTRA = "EXTRA";
export const allTypes_DoctorScheduleException = [ExceptionType_UNAVAILABLE, ExceptionType_EXTRA];

// ToothRecord (Odontogram) Fields
export const ToothRecord_ID = "id";
export const ToothRecord_PatientID = "patient_id";
export const ToothRecord_ToothNumber = "tooth_number";
export const ToothRecord_ConditionType = "condition_type";
export const ToothRecord_Surfaces = "surfaces";
export const ToothRecord_Status = "record_status";
export const ToothRecord_ProcedureID = "procedure_id";
export const ToothRecord_EstimatedPriceUsd = "estimated_price_usd";
export const ToothRecord_DoctorID = "doctor_id";
export const ToothRecord_AppointmentID = "appointment_id";
export const ToothRecord_CompletedAt = "completed_at";
export const ToothRecord_Notes = "notes";
export const ToothRecord_CreatedBy = "created_by";

export {
	allConditionTypes_ToothRecord,
	allStatuses_ToothRecord,
	ConditionType_BRIDGE,
	ConditionType_CARIES,
	ConditionType_CROWN,
	ConditionType_EXTRACTION,
	ConditionType_FILLING,
	ConditionType_FRACTURE,
	ConditionType_IMPACTED,
	ConditionType_IMPLANT,
	ConditionType_MISSING,
	ConditionType_OTHER,
	ConditionType_ROOT_CANAL,
	ConditionType_VENEER,
	ToothRecordStatus_CANCELLED,
	ToothRecordStatus_COMPLETED,
	ToothRecordStatus_EXISTING,
	ToothRecordStatus_PLANNED,
} from "./odontogram.js";

// TreatmentSession Fields & Statuses
export const TreatmentSession_ID = "id";
export const TreatmentSession_PatientID = "patient_id";
export const TreatmentSession_DoctorID = "doctor_id";
export const TreatmentSession_ClinicID = "clinic_id";
export const TreatmentSession_AppointmentID = "appointment_id";
export const TreatmentSession_SessionDate = "session_date";
export const TreatmentSession_ChiefComplaint = "chief_complaint";
export const TreatmentSession_Diagnosis = "diagnosis";
export const TreatmentSession_ClinicalNotes = "clinical_notes";
export const TreatmentSession_Status = "status";
export const TreatmentSession_CreatedBy = "created_by";

export const SessionStatus_OPEN = "OPEN";
export const SessionStatus_COMPLETED = "COMPLETED";
export const SessionStatus_CANCELLED = "CANCELLED";

export const allStatuses_TreatmentSession = [
	SessionStatus_OPEN,
	SessionStatus_COMPLETED,
	SessionStatus_CANCELLED,
];

// SessionItem Fields
export const SessionItem_ID = "id";
export const SessionItem_SessionID = "session_id";
export const SessionItem_ProcedureID = "procedure_id";
export const SessionItem_ToothRecordID = "tooth_record_id";
export const SessionItem_ToothNumber = "tooth_number";
export const SessionItem_Description = "description";
export const SessionItem_Quantity = "quantity";
export const SessionItem_UnitPriceUsd = "unit_price_usd";
export const SessionItem_DiscountUsd = "discount_usd";
export const SessionItem_LineTotalUsd = "line_total_usd";
export const SessionItem_Notes = "notes";

// Invoice Fields & Statuses
export const Invoice_ID = "id";
export const Invoice_Number = "invoice_number";
export const Invoice_PatientID = "patient_id";
export const Invoice_SessionID = "session_id";
export const Invoice_ClinicID = "clinic_id";
export const Invoice_DoctorID = "doctor_id";
export const Invoice_IssueDate = "issue_date";
export const Invoice_SubtotalUsd = "subtotal_usd";
export const Invoice_DiscountUsd = "discount_usd";
export const Invoice_TotalUsd = "total_usd";
export const Invoice_PaidUsd = "paid_usd";
export const Invoice_RemainingUsd = "remaining_usd";
export const Invoice_Status = "status";
export const Invoice_Notes = "notes";
export const Invoice_CreatedBy = "created_by";
export const Invoice_VoidedBy = "voided_by";
export const Invoice_VoidedAt = "voided_at";
export const Invoice_VoidReason = "void_reason";

export const InvoiceStatus_UNPAID = "UNPAID";
export const InvoiceStatus_PARTIAL = "PARTIAL";
export const InvoiceStatus_PAID = "PAID";
export const InvoiceStatus_VOID = "VOID";

export const allStatuses_Invoice = [
	InvoiceStatus_UNPAID,
	InvoiceStatus_PARTIAL,
	InvoiceStatus_PAID,
	InvoiceStatus_VOID,
];

export const openStatuses_Invoice = [InvoiceStatus_UNPAID, InvoiceStatus_PARTIAL];

// InvoiceItem Fields
export const InvoiceItem_ID = "id";
export const InvoiceItem_InvoiceID = "invoice_id";
export const InvoiceItem_ProcedureID = "procedure_id";
export const InvoiceItem_ToothNumber = "tooth_number";
export const InvoiceItem_Description = "description";
export const InvoiceItem_Quantity = "quantity";
export const InvoiceItem_UnitPriceUsd = "unit_price_usd";
export const InvoiceItem_DiscountUsd = "discount_usd";
export const InvoiceItem_LineTotalUsd = "line_total_usd";
export const InvoiceItem_Notes = "notes";

// Payment Fields, Types & Methods
export const Payment_ID = "id";
export const Payment_ReceiptNumber = "receipt_number";
export const Payment_PatientID = "patient_id";
export const Payment_InvoiceID = "invoice_id";
export const Payment_ClinicID = "clinic_id";
export const Payment_Type = "payment_type";
export const Payment_Method = "payment_method";
export const Payment_CurrencyCode = "currency_code";
export const Payment_AmountOriginal = "amount_original";
export const Payment_ExchangeRateSnapshot = "exchange_rate_snapshot";
export const Payment_AmountUsd = "amount_usd";
export const Payment_Date = "payment_date";
export const Payment_Notes = "notes";
export const Payment_IsVoid = "is_void";
export const Payment_VoidedBy = "voided_by";
export const Payment_VoidedAt = "voided_at";
export const Payment_VoidReason = "void_reason";
export const Payment_ReceivedBy = "received_by";

export const PaymentType_PAYMENT = "PAYMENT";
export const PaymentType_REFUND = "REFUND";

export const allTypes_Payment = [PaymentType_PAYMENT, PaymentType_REFUND];

export const PaymentMethod_CASH = "CASH";
export const PaymentMethod_CARD = "CARD";
export const PaymentMethod_TRANSFER = "TRANSFER";
export const PaymentMethod_OTHER = "OTHER";

export const allMethods_Payment = [
	PaymentMethod_CASH,
	PaymentMethod_CARD,
	PaymentMethod_TRANSFER,
	PaymentMethod_OTHER,
];
