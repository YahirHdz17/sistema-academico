
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, LockKeyhole } from 'lucide-react';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [nuevaPassword, setNuevaPassword] = useState('');
  const [confirmarPassword, setConfirmarPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [completado, setCompletado] = useState(false);
  const [error, setError] = useState('');

  const restablecer = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    if (!token) {
      setError('El enlace de recuperación no es válido.');
      return;
    }

    if (nuevaPassword.length < 12) {
      setError('La contraseña debe tener al menos 12 caracteres.');
      return;
    }

    if (nuevaPassword !== confirmarPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setEnviando(true);

    try {
      const apiUrl =
        import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

      const respuesta = await fetch(`${apiUrl}/auth/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token,
          nuevaPassword,
        }),
      });

      if (!respuesta.ok) {
        throw new Error('No fue posible restablecer la contraseña.');
      }

      setCompletado(true);
      setNuevaPassword('');
      setConfirmarPassword('');
    } catch {
      setError(
        'No se pudo cambiar la contraseña. El enlace puede haber expirado o ya fue utilizado.',
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-blue-100">
            <LockKeyhole className="h-7 w-7 text-blue-600" />
          </div>

          <h1 className="text-2xl font-bold text-slate-800">
            Restablecer contraseña
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Ingresa tu nueva contraseña para recuperar el acceso a tu cuenta.
          </p>
        </div>

        {completado ? (
          <div className="space-y-5 text-center">
            <p role="status" className="rounded-lg bg-green-50 p-4 text-sm text-green-700">
              Tu contraseña se actualizó correctamente.
            </p>

            <Link
              to="/login"
              className="block rounded-lg bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700"
            >
              Ir al inicio de sesión
            </Link>
          </div>
        ) : !token ? (
          <div className="space-y-5">
            <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
              Este enlace no contiene un token de recuperación válido.
            </p>

            <Link
              to="/forgot-password"
              className="block text-center font-medium text-blue-600 hover:underline"
            >
              Solicitar otro enlace
            </Link>
          </div>
        ) : (
          <form onSubmit={restablecer} className="space-y-5">
            <div>
              <label
                htmlFor="nuevaPassword"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Nueva contraseña
              </label>

              <div className="relative">
                <input
                  id="nuevaPassword"
                  type={mostrarPassword ? 'text' : 'password'}
                  value={nuevaPassword}
                  onChange={(e) => setNuevaPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 pr-12 outline-none focus:border-blue-500"
                />

                <button
                  type="button"
                  onClick={() => setMostrarPassword(!mostrarPassword)}
                  aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute inset-y-0 right-3 flex items-center text-slate-500"
                >
                  {mostrarPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>

              <p className="mt-1 text-xs text-slate-500">
                Utiliza entre 12 y 128 caracteres.
              </p>
            </div>

            <div>
              <label
                htmlFor="confirmarPassword"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Confirmar contraseña
              </label>

              <div className="relative">
                <input
                  id="confirmarPassword"
                  type={mostrarConfirmacion ? 'text' : 'password'}
                  value={confirmarPassword}
                  onChange={(e) => setConfirmarPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 pr-12 outline-none focus:border-blue-500"
                />

                <button
                  type="button"
                  onClick={() => setMostrarConfirmacion(!mostrarConfirmacion)}
                  aria-label={mostrarConfirmacion ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute inset-y-0 right-3 flex items-center text-slate-500"
                >
                  {mostrarConfirmacion ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={enviando}
              className="w-full rounded-lg bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {enviando ? 'Guardando...' : 'Guardar nueva contraseña'}
            </button>
          </form>
        )}

        <Link
          to="/login"
          className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-blue-600 hover:underline"
        >
          <ArrowLeft size={17} />
          Volver al inicio de sesión
        </Link>
      </div>
    </div>
  );
}
