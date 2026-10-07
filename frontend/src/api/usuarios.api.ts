import { api } from './client';
import type { Rol } from '@/types';
import type { UsuarioItem } from '@/types/admin';
import type { Paginado } from '@/types/jefe';

export interface ListarUsuariosParams {
  search?: string;
  rol?: string;
  page?: number;
  limit?: number;
}

export interface NuevoUsuario {
  password: string;
  nombre: string;
  apellidoPaterno: string;
  apellidoMaterno?: string;
  telefono: string;
  rol: Rol;
  estudiante?: { carrera: string; semestre: number };
  profesor?: { departamento: string; especialidad?: string };
  jefe?: { carrera: string };
}

export interface UsuarioCreado {
  id: string;
  email: string;
  matricula?: string;
  numeroEmpleado?: string;
  carrera?: string;
}

export interface EditarUsuario {
  nombre?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  telefono?: string;
  activo?: boolean;
  password?: string;
}

export const usuariosApi = {
  async listar(params: ListarUsuariosParams): Promise<Paginado<UsuarioItem>> {
    const { data } = await api.get<Paginado<UsuarioItem>>('/usuarios', { params });
    return data;
  },

  async crear(dto: NuevoUsuario): Promise<UsuarioCreado> {
    const { data } = await api.post<UsuarioCreado>('/usuarios', dto);
    return data;
  },

  async actualizar(id: string, dto: EditarUsuario) {
    const { data } = await api.patch(`/usuarios/${id}`, dto);
    return data;
  },

  async convertirProfesor(
    id: string,
    dto: { departamento: string; especialidad: string },
  ): Promise<{ message: string; email: string; numeroEmpleado: string; carreraLiberada: string }> {
    const { data } = await api.post(`/usuarios/${id}/convertir-profesor`, dto);
    return data;
  },
};