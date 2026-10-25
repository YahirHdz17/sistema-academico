import { FormEvent, useCallback, useState } from 'react';
import axios from 'axios';
import { GraduationCap, Loader2, Lock } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { getErrorMessage } from '@/api/client';
import { homeFor } from '@/routes/roleRoutes';
import PasswordInput from '@/components/PasswordInput';
import Turnstile, { TURNSTILE_SITE_KEY } from '@/components/Turnstile';
import { CLAVE_SESION_EXPIRADA } from '@/components/IdleGuard';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [error, setError] = useState('');
  const [bloqueada, setBloqueada] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [pedirCaptcha, setPedirCaptcha] = useState(false);
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const onToken = useCallback((t: string) => setToken(t), []);
    const [expirada] = useState(() => {
    const v = sessionStorage.getItem(CLAVE_SESION_EXPIRADA) === '1';
    sessionStorage.removeItem(CLAVE_SESION_EXPIRADA);
    return v;
  });

  const captchaVisible = pedirCaptcha && !!TURNSTILE_SITE_KEY;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBloqueada(false);
    setEnviando(true);

    try {
      const user = await login(email.trim().toLowerCase(), password, {
        turnstileToken: token,
        website,
      });
      navigate(homeFor(user.roles), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo iniciar sesión'));
      if (axios.isAxiosError(err)) {
        setBloqueada(err.response?.status === 423);
        if (err.response?.data?.requiereCaptcha) setPedirCaptcha(true);
      }
      setToken('');
      setResetKey((k) => k + 1);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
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

      <div className="flex items-center justify-center bg-white px-6 py-12">
        <form onSubmit={onSubmit} className="w-full max-w-sm space-y-5" noValidate={false}>
          <div className="flex items-center gap-2 text-brand-800 lg:hidden">
            <GraduationCap className="h-8 w-8" />
            <span className="text-lg font-semibold">Sistema Académico</span>
          </div>

          <div>
            <h2 className="text-2xl font-bold text-brand-900">Iniciar sesión</h2>
            <p className="mt-1 text-sm text-slate-500">Ingresa con tu correo registrado</p>
          </div>
         {expirada && (
           <div role="alert" className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-brand-800">
                             Tu sesión se cerró por inactividad. Inicia sesión de nuevo.
           </div>
          )}

          {error && (
            <div
              role="alert"
              className={
                bloqueada
                  ? 'flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800'
                  : 'rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700'
              }
            >
              {bloqueada && <Lock className="mt-0.5 h-4 w-4 shrink-0" />}
              <span>{error}</span>
            </div>
          )}

          {/* Honeypot: invisible para personas */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label htmlFor="website">No llenar</label>
            <input
              id="website" name="website" type="text" tabIndex={-1} autoComplete="off"
              value={website} onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="email" className="label">Correo electrónico</label>
            <input
              id="email" type="email" required autoComplete="username" className="input"
              placeholder="correo@gmail.com" maxLength={254}
              value={email} onChange={(e) => setEmail(e.target.value.replace(/\s/g, ''))}
            />
          </div>

          <div>
            <label htmlFor="password" className="label">Contraseña</label>
            <PasswordInput
              id="password" required autoComplete="current-password" maxLength={128}
              sinEspacios={false} value={password} onChange={setPassword}
            />
          </div>

          <div className="text-right">
            <Link to="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline">
              ¿Olvidaste tu contraseña?
            </Link>
          </div>

          {captchaVisible && <Turnstile onToken={onToken} resetKey={resetKey} />}

          <button
            type="submit"
            disabled={enviando || (captchaVisible && !token)}
            className="btn-primary w-full py-2.5"
          >
            {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
            {enviando ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>
      </div>
    </div>
  );
}