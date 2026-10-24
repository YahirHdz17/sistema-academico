import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Menu, Repeat, UserCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import NotificacionesBell from '@/components/NotificacionesBell';
import { useAuth } from '@/hooks/useAuth';
import { ROLE_HOME, ROLE_LABEL } from '@/routes/roleRoutes';
import type { Rol } from '@/types';

interface Props {
  rolActual: Rol;
  onMenuClick: () => void;
}

export default function Navbar({ rolActual, onMenuClick }: Props) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null); // debe envolver avatar + menú

  useEffect(() => {
    const fuera = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, []);

  if (!user) return null;

  const iniciales = user.nombre.split(' ').slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const otrosRoles = user.roles.filter((r) => r !== rolActual);
  const rutaPerfil = `${ROLE_HOME[rolActual].split('/').slice(0, 2).join('/')}/perfil`;

  async function salir() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
      <button
        onClick={onMenuClick}
        aria-label="Abrir menú"
        className="rounded-lg p-2 text-brand-800 hover:bg-brand-50 lg:hidden"
      >
        <Menu className="h-6 w-6" />
      </button>
      <div className="hidden lg:block" />

      <div className="flex items-center gap-2">
        <NotificacionesBell />

        {/* El ref va AQUÍ: contiene el botón y el menú */}
        <div className="relative" ref={ref}>
          <button
            onClick={() => setAbierto((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={abierto}
            className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-brand-50"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white">
              {iniciales}
            </span>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-sm font-medium text-slate-800">{user.nombre}</span>
              <span className="block text-xs text-brand-700">{ROLE_LABEL[rolActual]}</span>
            </span>
            <ChevronDown className="h-4 w-4 text-slate-400" />
          </button>

          {abierto && (
            <div
              role="menu"
              className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-slate-200 bg-white py-2 shadow-lg"
            >
              <div className="border-b border-slate-100 px-4 pb-2">
                <p className="truncate text-sm font-medium text-slate-800">{user.nombre}</p>
                <p className="truncate text-xs text-slate-500">{user.email}</p>
              </div>

              <button
                role="menuitem"
                onClick={() => { setAbierto(false); navigate(rutaPerfil); }}
                className="flex w-full items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-brand-50"
              >
                <UserCircle className="h-4 w-4 text-brand-600" />
                Mi perfil
              </button>

              {otrosRoles.length > 0 && (
                <div className="border-y border-slate-100 py-1">
                  <p className="px-4 py-1 text-xs font-semibold uppercase text-slate-400">Cambiar de área</p>
                  {otrosRoles.map((r) => (
                    <button
                      key={r}
                      role="menuitem"
                      onClick={() => { setAbierto(false); navigate(ROLE_HOME[r]); }}
                      className="flex w-full items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-brand-50"
                    >
                      <Repeat className="h-4 w-4 text-brand-600" />
                      {ROLE_LABEL[r]}
                    </button>
                  ))}
                </div>
              )}

              <button
                role="menuitem"
                onClick={salir}
                className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" />
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}