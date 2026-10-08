
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');

  const recuperarPassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setEnviando(true);
    setMensaje('');
    setError('');

    try {
      const apiUrl =
        import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

      const respuesta = await fetch(`${apiUrl}/auth/forgot-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: email.trim() }),
      });

      if (!respuesta.ok) {
        throw new Error('No se pudo procesar la solicitud.');
      }

      setMensaje(
        'Si tu correo está registrado, recibirás un enlace para restablecer tu contraseña.',
      );
    } catch {
      setError(
        'Ocurrió un problema al enviar la solicitud. Inténtalo nuevamente.',
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-blue-100">
            <Mail className="h-7 w-7 text-blue-600" />
          </div>

          <h1 className="text-2xl font-bold text-slate-800">
            Recuperar contraseña
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Ingresa tu correo electrónico para recibir un enlace de recuperación.
          </p>
        </div>

        <form onSubmit={recuperarPassword} className="space-y-5">
          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Correo electrónico
            </label>

            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              autoComplete="email"
              required
              maxLength={254}
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {mensaje && (
            <p
              role="status"
              className="rounded-lg bg-green-50 p-3 text-sm text-green-700"
            >
              {mensaje}
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={enviando}
            className="w-full rounded-lg bg-blue-600 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {enviando ? 'Enviando...' : 'Enviar enlace de recuperación'}
          </button>
        </form>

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
