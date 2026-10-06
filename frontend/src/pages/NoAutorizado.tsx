import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { homeFor } from '@/routes/roleRoutes';

export default function NoAutorizado() {
  const { user } = useAuth();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
      <p className="text-6xl font-bold text-brand-700">403</p>
      <h1 className="mt-4 text-xl font-semibold text-slate-800">Acceso denegado</h1>
      <p className="mt-2 text-slate-500">No tienes permisos para ver esta sección.</p>
      <Link to={user ? homeFor(user.roles) : '/login'} className="btn-primary mt-6">
        Ir a mi página de inicio
      </Link>
    </div>
  );
}