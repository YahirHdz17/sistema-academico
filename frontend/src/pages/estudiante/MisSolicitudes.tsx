import { FormEvent, useState } from 'react';
import { Plus } from 'lucide-react';
import { solicitudesApi } from '@/api/solicitudes.api';
import { getErrorMessage } from '@/api/client';
import {
  Alert, Button, Card, CardBody, ConfirmDialog, DataTable, EstatusBadge, FormField, Modal, PageHeader,
} from '@/components/ui';
import type { Column } from '@/components/ui';
import { etiqueta, TIPOS_SOLICITUD } from '@/config/catalogos';
import { useAsync } from '@/hooks/useAsync';
import { formatDate } from '@/lib/format';
import type { Solicitud } from '@/types/estudiante';

export default function MisSolicitudes() {
  const { data, loading, error, reload } = useAsync(() => solicitudesApi.mias());
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  // Modal "nueva solicitud"
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState(TIPOS_SOLICITUD[0].value);
  const [asunto, setAsunto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [errForm, setErrForm] = useState('');
  const [enviando, setEnviando] = useState(false);

  // Cancelar
  const [aCancelar, setACancelar] = useState<Solicitud | null>(null);
  const [cancelando, setCancelando] = useState(false);

  function abrirModal() {
    setTipo(TIPOS_SOLICITUD[0].value);
    setAsunto('');
    setDescripcion('');
    setErrForm('');
    setAbierto(true);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErrForm('');
    setEnviando(true);
    try {
      await solicitudesApi.crear({
        tipo,
        asunto: asunto.trim(),
        descripcion: descripcion.trim() || undefined,
      });
      setAbierto(false);
      setAviso({ tipo: 'success', texto: 'Solicitud enviada correctamente' });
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
    { key: 'tipo', header: 'Tipo', render: (s) => etiqueta(TIPOS_SOLICITUD, s.tipo) },
    {
      key: 'asunto',
      header: 'Asunto',
      render: (s) => (
        <div className="max-w-xs">
          <p className="font-medium">{s.asunto}</p>
          {s.descripcion && <p className="truncate text-xs text-slate-500">{s.descripcion}</p>}
        </div>
      ),
    },
    { key: 'estatus', header: 'Estatus', render: (s) => <EstatusBadge estatus={s.estatus} /> },
    {
      key: 'respuesta',
      header: 'Respuesta',
      render: (s) => <span className="text-xs text-slate-600">{s.respuesta ?? '—'}</span>,
    },
    { key: 'created_at', header: 'Creada', render: (s) => formatDate(s.created_at) },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (s) =>
        s.estatus === 'PENDIENTE' ? (
          <Button variant="outline" size="sm" onClick={() => setACancelar(s)}>Cancelar</Button>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Mis Solicitudes"
        descripcion="Da seguimiento a tus trámites"
        acciones={<Button onClick={abrirModal}><Plus className="h-4 w-4" /> Nueva solicitud</Button>}
      />

      {aviso && <div className="mb-4"><Alert variant={aviso.tipo}>{aviso.texto}</Alert></div>}

      <Card>
        {error ? (
          <CardBody><Alert variant="error">{error}</Alert></CardBody>
        ) : (
          <DataTable
            columns={columnas}
            data={data ?? []}
            rowKey={(s) => s.id}
            loading={loading}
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
            <Button type="submit" form="form-solicitud" loading={enviando}>Enviar</Button>
          </>
        }
      >
        <form id="form-solicitud" onSubmit={enviar} className="space-y-4">
          {errForm && <Alert variant="error">{errForm}</Alert>}

          <FormField label="Tipo de solicitud" htmlFor="sol-tipo">
            <select id="sol-tipo" className="input" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS_SOLICITUD.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </FormField>

          <FormField label="Asunto" htmlFor="sol-asunto" hint="Entre 3 y 200 caracteres">
            <input
              id="sol-asunto" className="input" required minLength={3} maxLength={200}
              value={asunto} onChange={(e) => setAsunto(e.target.value)}
            />
          </FormField>

          <FormField label="Descripción (opcional)" htmlFor="sol-desc">
            <textarea
              id="sol-desc" rows={4} maxLength={2000} className="input"
              value={descripcion} onChange={(e) => setDescripcion(e.target.value)}
            />
          </FormField>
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