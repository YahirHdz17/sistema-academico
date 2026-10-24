import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Notificacion, notificacionesApi } from '@/api/notificaciones.api';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';

export default function NotificacionesBell() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Notificacion[]>([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const cargar = useCallback(async () => {
    try {
      const r = await notificacionesApi.mias();
      setItems(r.data);
      setNoLeidas(r.noLeidas);
    } catch {
      /* sin red o sesión vencida: se ignora */
    }
  }, []);

  useEffect(() => {
    void cargar();
    const t = setInterval(cargar, 60_000); // revisa cada minuto
    return () => clearInterval(t);
  }, [cargar]);

  useEffect(() => {
    const fuera = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, []);

  async function abrir(n: Notificacion) {
    if (!n.leida) await notificacionesApi.leer(n.id).catch(() => undefined);
    setAbierto(false);
    await cargar();
    if (n.enlace) navigate(n.enlace);
  }

  async function marcarTodas() {
    await notificacionesApi.leerTodas().catch(() => undefined);
    await cargar();
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => { setAbierto((v) => !v); void cargar(); }}
        aria-label={`Notificaciones${noLeidas ? `, ${noLeidas} sin leer` : ''}`}
        className="relative rounded-lg p-2 text-brand-800 hover:bg-brand-50"
      >
        <Bell className="h-5 w-5" />
        {noLeidas > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
            {noLeidas > 9 ? '9+' : noLeidas}
          </span>
        )}
      </button>

      {abierto && (
        <div className="absolute right-0 z-30 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2">
            <p className="text-sm font-semibold text-brand-900">Notificaciones</p>
            {noLeidas > 0 && (
              <button onClick={marcarTodas} className="text-xs text-brand-700 hover:underline">
                Marcar todas como leídas
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">No tienes notificaciones</p>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  onClick={() => abrir(n)}
                  className={cn(
                    'block w-full border-b border-slate-50 px-4 py-3 text-left hover:bg-brand-50',
                    !n.leida && 'bg-brand-50/60',
                  )}
                >
                  <p className={cn('text-sm', n.leida ? 'text-slate-700' : 'font-semibold text-brand-900')}>{n.titulo}</p>
                  {n.mensaje && <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{n.mensaje}</p>}
                  <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(n.created_at)}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}