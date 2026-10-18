import { api } from './client';
import type { ResumenEstudiante } from '@/types/estudiante';
import type { EstudianteItem, Paginado } from '@/types/jefe';

export interface ListarEstudiantesParams {
  search?: string;
  carrera?: string;
  /** Trae puede_inscribirse y motivo para ese grupo */
  grupoId?: number;
  page?: number;
  limit?: number;
}

export const estudiantesApi = {
  async miResumen(): Promise<ResumenEstudiante> {
    const { data } = await api.get<ResumenEstudiante>('/estudiantes/mi-resumen');
    return data;
  },

  async listar(params: ListarEstudiantesParams): Promise<Paginado<EstudianteItem>> {
    const { data } = await api.get<Paginado<EstudianteItem>>('/estudiantes', { params });
    return data;
  },

  /** Cambiar el estatus exige motivo y la contraseña de quien lo hace */
  async actualizar(
    id: number,
    dto: { semestre?: number; estatus?: string; motivo?: string; passwordConfirmacion?: string },
  ) {
    const { data } = await api.patch(`/estudiantes/${id}`, dto);
    return data;
  },
};