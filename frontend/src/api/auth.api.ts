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
  };
}

export const authApi = {
  async login(email: string, password: string): Promise<LoginResponse> {
    const { data } = await api.post<LoginResponse>('/auth/login', { email, password });
    return data;
  },

  async me(): Promise<User> {
    const { data } = await api.get<MeResponse>('/auth/me');
    return normalizar(data);
  },

  logout() {
    return api.post('/auth/logout');
  },
};