import { useAuth } from './useAuth';

/** Uso: const { can } = usePermisos(); can('calificaciones:editar') */
export function usePermisos() {
  const { can, hasRole, user } = useAuth();
  return { can, hasRole, permisos: user?.permisos ?? [] };
}