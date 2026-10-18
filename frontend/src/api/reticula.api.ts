import { api } from './client';
import type { Materia } from '@/types/jefe';

export interface ErrorFila {
  fila: number;
  mensaje: string;
}

export interface ResumenImportacion {
  simulacion: boolean;
  carrera: string;
  total: number;
  validas: number;
  nuevas: number;
  actualizadas: number;
  errores?: ErrorFila[];
  totalErrores?: number;
  vista?: { fila: number; nombre: string; semestre: number }[];
}

export const reticulaApi = {
  async listar(carrera?: string): Promise<Materia[]> {
    const { data } = await api.get<Materia[]>('/reticula', { params: { carrera } });
    return data;
  },

  async importar(csv: string, simular: boolean, carrera?: string): Promise<ResumenImportacion> {
    const { data } = await api.post<ResumenImportacion>('/reticula/importar', { csv, simular, carrera });
    return data;
  },

  async crear(dto: { nombre: string; semestre: number; carrera?: string }): Promise<Materia> {
    const { data } = await api.post<Materia>('/reticula', dto);
    return data;
  },

  async actualizar(id: number, dto: { nombre?: string; semestre?: number }) {
    const { data } = await api.patch(`/reticula/${id}`, dto);
    return data;
  },

  async eliminar(id: number) {
    await api.delete(`/reticula/${id}`);
  },
};