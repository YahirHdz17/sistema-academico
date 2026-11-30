import { api } from './client';

export interface Periodo {
  id: number;
  tipo: 'ENE-JUN' | 'AGO-DIC';
  anio: number;
  nombre: string;
  etiqueta: string; // 'AGOSTO - DICIEMBRE 2026'
  activo: boolean;
  abierto_en: string;
  cerrado_en: string | null;
}

export interface PeriodoSiguiente {
  tipo: 'ENE-JUN' | 'AGO-DIC';
  anio: number;
  etiqueta: string;
}

export const periodosApi = {
  async activo(): Promise<Periodo | null> {
    const { data } = await api.get<{ activo: Periodo | null }>('/periodos/activo');
    return data.activo;
  },
  async listar(): Promise<Periodo[]> {
    const { data } = await api.get<Periodo[]>('/periodos');
    return data;
  },
  async siguiente(): Promise<PeriodoSiguiente | null> {
    const { data } = await api.get<{ siguiente: PeriodoSiguiente | null }>('/periodos/siguiente');
    return data.siguiente;
  },
  async abrir(tipo: 'ENE-JUN' | 'AGO-DIC', anio: number): Promise<Periodo> {
    const { data } = await api.post<Periodo>('/periodos/abrir', { tipo, anio });
    return data;
  },
};