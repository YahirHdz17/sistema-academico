import { FormEvent, useEffect, useState } from 'react';
import { Pencil, Plus, Repeat, Search, UserCheck, UserX } from 'lucide-react';
import { catalogosApi } from '@/api/catalogos.api';
import { getErrorMessage } from '@/api/client';
import { NuevoUsuario, usuariosApi } from '@/api/usuarios.api';
import {
  Alert, Badge, Button, Card, CardBody, ConfirmDialog, DataTable, FormField, Modal, PageHeader,
} from '@/components/ui';
import type { Column } from '@/components/ui';
import Field from '@/components/ui/Field';
import { ROLES } from '@/config/roles';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/hooks/useAuth';
import { DOMINIO_CORREO, MSG_TELEFONO, normalizarNombre, soloDigitos, TELEFONO_VALIDO } from '@/lib/correo';
import { formatDateTime } from '@/lib/format';
import { ROLE_LABEL } from '@/routes/roleRoutes';
import type { Rol } from '@/types';
import type { UsuarioItem } from '@/types/admin';
import type { Paginado } from '@/types/jefe';

const nombreCompleto = (u: UsuarioItem) =>
  [u.nombre, u.apellido_paterno, u.apellido_materno].filter(Boolean).join(' ');

const SEMESTRES = Array.from({ length: 12 }, (_, i) => i + 1);

const VACIO = {
  nombre: '', apellidoPaterno: '', apellidoMaterno: '', telefono: '', password: '',
  rol: '' as Rol | '',
  carrera: '', semestre: '1', departamento: '', especialidad: '',
};
type FormCrear = typeof VACIO;
type Aviso = { tipo: 'success' | 'error'; texto: string } | null;

export default function Usuarios() {
  const { user: yo } = useAuth();
  const catalogos = useAsync(() => catalogosApi.obtener());
  const carreras = catalogos.data?.carreras ?? [];
  const departamentos = catalogos.data?.departamentos ?? [];

  // ---- Listado ----
  const [busqueda, setBusqueda] = useState('');
  const [q, setQ] = useState('');
  const [rol, setRol] = useState('');
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const [resultado, setResultado] = useState<Paginado<UsuarioItem> | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState<Aviso>(null);
  const recargar = () => {
    setTick((t) => t + 1);
    void catalogos.reload(); // refresca qué carreras ya tienen jefe
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(busqueda.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError('');
    usuariosApi
      .listar({ search: q || undefined, rol: rol || undefined, page, limit: 15 })
      .then((r) => vigente && setResultado(r))
      .catch((e) => vigente && setError(getErrorMessage(e)))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [q, rol, page, tick]);

  // ---- Crear ----
  const [crearAbierto, setCrearAbierto] = useState(false);
  const [form, setForm] = useState<FormCrear>(VACIO);
  const [errCrear, setErrCrear] = useState('');
  const [creando, setCreando] = useState(false);
  const set = (campo: keyof FormCrear) => (valor: string) => setForm((f) => ({ ...f, [campo]: valor }));

  const base = normalizarNombre(form.nombre);
  const correoPreview = form.rol && base ? `${base}@${DOMINIO_CORREO[form.rol]}` : '—';
  const errTel = form.telefono && form.telefono.length !== 10 ? MSG_TELEFONO : undefined;

  function abrirCrear() {
    setForm(VACIO);
    setErrCrear('');
    setCrearAbierto(true);
  }

  function cambiarRol(r: Rol) {
    setForm((f) => ({ ...f, rol: r, carrera: '', semestre: '1', departamento: '', especialidad: '' }));
  }

  async function crear(e: FormEvent) {
    e.preventDefault();
    setErrCrear('');
    if (!form.rol) return setErrCrear('Selecciona un rol');
    if (!TELEFONO_VALIDO.test(form.telefono)) return setErrCrear(MSG_TELEFONO);
    if (!base) return setErrCrear('El nombre debe contener letras o números para generar el correo');

    const dto: NuevoUsuario = {
      password: form.password,
      nombre: form.nombre.trim(),
      apellidoPaterno: form.apellidoPaterno.trim(),
      apellidoMaterno: form.apellidoMaterno.trim() || undefined,
      telefono: form.telefono,
      rol: form.rol,
      estudiante:
        form.rol === 'ESTUDIANTE' ? { carrera: form.carrera, semestre: Number(form.semestre) } : undefined,
      profesor:
        form.rol === 'PROFESOR'
          ? { departamento: form.departamento, especialidad: form.especialidad.trim() || undefined }
          : undefined,
      jefe: form.rol === 'JEFE_CARRERA' ? { carrera: form.carrera } : undefined,
    };

    setCreando(true);
    try {
      const r = await usuariosApi.crear(dto);
      setCrearAbierto(false);
      const extra = r.matricula
        ? ` · Matrícula: ${r.matricula}`
        : r.numeroEmpleado
          ? ` · No. de empleado: ${r.numeroEmpleado}`
          : '';
      setAviso({ tipo: 'success', texto: `Usuario creado. Correo de acceso: ${r.email}${extra}` });
      recargar();
    } catch (err) {
      setErrCrear(getErrorMessage(err, 'No se pudo crear el usuario'));
    } finally {
      setCreando(false);
    }
  }

  // ---- Editar ----
  const [editando, setEditando] = useState<UsuarioItem | null>(null);
  const [ed, setEd] = useState({ nombre: '', apellidoPaterno: '', apellidoMaterno: '', telefono: '', password: '' });
  const [errEdit, setErrEdit] = useState('');
  const [guardando, setGuardando] = useState(false);

  function abrirEdicion(u: UsuarioItem) {
    setEditando(u);
    setEd({
      nombre: u.nombre,
      apellidoPaterno: u.apellido_paterno,
      apellidoMaterno: u.apellido_materno ?? '',
      telefono: u.telefono ?? '',
      password: '',
    });
    setErrEdit('');
  }

  async function guardarEdicion(e: FormEvent) {
    e.preventDefault();
    if (!editando) return;
    setErrEdit('');
    if (ed.telefono && !TELEFONO_VALIDO.test(ed.telefono)) return setErrEdit(MSG_TELEFONO);
    setGuardando(true);
    try {
      await usuariosApi.actualizar(editando.id, {
        nombre: ed.nombre.trim(),
        apellidoPaterno: ed.apellidoPaterno.trim(),
        apellidoMaterno: ed.apellidoMaterno.trim(),
        telefono: ed.telefono || undefined,
        password: ed.password || undefined,
      });
      setEditando(null);
      setAviso({
        tipo: 'success',
        texto: ed.password ? 'Usuario actualizado. Su sesión fue cerrada por el cambio de contraseña.' : 'Usuario actualizado',
      });
      recargar();
    } catch (err) {
      setErrEdit(getErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  }

  // ---- Jefe de carrera -> Profesor ----
  const [convertir, setConvertir] = useState<UsuarioItem | null>(null);
  const [conv, setConv] = useState({ departamento: '', especialidad: '' });
  const [errConv, setErrConv] = useState('');
  const [convirtiendo, setConvirtiendo] = useState(false);

  function abrirConversion(u: UsuarioItem) {
    setConvertir(u);
    setConv({ departamento: '', especialidad: '' });
    setErrConv('');
  }

  async function confirmarConversion(e: FormEvent) {
    e.preventDefault();
    if (!convertir) return;
    setErrConv('');
    setConvirtiendo(true);
    try {
      const r = await usuariosApi.convertirProfesor(convertir.id, {
        departamento: conv.departamento,
        especialidad: conv.especialidad.trim(),
      });
      setConvertir(null);
      setAviso({
        tipo: 'success',
        texto: `Ahora es profesor. Nuevo correo de acceso: ${r.email} · No. de empleado: ${r.numeroEmpleado}. La carrera "${r.carreraLiberada}" quedó sin jefe.`,
      });
      recargar();
    } catch (err) {
      setErrConv(getErrorMessage(err));
    } finally {
      setConvirtiendo(false);
    }
  }

  // ---- Activar / desactivar ----
  const [cambio, setCambio] = useState<UsuarioItem | null>(null);
  const [procesando, setProcesando] = useState(false);

  async function confirmarCambio() {
    if (!cambio) return;
    setProcesando(true);
    try {
      await usuariosApi.actualizar(cambio.id, { activo: !cambio.activo });
      setAviso({ tipo: 'success', texto: cambio.activo ? 'Usuario desactivado' : 'Usuario reactivado' });
      recargar();
    } catch (err) {
      setAviso({ tipo: 'error', texto: getErrorMessage(err) });
    } finally {
      setProcesando(false);
      setCambio(null);
    }
  }

  const columnas: Column<UsuarioItem>[] = [
    {
      key: 'nombre',
      header: 'Usuario',
      render: (u) => (
        <div>
          <p className="font-medium">{nombreCompleto(u)}</p>
          <p className="text-xs text-slate-500">{u.email}</p>
        </div>
      ),
    },
    {
      key: 'roles',
      header: 'Rol',
      render: (u) => (
        <div className="space-y-1">
          {u.roles.length ? u.roles.map((r) => <Badge key={r} tone="blue">{ROLE_LABEL[r]}</Badge>) : '—'}
          {u.carrera_jefe && <p className="text-xs text-slate-500">{u.carrera_jefe}</p>}
        </div>
      ),
    },
    {
      key: 'activo',
      header: 'Estatus',
      render: (u) => <Badge tone={u.activo ? 'green' : 'red'}>{u.activo ? 'Activo' : 'Inactivo'}</Badge>,
    },
    { key: 'ultimo_login', header: 'Último acceso', render: (u) => formatDateTime(u.ultimo_login) },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (u) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" aria-label="Editar" onClick={() => abrirEdicion(u)}>
            <Pencil className="h-4 w-4" />
          </Button>
          {u.roles.includes('JEFE_CARRERA') && (
            <Button
              variant="ghost" size="sm" aria-label="Convertir en profesor" title="Convertir en profesor"
              onClick={() => abrirConversion(u)}
            >
              <Repeat className="h-4 w-4 text-brand-700" />
            </Button>
          )}
          <Button
            variant="ghost" size="sm" disabled={u.id === yo?.id}
            title={u.id === yo?.id ? 'No puedes desactivarte a ti mismo' : undefined}
            aria-label={u.activo ? 'Desactivar' : 'Reactivar'}
            onClick={() => setCambio(u)}
          >
            {u.activo ? <UserX className="h-4 w-4 text-red-600" /> : <UserCheck className="h-4 w-4 text-emerald-600" />}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Usuarios"
        descripcion="Alta de usuarios (un solo rol por usuario), edición y activación"
        acciones={<Button onClick={abrirCrear}><Plus className="h-4 w-4" /> Nuevo usuario</Button>}
      />

      {aviso && <div className="mb-4"><Alert variant={aviso.tipo}>{aviso.texto}</Alert></div>}

      <Card>
        <CardBody className="flex flex-wrap items-center gap-3 border-b border-slate-100">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              className="input pl-9" aria-label="Buscar usuario" placeholder="Nombre o correo"
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <select
            className="input w-48" aria-label="Filtrar por rol" value={rol}
            onChange={(e) => { setRol(e.target.value); setPage(1); }}
          >
            <option value="">Todos los roles</option>
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
        </CardBody>

        {error ? (
          <CardBody><Alert variant="error">{error}</Alert></CardBody>
        ) : (
          <DataTable
            columns={columnas} data={resultado?.data ?? []} rowKey={(u) => u.id} loading={cargando}
            emptyMessage="No se encontraron usuarios"
            pagination={
              resultado
                ? { page: resultado.page, limit: resultado.limit, total: resultado.total, onPageChange: setPage }
                : undefined
            }
          />
        )}
      </Card>

      {/* ---------- Crear ---------- */}
      <Modal
        open={crearAbierto}
        onClose={() => !creando && setCrearAbierto(false)}
        title="Nuevo usuario"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCrearAbierto(false)} disabled={creando}>Cancelar</Button>
            <Button type="submit" form="form-crear-usuario" loading={creando}>Crear usuario</Button>
          </>
        }
      >
        <form id="form-crear-usuario" onSubmit={crear} className="space-y-4">
          {errCrear && <Alert variant="error">{errCrear}</Alert>}

          <fieldset>
            <legend className="label">Rol (solo se puede asignar uno)</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {ROLES.map((r) => (
                <label
                  key={r} htmlFor={`rol-${r}`}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-brand-50"
                >
                  <input
                    id={`rol-${r}`} type="radio" name="rol" required
                    className="h-4 w-4 border-slate-300 text-brand-700 focus:ring-brand-500"
                    checked={form.rol === r} onChange={() => cambiarRol(r)}
                  />
                  {ROLE_LABEL[r]}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="u-nombre" label="Nombre" required maxLength={100} value={form.nombre} onChange={set('nombre')} />
            <Field id="u-ap" label="Apellido paterno" required maxLength={100} value={form.apellidoPaterno} onChange={set('apellidoPaterno')} />
            <Field id="u-am" label="Apellido materno" maxLength={100} value={form.apellidoMaterno} onChange={set('apellidoMaterno')} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="u-tel" label="Teléfono (10 dígitos)" required inputMode="numeric" maxLength={10}
              pattern="[0-9]{10}" title={MSG_TELEFONO} placeholder="5512345678"
              value={form.telefono} onChange={(v) => set('telefono')(soloDigitos(v))} error={errTel}
            />
            <Field
              id="u-correo" label="Correo de acceso (automático)" readOnly value={correoPreview} onChange={() => {}}
              hint="Se genera con el nombre. Si ya existe, se agrega un número (ej. juan2@…)."
            />
          </div>

          <Field
            id="u-pass" label="Contraseña inicial" type="password" required minLength={8} maxLength={128}
            autoComplete="new-password" hint="Mínimo 8 caracteres" value={form.password} onChange={set('password')}
          />

          {form.rol === 'ESTUDIANTE' && (
            <fieldset className="space-y-3 rounded-lg border border-brand-100 bg-brand-50/50 p-4">
              <legend className="px-1 text-sm font-semibold text-brand-800">Perfil de estudiante</legend>
              <p className="text-xs text-slate-600">La matrícula se asigna automáticamente (consecutiva desde 1000).</p>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <FormField label="Carrera" htmlFor="u-car">
                    <select id="u-car" className="input" required value={form.carrera} onChange={(e) => set('carrera')(e.target.value)}>
                      <option value="">Selecciona una carrera…</option>
                      {carreras.map((c) => <option key={c.nombre} value={c.nombre}>{c.nombre}</option>)}
                    </select>
                  </FormField>
                </div>
                <FormField label="Semestre (máx. 12)" htmlFor="u-sem">
                  <select id="u-sem" className="input" value={form.semestre} onChange={(e) => set('semestre')(e.target.value)}>
                    {SEMESTRES.map((s) => <option key={s} value={s}>{s}°</option>)}
                  </select>
                </FormField>
              </div>
            </fieldset>
          )}

          {form.rol === 'PROFESOR' && (
            <fieldset className="space-y-3 rounded-lg border border-brand-100 bg-brand-50/50 p-4">
              <legend className="px-1 text-sm font-semibold text-brand-800">Perfil de profesor</legend>
              <p className="text-xs text-slate-600">El número de empleado se asigna automáticamente (consecutivo desde 1000).</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Departamento" htmlFor="u-dep">
                  <select id="u-dep" className="input" required value={form.departamento} onChange={(e) => set('departamento')(e.target.value)}>
                    <option value="">Selecciona un departamento…</option>
                    {departamentos.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </FormField>
                <Field id="u-esp" label="Especialidad" maxLength={100} value={form.especialidad} onChange={set('especialidad')} />
              </div>
            </fieldset>
          )}

          {form.rol === 'JEFE_CARRERA' && (
            <fieldset className="space-y-3 rounded-lg border border-brand-100 bg-brand-50/50 p-4">
              <legend className="px-1 text-sm font-semibold text-brand-800">Carrera que atenderá</legend>
              <FormField label="Carrera" htmlFor="u-car-jefe" hint="Solo puede haber un jefe de carrera por carrera.">
                <select id="u-car-jefe" className="input" required value={form.carrera} onChange={(e) => set('carrera')(e.target.value)}>
                  <option value="">Selecciona una carrera…</option>
                  {carreras.map((c) => (
                    <option key={c.nombre} value={c.nombre} disabled={c.tiene_jefe}>
                      {c.nombre}{c.tiene_jefe ? ' (ya tiene jefe)' : ''}
                    </option>
                  ))}
                </select>
              </FormField>
            </fieldset>
          )}
        </form>
      </Modal>

      {/* ---------- Editar ---------- */}
      <Modal
        open={!!editando}
        onClose={() => !guardando && setEditando(null)}
        title="Editar usuario"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditando(null)} disabled={guardando}>Cancelar</Button>
            <Button type="submit" form="form-edit-usuario" loading={guardando}>Guardar</Button>
          </>
        }
      >
        <form id="form-edit-usuario" onSubmit={guardarEdicion} className="space-y-4">
          {errEdit && <Alert variant="error">{errEdit}</Alert>}
          <p className="text-sm text-slate-500">{editando?.email}</p>
          <Field id="e-nombre" label="Nombre" required maxLength={100} value={ed.nombre} onChange={(v) => setEd((s) => ({ ...s, nombre: v }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="e-ap" label="Apellido paterno" required maxLength={100} value={ed.apellidoPaterno} onChange={(v) => setEd((s) => ({ ...s, apellidoPaterno: v }))} />
            <Field id="e-am" label="Apellido materno" maxLength={100} value={ed.apellidoMaterno} onChange={(v) => setEd((s) => ({ ...s, apellidoMaterno: v }))} />
          </div>
          <Field
            id="e-tel" label="Teléfono (10 dígitos)" inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title={MSG_TELEFONO}
            value={ed.telefono} onChange={(v) => setEd((s) => ({ ...s, telefono: soloDigitos(v) }))}
            error={ed.telefono && ed.telefono.length !== 10 ? MSG_TELEFONO : undefined}
          />
          <Field
            id="e-pass" label="Nueva contraseña (opcional)" type="password" minLength={8} maxLength={128}
            autoComplete="new-password" hint="Déjala vacía para no cambiarla. Si la cambias, se cierra su sesión."
            value={ed.password} onChange={(v) => setEd((s) => ({ ...s, password: v }))}
          />
        </form>
      </Modal>

      {/* ---------- Jefe -> Profesor ---------- */}
      <Modal
        open={!!convertir}
        onClose={() => !convirtiendo && setConvertir(null)}
        title="Convertir jefe de carrera en profesor"
        footer={
          <>
            <Button variant="outline" onClick={() => setConvertir(null)} disabled={convirtiendo}>Cancelar</Button>
            <Button type="submit" form="form-convertir" loading={convirtiendo}>Convertir</Button>
          </>
        }
      >
        <form id="form-convertir" onSubmit={confirmarConversion} className="space-y-4">
          {errConv && <Alert variant="error">{errConv}</Alert>}
          <p className="text-sm text-slate-600">
            <strong>{convertir && nombreCompleto(convertir)}</strong> dejará de ser jefe de{' '}
            <strong>{convertir?.carrera_jefe}</strong>; esa carrera quedará disponible para otro jefe.
          </p>
          <Alert variant="info">
            Su correo cambiará al dominio de profesores y se cerrará su sesión. El nuevo correo se mostrará al terminar.
          </Alert>
          <FormField label="Departamento" htmlFor="c-dep">
            <select id="c-dep" className="input" required value={conv.departamento} onChange={(e) => setConv((s) => ({ ...s, departamento: e.target.value }))}>
              <option value="">Selecciona un departamento…</option>
              {departamentos.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </FormField>
          <Field id="c-esp" label="Especialidad" required maxLength={100} value={conv.especialidad} onChange={(v) => setConv((s) => ({ ...s, especialidad: v }))} />
        </form>
      </Modal>

      {/* ---------- Activar / desactivar ---------- */}
      <ConfirmDialog
        open={!!cambio}
        titulo={cambio?.activo ? 'Desactivar usuario' : 'Reactivar usuario'}
        mensaje={
          cambio?.activo ? (
            <>Se desactivará a <strong>{cambio && nombreCompleto(cambio)}</strong> y se cerrará su sesión. Su historial se conserva.</>
          ) : (
            <>Se reactivará a <strong>{cambio && nombreCompleto(cambio)}</strong>; podrá iniciar sesión de nuevo.</>
          )
        }
        confirmarTexto={cambio?.activo ? 'Desactivar' : 'Reactivar'}
        peligro={!!cambio?.activo}
        loading={procesando}
        onConfirm={confirmarCambio}
        onCancel={() => setCambio(null)}
      />
    </>
  );
}