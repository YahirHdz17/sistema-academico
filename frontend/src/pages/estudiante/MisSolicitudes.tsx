import { FormEvent, useMemo, useState } from 'react';
import { Download, FileCheck2, Plus } from 'lucide-react';
import { calificacionesApi } from '@/api/calificaciones.api';
import { getErrorMessage } from '@/api/client';
import { documentosApi } from '@/api/documentos.api';
import { solicitudesApi } from '@/api/solicitudes.api';
import {
  Alert, Button, Card, CardBody, ConfirmDialog, DataTable, EstatusBadge, FormField, Modal, PageHeader,
} from '@/components/ui';
import type { Column } from '@/components/ui';
import { etiqueta, TIPOS_SOLICITUD } from '@/config/catalogos';
import { useAsync } from '@/hooks/useAsync';
import { formatDate } from '@/lib/format';
import type { Solicitud } from '@/types/estudiante';

const REQUIEREN_GRUPO = ['REVISION_CALIFICACION', 'BAJA_MATERIA'];

export default function MisSolicitudes() {
  const { data, loading, error, reload } = useAsync(() => solicitudesApi.mias());
  const inscripciones = useAsync(() => calificacionesApi.mias());
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState('CONSTANCIA');
  const [grupoId, setGrupoId] = useState('');
  const [asunto, setAsunto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [errForm, setErrForm] = useState('');
  const [enviando, setEnviando] = useState(false);

  const [aCancelar, setACancelar] = useState<Solicitud | null>(null);
  const [cancelando, setCancelando] = useState(false);

  const esConstancia = tipo === 'CONSTANCIA';
  const necesitaGrupo = REQUIEREN_GRUPO.includes(tipo);

  // Baja de materia solo aplica a grupos abiertos
  const grupos = useMemo(
    () => (inscripciones.data ?? []).filter((g) => tipo !== 'BAJA_MATERIA' || g.grupo_activo),
    [inscripciones.data, tipo],
  );

  function abrirModal() {
    setTipo('CONSTANCIA');
    setGrupoId('');
    setAsunto('');
    setDescripcion('');
    setErrForm('');
    setAbierto(true);
  }

  async function descargar(id: number, nombre: string) {
    try {
      await documentosApi.descargar(id, nombre);
    } catch (e) {
      setAviso({ tipo: 'error', texto: getErrorMessage(e, 'No se pudo descargar el archivo') });
    }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErrForm('');
    setEnviando(true);
    try {
      const r = await solicitudesApi.crear({
        tipo,
        grupoId: necesitaGrupo ? Number(grupoId) : undefined,
        asunto: tipo === 'OTRA' ? asunto.trim() : undefined,
        descripcion: esConstancia ? undefined : descripcion.trim() || undefined,
      });
      setAbierto(false);
      if (esConstancia && r.documento_id) {
        await descargar(r.documento_id, r.nombre_archivo ?? 'Constancia.pdf');
        setAviso({ tipo: 'success', texto: 'Tu constancia se generó y se descargó. También puedes bajarla de nuevo desde la tabla.' });
      } else {
        setAviso({ tipo: 'success', texto: 'Solicitud enviada a tu jefe de carrera. Te avisaremos cuando la resuelva.' });
      }
      await reload();
    } catch (err) {
      setErrForm(getErrorMessage(err, 'No se pudo enviar la solicitud'));
    } finally {
      setEnviando(false);
    }
  }

  async function confirmarCancelar() {
    if (!aCancelar) return;
    setCancelando(true);
    try {
      await solicitudesApi.cancelar(aCancelar.id);
      setAviso({ tipo: 'success', texto: 'Solicitud cancelada' });
      await reload();
    } catch (err) {
      setAviso({ tipo: 'error', texto: getErrorMessage(err) });
    } finally {
      setCancelando(false);
      setACancelar(null);
    }
  }

  const columnas: Column<Solicitud>[] = [
    { key: 'tipo', header: 'Tipo', render: (s) => etiqueta(TIPOS_SOLICITUD, s.tipo === 'CAMBIO_GRUPO' ? 'BAJA_MATERIA' : s.tipo) },
    {
      key: 'asunto',
      header: 'Asunto',
      render: (s) => (
        <div className="max-w-xs">
          <p className="font-medium">{s.asunto}</p>
          {s.grupo_materia && <p className="text-xs text-slate-500">{s.grupo_clave} · {s.grupo_materia}</p>}
          {s.descripcion && <p className="truncate text-xs text-slate-500">{s.descripcion}</p>}
        </div>
      ),
    },
    { key: 'estatus', header: 'Estatus', render: (s) => <EstatusBadge estatus={s.estatus} /> },
    { key: 'respuesta', header: 'Respuesta', render: (s) => <span className="text-xs text-slate-600">{s.respuesta ?? '—'}</span> },
    { key: 'created_at', header: 'Creada', render: (s) => formatDate(s.created_at) },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (s) => (
        <div className="flex justify-end gap-1">
          {s.documento_id && (
            <Button variant="outline" size="sm" onClick={() => descargar(s.documento_id as number, `Constancia_${s.id}.pdf`)}>
              <Download className="h-4 w-4" /> PDF
            </Button>
          )}
          {s.estatus === 'PENDIENTE' && (
            <Button variant="outline" size="sm" onClick={() => setACancelar(s)}>Cancelar</Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Mis Solicitudes"
        descripcion="Genera tu constancia o envía trámites a tu jefe de carrera"
        acciones={<Button onClick={abrirModal}><Plus className="h-4 w-4" /> Nueva solicitud</Button>}
      />

      {aviso && <div className="mb-4"><Alert variant={aviso.tipo}>{aviso.texto}</Alert></div>}

      <Card>
        {error ? (
          <CardBody><Alert variant="error">{error}</Alert></CardBody>
        ) : (
          <DataTable
            columns={columnas} data={data ?? []} rowKey={(s) => s.id} loading={loading}
            emptyMessage="No has creado solicitudes"
          />
        )}
      </Card>

      <Modal
        open={abierto}
        onClose={() => !enviando && setAbierto(false)}
        title="Nueva solicitud"
        footer={
          <>
            <Button variant="outline" onClick={() => setAbierto(false)} disabled={enviando}>Cancelar</Button>
            <Button type="submit" form="form-solicitud" loading={enviando}>
              {esConstancia ? 'Generar constancia' : 'Enviar'}
            </Button>
          </>
        }
      >
        <form id="form-solicitud" onSubmit={enviar} className="space-y-4">
          {errForm && <Alert variant="error">{errForm}</Alert>}

          <FormField label="Tipo de solicitud" htmlFor="sol-tipo">
            <select id="sol-tipo" className="input" value={tipo} onChange={(e) => { setTipo(e.target.value); setGrupoId(''); }}>
              {TIPOS_SOLICITUD.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </FormField>

          {esConstancia && (
            <Alert variant="info">
              <span className="flex items-start gap-2">
                <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0" />
                Se genera al instante en PDF con tu nombre, número de control, semestre, carrera y periodo, y se descarga automáticamente.
              </span>
            </Alert>
          )}

          {necesitaGrupo && (
            <FormField
              label="Materia" htmlFor="sol-grupo"
              hint={grupos.length === 0 && !inscripciones.loading ? 'No tienes materias disponibles para este trámite' : undefined}
            >
              <select id="sol-grupo" className="input" required value={grupoId} onChange={(e) => setGrupoId(e.target.value)}>
                <option value="">Selecciona una materia…</option>
                {grupos.map((g) => (
                  <option key={g.grupo_id} value={g.grupo_id}>{g.periodo} · {g.clave} · {g.materia}</option>
                ))}
              </select>
            </FormField>
          )}

          {tipo === 'BAJA_MATERIA' && (
            <Alert variant="info">Si tu jefe de carrera la acepta, serás retirado del grupo de inmediato.</Alert>
          )}

          {tipo === 'REVISION_CALIFICACION' && (
            <Alert variant="info">La solicitud se enviará al profesor del grupo que elijas, quien podrá aceptarla o rechazarla.</Alert>
          )}

          {tipo === 'OTRA' && (
            <FormField label="Asunto" htmlFor="sol-asunto" hint="Entre 3 y 200 caracteres">
              <input id="sol-asunto" className="input" required minLength={3} maxLength={200}
                     value={asunto} onChange={(e) => setAsunto(e.target.value)} />
            </FormField>
          )}

          {!esConstancia && (
            <FormField label="Descripción o motivo (opcional)" htmlFor="sol-desc">
              <textarea id="sol-desc" rows={4} maxLength={2000} className="input"
                        value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
            </FormField>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={!!aCancelar}
        titulo="Cancelar solicitud"
        mensaje={<>¿Cancelar la solicitud <strong>{aCancelar?.asunto}</strong>?</>}
        confirmarTexto="Sí, cancelar"
        peligro
        loading={cancelando}
        onConfirm={confirmarCancelar}
        onCancel={() => setACancelar(null)}
      />
    </>
  );
}