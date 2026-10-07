import { api } from './client';
import type { CalificacionKardex } from '@/types/estudiante';

/** null = borrar el valor; undefined = no tocarlo */
export interface ActualizarCalificacion {
  parcial1?: number | null;
  parcial2?: number | null;
  parcial3?: number | null;
  parcial4?: number | null;
  parcial5?: number | null;
  observaciones?: string | null;
}

export const calificacionesApi = {
  async mias(): Promise<CalificacionKardex[]> {
    const { data } = await api.get<CalificacionKardex[]>('/calificaciones/mias');
    return data;
  },

  async actualizar(id: number, dto: ActualizarCalificacion) {
    const { data } = await api.patch(`/calificaciones/${id}`, dto);
    return data;
  },
};