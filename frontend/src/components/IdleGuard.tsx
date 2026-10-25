import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';

const LIMITE_MS = 5 * 60_000; // inactividad máxima
const AVISO_MS = 30_000;      // el aviso aparece 30 s antes
const CLAVE = 'lastActivity';
const EVENTOS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'wheel', 'touchstart', 'click'] as const;

export const CLAVE_SESION_EXPIRADA = 'sesionExpiradaPorInactividad';

export default function IdleGuard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [segundos, setSegundos] = useState<number | null>(null); // null = sin aviso
  const avisoVisible = useRef(false);
  const cerrando = useRef(false);

  const marcar = useCallback(() => {
    if (avisoVisible.current) return; // con el aviso abierto solo cuenta el botón
    localStorage.setItem(CLAVE, String(Date.now()));
  }, []);

  const cerrarPorInactividad = useCallback(async () => {
    if (cerrando.current) return;
    cerrando.current = true;
    sessionStorage.setItem(CLAVE_SESION_EXPIRADA, '1');
    setSegundos(null);
    avisoVisible.current = false;
    await logout();
    navigate('/login', { replace: true });
  }, [logout, navigate]);

  useEffect(() => {
    if (!user) return;
    cerrando.current = false;
    localStorage.setItem(CLAVE, String(Date.now()));

    let ultimaEscritura = 0;
    const alActividad = () => {
      const ahora = Date.now();
      if (ahora - ultimaEscritura < 1000) return; // no escribe más de 1 vez por segundo
      ultimaEscritura = ahora;
      marcar();
    };
    EVENTOS.forEach((e) => window.addEventListener(e, alActividad, { passive: true }));

    // Compara contra el reloj (no cuenta ticks), así funciona aunque el navegador pause la pestaña
    const revisar = setInterval(() => {
      const ultima = Number(localStorage.getItem(CLAVE) ?? Date.now());
      const restante = LIMITE_MS - (Date.now() - ultima);
      if (restante <= 0) {
        void cerrarPorInactividad();
      } else if (restante <= AVISO_MS) {
        avisoVisible.current = true;
        setSegundos(Math.ceil(restante / 1000));
      } else if (avisoVisible.current) {
        // otra pestaña registró actividad: se retira el aviso
        avisoVisible.current = false;
        setSegundos(null);
      }
    }, 1000);

    // Si otra pestaña cerró sesión (tokens borrados), esta también
    const alAlmacenamiento = (e: StorageEvent) => {
      if (e.key === 'accessToken' && e.newValue === null) {
        window.dispatchEvent(new Event('auth:logout'));
      }
    };
    window.addEventListener('storage', alAlmacenamiento);

    return () => {
      EVENTOS.forEach((e) => window.removeEventListener(e, alActividad));
      window.removeEventListener('storage', alAlmacenamiento);
      clearInterval(revisar);
      avisoVisible.current = false;
      setSegundos(null);
    };
  }, [user, marcar, cerrarPorInactividad]);

  function seguirConectado() {
    avisoVisible.current = false;
    localStorage.setItem(CLAVE, String(Date.now()));
    setSegundos(null);
  }

  return (
    <Modal
      open={segundos !== null}
      onClose={seguirConectado}
      closeOnOverlay={false}
      title="¿Sigues ahí?"
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={() => void cerrarPorInactividad()}>Cerrar sesión</Button>
          <Button onClick={seguirConectado}>Seguir conectado</Button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <Clock className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
        <p className="text-sm text-slate-600">
          Por seguridad, tu sesión se cerrará en <strong>{segundos} s</strong> por inactividad.
        </p>
      </div>
    </Modal>
  );
}