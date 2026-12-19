import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "../shared/components/AppLayout";
import ProtectedRoute from "../shared/components/ProtectedRoute";
import {
	View_Appointments,
	View_Billing,
	View_Clinics,
	View_Dashboard,
	View_PatientProfile,
	View_Patients,
	View_Procedures,
	View_Settings,
	View_UsersManagement,
} from "../shared/constants/viewKeys";
import LoginPage from "../features/auth/LoginPage";
import DashboardPage from "../features/dashboard/DashboardPage";
import ComingSoonPage from "../features/placeholders/ComingSoonPage";
import ClinicsPage from "../features/clinics/ClinicsPage";
import UsersPage from "../features/users/UsersPage";
import SettingsPage from "../features/settings/SettingsPage";
import ProceduresPage from "../features/procedures/ProceduresPage";
import PatientsPage from "../features/patients/PatientsPage";
import PatientProfilePage from "../features/patients/PatientProfilePage";
import ProfilePage from "../features/profile/ProfilePage";
import AppointmentsPage from "../features/appointments/AppointmentsPage";

export default function AppRouter() {
	return (
		<Routes>
			<Route path="/login" element={<LoginPage />} />

			<Route
				path="/"
				element={
					<ProtectedRoute>
						<AppLayout />
					</ProtectedRoute>
				}
			>
				<Route index element={<Navigate to="/dashboard" replace />} />
				<Route
					path="dashboard"
					element={
						<ProtectedRoute viewKey={View_Dashboard}>
							<DashboardPage />
						</ProtectedRoute>
					}
				/>
				<Route
					path="appointments"
					element={
						<ProtectedRoute viewKey={View_Appointments}>
							<AppointmentsPage />
						</ProtectedRoute>
					}
				/>
				<Route
					path="patients"
					element={
						<ProtectedRoute viewKey={View_Patients}>
							<PatientsPage />
						</ProtectedRoute>
					}
				/>
				<Route
					path="patients/:id"
					element={
						<ProtectedRoute viewKey={View_PatientProfile}>
							<PatientProfilePage />
						</ProtectedRoute>
					}
				/>
				<Route
					path="billing"
					element={
						<ProtectedRoute viewKey={View_Billing}>
							<ComingSoonPage title="المحاسبة والصندوق" icon="Wallet" />
						</ProtectedRoute>
					}
				/>
				<Route
					path="procedures"
					element={
						<ProtectedRoute viewKey={View_Procedures}>
							<ProceduresPage />
						</ProtectedRoute>
					}
				/>
				<Route
					path="clinics"
					element={
						<ProtectedRoute viewKey={View_Clinics}>
							<ClinicsPage />
						</ProtectedRoute>
					}
				/>
				<Route
					path="users"
					element={
						<ProtectedRoute viewKey={View_UsersManagement}>
							<UsersPage />
						</ProtectedRoute>
					}
				/>
				<Route
					path="settings"
					element={
						<ProtectedRoute viewKey={View_Settings}>
							<SettingsPage />
						</ProtectedRoute>
					}
				/>
				<Route
					path="profile"
					element={
						<ProtectedRoute>
							<ProfilePage />
						</ProtectedRoute>
					}
				/>
			</Route>

			<Route path="*" element={<Navigate to="/dashboard" replace />} />
		</Routes>
	);
}
