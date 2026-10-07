import { api } from './client';

export interface Catalogos {
  carreras: { nombre: string; tiene_jefe: boolean }[];
  departamentos: string[];
}

export const catalogosApi = {
  async obtener(): Promise<Catalogos> {
    const { data } = await api.get<Catalogos>('/catalogos');
    return data;
  },
};