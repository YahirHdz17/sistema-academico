import { useEffect, useMemo, useState } from 'react';
import { Check, ClipboardList, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getErrorMessage } from '@/api/client';
import { RevisionProfesor, solicitudesApi } from '@/api/solicitudes.api';
import {
  Alert, Button, Card, CardBody, DataTable, EstatusBadge, FormField, Modal, PageHeader,
} from '@/components/ui';
import type { Column } from '@/components/ui';
import { formatDateTime } from '@/lib/format';

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nota = (v: number | null) => (v === null ? '—' : v.toFixed(1));

export default function SolicitudesRevision() {
  const [estatus, setEstatus] = useState('PENDIENTE');
  const [busqueda, setBusqueda] = useState('');
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<RevisionProfesor[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  const [accion, setAccion] = useState<{ sol: RevisionProfesor; estatus: 'APROBADA' | 'RECHAZADA' } | null>(null);
  const [respuesta, setRespuesta] = useState('');
  const [errAccion, setErrAccion] = useState('');
  const [procesando, setProcesando] = useState(false);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError('');
    solicitudesApi
      .revisiones(estatus || undefined)
      .then((r) => vigente && setData(r))
      .catch((e) => vigente && setError(getErrorMessage(e)))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [estatus, tick]);

  const lista = useMemo(() => {
    const q = sinAcentos(busqueda.trim());
    return q ? data.filter((s) => sinAcentos(`${s.estudiante} ${s.matricula} ${s.grupo_materia}`).includes(q)) : data;
  }, [data, busqueda]);

  function abrir(sol: RevisionProfesor, est: 'APROBADA' | 'RECHAZADA') {
    setAccion({ sol, estatus: est });
    setRespuesta('');
    setErrAccion('');
  }

  async function confirmar() {
    if (!accion) return;
    setErrAccion('');
    setProcesando(true);
    try {
      await solicitudesApi.resolverRevision(accion.sol.id, accion.estatus, respuesta.trim());
      setAccion(null);
      setAviso({
        tipo: 'success',
        texto:
          accion.estatus === 'APROBADA'
            ? 'Revisión aceptada. Si procede un cambio, corrígelo en la captura de calificaciones.'
            : 'Revisión rechazada',
      });
      setTick((t) => t + 1);
    } catch (e) {
      setErrAccion(getErrorMessage(e));
    } finally {
      setProcesando(false);
    }
  }

  const columnas: Column<RevisionProfesor>[] = [
    { key: 'created_at', header: 'Fecha y hora', render: (s) => <span className="whitespace-nowrap">{formatDateTime(s.created_at)}</span> },
    {
      key: 'estudiante',
      header: 'Estudiante',
      render: (s) => (
        <div>
          <p className="font-medium">{s.estudiante}</p>
          <p className="text-xs text-slate-500">No. control {s.matricula}</p>
        </div>
      ),
    },
    {
      key: 'grupo_materia',
      header: 'Materia',
      render: (s) => (
        <div>
          <p className="font-medium">{s.grupo_materia}</p>
          <p className="text-xs text-slate-500">{s.grupo_clave} · {s.periodo}</p>
          {s.descripcion && <p className="mt-1 max-w-xs text-xs text-slate-600">Motivo: {s.descripcion}</p>}
        </div>
      ),
    },
    {
      key: 'notas',
      header: 'Calificación actual',
      render: (s) => (
        <span className="whitespace-nowrap text-xs">
          P1 {nota(s.parcial_1)} · P2 {nota(s.parcial_2)} · P3 {nota(s.parcial_3)} · <strong>Final {nota(s.final)}</strong>
        </span>
      ),
    },
    { key: 'estatus', header: 'Estatus', render: (s) => <EstatusBadge estatus={s.estatus} /> },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (s) =>
        s.estatus === 'PENDIENTE' || s.estatus === 'EN_REVISION' ? (
          <div className="flex justify-end gap-1">
            <Button size="sm" onClick={() => abrir(s, 'APROBADA')}><Check className="h-4 w-4" /> Aceptar</Button>
            <Button size="sm" variant="danger" onClick={() => abrir(s, 'RECHAZADA')}><X className="h-4 w-4" /> Rechazar</Button>
          </div>
        ) : (
          <span className="text-xs text-slate-500">{s.respuesta ?? '—'}</span>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Revisiones de calificación"
        descripcion="Solicitudes de los alumnos de tus grupos"
        acciones={
          <Link to="/profesor/grupos" className="btn-outline"><ClipboardList className="h-4 w-4" /> Mis grupos</Link>
        }
      />

      {aviso && <div className="mb-4"><Alert variant={aviso.tipo}>{aviso.texto}</Alert></div>}

      <Card>
        <CardBody className="flex flex-wrap items-center gap-3 border-b border-slate-100">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input pl-9" aria-label="Buscar" placeholder="Alumno, control o materia"
                   value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </div>
          <select className="input w-44" aria-label="Estatus" value={estatus} onChange={(e) => setEstatus(e.target.value)}>
            <option value="PENDIENTE">Pendientes</option>
            <option value="APROBADA">Aceptadas</option>
            <option value="RECHAZADA">Rechazadas</option>
            <option value="CANCELADA">Canceladas</option>
            <option value="">Todas</option>
          </select>
        </CardBody>

        {error ? (
          <CardBody><Alert variant="error">{error}</Alert></CardBody>
        ) : (
          <DataTable columns={columnas} data={lista} rowKey={(s) => s.id} loading={cargando}
                     emptyMessage="No hay revisiones con esos filtros" />
        )}
      </Card>

      <Modal
        open={!!accion}
        onClose={() => !procesando && setAccion(null)}
        title={accion?.estatus === 'APROBADA' ? 'Aceptar revisión' : 'Rechazar revisión'}
        footer={
          <>
            <Button variant="outline" onClick={() => setAccion(null)} disabled={procesando}>Cancelar</Button>
            <Button variant={accion?.estatus === 'APROBADA' ? 'primary' : 'danger'} onClick={confirmar} loading={procesando}>
              {accion?.estatus === 'APROBADA' ? 'Aceptar' : 'Rechazar'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {errAccion && <Alert variant="error">{errAccion}</Alert>}
          <p className="text-sm text-slate-600">
            <strong>{accion?.sol.estudiante}</strong> · {accion?.sol.grupo_materia}
          </p>
          <FormField label="Respuesta o comentario (opcional)" htmlFor="resp-rev">
            <textarea id="resp-rev" rows={3} maxLength={2000} className="input" value={respuesta}
                      onChange={(e) => setRespuesta(e.target.value)} />
          </FormField>
        </div>
      </Modal>
    </>
  );
}