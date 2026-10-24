import { api } from './client';

export interface Notificacion {
  id: string; // BIGINT
  titulo: string;
  mensaje: string | null;
  enlace: string | null;
  leida: boolean;
  created_at: string;
}

export const notificacionesApi = {
  async mias(): Promise<{ data: Notificacion[]; noLeidas: number }> {
    const { data } = await api.get('/notificaciones');
    return data;
  },
  async leer(id: string) {
    await api.patch(`/notificaciones/${id}/leer`);
  },
  async leerTodas() {
    await api.patch('/notificaciones/leer-todas');
  },
};