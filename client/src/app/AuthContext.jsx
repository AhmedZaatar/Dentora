import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { getArchitectureRequest, getMeRequest, loginRequest } from "../shared/api/authApi";
import {
	clearStoredToken,
	getStoredToken,
	setStoredToken,
	setUnauthorizedHandler,
} from "../shared/api/axiosClient";

const INITIAL_SYSTEM_STATE = {
	active_clinics_count: 0,
	is_multi_clinic: false,
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
	const navigate = useNavigate();
	const queryClient = useQueryClient();

	const [user, setUser] = useState(null);
	const [navigation, setNavigation] = useState([]);
	const [permissions, setPermissions] = useState({});
	const [system, setSystem] = useState(INITIAL_SYSTEM_STATE);
	const [isLoading, setIsLoading] = useState(() => Boolean(getStoredToken()));

	const clearSession = useCallback(() => {
		clearStoredToken();
		setUser(null);
		setNavigation([]);
		setPermissions({});
		setSystem(INITIAL_SYSTEM_STATE);
		queryClient.clear();
	}, [queryClient]);

	const refreshArchitecture = useCallback(async () => {
		const archData = await getArchitectureRequest();
		const nextNavigation = Array.isArray(archData?.navigation) ? archData.navigation : [];
		const nextPermissions = archData?.permissions || {};
		const nextSystem = archData?.system || INITIAL_SYSTEM_STATE;

		setNavigation(nextNavigation);
		setPermissions(nextPermissions);
		setSystem(nextSystem);

		return {
			navigation: nextNavigation,
			permissions: nextPermissions,
			system: nextSystem,
		};
	}, []);

	const hydrateSession = useCallback(async () => {
		const [meData, archData] = await Promise.all([getMeRequest(), getArchitectureRequest()]);

		const nextNavigation = Array.isArray(archData?.navigation) ? archData.navigation : [];
		const nextPermissions = archData?.permissions || {};
		const nextSystem = archData?.system || INITIAL_SYSTEM_STATE;

		setUser(meData?.user || null);
		setNavigation(nextNavigation);
		setPermissions(nextPermissions);
		setSystem(nextSystem);

		return {
			user: meData?.user || null,
			navigation: nextNavigation,
			permissions: nextPermissions,
			system: nextSystem,
		};
	}, []);

	useEffect(() => {
		setUnauthorizedHandler(() => {
			clearSession();
			navigate("/login", { replace: true });
		});

		return () => {
			setUnauthorizedHandler(null);
		};
	}, [clearSession, navigate]);

	useEffect(() => {
		let isMounted = true;

		const restore = async () => {
			const token = getStoredToken();
			if (!token) {
				if (isMounted) setIsLoading(false);
				return;
			}

			try {
				await hydrateSession();
			} catch {
				clearSession();
			} finally {
				if (isMounted) setIsLoading(false);
			}
		};

		restore();

		return () => {
			isMounted = false;
		};
	}, [clearSession, hydrateSession]);

	const login = useCallback(
		async (credentials) => {
			const loginData = await loginRequest(credentials);
			if (!loginData?.token) {
				throw new Error("لم يتم استلام رمز الدخول من الخادم");
			}

			setStoredToken(loginData.token);

			try {
				return await hydrateSession();
			} catch (error) {
				clearSession();
				throw error;
			}
		},
		[clearSession, hydrateSession],
	);

	const logout = useCallback(() => {
		clearSession();
		navigate("/login", { replace: true });
	}, [clearSession, navigate]);

	const refreshUser = useCallback(async () => {
		const meData = await getMeRequest();
		const nextUser = meData?.user || null;
		setUser(nextUser);
		return nextUser;
	}, []);

	const hasPermission = useCallback(
		(viewKey) => {
			if (!viewKey) return false;
			return permissions?.[viewKey]?.open === true;
		},
		[permissions],
	);

	const canApi = useCallback(
		(resource, action) => {
			if (!resource || !action) return false;
			return permissions?.[resource]?.[action] === true;
		},
		[permissions],
	);

	const value = useMemo(
		() => ({
			user,
			navigation,
			permissions,
			system,
			isLoading,
			isAuthenticated: Boolean(user),
			login,
			logout,
			refreshArchitecture,
			refreshUser,
			hasPermission,
			canApi,
		}),
		[
			user,
			navigation,
			permissions,
			system,
			isLoading,
			login,
			logout,
			refreshArchitecture,
			refreshUser,
			hasPermission,
			canApi,
		],
	);

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
	const context = useContext(AuthContext);
	if (!context) {
		throw new Error("useAuth must be used within an AuthProvider");
	}
	return context;
}
