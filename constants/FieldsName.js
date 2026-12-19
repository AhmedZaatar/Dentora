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
