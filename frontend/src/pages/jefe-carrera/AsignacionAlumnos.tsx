import { useEffect, useState } from 'react';
import { Search, UserMinus, UserPlus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { getErrorMessage } from '@/api/client';
import { estudiantesApi } from '@/api/estudiantes.api';
import { gruposApi } from '@/api/grupos.api';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, DataTable, EmptyState,
  EstatusBadge, FormField, PageHeader, Spinner,
} from '@/components/ui';
import type { Column } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import type { EstudianteItem, Paginado } from '@/types/jefe';
import type { AlumnoGrupo, GrupoProfesor } from '@/types/profesor';

const nombreAlumno = (a: { nombre: string; apellido_paterno: string; apellido_materno: string | null }) =>
  [a.apellido_paterno, a.apellido_materno, a.nombre].filter(Boolean).join(' ');

const tieneNotas = (a: AlumnoGrupo) =>
  [a.parcial_1, a.parcial_2, a.parcial_3, a.parcial_4, a.parcial_5, a.final].some((n) => n !== null);

type Aviso = { tipo: 'success' | 'error'; texto: string } | null;

function PanelGrupo({ grupo, onChanged }: { grupo: GrupoProfesor; onChanged: () => void }) {
  const inscritos = useAsync(() => gruposApi.alumnos(grupo.id));
  const [aviso, setAviso] = useState<Aviso>(null);

  // Búsqueda de estudiantes (con retraso para no consultar en cada tecla)
  const [busqueda, setBusqueda] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [resultado, setResultado] = useState<Paginado<EstudianteItem> | null>(null);
  const [buscando, setBuscando] = useState(true);
  const [errBusqueda, setErrBusqueda] = useState('');

  const [enProceso, setEnProceso] = useState<number | null>(null);
  const [aRetirar, setARetirar] = useState<AlumnoGrupo | null>(null);
  const [retirando, setRetirando] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(busqueda.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    let vigente = true;
    setBuscando(true);
    setErrBusqueda('');
    estudiantesApi
      .listar({ search: q || undefined, grupoId: grupo.id, page, limit: 10 })
      .then((r) => vigente && setResultado(r))
      .catch((e) => vigente && setErrBusqueda(getErrorMessage(e)))
      .finally(() => vigente && setBuscando(false));
    return () => {
      vigente = false;
    };
  }, [q, page, grupo.id, inscritos.data]);

  const lista = inscritos.data ?? [];
  const idsInscritos = new Set(lista.map((a) => a.estudiante_id));
  const lleno = lista.length >= grupo.cupo_maximo;
  const bloqueado = !grupo.activo || lleno;

  async function refrescar() {
    await inscritos.reload();
    onChanged(); // actualiza el contador de inscritos del grupo
  }

  async function inscribir(e: EstudianteItem) {
    setAviso(null);
    setEnProceso(e.id);
    try {
      await gruposApi.asignarAlumno(grupo.id, e.id);
      setAviso({ tipo: 'success', texto: `${nombreAlumno(e)} fue inscrito en el grupo` });
      await refrescar();
    } catch (err) {
      setAviso({ tipo: 'error', texto: getErrorMessage(err) });
    } finally {
      setEnProceso(null);
    }
  }

  async function retirar() {
    if (!aRetirar) return;
    setAviso(null);
    setRetirando(true);
    try {
      await gruposApi.quitarAlumno(grupo.id, aRetirar.estudiante_id);
      setAviso({ tipo: 'success', texto: `${nombreAlumno(aRetirar)} fue retirado del grupo` });
      await refrescar();
    } catch (err) {
      setAviso({ tipo: 'error', texto: getErrorMessage(err) });
    } finally {
      setRetirando(false);
      setARetirar(null);
    }
  }

  const colsInscritos: Column<AlumnoGrupo>[] = [
    { key: 'matricula', header: 'Matrícula' },
    { key: 'alumno', header: 'Alumno', render: (a) => <span className="font-medium">{nombreAlumno(a)}</span> },
    {
      key: 'notas',
      header: 'Calificaciones',
      render: (a) => (tieneNotas(a) ? <Badge tone="blue">Con notas</Badge> : <Badge tone="gray">Sin notas</Badge>),
    },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (a) => (
        <Button variant="ghost" size="sm" aria-label={`Retirar a ${nombreAlumno(a)}`} onClick={() => setARetirar(a)}>
          <UserMinus className="h-4 w-4 text-red-600" />
        </Button>
      ),
    },
  ];

  const colsBusqueda: Column<EstudianteItem>[] = [
    { key: 'matricula', header: 'Matrícula' },
    {
      key: 'alumno',
      header: 'Alumno',
      render: (e) => (
        <div>
          <p className="font-medium">{nombreAlumno(e)}</p>
          <p className="text-xs text-slate-500">{e.carrera} · {e.semestre}° semestre</p>
        </div>
      ),
    },
    { key: 'estatus', header: 'Estatus', render: (e) => <EstatusBadge estatus={e.estatus} /> },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (e) => {
        if (idsInscritos.has(e.id)) return <Badge tone="blue">Inscrito</Badge>;
        const sinPermiso = e.puede_inscribirse === false;
        return (
          <div className="flex flex-col items-end gap-1">
            <Button
              size="sm" variant="outline"
              title={sinPermiso ? (e.motivo ?? undefined) : undefined}
              disabled={bloqueado || sinPermiso || e.estatus !== 'ACTIVO' || (enProceso !== null && enProceso !== e.id)}
              loading={enProceso === e.id}
              onClick={() => inscribir(e)}
            >
              <UserPlus className="h-4 w-4" /> Inscribir
            </Button>
            {sinPermiso && e.motivo && <span className="max-w-[16rem] text-right text-xs text-amber-700">{e.motivo}</span>}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      {aviso && <Alert variant={aviso.tipo}>{aviso.texto}</Alert>}
      {!grupo.activo && <Alert variant="info">El grupo está cerrado: no admite nuevas inscripciones.</Alert>}
      {grupo.activo && lleno && <Alert variant="info">El grupo alcanzó su cupo máximo ({grupo.cupo_maximo}).</Alert>}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={`Alumnos inscritos (${lista.length} / ${grupo.cupo_maximo})`} />
          {inscritos.error ? (
            <CardBody><Alert variant="error">{inscritos.error}</Alert></CardBody>
          ) : (
            <DataTable
              columns={colsInscritos} data={lista} rowKey={(a) => a.inscripcion_id}
              loading={inscritos.loading && !inscritos.data}
              emptyMessage="Este grupo aún no tiene alumnos"
            />
          )}
        </Card>

        <Card>
          <CardHeader title="Buscar estudiantes" />
          <CardBody className="border-b border-slate-100">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                className="input pl-9" aria-label="Buscar estudiante"
                placeholder="Nombre o matrícula"
                value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>
          </CardBody>
          {errBusqueda ? (
            <CardBody><Alert variant="error">{errBusqueda}</Alert></CardBody>
          ) : (
            <DataTable
              columns={colsBusqueda} data={resultado?.data ?? []} rowKey={(e) => e.id} loading={buscando}
              emptyMessage="No se encontraron estudiantes"
              pagination={
                resultado
                  ? { page: resultado.page, limit: resultado.limit, total: resultado.total, onPageChange: setPage }
                  : undefined
              }
            />
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={!!aRetirar}
        titulo="Retirar alumno del grupo"
        mensaje={
          <>
            ¿Retirar a <strong>{aRetirar && nombreAlumno(aRetirar)}</strong> de <strong>{grupo.clave}</strong>?
            {aRetirar && tieneNotas(aRetirar) && (
              <> Este alumno ya tiene calificaciones, así que el sistema no permitirá retirarlo; un administrador debe limpiarlas primero.</>
            )}
          </>
        }
        confirmarTexto="Retirar"
        peligro
        loading={retirando}
        onConfirm={retirar}
        onCancel={() => setARetirar(null)}
      />
    </div>
  );
}

export default function AsignacionAlumnos() {
  const [params, setParams] = useSearchParams();
  const grupoId = Number(params.get('grupo')) || null;
  const grupos = useAsync(() => gruposApi.listar());

  // Con datos ya cargados no se muestra el spinner en recargas, para no desmontar el panel
  if (grupos.loading && !grupos.data) return <Spinner />;
  if (grupos.error) return <Alert variant="error">{grupos.error}</Alert>;

  const lista = grupos.data ?? [];
  const grupo = lista.find((g) => g.id === grupoId) ?? null;

  return (
    <>
      <PageHeader titulo="Asignación de Alumnos" descripcion="Inscribe o retira alumnos de un grupo" />

      <Card className="mb-6">
        <CardBody>
          <div className="max-w-xl">
            <FormField label="Grupo" htmlFor="sel-grupo">
              <select
                id="sel-grupo" className="input" value={grupoId ?? ''}
                onChange={(e) => setParams(e.target.value ? { grupo: e.target.value } : {})}
              >
                <option value="">Selecciona un grupo…</option>
                {lista.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.periodo} · {g.clave} · {g.materia} ({g.inscritos}/{g.cupo_maximo}){g.activo ? '' : ' · cerrado'}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
        </CardBody>
      </Card>

      {grupo ? (
        // key: al cambiar de grupo, el panel se reinicia y recarga sus datos
        <PanelGrupo key={grupo.id} grupo={grupo} onChanged={grupos.reload} />
      ) : (
        <Card><EmptyState mensaje="Elige un grupo para ver y administrar sus alumnos" /></Card>
      )}
    </>
  );
}