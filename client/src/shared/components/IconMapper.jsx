import {
	Building2,
	CalendarDays,
	Circle,
	FileText,
	LayoutDashboard,
	Settings,
	Stethoscope,
	UserCog,
	Users,
	Wallet,
} from "lucide-react";

const ICON_MAP = {
	LayoutDashboard,
	CalendarDays,
	Users,
	Wallet,
	Stethoscope,
	Building2,
	UserCog,
	Settings,
	FileText,
};

export default function IconMapper({ name, className = "h-5 w-5", ...props }) {
	const IconComponent = ICON_MAP[name] || Circle;
	return <IconComponent className={className} {...props} />;
}
