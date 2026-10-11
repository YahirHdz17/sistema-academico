import { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { auditApi } from '@/api/audit.api';
import type { CatalogoEventos } from '@/api/audit.api';
import { getErrorMessage } from '@/api/client';
import { Alert, Badge, Button, Card, CardBody, DataTable, Modal } from '@/components/ui';
import type { Column, Tone } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import type { EventoSeguridad } from '@/types/admin';
import type { Paginado } from '@/types/jefe';

interface Filtros {
  modulo: string;
  evento: string;
  desde: string;
  hasta: string;
}
const VACIOS: Filtros = { modulo: '', evento: '', desde: '', hasta: '' };

/** Color según el tipo de evento (LOGIN_OK, LOGIN_FALLIDO, BLOQUEO...) */
function tonoEvento(evento: string): Tone {
  const e = evento.toUpperCase();
  if (e.includes('FALLIDO') || e.includes('RECHAZ')) return 'red';
  if (e.includes('DESBLOQ') || e.includes('OK') || e.includes('EXITO')) return 'green';
  if (e.includes('BLOQ')) return 'yellow';
  return 'blue';
}

export default function AuditEventos() {
  const [borrador, setBorrador] = useState<Filtros>(VACIOS);
  const [filtros, setFiltros] = useState<Filtros>(VACIOS);
  const [errFiltro, setErrFiltro] = useState('');
  const [page, setPage] = useState(1);
  const [catalogo, setCatalogo] = useState<CatalogoEventos>({ eventos: [], modulos: [] });
  const [resultado, setResultado] = useState<Paginado<EventoSeguridad> | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [detalle, setDetalle] = useState<EventoSeguridad | null>(null);

  useEffect(() => {
    auditApi.catalogo().then(setCatalogo).catch(() => setCatalogo({ eventos: [], modulos: [] }));
  }, []);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError('');
    auditApi
      .eventos({
        modulo: filtros.modulo || undefined,
        evento: filtros.evento || undefined,
        desde: filtros.desde ? new Date(`${filtros.desde}T00:00:00`).toISOString() : undefined,
        hasta: filtros.hasta ? new Date(`${filtros.hasta}T23:59:59.999`).toISOString() : undefined,
        page,
        limit: 20,
      })
      .then((r) => vigente && setResultado(r))
      .catch((e) => vigente && setError(getErrorMessage(e)))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [filtros, page]);

  function aplicar() {
    if (borrador.desde && borrador.hasta && borrador.desde > borrador.hasta) {
      setErrFiltro('La fecha "desde" no puede ser posterior a "hasta"');
      return;
    }
    setErrFiltro('');
    setPage(1);
    setFiltros({ ...borrador });
  }

  function limpiar() {
    setBorrador(VACIOS);
    setFiltros(VACIOS);
    setErrFiltro('');
    setPage(1);
  }

  const set = (campo: keyof Filtros) => (valor: string) => setBorrador((f) => ({ ...f, [campo]: valor }));

  const columnas: Column<EventoSeguridad>[] = [
    { key: 'created_at', header: 'Fecha', render: (e) => <span className="whitespace-nowrap">{formatDateTime(e.created_at)}</span> },
    { key: 'evento', header: 'Evento', render: (e) => <Badge tone={tonoEvento(e.evento)}>{e.evento}</Badge> },
    { key: 'modulo', header: 'Módulo' },
    { key: 'email', header: 'Usuario', render: (e) => <span className="break-all">{e.email ?? e.usuario_id ?? '—'}</span> },
    { key: 'ip', header: 'IP' },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (e) =>
        e.detalle && Object.keys(e.detalle).length > 0 ? (
          <Button variant="ghost" size="sm" aria-label="Ver detalle" onClick={() => setDetalle(e)}>
            <Eye className="h-4 w-4" />
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <Card>
        <CardBody className="space-y-3 border-b border-slate-100">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <select className="input" aria-label="Módulo" value={borrador.modulo} onChange={(e) => set('modulo')(e.target.value)}>
              <option value="">Todos los módulos</option>
              {catalogo.modulos.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <select className="input" aria-label="Tipo de evento" value={borrador.evento} onChange={(e) => set('evento')(e.target.value)}>
              <option value="">Todos los eventos</option>
              {catalogo.eventos.map((ev) => <option key={ev} value={ev}>{ev}</option>)}
            </select>
            <input className="input" type="date" aria-label="Desde" value={borrador.desde} onChange={(e) => set('desde')(e.target.value)} />
            <input className="input" type="date" aria-label="Hasta" value={borrador.hasta} onChange={(e) => set('hasta')(e.target.value)} />
          </div>
          {errFiltro && <Alert variant="error">{errFiltro}</Alert>}
          <div className="flex gap-2">
            <Button onClick={aplicar}>Filtrar</Button>
            <Button variant="outline" onClick={limpiar}>Limpiar</Button>
          </div>
        </CardBody>

        {error ? (
          <CardBody><Alert variant="error">{error}</Alert></CardBody>
        ) : (
          <DataTable
            columns={columnas} data={resultado?.data ?? []} rowKey={(e) => e.id} loading={cargando}
            emptyMessage="No hay eventos de seguridad con esos filtros"
            pagination={
              resultado
                ? { page: resultado.page, limit: resultado.limit, total: resultado.total, onPageChange: setPage }
                : undefined
            }
          />
        )}
      </Card>

      <Modal open={!!detalle} onClose={() => setDetalle(null)} title="Detalle del evento" size="xl">
        {detalle && (
          <div className="space-y-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-slate-500">Fecha</dt><dd className="font-medium">{formatDateTime(detalle.created_at)}</dd></div>
              <div><dt className="text-slate-500">Evento</dt><dd><Badge tone={tonoEvento(detalle.evento)}>{detalle.evento}</Badge></dd></div>
              <div><dt className="text-slate-500">Módulo</dt><dd className="font-medium">{detalle.modulo ?? '—'}</dd></div>
              <div><dt className="text-slate-500">Usuario</dt><dd className="break-all font-medium">{detalle.email ?? detalle.usuario_id ?? '—'}</dd></div>
              <div><dt className="text-slate-500">IP</dt><dd className="font-medium">{detalle.ip ?? '—'}</dd></div>
            </dl>
            <pre className="max-h-72 overflow-auto rounded-lg bg-brand-950 p-3 text-xs text-brand-50">
              {JSON.stringify(detalle.detalle, null, 2)}
            </pre>
          </div>
        )}
      </Modal>
    </>
  );
}
