import { api } from './client';
import type { AlumnoGrupo, GrupoProfesor } from '@/types/profesor';

export interface NuevoGrupo {
  clave: string;
  materia: string;
  carrera: string;
  periodo: string;
  profesorId?: number;
  cupoMaximo?: number;
}

/** profesorId: null = quitar profesor; undefined = no tocarlo */
export interface EditarGrupo {
  clave?: string;
  materia?: string;
  carrera?: string;
  periodo?: string;
  profesorId?: number | null;
  cupoMaximo?: number;
  activo?: boolean;
}

export const gruposApi = {
  // ---- Profesor ----
  async misGrupos(): Promise<GrupoProfesor[]> {
    const { data } = await api.get<GrupoProfesor[]>('/grupos/mis-grupos');
    return data;
  },

  async alumnos(grupoId: number): Promise<AlumnoGrupo[]> {
    const { data } = await api.get<AlumnoGrupo[]>(`/grupos/${grupoId}/alumnos`);
    return data;
  },

  /** Datos del grupo + sus alumnos (si el profesor no está asignado, el backend responde 403) */
  async detalle(grupoId: number) {
    const [grupos, alumnos] = await Promise.all([
      gruposApi.misGrupos(),
      gruposApi.alumnos(grupoId),
    ]);
    return { grupo: grupos.find((g) => g.id === grupoId) ?? null, alumnos };
  },

  // ---- Jefe de carrera ----
  async listar(): Promise<GrupoProfesor[]> {
    const { data } = await api.get<GrupoProfesor[]>('/grupos');
    return data;
  },

  async crear(dto: NuevoGrupo) {
    const { data } = await api.post('/grupos', dto);
    return data;
  },

  async actualizar(id: number, dto: EditarGrupo) {
    const { data } = await api.patch(`/grupos/${id}`, dto);
    return data;
  },

  async asignarAlumno(grupoId: number, estudianteId: number) {
    const { data } = await api.post(`/grupos/${grupoId}/alumnos`, { estudianteId });
    return data;
  },

  async quitarAlumno(grupoId: number, estudianteId: number) {
    await api.delete(`/grupos/${grupoId}/alumnos/${estudianteId}`);
  },
};