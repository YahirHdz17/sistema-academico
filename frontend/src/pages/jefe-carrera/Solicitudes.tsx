import { useEffect, useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { getErrorMessage } from '@/api/client';
import { SolicitudBandeja, solicitudesApi } from '@/api/solicitudes.api';
import {
  Alert, Button, Card, CardBody, DataTable, EstatusBadge, FormField, Modal, PageHeader,
} from '@/components/ui';
import type { Column } from '@/components/ui';
import { etiqueta, TIPOS_SOLICITUD } from '@/config/catalogos';
import { formatDateTime } from '@/lib/format';

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const TIPOS_BANDEJA = TIPOS_SOLICITUD.filter((t) => !['CONSTANCIA', 'REVISION_CALIFICACION'].includes(t.value));

export default function SolicitudesJefe() {
  const [estatus, setEstatus] = useState('PENDIENTE');
  const [tipo, setTipo] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<SolicitudBandeja[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  const [accion, setAccion] = useState<{ sol: SolicitudBandeja; estatus: 'APROBADA' | 'RECHAZADA' } | null>(null);
  const [respuesta, setRespuesta] = useState('');
  const [errAccion, setErrAccion] = useState('');
  const [procesando, setProcesando] = useState(false);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError('');
    solicitudesApi
      .listar({ estatus: estatus || undefined, tipo: tipo || undefined })
      .then((r) => vigente && setData(r))
      .catch((e) => vigente && setError(getErrorMessage(e)))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [estatus, tipo, tick]);

  const lista = useMemo(() => {
    const q = sinAcentos(busqueda.trim());
    return q ? data.filter((s) => sinAcentos(`${s.estudiante} ${s.matricula}`).includes(q)) : data;
  }, [data, busqueda]);

  function abrir(sol: SolicitudBandeja, est: 'APROBADA' | 'RECHAZADA') {
    setAccion({ sol, estatus: est });
    setRespuesta('');
    setErrAccion('');
  }

  async function confirmar() {
    if (!accion) return;
    setErrAccion('');
    setProcesando(true);
    try {
      const r = await solicitudesApi.resolver(accion.sol.id, accion.estatus, respuesta.trim());
      setAccion(null);
      setAviso({
        tipo: 'success',
        texto:
          accion.estatus === 'APROBADA'
            ? r.alumnoRetirado
              ? 'Solicitud aceptada. El alumno fue retirado del grupo.'
              : 'Solicitud aceptada'
            : 'Solicitud rechazada',
      });
      setTick((t) => t + 1);
    } catch (e) {
      setErrAccion(getErrorMessage(e));
    } finally {
      setProcesando(false);
    }
  }

  const columnas: Column<SolicitudBandeja>[] = [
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
    { key: 'tipo', header: 'Tipo', render: (s) => etiqueta(TIPOS_SOLICITUD, s.tipo) },
    {
      key: 'asunto',
      header: 'Detalle',
      render: (s) => (
        <div className="max-w-xs">
          <p className="font-medium">{s.asunto}</p>
          {s.grupo_materia && <p className="text-xs text-slate-500">{s.grupo_clave} · {s.grupo_materia}</p>}
          {s.descripcion && <p className="text-xs text-slate-600">{s.descripcion}</p>}
        </div>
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
      <PageHeader titulo="Solicitudes" descripcion="Trámites de los alumnos de tu carrera" />

      {aviso && <div className="mb-4"><Alert variant={aviso.tipo}>{aviso.texto}</Alert></div>}

      <Card>
        <CardBody className="flex flex-wrap items-center gap-3 border-b border-slate-100">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input pl-9" aria-label="Buscar estudiante" placeholder="Nombre o número de control"
                   value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </div>
          <select className="input w-44" aria-label="Estatus" value={estatus} onChange={(e) => setEstatus(e.target.value)}>
            <option value="PENDIENTE">Pendientes</option>
            <option value="APROBADA">Aceptadas</option>
            <option value="RECHAZADA">Rechazadas</option>
            <option value="CANCELADA">Canceladas</option>
            <option value="">Todas</option>
          </select>
          <select className="input w-52" aria-label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos los tipos</option>
            {TIPOS_BANDEJA.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </CardBody>

        {error ? (
          <CardBody><Alert variant="error">{error}</Alert></CardBody>
        ) : (
          <DataTable columns={columnas} data={lista} rowKey={(s) => s.id} loading={cargando}
                     emptyMessage="No hay solicitudes con esos filtros" />
        )}
      </Card>

      <Modal
        open={!!accion}
        onClose={() => !procesando && setAccion(null)}
        title={accion?.estatus === 'APROBADA' ? 'Aceptar solicitud' : 'Rechazar solicitud'}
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
            <strong>{accion?.sol.estudiante}</strong> · {accion && etiqueta(TIPOS_SOLICITUD, accion.sol.tipo)}
            {accion?.sol.grupo_materia && <> · {accion.sol.grupo_materia}</>}
          </p>
          {accion?.estatus === 'APROBADA' && accion.sol.tipo === 'BAJA_MATERIA' && (
            <Alert variant="info">
              Al aceptar, el alumno se retira del grupo de inmediato y se eliminan sus calificaciones de esa materia (queda registro en auditoría).
            </Alert>
          )}
          <FormField label="Respuesta o comentario (opcional)" htmlFor="resp">
            <textarea id="resp" rows={3} maxLength={2000} className="input" value={respuesta}
                      onChange={(e) => setRespuesta(e.target.value)} />
          </FormField>
        </div>
      </Modal>
    </>
  );
}