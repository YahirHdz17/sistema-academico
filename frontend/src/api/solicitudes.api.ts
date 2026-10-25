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

export interface RevisionProfesor {
  id: number;
  asunto: string;
  descripcion: string | null;
  estatus: Solicitud['estatus'];
  respuesta: string | null;
  created_at: string;
  grupo_id: number;
  grupo_clave: string;
  grupo_materia: string;
  periodo: string;
  matricula: string;
  estudiante: string;
  parcial_1: number | null;
  parcial_2: number | null;
  parcial_3: number | null;
  final: number | null;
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

    async revisiones(estatus?: string): Promise<RevisionProfesor[]> {
    const { data } = await api.get<RevisionProfesor[]>('/solicitudes/revision', { params: { estatus } });
    return data;
  },

  async resolverRevision(id: number, estatus: 'APROBADA' | 'RECHAZADA', respuesta?: string) {
    await api.patch(`/solicitudes/${id}/resolver-revision`, { estatus, respuesta: respuesta || undefined });
  },

  async resolver(id: number, estatus: 'APROBADA' | 'RECHAZADA', respuesta?: string) {
    const { data } = await api.patch<{ alumnoRetirado: boolean }>(`/solicitudes/${id}/resolver`, {
      estatus,
      respuesta: respuesta || undefined,
    });
    return data;
  },
};