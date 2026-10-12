import { FormEvent, useEffect, useState } from 'react';
import { authApi } from '@/api/auth.api';
import { getErrorMessage, tokenStore } from '@/api/client';
import { Alert, Button, Card, CardBody, PageHeader } from '@/components/ui';
import Field from '@/components/ui/Field';
import FormField from '@/components/ui/FormField';
import PasswordInput from '@/components/PasswordInput';
import { useAuth } from '@/hooks/useAuth';
import { MSG_TELEFONO, soloDigitos, TELEFONO_VALIDO } from '@/lib/validaciones';
import type { MeResponse } from '@/types';

type Aviso = { tipo: 'success' | 'error'; texto: string } | null;

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string | number | null | undefined }) {
  return (
    <div>
      <dt className="text-xs uppercase text-slate-500">{etiqueta}</dt>
      <dd className="text-sm font-medium text-slate-800">{valor ?? '—'}</dd>
    </div>
  );
}

export default function Perfil() {
  const { recargarUsuario } = useAuth();
  const [perfil, setPerfil] = useState<MeResponse | null>(null);
  const [cargaError, setCargaError] = useState('');

  // ---- datos ----
  const [f, setF] = useState({ nombre: '', apellidoPaterno: '', apellidoMaterno: '', telefono: '' });
  const [avisoDatos, setAvisoDatos] = useState<Aviso>(null);
  const [guardando, setGuardando] = useState(false);

  // ---- contraseña ----
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [avisoPass, setAvisoPass] = useState<Aviso>(null);
  const [cambiando, setCambiando] = useState(false);

  function aplicar(p: MeResponse) {
    setPerfil(p);
    setF({
      nombre: p.nombre,
      apellidoPaterno: p.apellido_paterno,
      apellidoMaterno: p.apellido_materno ?? '',
      telefono: p.telefono ?? '',
    });
  }

  useEffect(() => {
    authApi.perfil().then(aplicar).catch((e) => setCargaError(getErrorMessage(e)));
  }, []);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setAvisoDatos(null);
    if (f.telefono && !TELEFONO_VALIDO.test(f.telefono)) {
      return setAvisoDatos({ tipo: 'error', texto: MSG_TELEFONO });
    }
    setGuardando(true);
    try {
      const p = await authApi.actualizarPerfil({
        nombre: f.nombre.trim(),
        apellidoPaterno: f.apellidoPaterno.trim(),
        apellidoMaterno: f.apellidoMaterno.trim(),
        telefono: f.telefono || undefined,
      });
      aplicar({ ...perfil!, ...p });
      await recargarUsuario();
      setAvisoDatos({ tipo: 'success', texto: 'Datos actualizados' });
    } catch (err) {
      setAvisoDatos({ tipo: 'error', texto: getErrorMessage(err) });
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarPassword(e: FormEvent) {
    e.preventDefault();
    setAvisoPass(null);
    if (nueva.length < 12) return setAvisoPass({ tipo: 'error', texto: 'La nueva contraseña debe tener al menos 12 caracteres' });
    if (!/[A-Za-z]/.test(nueva) || !/\d/.test(nueva)) {
      return setAvisoPass({ tipo: 'error', texto: 'La nueva contraseña debe incluir al menos una letra y un número' });
    }
    if (nueva !== confirmar) return setAvisoPass({ tipo: 'error', texto: 'Las contraseñas no coinciden' });

    setCambiando(true);
    try {
      const r = await authApi.cambiarPassword({ passwordActual: actual, nuevaPassword: nueva });
      tokenStore.set(r.accessToken, r.refreshToken); // las demás sesiones quedan cerradas
      await recargarUsuario(); // quita el banner de contraseña temporal
      setActual('');
      setNueva('');
      setConfirmar('');
      setAvisoPass({ tipo: 'success', texto: 'Contraseña actualizada. Las demás sesiones se cerraron.' });
    } catch (err) {
      setAvisoPass({ tipo: 'error', texto: getErrorMessage(err) });
    } finally {
      setCambiando(false);
    }
  }

  if (cargaError) return <Alert variant="error">{cargaError}</Alert>;
  if (!perfil) return <p className="text-sm text-slate-500">Cargando…</p>;

  return (
    <>
      <PageHeader titulo="Mi perfil" descripcion="Consulta y actualiza tus datos y tu contraseña" />

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardBody className="space-y-5">
            <h2 className="text-base font-semibold text-brand-900">Datos personales</h2>

            <dl className="grid gap-3 rounded-lg bg-brand-50/60 p-4 sm:grid-cols-2">
              <Dato etiqueta="Correo (no editable)" valor={perfil.email} />
              {perfil.estudiante && (
                <>
                  <Dato etiqueta="Número de control" valor={perfil.estudiante.numero_control} />
                  <Dato etiqueta="Carrera" valor={perfil.estudiante.carrera} />
                  <Dato etiqueta="Semestre" valor={`${perfil.estudiante.semestre}°`} />
                </>
              )}
              {perfil.profesor && (
                <>
                  <Dato etiqueta="Número de empleado" valor={perfil.profesor.numero_empleado} />
                  <Dato etiqueta="Departamento" valor={perfil.profesor.departamento} />
                  <Dato etiqueta="Especialidad" valor={perfil.profesor.especialidad} />
                </>
              )}
              {perfil.roles.includes('JEFE_CARRERA') && <Dato etiqueta="Carrera a cargo" valor={perfil.carrera} />}
            </dl>

            <form onSubmit={guardar} className="space-y-4">
              {avisoDatos && <Alert variant={avisoDatos.tipo}>{avisoDatos.texto}</Alert>}
              <Field id="p-nombre" label="Nombre" required maxLength={100} value={f.nombre} onChange={(v) => setF((s) => ({ ...s, nombre: v }))} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="p-ap" label="Apellido paterno" required maxLength={100} value={f.apellidoPaterno} onChange={(v) => setF((s) => ({ ...s, apellidoPaterno: v }))} />
                <Field id="p-am" label="Apellido materno" maxLength={100} value={f.apellidoMaterno} onChange={(v) => setF((s) => ({ ...s, apellidoMaterno: v }))} />
              </div>
              <Field
                id="p-tel" label="Teléfono (10 dígitos)" inputMode="numeric" maxLength={10} pattern="[0-9]{10}"
                title={MSG_TELEFONO} value={f.telefono} onChange={(v) => setF((s) => ({ ...s, telefono: soloDigitos(v) }))}
                error={f.telefono && f.telefono.length !== 10 ? MSG_TELEFONO : undefined}
              />
              <Button type="submit" loading={guardando}>Guardar cambios</Button>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <form onSubmit={cambiarPassword} className="space-y-4">
              <h2 className="text-base font-semibold text-brand-900">Cambiar contraseña</h2>
              {perfil.debe_cambiar_password && (
                <Alert variant="info">Estás usando una contraseña temporal. Te recomendamos cambiarla ahora.</Alert>
              )}
              {avisoPass && <Alert variant={avisoPass.tipo}>{avisoPass.texto}</Alert>}

              <FormField label="Contraseña actual" htmlFor="pw-actual">
                <PasswordInput id="pw-actual" required sinEspacios={false} maxLength={128} autoComplete="current-password" value={actual} onChange={setActual} />
              </FormField>
              <FormField label="Nueva contraseña" htmlFor="pw-nueva" hint="Mínimo 12 caracteres, con letras y números, sin espacios.">
                <PasswordInput id="pw-nueva" required minLength={12} maxLength={128} autoComplete="new-password" value={nueva} onChange={setNueva} />
              </FormField>
              <FormField label="Confirmar nueva contraseña" htmlFor="pw-conf">
                <PasswordInput id="pw-conf" required minLength={12} maxLength={128} autoComplete="new-password" value={confirmar} onChange={setConfirmar} />
              </FormField>
              <Button type="submit" loading={cambiando}>Actualizar contraseña</Button>
            </form>
          </CardBody>
        </Card>
      </div>
    </>
  );
}