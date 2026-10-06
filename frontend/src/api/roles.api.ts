import { api } from './client';
import type { PermisoItem, RolItem } from '@/types/admin';

export const rolesApi = {
  async listar(): Promise<RolItem[]> {
    const { data } = await api.get<RolItem[]>('/roles');
    return data;
  },

  async permisos(): Promise<PermisoItem[]> {
    const { data } = await api.get<PermisoItem[]>('/roles/permisos');
    return data;
  },

  async actualizarPermisos(rolId: number, permisos: string[]) {
    const { data } = await api.put(`/roles/${rolId}/permisos`, { permisos });
    return data;
  },
};