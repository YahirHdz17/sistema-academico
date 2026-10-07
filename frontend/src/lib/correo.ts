import type { Rol } from '@/types';

export const DOMINIO_CORREO: Record<Rol, string> = {
  ESTUDIANTE: 'estudiante.sistema.com',
  PROFESOR: 'profesor.sistema.com',
  JEFE_CARRERA: 'jefeCarrera.sistema.com',
  ADMIN: 'admin.sistema.com',
};

export const TELEFONO_VALIDO = /^\d{10}$/;
export const MSG_TELEFONO = 'El teléfono debe tener exactamente 10 dígitos';

/** Solo dígitos, máximo 10 */
export const soloDigitos = (v: string) => v.replace(/\D/g, '').slice(0, 10);

/** Misma regla que el backend: primera palabra, sin acentos, minúsculas */
export function normalizarNombre(nombre: string): string {
  const primera = nombre.trim().split(/\s+/)[0] ?? '';
  return primera
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}