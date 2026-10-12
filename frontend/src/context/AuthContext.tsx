import { createContext, ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { authApi, type LoginExtra } from '@/api/auth.api';
import { tokenStore } from '@/api/client';
import type { Rol, User } from '@/types';

export interface AuthContextValue {
  user: User | null;
  loading: boolean; // true mientras se restaura la sesión al cargar la app
  login: (email: string, password: string, extra?: LoginExtra) => Promise<User>;
  logout: () => Promise<void>;
  recargarUsuario: () => Promise<void>;
  hasRole: (...roles: Rol[]) => boolean;
  can: (...permisos: string[]) => boolean;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Restaurar sesión al abrir la app + escuchar cierre forzado (refresh fallido)
  useEffect(() => {
    let activo = true;

    (async () => {
      if (!tokenStore.access && !tokenStore.refresh) {
        setLoading(false);
        return;
      }
      try {
        const me = await authApi.me();
        if (activo) setUser(me);
      } catch {
        tokenStore.clear();
      } finally {
        if (activo) setLoading(false);
      }
    })();

    const alCierreForzado = () => setUser(null);
    window.addEventListener('auth:logout', alCierreForzado);
    
    return () => {
      activo = false;
      window.removeEventListener('auth:logout', alCierreForzado);
    };
  }, []);

  const login = useCallback(async (email: string, password: string, extra?: LoginExtra) => {
    const res = await authApi.login(email, password, extra);
    tokenStore.set(res.accessToken, res.refreshToken);
    const me = await authApi.me(); // trae también los permisos
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout(); // revoca el refresh token en el servidor
    } catch {
      /* si falla, igual cerramos localmente */
    }
    tokenStore.clear();
    setUser(null);
  }, []);

  const recargarUsuario = useCallback(async () => {
    const me = await authApi.me();
    setUser(me);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      recargarUsuario,
      hasRole: (...roles: Rol[]) => !!user && roles.some((r) => user.roles.includes(r)),
      can: (...permisos: string[]) => !!user && permisos.some((p) => user.permisos.includes(p)),
    }),
    [user, loading, login, logout, recargarUsuario],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}