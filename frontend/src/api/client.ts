import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const API_URL: string = import.meta.env.VITE_API_URL ?? '/api';

/**
 * Almacén de tokens. Se usa localStorage para sobrevivir a recargas.
 * Compromiso conocido: es accesible por JS (riesgo XSS). Mitigación: React escapa
 * el contenido por defecto, el backend usa helmet y los tokens duran poco.
 */
export const tokenStore = {
  get access() {
    return localStorage.getItem('accessToken');
  },
  get refresh() {
    return localStorage.getItem('refreshToken');
  },
  set(access: string, refresh: string) {
    localStorage.setItem('accessToken', access);
    localStorage.setItem('refreshToken', refresh);
  },
  clear() {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
  },
};

export const api = axios.create({ baseURL: API_URL });

// ---- Request: adjunta el accessToken ----
api.interceptors.request.use((config) => {
  const token = tokenStore.access;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ---- Response: refresh automático ante 401 ----
// Si varias peticiones fallan a la vez, comparten UNA sola renovación
// (el backend rota el refreshToken: usar el mismo dos veces revocaría la sesión).
let refreshing: Promise<string> | null = null;

async function renovarTokens(): Promise<string> {
  const refreshToken = tokenStore.refresh;
  if (!refreshToken) throw new Error('Sin refresh token');
  // Se usa axios "limpio" (sin interceptores) para evitar bucles
  const { data } = await axios.post(`${API_URL}/auth/refresh`, { refreshToken });
  tokenStore.set(data.accessToken, data.refreshToken);
  return data.accessToken as string;
}

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as RetriableConfig | undefined;
    const url = original?.url ?? '';
    const esRutaAuth = url.includes('/auth/login') || url.includes('/auth/refresh');

    if (error.response?.status === 401 && original && !original._retry && !esRutaAuth) {
      original._retry = true;
      try {
        if (!refreshing) {
          refreshing = renovarTokens().finally(() => {
            refreshing = null;
          });
        }
        const nuevoToken = await refreshing;
        original.headers.Authorization = `Bearer ${nuevoToken}`;
        return api(original);
      } catch {
        tokenStore.clear();
        window.dispatchEvent(new Event('auth:logout')); // AuthContext cierra la sesión
        return Promise.reject(error);
      }
    }
    return Promise.reject(error);
  },
);

/** Extrae un mensaje legible de los errores del backend (NestJS) */
export function getErrorMessage(err: unknown, fallback = 'Ocurrió un error inesperado'): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) return 'No se pudo conectar con el servidor';
    const msg = err.response.data?.message;
    if (Array.isArray(msg)) return msg.join('. ');
    if (typeof msg === 'string') return msg;
    if (err.response.status === 429) return 'Demasiados intentos. Espera un minuto.';
  }
  return fallback;
}