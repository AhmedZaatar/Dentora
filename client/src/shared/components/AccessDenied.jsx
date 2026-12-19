import { ShieldAlert, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

export default function AccessDenied() {
	return (
		<div className="flex min-h-[60vh] items-center justify-center px-4 py-12">
			<div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
				<div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
					<ShieldAlert className="h-7 w-7" />
				</div>
				<h2 className="mb-2 text-xl font-bold text-slate-900">غير مصرح بالوصول</h2>
				<p className="mb-6 text-sm leading-relaxed text-slate-600">
					لا تملك الصلاحية اللازمة لفتح هذه الصفحة. تواصل مع مدير النظام إذا كنت تعتقد أن ذلك خطأ.
				</p>
				<Link
					to="/dashboard"
					className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-teal-700"
				>
					<ArrowRight className="h-4 w-4" />
					<span>العودة إلى لوحة التحكم</span>
				</Link>
			</div>
		</div>
	);
}
