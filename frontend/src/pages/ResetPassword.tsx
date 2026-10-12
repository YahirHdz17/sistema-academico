import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { api, getErrorMessage } from '@/api/client';
import PasswordInput from '@/components/PasswordInput';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [nuevaPassword, setNuevaPassword] = useState('');
  const [confirmarPassword, setConfirmarPassword] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [completado, setCompletado] = useState(false);
  const [error, setError] = useState('');

  const restablecer = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    if (!token) return setError('El enlace de recuperación no es válido.');
    if (nuevaPassword.length < 12) return setError('La contraseña debe tener al menos 12 caracteres.');
    if (!/[A-Za-z]/.test(nuevaPassword) || !/\d/.test(nuevaPassword)) {
      return setError('La contraseña debe incluir al menos una letra y un número.');
    }
    if (nuevaPassword !== confirmarPassword) return setError('Las contraseñas no coinciden.');

    setEnviando(true);
    try {
      await api.post('/auth/reset-password', { token, nuevaPassword });
      setCompletado(true);
      setNuevaPassword('');
      setConfirmarPassword('');
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo cambiar la contraseña.'));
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
          <h1 className="text-2xl font-bold text-slate-800">Restablecer contraseña</h1>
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
            <Link to="/forgot-password" className="block text-center font-medium text-blue-600 hover:underline">
              Solicitar otro enlace
            </Link>
          </div>
        ) : (
          <form onSubmit={restablecer} className="space-y-5">
            <div>
              <label htmlFor="nuevaPassword" className="label">Nueva contraseña</label>
              <PasswordInput
                id="nuevaPassword" required minLength={12} maxLength={128}
                autoComplete="new-password" value={nuevaPassword} onChange={setNuevaPassword}
              />
              <p className="mt-1 text-xs text-slate-500">
                Mínimo 12 caracteres, con letras y números, sin espacios.
              </p>
            </div>

            <div>
              <label htmlFor="confirmarPassword" className="label">Confirmar contraseña</label>
              <PasswordInput
                id="confirmarPassword" required minLength={12} maxLength={128}
                autoComplete="new-password" value={confirmarPassword} onChange={setConfirmarPassword}
              />
            </div>

            {error && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
            )}

            <button
              type="submit" disabled={enviando}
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