
import { FormEvent, useState } from 'react';
import { GraduationCap, Loader2, Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';import { useAuth } from '@/hooks/useAuth';
import { getErrorMessage } from '@/api/client';
import { homeFor } from '@/routes/roleRoutes';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setEnviando(true);

    try {
      const user = await login(email.trim(), password);
      navigate(homeFor(user.roles), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo iniciar sesión'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Panel azul */}
      <div className="hidden flex-col justify-between bg-gradient-to-br from-brand-900 to-brand-700 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <GraduationCap className="h-9 w-9" />
          <span className="text-xl font-semibold">
            Sistema Académico
          </span>
        </div>

        <div>
          <h1 className="text-4xl font-bold leading-tight">
            Gestión académica
            <br />
            simple y segura
          </h1>

          <p className="mt-4 max-w-md text-brand-100">
            Consulta calificaciones, administra grupos y da seguimiento
            a tus trámites en un solo lugar.
          </p>
        </div>

        <p className="text-sm text-brand-200">
          © {new Date().getFullYear()} Sistema Académico
        </p>
      </div>

      {/* Formulario */}
      <div className="flex items-center justify-center bg-white px-6 py-12">
        <form
          onSubmit={onSubmit}
          className="w-full max-w-sm space-y-5"
        >
          <div className="lg:hidden flex items-center gap-2 text-brand-800">
            <GraduationCap className="h-8 w-8" />
            <span className="text-lg font-semibold">
              Sistema Académico
            </span>
          </div>

          <div>
            <h2 className="text-2xl font-bold text-brand-900">
              Iniciar sesión
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Ingresa con tu correo institucional
            </p>
          </div>

          {/* Mensaje de error */}
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {/* Correo electrónico */}
          <div>
            <label htmlFor="email" className="label">
              Correo electrónico
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="username"
              className="input"
              placeholder="usuario@escuela.edu.mx"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {/* Contraseña */}
          <div>
            <label htmlFor="password" className="label">
              Contraseña
            </label>

            <div className="relative">
              <input
                id="password"
                type={mostrarPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                className="input pr-12"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              {/* Botón para mostrar u ocultar contraseña */}
              <button
                type="button"
                onClick={() => setMostrarPassword((actual) => !actual)}
                className="absolute inset-y-0 right-3 flex items-center text-slate-500 hover:text-brand-700"
                aria-label={
                  mostrarPassword
                    ? 'Ocultar contraseña'
                    : 'Mostrar contraseña'
                }
                aria-pressed={mostrarPassword}
              >
                {mostrarPassword ? (
                  <EyeOff className="h-5 w-5" />
                ) : (
                  <Eye className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>
          {/* Enlace para recuperar contraseña */}
          <div className="text-right">
            <Link
              to="/forgot-password"
              className="text-sm font-medium text-brand-700 hover:underline"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </div>

          {/* Botón para iniciar sesión */}
          <button
            type="submit"
            disabled={enviando}
            className="btn-primary w-full py-2.5"
          >
            {enviando && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            {enviando ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>
      </div>
    </div>
  );
}
