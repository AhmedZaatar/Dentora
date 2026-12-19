import { Clinic_ID, Clinic_IsActive, Clinic_Name } from "../../../../constants/FieldsName.js";
import { St_BAD_REQUEST } from "../../../../constants/HttpStatus.js";
import { mdlClinic } from "../../../../constants/modelNames.js";
import { resolveClinicId, validateActiveClinic } from "../scheduling/conflicts.js";

/**
 * Resolve clinic_id for sessions, invoices, and payments:
 * 1. If explicitClinicId is provided -> must exist and be active (400 otherwise).
 * 2. Else if inheritedClinicId is provided (from linked appointment, session, or invoice) ->
 *    use it if valid (active required unless allowInactiveInherited is true, e.g. paying a historical invoice).
 * 3. Else -> auto-select when exactly 1 active clinic exists; require clinic_id (400) if multiple active clinics exist.
 */
export const resolveEffectiveClinicId = async (
	db,
	{
		explicitClinicId = null,
		inheritedClinicId = null,
		allowInactiveInherited = false,
		transaction,
	} = {},
) => {
	if (explicitClinicId !== null && explicitClinicId !== undefined) {
		return validateActiveClinic(db, explicitClinicId, { transaction });
	}

	if (inheritedClinicId !== null && inheritedClinicId !== undefined) {
		if (!allowInactiveInherited) {
			const inheritedCheck = await validateActiveClinic(db, inheritedClinicId, { transaction });
			if (inheritedCheck.ok) {
				return inheritedCheck;
			}
			// Fall through to resolveClinicId if inherited clinic was deactivated
		} else {
			const { [mdlClinic]: Clinic } = db;
			const clinic = await Clinic.findByPk(inheritedClinicId, {
				attributes: [Clinic_ID, Clinic_Name, Clinic_IsActive],
				transaction,
			});
			if (clinic) {
				return { ok: true, clinicId: clinic[Clinic_ID], clinic };
			}
			return {
				ok: false,
				status: St_BAD_REQUEST,
				message: "العيادة المرتبطة غير موجودة",
				errors: [{ field: "clinic_id", message: "العيادة المرتبطة غير موجودة" }],
			};
		}
	}

	return resolveClinicId(db, null, { transaction });
};
