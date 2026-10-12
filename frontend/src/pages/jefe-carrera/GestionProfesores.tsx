import { FormEvent, useMemo, useState } from 'react';
import { Pencil, Plus, Search, UserCheck, UserMinus } from 'lucide-react';
import { catalogosApi } from '@/api/catalogos.api';
import { getErrorMessage } from '@/api/client';
import { NuevoProfesor, profesoresApi } from '@/api/profesores.api';
import {
  Alert, Badge, Button, Card, CardBody, ConfirmDialog, DataTable, FormField, Modal, PageHeader,
} from '@/components/ui';
import type { Column } from '@/components/ui';
import Field from '@/components/ui/Field';
import { useAsync } from '@/hooks/useAsync';
import type { ProfesorItem } from '@/types/jefe';
import { GMAIL_VALIDO, MSG_GMAIL, MSG_TELEFONO, soloDigitos, TELEFONO_VALIDO } from '@/lib/validaciones';

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nombreCompleto = (p: ProfesorItem) =>
  [p.nombre, p.apellido_paterno, p.apellido_materno].filter(Boolean).join(' ');

const VACIO = {
  email: '', nombre: '', apellidoPaterno: '', apellidoMaterno: '',
  telefono: '', departamento: '', especialidad: '',
};
type FormAlta = typeof VACIO;
type Filtro = 'ACTIVOS' | 'BAJAS' | 'TODOS';
type Accion = { tipo: 'baja' | 'reactivar'; prof: ProfesorItem };

export default function GestionProfesores() {
  const { data, loading, error, reload } = useAsync(() => profesoresApi.listar());
  const catalogos = useAsync(() => catalogosApi.obtener());
  const departamentos = catalogos.data?.departamentos ?? [];

  const [filtro, setFiltro] = useState<Filtro>('ACTIVOS');
  const [busqueda, setBusqueda] = useState('');
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  // Alta
  const [altaAbierta, setAltaAbierta] = useState(false);
  const [form, setForm] = useState<FormAlta>(VACIO);
  const [errAlta, setErrAlta] = useState('');
  const [creando, setCreando] = useState(false);

  // Edición
  const [editando, setEditando] = useState<ProfesorItem | null>(null);
  const [depto, setDepto] = useState('');
  const [espec, setEspec] = useState('');
  const [errEdit, setErrEdit] = useState('');
  const [guardando, setGuardando] = useState(false);

  // Baja / reactivar
  const [accion, setAccion] = useState<Accion | null>(null);
  const [procesando, setProcesando] = useState(false);

  const lista = useMemo(() => {
    const q = sinAcentos(busqueda.trim());
    return (data ?? []).filter((p) => {
      if (filtro === 'ACTIVOS' && !p.activo) return false;
      if (filtro === 'BAJAS' && p.activo) return false;
      if (!q) return true;
      return sinAcentos(`${nombreCompleto(p)} ${p.email} ${p.numero_empleado}`).includes(q);
    });
  }, [data, filtro, busqueda]);

  const set = (campo: keyof FormAlta) => (valor: string) => setForm((f) => ({ ...f, [campo]: valor }));

  const emailLimpio = form.email.trim().toLowerCase();
  const errEmail = emailLimpio && !GMAIL_VALIDO.test(emailLimpio) ? MSG_GMAIL : undefined;
  const errTel = form.telefono && form.telefono.length !== 10 ? MSG_TELEFONO : undefined;

  function abrirAlta() {
    setForm(VACIO);
    setErrAlta('');
    setAltaAbierta(true);
  }

  async function crear(e: FormEvent) {
    e.preventDefault();
    setErrAlta('');
    if (!TELEFONO_VALIDO.test(form.telefono)) return setErrAlta(MSG_TELEFONO);
    const email = form.email.trim().toLowerCase();
    if (!GMAIL_VALIDO.test(email)) return setErrAlta(MSG_GMAIL);

    setCreando(true);
    try {
      const dto: NuevoProfesor = {
        email,
        nombre: form.nombre.trim(),
        apellidoPaterno: form.apellidoPaterno.trim(),
        apellidoMaterno: form.apellidoMaterno.trim() || undefined,
        telefono: form.telefono,
        departamento: form.departamento,
        especialidad: form.especialidad.trim() || undefined,
      };
      const r = await profesoresApi.alta(dto);
      setAltaAbierta(false);
      setAviso({
        tipo: 'success',
        texto: `Profesor dado de alta. La contraseña temporal se envió a ${r.email} · No. de empleado: ${r.numeroEmpleado}`,
      });
      await reload();
    } catch (err) {
      setErrAlta(getErrorMessage(err, 'No se pudo dar de alta al profesor'));
    } finally {
      setCreando(false);
    }
  }

  function abrirEdicion(p: ProfesorItem) {
    setEditando(p);
    setDepto(p.departamento ?? '');
    setEspec(p.especialidad ?? '');
    setErrEdit('');
  }

  async function guardarEdicion(e: FormEvent) {
    e.preventDefault();
    if (!editando) return;
    setErrEdit('');
    setGuardando(true);
    try {
      await profesoresApi.actualizar(editando.id, { departamento: depto, especialidad: espec.trim() });
      setEditando(null);
      setAviso({ tipo: 'success', texto: 'Datos del profesor actualizados' });
      await reload();
    } catch (err) {
      setErrEdit(getErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  }

  async function confirmarAccion() {
    if (!accion) return;
    setProcesando(true);
    try {
      if (accion.tipo === 'baja') {
        const r = await profesoresApi.baja(accion.prof.id);
        setAviso({ tipo: 'success', texto: `Profesor dado de baja. Grupos que quedaron sin profesor: ${r.gruposSinProfesor}` });
      } else {
        await profesoresApi.reactivar(accion.prof.id);
        setAviso({ tipo: 'success', texto: 'Profesor reactivado. Reasigna sus grupos si es necesario.' });
      }
      await reload();
    } catch (err) {
      setAviso({ tipo: 'error', texto: getErrorMessage(err) });
    } finally {
      setProcesando(false);
      setAccion(null);
    }
  }

  const columnas: Column<ProfesorItem>[] = [
    { key: 'numero_empleado', header: 'No. empleado' },
    {
      key: 'nombre',
      header: 'Profesor',
      render: (p) => (
        <div>
          <p className="font-medium">{nombreCompleto(p)}</p>
          <p className="text-xs text-slate-500">{p.email}</p>
        </div>
      ),
    },
    { key: 'departamento', header: 'Departamento' },
    { key: 'especialidad', header: 'Especialidad' },
    { key: 'grupos_activos', header: 'Grupos activos' },
    {
      key: 'activo',
      header: 'Estatus',
      render: (p) => <Badge tone={p.activo ? 'green' : 'red'}>{p.activo ? 'Activo' : 'Baja'}</Badge>,
    },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (p) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" aria-label="Editar" onClick={() => abrirEdicion(p)}>
            <Pencil className="h-4 w-4" />
          </Button>
          {p.activo ? (
            <Button variant="ghost" size="sm" aria-label="Dar de baja" onClick={() => setAccion({ tipo: 'baja', prof: p })}>
              <UserMinus className="h-4 w-4 text-red-600" />
            </Button>
          ) : (
            <Button variant="ghost" size="sm" aria-label="Reactivar" onClick={() => setAccion({ tipo: 'reactivar', prof: p })}>
              <UserCheck className="h-4 w-4 text-emerald-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const selectDepto = (id: string, valor: string, onChange: (v: string) => void) => (
    <FormField label="Departamento" htmlFor={id}>
      <select id={id} className="input" required value={valor} onChange={(e) => onChange(e.target.value)}>
        <option value="">Selecciona un departamento…</option>
        {departamentos.map((d) => <option key={d} value={d}>{d}</option>)}
      </select>
    </FormField>
  );

  return (
    <>
      <PageHeader
        titulo="Gestión de Profesores"
        descripcion="Alta, edición, baja y reactivación de profesores"
        acciones={<Button onClick={abrirAlta}><Plus className="h-4 w-4" /> Nuevo profesor</Button>}
      />

      {aviso && <div className="mb-4"><Alert variant={aviso.tipo}>{aviso.texto}</Alert></div>}

      <Card>
        <CardBody className="flex flex-wrap items-center gap-3 border-b border-slate-100">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              className="input pl-9" aria-label="Buscar profesor" placeholder="Nombre, correo o no. de empleado"
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <select className="input w-40" aria-label="Filtrar por estatus" value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
            <option value="ACTIVOS">Activos</option>
            <option value="BAJAS">Dados de baja</option>
            <option value="TODOS">Todos</option>
          </select>
        </CardBody>

        {error ? (
          <CardBody><Alert variant="error">{error}</Alert></CardBody>
        ) : (
          <DataTable columns={columnas} data={lista} rowKey={(p) => p.id} loading={loading} emptyMessage="No hay profesores que coincidan" />
        )}
      </Card>

      {/* ---------- Alta ---------- */}
      <Modal
        open={altaAbierta}
        onClose={() => !creando && setAltaAbierta(false)}
        title="Nuevo profesor"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setAltaAbierta(false)} disabled={creando}>Cancelar</Button>
            <Button type="submit" form="form-alta-profesor" loading={creando}>Dar de alta</Button>
          </>
        }
      >
        <form id="form-alta-profesor" onSubmit={crear} className="space-y-4">
          {errAlta && <Alert variant="error">{errAlta}</Alert>}

          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="p-nombre" label="Nombre" required maxLength={100} value={form.nombre} onChange={set('nombre')} />
            <Field id="p-ap" label="Apellido paterno" required maxLength={100} value={form.apellidoPaterno} onChange={set('apellidoPaterno')} />
            <Field id="p-am" label="Apellido materno" maxLength={100} value={form.apellidoMaterno} onChange={set('apellidoMaterno')} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="p-tel" label="Teléfono (10 dígitos)" required inputMode="numeric" maxLength={10}
              pattern="[0-9]{10}" title={MSG_TELEFONO} placeholder="5512345678"
              value={form.telefono} onChange={(v) => set('telefono')(soloDigitos(v))} error={errTel}
            />
            <Field
              id="a-correo" label="Correo (@gmail.com)" type="email" required maxLength={150}
              placeholder="nombre@gmail.com" autoComplete="off"
              value={form.email} onChange={(v) => set('email')(v.replace(/\s/g, ''))}
              hint="La contraseña temporal se envía a este correo."
/>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {selectDepto('p-depto', form.departamento, set('departamento'))}
            <Field id="p-esp" label="Especialidad" maxLength={100} value={form.especialidad} onChange={set('especialidad')} />
          </div>
        </form>
      </Modal>

      {/* ---------- Edición ---------- */}
      <Modal
        open={!!editando}
        onClose={() => !guardando && setEditando(null)}
        title="Editar profesor"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditando(null)} disabled={guardando}>Cancelar</Button>
            <Button type="submit" form="form-edit-prof" loading={guardando}>Guardar</Button>
          </>
        }
      >
        <form id="form-edit-prof" onSubmit={guardarEdicion} className="space-y-4">
          {errEdit && <Alert variant="error">{errEdit}</Alert>}
          <p className="text-sm text-slate-600">
            <strong>{editando && nombreCompleto(editando)}</strong> · {editando?.numero_empleado}
          </p>
          {selectDepto('e-depto', depto, setDepto)}
          <Field id="e-esp" label="Especialidad" maxLength={100} value={espec} onChange={setEspec} />
        </form>
      </Modal>

      {/* ---------- Baja / reactivar ---------- */}
      <ConfirmDialog
        open={!!accion}
        titulo={accion?.tipo === 'baja' ? 'Dar de baja al profesor' : 'Reactivar profesor'}
        mensaje={
          accion?.tipo === 'baja' ? (
            <>
              Se desactivará la cuenta de <strong>{accion && nombreCompleto(accion.prof)}</strong>, se cerrará su
              sesión y sus <strong>{accion.prof.grupos_activos}</strong> grupo(s) activo(s) quedarán sin profesor.
            </>
          ) : (
            <>
              Se reactivará la cuenta de <strong>{accion && nombreCompleto(accion.prof)}</strong>. Sus grupos
              anteriores no se reasignan automáticamente.
            </>
          )
        }
        confirmarTexto={accion?.tipo === 'baja' ? 'Dar de baja' : 'Reactivar'}
        peligro={accion?.tipo === 'baja'}
        loading={procesando}
        onConfirm={confirmarAccion}
        onCancel={() => setAccion(null)}
      />
    </>
  );
}