import {
	Clinic_ID,
	Clinic_Name,
	Clinic_IsActive,
	User_FullName,
	User_Username,
	User_PasswordHash,
	User_Phone,
	User_Role,
	User_DefaultClinicID,
	User_IsActive,
	Currency_Code,
	Currency_NameAr,
	Currency_Symbol,
	Currency_ExchangeRateToUsd,
	Currency_IsBase,
	Currency_IsActive,
	Procedure_Name,
	Procedure_Category,
	Procedure_DefaultPrice,
	Procedure_IsActive,
} from "../../../constants/FieldsName.js";
import { mdlClinic, mdlUser, mdlCurrency, mdlProcedure } from "../../../constants/modelNames.js";
import { Role_ADMIN } from "../../../constants/user.js";
import { hashPassword } from "../controllers/authentication/hashPassword.js";

const DEFAULT_CURRENCIES = [
	{
		[Currency_Code]: "USD",
		[Currency_NameAr]: "دولار أمريكي",
		[Currency_Symbol]: "$",
		[Currency_ExchangeRateToUsd]: "1.000000",
		[Currency_IsBase]: true,
		[Currency_IsActive]: true,
	},
	{
		[Currency_Code]: "SYP",
		[Currency_NameAr]: "ليرة سورية",
		[Currency_Symbol]: "ل.س",
		[Currency_ExchangeRateToUsd]: "15000.000000",
		[Currency_IsBase]: false,
		[Currency_IsActive]: true,
	},
	{
		[Currency_Code]: "EUR",
		[Currency_NameAr]: "يورو",
		[Currency_Symbol]: "€",
		[Currency_ExchangeRateToUsd]: "0.920000",
		[Currency_IsBase]: false,
		[Currency_IsActive]: true,
	},
];

const DEFAULT_PROCEDURES = [
	{
		[Procedure_Name]: "فحص واستشارة",
		[Procedure_Category]: "فحص",
		[Procedure_DefaultPrice]: "15.00",
		[Procedure_IsActive]: true,
	},
	{
		[Procedure_Name]: "تنظيف وتقليح أسنان",
		[Procedure_Category]: "لثة",
		[Procedure_DefaultPrice]: "30.00",
		[Procedure_IsActive]: true,
	},
	{
		[Procedure_Name]: "حشوة تجميلية ضوئية",
		[Procedure_Category]: "ترميم",
		[Procedure_DefaultPrice]: "40.00",
		[Procedure_IsActive]: true,
	},
	{
		[Procedure_Name]: "معالجة لبية (سحب عصب)",
		[Procedure_Category]: "لبيات",
		[Procedure_DefaultPrice]: "100.00",
		[Procedure_IsActive]: true,
	},
	{
		[Procedure_Name]: "قلع سن بسيط",
		[Procedure_Category]: "جراحة",
		[Procedure_DefaultPrice]: "35.00",
		[Procedure_IsActive]: true,
	},
	{
		[Procedure_Name]: "تاج زيركون",
		[Procedure_Category]: "تعويضات",
		[Procedure_DefaultPrice]: "180.00",
		[Procedure_IsActive]: true,
	},
];

const systemRecords = async (models) => {
	const {
		[mdlClinic]: Clinic,
		[mdlUser]: User,
		[mdlCurrency]: Currency,
		[mdlProcedure]: Procedure,
	} = models;

	// 1. Default clinic (only if clinics table is completely empty)
	let defaultClinic = null;
	const clinicsCount = await Clinic.count();
	if (clinicsCount === 0) {
		defaultClinic = await Clinic.create({
			[Clinic_Name]: "العيادة الرئيسية",
			[Clinic_IsActive]: true,
		});
	} else {
		defaultClinic = await Clinic.findOne({ order: [[Clinic_ID, "ASC"]] });
	}

	// 2. Default admin user (only if there are no ADMIN users yet)
	const adminCount = await User.count({ where: { [User_Role]: Role_ADMIN } });
	if (adminCount === 0) {
		const passwordHash = await hashPassword("Admin@123");
		await User.create({
			[User_FullName]: "مدير النظام",
			[User_Username]: "admin",
			[User_PasswordHash]: passwordHash,
			[User_Phone]: null,
			[User_Role]: Role_ADMIN,
			[User_DefaultClinicID]: defaultClinic ? defaultClinic[Clinic_ID] : null,
			[User_IsActive]: true,
		});
	}

	// 3. Default currencies (findOrCreate by code so edited exchange rates are preserved)
	for (const currency of DEFAULT_CURRENCIES) {
		await Currency.findOrCreate({
			where: { [Currency_Code]: currency[Currency_Code] },
			defaults: currency,
		});
	}

	// 4. Default dental procedures catalog (only if table is completely empty)
	const proceduresCount = await Procedure.count();
	if (proceduresCount === 0) {
		await Procedure.bulkCreate(DEFAULT_PROCEDURES);
	}

	console.log("System records seeding completed");
};

export default systemRecords;
