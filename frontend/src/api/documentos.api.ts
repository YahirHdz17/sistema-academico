import { api } from './client';
import type { Documento } from '@/types/estudiante';

export const documentosApi = {
  async mios(): Promise<Documento[]> {
    const { data } = await api.get<Documento[]>('/documentos/mios');
    return data;
  },

  async subir(archivo: File, tipo: string) {
    const form = new FormData();
    form.append('tipo', tipo); // los campos de texto van ANTES del archivo
    form.append('archivo', archivo);
    // No fijes Content-Type: el navegador agrega el boundary correcto
    const { data } = await api.post('/documentos', form);
    return data;
  },

  /** La descarga exige el header Authorization, por eso se pide como blob */
  async descargar(id: number, nombre: string) {
    const res = await api.get(`/documentos/${id}/descargar`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  async eliminar(id: number) {
    await api.delete(`/documentos/${id}`);
  },
};