import { api } from './client';
import type { Solicitud } from '@/types/estudiante';

export interface NuevaSolicitud {
  tipo: string;
  asunto?: string;
  descripcion?: string;
  grupoId?: number;
}

export interface SolicitudCreada {
  id: number;
  documento_id?: number;
  nombre_archivo?: string;
}

export interface SolicitudBandeja {
  id: number;
  tipo: string;
  asunto: string;
  descripcion: string | null;
  estatus: Solicitud['estatus'];
  respuesta: string | null;
  resuelto_en: string | null;
  created_at: string;
  grupo_clave: string | null;
  grupo_materia: string | null;
  estudiante_id: number;
  estudiante: string;
  matricula: string;
  carrera: string;
}

export const solicitudesApi = {
  async mias(): Promise<Solicitud[]> {
    const { data } = await api.get<Solicitud[]>('/solicitudes/mias');
    return data;
  },

  async crear(dto: NuevaSolicitud): Promise<SolicitudCreada> {
    const { data } = await api.post<SolicitudCreada>('/solicitudes', dto);
    return data;
  },

  async cancelar(id: number) {
    await api.patch(`/solicitudes/${id}/cancelar`);
  },

  async listar(params: { estatus?: string; tipo?: string }): Promise<SolicitudBandeja[]> {
    const { data } = await api.get<SolicitudBandeja[]>('/solicitudes', { params });
    return data;
  },

  async resolver(id: number, estatus: 'APROBADA' | 'RECHAZADA', respuesta?: string) {
    const { data } = await api.patch<{ alumnoRetirado: boolean }>(`/solicitudes/${id}/resolver`, {
      estatus,
      respuesta: respuesta || undefined,
    });
    return data;
  },
};