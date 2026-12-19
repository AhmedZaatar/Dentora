import { ArrowRight, Clock } from "lucide-react";
import { Link } from "react-router-dom";
import IconMapper from "../../shared/components/IconMapper";

export default function ComingSoonPage({ title, icon }) {
	return (
		<div className="flex min-h-[55vh] items-center justify-center px-2 py-8">
			<div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
				<div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
					<IconMapper name={icon} className="h-7 w-7" />
				</div>
				<h2 className="text-xl font-bold text-slate-900">{title}</h2>
				<div className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700">
					<Clock className="h-3.5 w-3.5" />
					<span>قيد التطوير</span>
				</div>
				<p className="mt-4 text-sm leading-relaxed text-slate-600">
					قريباً — سيتم تنفيذها في الشرائح القادمة.
				</p>
				<Link
					to="/dashboard"
					className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-teal-700"
				>
					<ArrowRight className="h-4 w-4" />
					<span>العودة إلى لوحة التحكم</span>
				</Link>
			</div>
		</div>
	);
}
