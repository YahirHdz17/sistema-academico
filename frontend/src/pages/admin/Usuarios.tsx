import { FormEvent, useEffect, useState } from 'react';
import { Pencil, Plus, Search, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { getErrorMessage } from '@/api/client';
import { NuevoUsuario, usuariosApi } from '@/api/usuarios.api';
import {
  Alert, Badge, Button, Card, CardBody, ConfirmDialog, DataTable, Modal, PageHeader,
} from '@/components/ui';
import type { Column } from '@/components/ui';
import Field from '@/components/ui/Field';
import RolesChecklist from '@/components/RolesChecklist';
import { ROLES } from '@/config/roles';
import { useAuth } from '@/hooks/useAuth';
import { formatDateTime } from '@/lib/format';
import { ROLE_LABEL } from '@/routes/roleRoutes';
import type { Rol } from '@/types';
import type { UsuarioItem } from '@/types/admin';
import type { Paginado } from '@/types/jefe';

const nombreCompleto = (u: UsuarioItem) =>
  [u.nombre, u.apellido_paterno, u.apellido_materno].filter(Boolean).join(' ');

const VACIO = {
  email: '', password: '', nombre: '', apellidoPaterno: '', apellidoMaterno: '', telefono: '',
  roles: [] as Rol[],
  matricula: '', carrera: '', semestre: '1',
  numeroEmpleado: '', departamento: '', especialidad: '',
};
type FormCrear = typeof VACIO;

type Aviso = { tipo: 'success' | 'error'; texto: string } | null;

export default function Usuarios() {
  const { user: yo } = useAuth();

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
  const recargar = () => setTick((t) => t + 1);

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
  const esEst = form.roles.includes('ESTUDIANTE');
  const esProf = form.roles.includes('PROFESOR');
  const set = (campo: keyof FormCrear) => (valor: string) => setForm((f) => ({ ...f, [campo]: valor }));

  function abrirCrear() {
    setForm(VACIO);
    setErrCrear('');
    setCrearAbierto(true);
  }

  async function crear(e: FormEvent) {
    e.preventDefault();
    setErrCrear('');
    if (!form.roles.length) {
      setErrCrear('Selecciona al menos un rol');
      return;
    }
    const opc = (v: string) => v.trim() || undefined;
    const dto: NuevoUsuario = {
      email: form.email.trim(),
      password: form.password,
      nombre: form.nombre.trim(),
      apellidoPaterno: form.apellidoPaterno.trim(),
      apellidoMaterno: opc(form.apellidoMaterno),
      telefono: opc(form.telefono),
      roles: form.roles,
      estudiante: esEst
        ? { matricula: form.matricula.trim(), carrera: form.carrera.trim(), semestre: Number(form.semestre) }
        : undefined,
      profesor: esProf
        ? {
            numeroEmpleado: form.numeroEmpleado.trim(),
            departamento: opc(form.departamento),
            especialidad: opc(form.especialidad),
          }
        : undefined,
    };
    setCreando(true);
    try {
      await usuariosApi.crear(dto);
      setCrearAbierto(false);
      setAviso({ tipo: 'success', texto: 'Usuario creado correctamente' });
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
    setGuardando(true);
    try {
      await usuariosApi.actualizar(editando.id, {
        nombre: ed.nombre.trim(),
        apellidoPaterno: ed.apellidoPaterno.trim(),
        apellidoMaterno: ed.apellidoMaterno.trim(),
        telefono: ed.telefono.trim(),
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

  // ---- Roles ----
  const [rolesUser, setRolesUser] = useState<UsuarioItem | null>(null);
  const [rolesSel, setRolesSel] = useState<Rol[]>([]);
  const [errRoles, setErrRoles] = useState('');
  const [guardandoRoles, setGuardandoRoles] = useState(false);

  function abrirRoles(u: UsuarioItem) {
    setRolesUser(u);
    setRolesSel(u.roles);
    setErrRoles('');
  }

  async function guardarRoles(e: FormEvent) {
    e.preventDefault();
    if (!rolesUser) return;
    if (!rolesSel.length) {
      setErrRoles('El usuario debe tener al menos un rol');
      return;
    }
    setErrRoles('');
    setGuardandoRoles(true);
    try {
      await usuariosApi.asignarRoles(rolesUser.id, rolesSel);
      setRolesUser(null);
      setAviso({ tipo: 'success', texto: 'Roles actualizados. Se aplican cuando el usuario renueve su sesión (máx. 15 min).' });
      recargar();
    } catch (err) {
      setErrRoles(getErrorMessage(err));
    } finally {
      setGuardandoRoles(false);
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
      header: 'Roles',
      render: (u) => (
        <div className="flex flex-wrap gap-1">
          {u.roles.length ? u.roles.map((r) => <Badge key={r} tone="blue">{ROLE_LABEL[r]}</Badge>) : '—'}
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
          <Button variant="ghost" size="sm" aria-label="Asignar roles" onClick={() => abrirRoles(u)}>
            <ShieldCheck className="h-4 w-4" />
          </Button>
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
        descripcion="Alta, edición, activación y asignación de roles"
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

          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="u-nombre" label="Nombre" required maxLength={100} value={form.nombre} onChange={set('nombre')} />
            <Field id="u-ap" label="Apellido paterno" required maxLength={100} value={form.apellidoPaterno} onChange={set('apellidoPaterno')} />
            <Field id="u-am" label="Apellido materno" maxLength={100} value={form.apellidoMaterno} onChange={set('apellidoMaterno')} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="u-email" label="Correo electrónico" type="email" required autoComplete="off" value={form.email} onChange={set('email')} />
            <Field id="u-tel" label="Teléfono" maxLength={20} value={form.telefono} onChange={set('telefono')} />
          </div>

          <Field
            id="u-pass" label="Contraseña inicial" type="password" required minLength={8} maxLength={128}
            autoComplete="new-password" hint="Mínimo 8 caracteres" value={form.password} onChange={set('password')}
          />

          <div>
            <p className="label">Roles</p>
            <RolesChecklist idPrefix="crear" value={form.roles} onChange={(roles) => setForm((f) => ({ ...f, roles }))} />
          </div>

          {esEst && (
            <fieldset className="space-y-3 rounded-lg border border-brand-100 bg-brand-50/50 p-4">
              <legend className="px-1 text-sm font-semibold text-brand-800">Perfil de estudiante</legend>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field id="u-mat" label="Matrícula" required maxLength={20} value={form.matricula} onChange={set('matricula')} />
                <Field id="u-car" label="Carrera" required maxLength={120} value={form.carrera} onChange={set('carrera')} />
                <Field id="u-sem" label="Semestre" type="number" min={1} max={14} required value={form.semestre} onChange={set('semestre')} />
              </div>
            </fieldset>
          )}

          {esProf && (
            <fieldset className="space-y-3 rounded-lg border border-brand-100 bg-brand-50/50 p-4">
              <legend className="px-1 text-sm font-semibold text-brand-800">Perfil de profesor</legend>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field id="u-emp" label="No. de empleado" required maxLength={20} value={form.numeroEmpleado} onChange={set('numeroEmpleado')} />
                <Field id="u-dep" label="Departamento" maxLength={100} value={form.departamento} onChange={set('departamento')} />
                <Field id="u-esp" label="Especialidad" maxLength={100} value={form.especialidad} onChange={set('especialidad')} />
              </div>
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
          <Field id="e-tel" label="Teléfono" maxLength={20} value={ed.telefono} onChange={(v) => setEd((s) => ({ ...s, telefono: v }))} />
          <Field
            id="e-pass" label="Nueva contraseña (opcional)" type="password" minLength={8} maxLength={128}
            autoComplete="new-password" hint="Déjala vacía para no cambiarla. Si la cambias, se cierra su sesión."
            value={ed.password} onChange={(v) => setEd((s) => ({ ...s, password: v }))}
          />
        </form>
      </Modal>

      {/* ---------- Roles ---------- */}
      <Modal
        open={!!rolesUser}
        onClose={() => !guardandoRoles && setRolesUser(null)}
        title="Asignar roles"
        footer={
          <>
            <Button variant="outline" onClick={() => setRolesUser(null)} disabled={guardandoRoles}>Cancelar</Button>
            <Button type="submit" form="form-roles" loading={guardandoRoles}>Guardar roles</Button>
          </>
        }
      >
        <form id="form-roles" onSubmit={guardarRoles} className="space-y-4">
          {errRoles && <Alert variant="error">{errRoles}</Alert>}
          <p className="text-sm text-slate-600">
            <strong>{rolesUser && nombreCompleto(rolesUser)}</strong> · {rolesUser?.email}
          </p>
          <RolesChecklist idPrefix="roles" value={rolesSel} onChange={setRolesSel} />
          <Alert variant="info">
            Los roles ESTUDIANTE y PROFESOR solo se pueden asignar si el usuario ya tiene ese perfil.
            Los cambios se aplican cuando renueve su sesión.
          </Alert>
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