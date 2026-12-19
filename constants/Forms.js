export const View_Dashboard = "View_Dashboard";
export const View_Appointments = "View_Appointments";
export const View_Patients = "View_Patients";
export const View_PatientProfile = "View_PatientProfile";
export const View_Billing = "View_Billing";
export const View_Procedures = "View_Procedures";
export const View_Clinics = "View_Clinics";
export const View_UsersManagement = "View_UsersManagement";
export const View_Settings = "View_Settings";

export const FORMS_REGISTRY = [
	{
		key: View_Dashboard,
		path: "/dashboard",
		title: "لوحة التحكم",
		icon: "LayoutDashboard",
		order: 1,
		showInSidebar: true,
	},
	{
		key: View_Appointments,
		path: "/appointments",
		title: "المواعيد",
		icon: "CalendarDays",
		order: 2,
		showInSidebar: true,
	},
	{
		key: View_Patients,
		path: "/patients",
		title: "المرضى",
		icon: "Users",
		order: 3,
		showInSidebar: true,
	},
	{
		key: View_PatientProfile,
		path: "/patients/:id",
		title: "ملف المريض والمخطط السني",
		icon: "FileText",
		order: 4,
		showInSidebar: false,
	},
	{
		key: View_Billing,
		path: "/billing",
		title: "المحاسبة والصندوق",
		icon: "Wallet",
		order: 5,
		showInSidebar: true,
	},
	{
		key: View_Procedures,
		path: "/procedures",
		title: "دليل العلاجات",
		icon: "Stethoscope",
		order: 6,
		showInSidebar: true,
	},
	{
		key: View_Clinics,
		path: "/clinics",
		title: "العيادات",
		icon: "Building2",
		order: 7,
		showInSidebar: true,
	},
	{
		key: View_UsersManagement,
		path: "/users",
		title: "إدارة المستخدمين",
		icon: "UserCog",
		order: 8,
		showInSidebar: true,
	},
	{
		key: View_Settings,
		path: "/settings",
		title: "الإعدادات والعملات",
		icon: "Settings",
		order: 9,
		showInSidebar: true,
	},
];
