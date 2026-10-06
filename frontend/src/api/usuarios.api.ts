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
  email: string;
  password: string;
  nombre: string;
  apellidoPaterno: string;
  apellidoMaterno?: string;
  telefono?: string;
  roles: Rol[];
  estudiante?: { matricula: string; carrera: string; semestre?: number };
  profesor?: { numeroEmpleado: string; departamento?: string; especialidad?: string };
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

  async crear(dto: NuevoUsuario) {
    const { data } = await api.post('/usuarios', dto);
    return data;
  },

  async actualizar(id: string, dto: EditarUsuario) {
    const { data } = await api.patch(`/usuarios/${id}`, dto);
    return data;
  },

  async asignarRoles(id: string, roles: Rol[]) {
    const { data } = await api.put(`/usuarios/${id}/roles`, { roles });
    return data;
  },
};