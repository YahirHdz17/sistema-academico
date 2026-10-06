import { api } from './client';
import type { Solicitud } from '@/types/estudiante';

export interface NuevaSolicitud {
  tipo: string;
  asunto: string;
  descripcion?: string;
}

export const solicitudesApi = {
  async mias(): Promise<Solicitud[]> {
    const { data } = await api.get<Solicitud[]>('/solicitudes/mias');
    return data;
  },

  async crear(dto: NuevaSolicitud) {
    const { data } = await api.post('/solicitudes', dto);
    return data;
  },

  async cancelar(id: number) {
    await api.patch(`/solicitudes/${id}/cancelar`);
  },
};