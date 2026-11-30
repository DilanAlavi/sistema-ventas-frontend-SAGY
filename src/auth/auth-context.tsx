import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, setUnauthorizedHandler, tokenStorage } from '@/lib/api';
import type { User } from '@/types';

const LOGOUT_REASON_KEY = 'sagy.logoutReason';

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Mensaje a mostrar en el login después de un cierre de sesión automático */
export function consumeLogoutReason(): string | null {
  try {
    const reason = sessionStorage.getItem(LOGOUT_REASON_KEY);
    sessionStorage.removeItem(LOGOUT_REASON_KEY);
    return reason;
  } catch {
    return null;
  }
}

function saveLogoutReason(reason?: string) {
  if (!reason) return;
  try {
    sessionStorage.setItem(LOGOUT_REASON_KEY, reason);
  } catch {
    /* sin almacenamiento disponible */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>(() =>
    tokenStorage.get() ? 'loading' : 'unauthenticated',
  );

  const clearSession = useCallback(
    (reason?: string) => {
      tokenStorage.clear();
      saveLogoutReason(reason);
      setUser(null);
      setStatus('unauthenticated');
      queryClient.clear();
    },
    [queryClient],
  );

  // Si el backend responde 401 (inactividad, expiración, desactivado), se cierra la sesión
  useEffect(() => {
    setUnauthorizedHandler((message) => clearSession(message));
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const { data } = await api.get<User>('/auth/me');
    setUser(data);
    setStatus('authenticated');
  }, []);

  // Al abrir la app: si hay token guardado, recupera el usuario
  useEffect(() => {
    if (!tokenStorage.get()) return;
    refreshUser().catch(() => clearSession());
  }, [refreshUser, clearSession]);

  const login = useCallback(async (username: string, password: string) => {
    const { data } = await api.post<{ accessToken: string; user: User }>(
      '/auth/login',
      { username, password },
    );
    tokenStorage.set(data.accessToken);
    setUser(data.user);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* aunque falle, se limpia la sesión local */
    }
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({ user, status, login, logout, refreshUser }),
    [user, status, login, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}

/** Usuario actual garantizado (solo usar dentro de rutas protegidas) */
export function useCurrentUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error('No hay usuario autenticado');
  return user;
}
