import { FormEvent, useState } from 'react';
import { GraduationCap, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { getErrorMessage } from '@/api/client';
import { homeFor } from '@/routes/roleRoutes';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
          <span className="text-xl font-semibold">Sistema Académico</span>
        </div>
        <div>
          <h1 className="text-4xl font-bold leading-tight">
            Gestión académica
            <br />
            simple y segura
          </h1>
          <p className="mt-4 max-w-md text-brand-100">
            Consulta calificaciones, administra grupos y da seguimiento a tus trámites en un solo lugar.
          </p>
        </div>
        <p className="text-sm text-brand-200">© {new Date().getFullYear()} Sistema Académico</p>
      </div>

      {/* Formulario */}
      <div className="flex items-center justify-center bg-white px-6 py-12">
        <form onSubmit={onSubmit} className="w-full max-w-sm space-y-5">
          <div className="lg:hidden flex items-center gap-2 text-brand-800">
            <GraduationCap className="h-8 w-8" />
            <span className="text-lg font-semibold">Sistema Académico</span>
          </div>

          <div>
            <h2 className="text-2xl font-bold text-brand-900">Iniciar sesión</h2>
            <p className="mt-1 text-sm text-slate-500">Ingresa con tu correo institucional</p>
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="email" className="label">Correo electrónico</label>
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

          <div>
            <label htmlFor="password" className="label">Contraseña</label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" disabled={enviando} className="btn-primary w-full py-2.5">
            {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
            {enviando ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>
      </div>
    </div>
  );
}