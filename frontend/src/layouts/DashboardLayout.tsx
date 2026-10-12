import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import { NAV_BY_ROLE } from '@/config/navigation';
import { useAuth } from '@/hooks/useAuth';
import { ROLE_HOME, ROLE_LABEL } from '@/routes/roleRoutes';
import type { Rol } from '@/types';

export default function DashboardLayout({ rol }: { rol: Rol }) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const { pathname } = useLocation();
  const { user } = useAuth();
  const perfilPath = `${ROLE_HOME[rol].split('/').slice(0, 2).join('/')}/perfil`;

  // Cierra el menú móvil al navegar
  useEffect(() => setMenuAbierto(false), [pathname]);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar
        items={NAV_BY_ROLE[rol]}
        subtitulo={ROLE_LABEL[rol]}
        open={menuAbierto}
        onClose={() => setMenuAbierto(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar rolActual={rol} onMenuClick={() => setMenuAbierto(true)} />
        {user?.debeCambiarPassword && pathname !== perfilPath && (
          <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800 sm:px-6">
            Te recomendamos cambiar tu contraseña temporal.{' '}
            <Link to={perfilPath} className="font-semibold underline">Cambiarla ahora</Link>
          </div>
        )}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}