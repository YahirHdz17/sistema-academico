import { api } from './client';
import type { ResumenEstudiante } from '@/types/estudiante';
import type { EstudianteItem, Paginado } from '@/types/jefe';

export interface ListarEstudiantesParams {
  search?: string;
  carrera?: string;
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
};