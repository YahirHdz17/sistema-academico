/** Dominio del correo según el rol */
export const DOMINIO_CORREO: Record<string, string> = {
  ESTUDIANTE: 'estudiante.sistema.com',
  PROFESOR: 'profesor.sistema.com',
  JEFE_CARRERA: 'jefeCarrera.sistema.com',
  ADMIN: 'admin.sistema.com',
};

/** Primera palabra del nombre, sin acentos, en minúsculas y solo letras/números */
export function normalizarNombre(nombre: string): string {
  const primera = nombre.trim().split(/\s+/)[0] ?? '';
  return primera
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}