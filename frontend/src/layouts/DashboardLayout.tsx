import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import { NAV_BY_ROLE } from '@/config/navigation';
import { ROLE_LABEL } from '@/routes/roleRoutes';
import type { Rol } from '@/types';

export default function DashboardLayout({ rol }: { rol: Rol }) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const { pathname } = useLocation();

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
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}