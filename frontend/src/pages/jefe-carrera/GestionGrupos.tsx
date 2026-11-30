import { FormEvent, useMemo, useState } from 'react';
import { Lock, LockOpen, Pencil, Plus, Search, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getErrorMessage } from '@/api/client';
import { EditarGrupo, gruposApi, NuevoGrupo } from '@/api/grupos.api';
import { profesoresApi } from '@/api/profesores.api';
import {
  Alert, Badge, Button, Card, CardBody, ConfirmDialog, DataTable, FormField, Modal, PageHeader,
} from '@/components/ui';
import type { Column } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import type { GrupoProfesor } from '@/types/profesor';
import { catalogosApi } from '@/api/catalogos.api';
import { useAuth } from '@/hooks/useAuth';
import { reticulaApi } from '@/api/reticula.api';
import { periodosApi } from '@/api/periodos.api';

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

interface FormGrupo {
  materiaId: string; // id de la retícula
  carrera: string;
  profesorId: string; // '' = sin profesor
  cupoMaximo: string;
}
const VACIO: FormGrupo = { materiaId: '', carrera: '', profesorId: '', cupoMaximo: '40' };

export default function GestionGrupos() {
  // Grupos y profesores se cargan juntos (el select de profesor solo muestra activos)
  const { data, loading, error, reload } = useAsync(async () => {
    const [grupos, profesores] = await Promise.all([gruposApi.listar(), profesoresApi.listar()]);
    return { grupos, profesores: profesores.filter((p) => p.activo) };
  });

  const [busqueda, setBusqueda] = useState('');
  const [periodo, setPeriodo] = useState('');
  const [estado, setEstado] = useState<'TODOS' | 'ACTIVOS' | 'CERRADOS'>('ACTIVOS');
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  // Crear / editar
  const [modal, setModal] = useState<{ editando: GrupoProfesor | null } | null>(null);
  const [form, setForm] = useState<FormGrupo>(VACIO);
  const [errForm, setErrForm] = useState('');
  const [guardando, setGuardando] = useState(false);

  // Cerrar / reabrir
  const [cambio, setCambio] = useState<GrupoProfesor | null>(null);
  const [procesando, setProcesando] = useState(false);

  const grupos = data?.grupos ?? [];
  const profesores = data?.profesores ?? [];
  const periodos = useMemo(() => [...new Set(grupos.map((g) => g.periodo))], [grupos]);
  const { user } = useAuth();
  const catalogos = useAsync(() => catalogosApi.obtener());
  const carreras = (catalogos.data?.carreras ?? []).map((c) => c.nombre);

  // Periodo vigente: lo define el administrador; los grupos nuevos se crean en él
  const vigente = useAsync(() => periodosApi.activo());
  const periodoVigente = vigente.data;

  const reticula = useAsync(() => reticulaApi.listar());
  const materias = (reticula.data ?? []).filter((m) => !form.carrera || m.carrera === form.carrera);
  const sinReticula = !reticula.loading && !reticula.error && (reticula.data ?? []).length === 0;

  const lista = useMemo(() => {
    const q = sinAcentos(busqueda.trim());
    return grupos.filter((g) => {
      if (periodo && g.periodo !== periodo) return false;
      if (estado === 'ACTIVOS' && !g.activo) return false;
      if (estado === 'CERRADOS' && g.activo) return false;
      return !q || sinAcentos(`${g.clave} ${g.materia} ${g.carrera}`).includes(q);
    });
  }, [grupos, busqueda, periodo, estado]);

  const set = (campo: keyof FormGrupo) => (valor: string) => setForm((f) => ({ ...f, [campo]: valor }));

  function abrirNuevo() {
    setForm({ ...VACIO, carrera: user?.carrera ?? '' });
    setErrForm('');
    setModal({ editando: null });
  }

  function abrirEdicion(g: GrupoProfesor) {
    setForm({
      materiaId: g.materia_id ? String(g.materia_id) : '',
      carrera: g.carrera,
      profesorId: g.profesor_id ? String(g.profesor_id) : '',
      cupoMaximo: String(g.cupo_maximo),
    });
    setErrForm('');
    setModal({ editando: g });
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!modal) return;
    setErrForm('');
    setGuardando(true);
    try {
      const materiaId = form.materiaId ? Number(form.materiaId) : undefined;
      if (modal.editando) {
        const dto: EditarGrupo = {
          // Solo se envía lo que cambió
          materiaId: materiaId !== modal.editando.materia_id ? materiaId : undefined,
          cupoMaximo: Number(form.cupoMaximo),
          profesorId: form.profesorId ? Number(form.profesorId) : null,
        };
        await gruposApi.actualizar(modal.editando.id, dto);
        setAviso({ tipo: 'success', texto: 'Grupo actualizado' });
      } else {
        if (!materiaId) throw new Error('Selecciona una materia');
        // El periodo no se envía: el servidor usa el periodo vigente
        const dto: NuevoGrupo = {
          materiaId,
          cupoMaximo: Number(form.cupoMaximo),
          profesorId: form.profesorId ? Number(form.profesorId) : undefined,
        };
        await gruposApi.crear(dto);
        setAviso({ tipo: 'success', texto: 'Grupo creado' });
      }
      setModal(null);
      await reload();
    } catch (err) {
      setErrForm(getErrorMessage(err, 'No se pudo guardar el grupo'));
    } finally {
      setGuardando(false);
    }
  }

  async function confirmarCambio() {
    if (!cambio) return;
    setProcesando(true);
    try {
      await gruposApi.actualizar(cambio.id, { activo: !cambio.activo });
      setAviso({ tipo: 'success', texto: cambio.activo ? 'Grupo cerrado' : 'Grupo reabierto' });
      await reload();
    } catch (err) {
      setAviso({ tipo: 'error', texto: getErrorMessage(err) });
    } finally {
      setProcesando(false);
      setCambio(null);
    }
  }

  const columnas: Column<GrupoProfesor>[] = [
    { key: 'clave', header: 'Clave' },
    {
      key: 'materia',
      header: 'Materia',
      render: (g) => (
        <div>
          <p className="font-medium">{g.materia}</p>
          <p className="text-xs text-slate-500">{g.carrera}</p>
        </div>
      ),
    },
    { key: 'periodo', header: 'Periodo' },
    {
      key: 'profesor_nombre',
      header: 'Profesor',
      render: (g) => g.profesor_nombre ?? <Badge tone="yellow">Sin profesor</Badge>,
    },
    { key: 'inscritos', header: 'Inscritos', render: (g) => `${g.inscritos} / ${g.cupo_maximo}` },
    {
      key: 'activo',
      header: 'Estado',
      render: (g) => <Badge tone={g.activo ? 'green' : 'gray'}>{g.activo ? 'Activo' : 'Cerrado'}</Badge>,
    },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (g) => (
        <div className="flex justify-end gap-1">
          <Link
            to={`/jefe-carrera/asignacion?grupo=${g.id}`}
            aria-label="Asignar alumnos"
            title="Asignar alumnos"
            className="rounded-lg p-2 text-brand-700 hover:bg-brand-50"
          >
            <Users className="h-4 w-4" />
          </Link>
          {/* Los grupos de periodos cerrados son de solo lectura */}
          {g.periodo === periodoVigente?.etiqueta && (
            <>
              <Button variant="ghost" size="sm" aria-label="Editar" onClick={() => abrirEdicion(g)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost" size="sm"
                aria-label={g.activo ? 'Cerrar grupo' : 'Reabrir grupo'}
                onClick={() => setCambio(g)}
              >
                {g.activo ? <Lock className="h-4 w-4 text-red-600" /> : <LockOpen className="h-4 w-4 text-emerald-600" />}
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Grupos"
        descripcion="Creación de grupos y asignación de profesores"
        acciones={
          <Button onClick={abrirNuevo} disabled={sinReticula || !periodoVigente}>
            <Plus className="h-4 w-4" /> Nuevo grupo
          </Button>
        }
      />

      {periodoVigente ? (
        <div className="mb-4">
          <Alert variant="info">Periodo vigente: <strong>{periodoVigente.etiqueta}</strong></Alert>
        </div>
      ) : (
        !vigente.loading && (
          <div className="mb-4">
            <Alert variant="error">
              No hay un periodo activo. El administrador debe abrir uno para poder crear grupos.
            </Alert>
          </div>
        )
      )}

      {sinReticula && (
        <div className="mb-4">
          <Alert variant="info">
            Tu carrera aún no tiene retícula, así que no se pueden crear grupos.{' '}
            <Link to="/jefe-carrera/reticula" className="font-semibold underline">Importar la retícula</Link>
          </Alert>
        </div>
      )}

      {aviso && <div className="mb-4"><Alert variant={aviso.tipo}>{aviso.texto}</Alert></div>}

      <Card>
        <CardBody className="flex flex-wrap items-center gap-3 border-b border-slate-100">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              className="input pl-9" aria-label="Buscar grupo" placeholder="Clave, materia o carrera"
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <select className="input w-40" aria-label="Filtrar por periodo" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
            <option value="">Todos los periodos</option>
            {periodos.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select className="input w-36" aria-label="Filtrar por estado" value={estado}
                  onChange={(e) => setEstado(e.target.value as typeof estado)}>
            <option value="ACTIVOS">Activos</option>
            <option value="CERRADOS">Cerrados</option>
            <option value="TODOS">Todos</option>
          </select>
        </CardBody>

        {error ? (
          <CardBody><Alert variant="error">{error}</Alert></CardBody>
        ) : (
          <DataTable
            columns={columnas} data={lista} rowKey={(g) => g.id} loading={loading}
            emptyMessage="No hay grupos que coincidan"
          />
        )}
      </Card>

      {/* ---------- Crear / editar ---------- */}
      <Modal
        open={!!modal}
        onClose={() => !guardando && setModal(null)}
        title={modal?.editando ? 'Editar grupo' : 'Nuevo grupo'}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)} disabled={guardando}>Cancelar</Button>
            <Button type="submit" form="form-grupo" loading={guardando}>
              {modal?.editando ? 'Guardar' : 'Crear grupo'}
            </Button>
          </>
        }
      >
        <form id="form-grupo" onSubmit={guardar} className="space-y-4">
          {errForm && <Alert variant="error">{errForm}</Alert>}

          {!modal?.editando && (
            <Alert variant="info">La clave (5 dígitos) se genera automáticamente al crear el grupo.</Alert>
          )}
          {modal?.editando && <p className="text-sm text-slate-600">Clave: <strong>{modal.editando.clave}</strong></p>}

          <FormField
            label="Materia (de la retícula)" htmlFor="g-materia"
            hint={modal?.editando && modal.editando.inscritos > 0 ? 'No se puede cambiar: el grupo ya tiene alumnos inscritos' : undefined}
          >
            <select
              id="g-materia" className="input" required={!modal?.editando}
              disabled={!!modal?.editando && modal.editando.inscritos > 0}
              value={form.materiaId} onChange={(e) => set('materiaId')(e.target.value)}
            >
              <option value="">Selecciona una materia…</option>
              {materias.map((m) => <option key={m.id} value={m.id}>{m.semestre}° · {m.nombre}</option>)}
            </select>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Carrera" htmlFor="g-carrera" hint={user?.carrera ? 'Solo puedes crear grupos de tu carrera' : undefined}>
              <select
                id="g-carrera" className="input" required disabled={!!user?.carrera}
                value={form.carrera}
                onChange={(e) => setForm((f) => ({ ...f, carrera: e.target.value, materiaId: '' }))}
              >
                <option value="">Selecciona una carrera…</option>
                {carreras.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </FormField>

            <FormField label="Periodo" htmlFor="g-periodo" hint="Se asigna automáticamente: es el periodo vigente">
              <input
                id="g-periodo" className="input" readOnly
                value={modal?.editando ? modal.editando.periodo : (periodoVigente?.etiqueta ?? '')}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Profesor" htmlFor="g-prof">
              <select id="g-prof" className="input" value={form.profesorId} onChange={(e) => set('profesorId')(e.target.value)}>
                <option value="">Sin profesor asignado</option>
                {profesores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.apellido_paterno} {p.apellido_materno ?? ''} {p.nombre} ({p.numero_empleado})
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Cupo máximo" htmlFor="g-cupo">
              <input id="g-cupo" className="input" type="number" min={1} max={200} required
                     value={form.cupoMaximo} onChange={(e) => set('cupoMaximo')(e.target.value)} />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* ---------- Cerrar / reabrir ---------- */}
      <ConfirmDialog
        open={!!cambio}
        titulo={cambio?.activo ? 'Cerrar grupo' : 'Reabrir grupo'}
        mensaje={
          cambio?.activo ? (
            <>
              Al cerrar <strong>{cambio.clave} · {cambio.materia}</strong> ya no se podrán inscribir alumnos.
              Mientras el periodo siga vigente podrás reabrirlo.
            </>
          ) : (
            <>Se reabrirá <strong>{cambio?.clave} · {cambio?.materia}</strong> y volverá a aceptar inscripciones.</>
          )
        }
        confirmarTexto={cambio?.activo ? 'Cerrar grupo' : 'Reabrir'}
        peligro={!!cambio?.activo}
        loading={procesando}
        onConfirm={confirmarCambio}
        onCancel={() => setCambio(null)}
      />
    </>
  );
}