import { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { auditApi } from '@/api/audit.api';
import { getErrorMessage } from '@/api/client';
import { Alert, Badge, Button, Card, CardBody, DataTable, Modal, PageHeader } from '@/components/ui';
import type { Column } from '@/components/ui';
import type { Tone } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import AuditEventos from './AuditEventos';
import type { AccionAudit, AuditLog } from '@/types/admin';
import type { Paginado } from '@/types/jefe';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TONO: Record<AccionAudit, Tone> = { INSERT: 'green', UPDATE: 'blue', DELETE: 'red' };

/** Claves iguales a MODULOS_AUDIT del backend (audit.constants.ts) */
const MODULOS: Record<string, string> = {
  usuarios: 'Usuarios y roles',
  perfiles: 'Perfiles (estudiantes, profesores, jefes)',
  academico: 'Académico (grupos, inscripciones, materias)',
  calificaciones: 'Calificaciones',
  documentos: 'Documentos y requerimientos',
  solicitudes: 'Solicitudes',
  operaciones: 'Operaciones',
};

interface Filtros {
  modulo: string;
  tabla: string;
  accion: string;
  registroId: string;
  usuarioId: string;
  desde: string;
  hasta: string;
}
const VACIOS: Filtros = { modulo: '', tabla: '', accion: '', registroId: '', usuarioId: '', desde: '', hasta: '' };

const mostrar = (v: unknown) =>
  v === null || v === undefined ? 'null' : typeof v === 'object' ? JSON.stringify(v) : String(v);

/** Campos cuyo valor cambió entre old_data y new_data */
function cambios(a: Record<string, unknown> | null, b: Record<string, unknown> | null) {
  const claves = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  return [...claves]
    .filter((k) => JSON.stringify(a?.[k]) !== JSON.stringify(b?.[k]))
    .map((k) => ({ campo: k, antes: a?.[k], despues: b?.[k] }));
}

function Json({ titulo, datos }: { titulo: string; datos: Record<string, unknown> | null }) {
  if (!datos) return null;
  return (
    <div>
      <p className="mb-1 text-xs font-semibold uppercase text-slate-500">{titulo}</p>
      <pre className="max-h-72 overflow-auto rounded-lg bg-brand-950 p-3 text-xs text-brand-50">
        {JSON.stringify(datos, null, 2)}
      </pre>
    </div>
  );
}

function Detalle({ log }: { log: AuditLog }) {
  const dif = log.accion === 'UPDATE' ? cambios(log.old_data, log.new_data) : [];
  return (
    <div className="space-y-5">
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div><dt className="text-slate-500">Fecha</dt><dd className="font-medium">{formatDateTime(log.created_at)}</dd></div>
        <div><dt className="text-slate-500">Tabla</dt><dd className="font-medium">{log.tabla}</dd></div>
        <div><dt className="text-slate-500">Registro</dt><dd className="break-all font-medium">{log.registro_id ?? '—'}</dd></div>
        <div><dt className="text-slate-500">Acción</dt><dd><Badge tone={TONO[log.accion]}>{log.accion}</Badge></dd></div>
        <div><dt className="text-slate-500">Usuario</dt><dd className="break-all font-medium">{log.usuario_email ?? log.usuario_id ?? 'Sistema'}</dd></div>
        <div><dt className="text-slate-500">IP</dt><dd className="font-medium">{log.ip_origen ?? '—'}</dd></div>
      </dl>

      {log.accion === 'UPDATE' && (
        <div>
          <p className="mb-2 text-sm font-semibold text-brand-900">Campos modificados ({dif.length})</p>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-brand-50 text-xs uppercase text-brand-800">
                <tr><th className="px-3 py-2">Campo</th><th className="px-3 py-2">Antes</th><th className="px-3 py-2">Después</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dif.map((d) => (
                  <tr key={d.campo}>
                    <td className="px-3 py-2 font-medium">{d.campo}</td>
                    <td className="px-3 py-2 text-red-700">{mostrar(d.antes)}</td>
                    <td className="px-3 py-2 text-emerald-700">{mostrar(d.despues)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <details open={log.accion !== 'UPDATE'}>
        <summary className="cursor-pointer text-sm font-medium text-brand-700">JSON completo</summary>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <Json titulo="old_data" datos={log.old_data} />
          <Json titulo="new_data" datos={log.new_data} />
        </div>
      </details>
    </div>
  );
}

export default function AuditLogs() {
  const [vista, setVista] = useState<'cambios' | 'eventos'>('cambios');
  const [borrador, setBorrador] = useState<Filtros>(VACIOS);
  const [filtros, setFiltros] = useState<Filtros>(VACIOS);
  const [errFiltro, setErrFiltro] = useState('');
  const [page, setPage] = useState(1);
  const [tablas, setTablas] = useState<string[]>([]);
  const [resultado, setResultado] = useState<Paginado<AuditLog> | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [detalle, setDetalle] = useState<AuditLog | null>(null);

  useEffect(() => {
    auditApi.tablas().then(setTablas).catch(() => setTablas([]));
  }, []);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError('');
    auditApi
      .listar({
        modulo: filtros.modulo || undefined,
        tabla: filtros.tabla || undefined,
        accion: filtros.accion || undefined,
        registroId: filtros.registroId || undefined,
        usuarioId: filtros.usuarioId || undefined,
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
    const usuarioId = borrador.usuarioId.trim();
    if (usuarioId && !UUID.test(usuarioId)) {
      setErrFiltro('El ID de usuario debe ser un UUID válido');
      return;
    }
    if (borrador.desde && borrador.hasta && borrador.desde > borrador.hasta) {
      setErrFiltro('La fecha "desde" no puede ser posterior a "hasta"');
      return;
    }
    setErrFiltro('');
    setPage(1);
    setFiltros({ ...borrador, usuarioId, registroId: borrador.registroId.trim() });
  }

  function limpiar() {
    setBorrador(VACIOS);
    setFiltros(VACIOS);
    setErrFiltro('');
    setPage(1);
  }

  const set = (campo: keyof Filtros) => (valor: string) => setBorrador((f) => ({ ...f, [campo]: valor }));

  const columnas: Column<AuditLog>[] = [
    { key: 'created_at', header: 'Fecha', render: (l) => <span className="whitespace-nowrap">{formatDateTime(l.created_at)}</span> },
    { key: 'tabla', header: 'Tabla' },
    { key: 'registro_id', header: 'Registro', render: (l) => <span className="break-all">{l.registro_id ?? '—'}</span> },
    { key: 'accion', header: 'Acción', render: (l) => <Badge tone={TONO[l.accion]}>{l.accion}</Badge> },
    { key: 'usuario', header: 'Usuario', render: (l) => l.usuario_email ?? (l.usuario_id ? 'Usuario eliminado' : 'Sistema') },
    { key: 'ip_origen', header: 'IP' },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (l) => (
        <Button variant="ghost" size="sm" aria-label="Ver detalle" onClick={() => setDetalle(l)}>
          <Eye className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader titulo="Audit logs" descripcion="Historial de cambios y eventos de seguridad (solo lectura)" />

      <div className="mb-4 flex gap-2" role="tablist" aria-label="Tipo de registro">
        {([['cambios', 'Cambios en datos'], ['eventos', 'Eventos de seguridad']] as const).map(([clave, texto]) => (
          <Button
            key={clave} role="tab" aria-selected={vista === clave}
            variant={vista === clave ? 'primary' : 'outline'} onClick={() => setVista(clave)}
          >
            {texto}
          </Button>
        ))}
      </div>

      {vista === 'eventos' ? <AuditEventos /> : (<>
      <Card>
        <CardBody className="space-y-3 border-b border-slate-100">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            <select className="input" aria-label="Módulo" value={borrador.modulo} onChange={(e) => set('modulo')(e.target.value)}>
              <option value="">Todos los módulos</option>
              {Object.entries(MODULOS).map(([clave, texto]) => <option key={clave} value={clave}>{texto}</option>)}
            </select>
            <select className="input" aria-label="Tabla" value={borrador.tabla} onChange={(e) => set('tabla')(e.target.value)}>
              <option value="">Todas las tablas</option>
              {tablas.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select className="input" aria-label="Acción" value={borrador.accion} onChange={(e) => set('accion')(e.target.value)}>
              <option value="">Todas las acciones</option>
              <option value="INSERT">INSERT</option>
              <option value="UPDATE">UPDATE</option>
              <option value="DELETE">DELETE</option>
            </select>
            <input className="input" aria-label="ID de registro" placeholder="ID de registro" value={borrador.registroId} onChange={(e) => set('registroId')(e.target.value)} />
            <input className="input" aria-label="ID de usuario" placeholder="ID de usuario (UUID)" value={borrador.usuarioId} onChange={(e) => set('usuarioId')(e.target.value)} />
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
            columns={columnas} data={resultado?.data ?? []} rowKey={(l) => l.id} loading={cargando}
            emptyMessage="No hay registros de auditoría con esos filtros"
            pagination={
              resultado
                ? { page: resultado.page, limit: resultado.limit, total: resultado.total, onPageChange: setPage }
                : undefined
            }
          />
        )}
      </Card>

      <Modal open={!!detalle} onClose={() => setDetalle(null)} title="Detalle del registro" size="xl">
        {detalle && <Detalle log={detalle} />}
      </Modal>
      </>)}
    </>
  );
}