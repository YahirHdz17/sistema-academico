import { api } from './client';
import type { LoginResponse, MeResponse, User } from '@/types';

function normalizar(me: MeResponse): User {
  return {
    id: me.id,
    email: me.email,
    nombre: `${me.nombre} ${me.apellido_paterno}`.trim(),
    roles: me.roles,
    permisos: me.permisos ?? [],
    carrera: me.carrera ?? null,
    debeCambiarPassword: !!me.debe_cambiar_password,
  };
}

export interface LoginExtra {
  turnstileToken?: string;
  website?: string; // honeypot
}

export const authApi = {
  async login(email: string, password: string, extra: LoginExtra = {}): Promise<LoginResponse> {
    const { data } = await api.post<LoginResponse>('/auth/login', {
      email,
      password,
      turnstileToken: extra.turnstileToken || undefined,
      website: extra.website || undefined,
    });
    return data;
  },

  async me(): Promise<User> {
    const { data } = await api.get<MeResponse>('/auth/me');
    return normalizar(data);
  },

  /** Perfil completo (con datos propios del rol) */
  async perfil(): Promise<MeResponse> {
    const { data } = await api.get<MeResponse>('/auth/me');
    return data;
  },

  async actualizarPerfil(dto: {
    nombre?: string; apellidoPaterno?: string; apellidoMaterno?: string; telefono?: string;
  }): Promise<MeResponse> {
    const { data } = await api.patch<MeResponse>('/auth/me', dto);
    return data;
  },

  async cambiarPassword(dto: {
    passwordActual: string; nuevaPassword: string;
  }): Promise<{ message: string; accessToken: string; refreshToken: string }> {
    const { data } = await api.post('/auth/cambiar-password', dto);
    return data;
  },

  logout() {
    return api.post('/auth/logout');
  },
};