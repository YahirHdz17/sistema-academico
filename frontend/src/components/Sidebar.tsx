import { GraduationCap, X } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';
import type { NavItem } from '@/config/navigation';

interface Props {
  items: NavItem[];
  subtitulo: string;
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ items, subtitulo, open, onClose }: Props) {
  return (
    <>
      {/* Fondo oscuro en móvil */}
      {open && (
        <div className="fixed inset-0 z-30 bg-brand-950/50 lg:hidden" onClick={onClose} aria-hidden="true" />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-brand-900 text-white transition-transform',
          'lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center justify-between px-5 py-5">
          <div className="flex items-center gap-3">
            <GraduationCap className="h-8 w-8" />
            <div className="leading-tight">
              <p className="text-base font-semibold">Sistema Académico</p>
              <p className="text-xs text-brand-200">{subtitulo}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Cerrar menú" className="rounded p-1 hover:bg-brand-800 lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {items.map(({ to, label, icon: Icon, grupo }, i) => (
            <div key={to}>
              {grupo && grupo !== items[i - 1]?.grupo && (
                <p className="px-3 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-brand-300">{grupo}</p>
              )}
              <NavLink
                to={to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive ? 'bg-white text-brand-800' : 'text-brand-100 hover:bg-brand-800 hover:text-white',
                  )
                }
              >
                <Icon className="h-5 w-5 shrink-0" />
                {label}
              </NavLink>
            </div>
          ))}
        </nav>

        <p className="px-5 py-4 text-xs text-brand-300">© {new Date().getFullYear()} Sistema Académico</p>
      </aside>
    </>
  );
}