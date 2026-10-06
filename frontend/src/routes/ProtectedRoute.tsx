import { Loader2 } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import type { Rol } from '@/types';

interface Props {
  /** Roles con acceso (basta con uno). Si se omite, solo exige sesión. */
  allowedRoles?: Rol[];
}

/**
 * Úsalo como elemento de una ruta padre; renderiza las rutas hijas con <Outlet />.
 * IMPORTANTE: esto es solo UX. La seguridad real la aplica el backend (JWT + RBAC).
 */
export default function ProtectedRoute({ allowedRoles }: Props) {
  const { user, loading, hasRole } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (allowedRoles && !hasRole(...allowedRoles)) {
    return <Navigate to="/no-autorizado" replace />;
  }
  return <Outlet />;
}