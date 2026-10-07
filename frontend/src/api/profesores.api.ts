import { api } from './client';
import type { ProfesorItem } from '@/types/jefe';

export interface NuevoProfesor {
  password: string;
  nombre: string;
  apellidoPaterno: string;
  apellidoMaterno?: string;
  telefono: string;
  departamento: string;
  especialidad?: string;
}

export const profesoresApi = {
  async listar(): Promise<ProfesorItem[]> {
    const { data } = await api.get<ProfesorItem[]>('/profesores');
    return data;
  },

  async alta(dto: NuevoProfesor): Promise<{ id: string; email: string; numeroEmpleado: string }> {
    const { data } = await api.post('/profesores', dto);
    return data;
  },

  async actualizar(id: number, dto: { departamento?: string; especialidad?: string }) {
    const { data } = await api.patch(`/profesores/${id}`, dto);
    return data;
  },

  async baja(id: number): Promise<{ message: string; gruposSinProfesor: number }> {
    const { data } = await api.delete(`/profesores/${id}`);
    return data;
  },

  async reactivar(id: number) {
    const { data } = await api.post(`/profesores/${id}/reactivar`);
    return data;
  },
};