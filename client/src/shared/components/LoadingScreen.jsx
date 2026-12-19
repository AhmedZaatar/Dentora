import { Stethoscope } from "lucide-react";

export default function LoadingScreen({ message = "جاري تحميل النظام..." }) {
	return (
		<div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
			<div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-sm">
				<Stethoscope className="h-7 w-7" />
			</div>
			<div className="mb-3 h-7 w-7 animate-spin rounded-full border-3 border-teal-200 border-t-teal-600" />
			<p className="text-sm font-medium text-slate-600">{message}</p>
		</div>
	);
}
