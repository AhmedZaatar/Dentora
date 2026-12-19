import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../app/AuthContext";
import AccessDenied from "./AccessDenied";
import LoadingScreen from "./LoadingScreen";

export default function ProtectedRoute({ viewKey, children }) {
	const { isAuthenticated, isLoading, permissions } = useAuth();
	const location = useLocation();

	if (isLoading) {
		return <LoadingScreen />;
	}

	if (!isAuthenticated) {
		return <Navigate to="/login" replace state={{ from: location }} />;
	}

	if (viewKey && permissions?.[viewKey]?.open !== true) {
		return <AccessDenied />;
	}

	return children;
}
