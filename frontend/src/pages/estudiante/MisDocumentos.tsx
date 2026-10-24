import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { documentosApi } from '@/api/documentos.api';
import { getErrorMessage } from '@/api/client';
import {
  Alert, Button, Card, CardBody, CardHeader, ConfirmDialog, DataTable, EstatusBadge,
  FileUploader, FormField, PageHeader,
} from '@/components/ui';
import type { Column } from '@/components/ui';
import { etiqueta, TIPOS_DOCUMENTO } from '@/config/catalogos';
import { useAsync } from '@/hooks/useAsync';
import { formatBytes, formatDate } from '@/lib/format';
import type { Documento } from '@/types/estudiante';

export default function MisDocumentos() {
  const { data, loading, error, reload } = useAsync(() => documentosApi.mios());
  const [tipo, setTipo] = useState(TIPOS_DOCUMENTO[0].value);
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);
  const [aEliminar, setAEliminar] = useState<Documento | null>(null);
  const [eliminando, setEliminando] = useState(false);

  async function subir(archivo: File) {
    setAviso(null);
    await documentosApi.subir(archivo, tipo); // si falla, FileUploader muestra el error
    setAviso({ tipo: 'success', texto: 'Documento subido. Quedó pendiente de revisión.' });
    await reload();
  }

  async function descargar(doc: Documento) {
    try {
      await documentosApi.descargar(doc.id, doc.nombre_original);
    } catch (e) {
      setAviso({ tipo: 'error', texto: getErrorMessage(e, 'No se pudo descargar el archivo') });
    }
  }

  async function confirmarEliminar() {
    if (!aEliminar) return;
    setEliminando(true);
    try {
      await documentosApi.eliminar(aEliminar.id);
      setAviso({ tipo: 'success', texto: 'Documento eliminado' });
      setAEliminar(null);
      await reload();
    } catch (e) {
      setAviso({ tipo: 'error', texto: getErrorMessage(e) });
      setAEliminar(null);
    } finally {
      setEliminando(false);
    }
  }

  const columnas: Column<Documento>[] = [
    { key: 'tipo', header: 'Tipo', render: (d) => etiqueta([...TIPOS_DOCUMENTO, { value: 'CONSTANCIA', label: 'Constancia' }], d.tipo) },
    {
      key: 'nombre_original',
      header: 'Archivo',
      render: (d) => (
        <div>
          <p className="max-w-xs truncate font-medium">{d.nombre_original}</p>
          <p className="text-xs text-slate-500">{formatBytes(d.tamano_bytes)}</p>
        </div>
      ),
    },
    { key: 'estatus', header: 'Estatus', render: (d) => <EstatusBadge estatus={d.estatus} /> },
    {
      key: 'comentarios',
      header: 'Comentarios',
      render: (d) => <span className="text-xs text-slate-600">{d.comentarios ?? '—'}</span>,
    },
    { key: 'created_at', header: 'Subido', render: (d) => formatDate(d.created_at) },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (d) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" aria-label="Descargar" onClick={() => descargar(d)}>
            <Download className="h-4 w-4" />
          </Button>
          {d.estatus !== 'APROBADO' && (
            <Button variant="ghost" size="sm" aria-label="Eliminar" onClick={() => setAEliminar(d)}>
              <Trash2 className="h-4 w-4 text-red-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader titulo="Mis Documentos" descripcion="Sube la documentación que te solicite la escuela" />

      {aviso && <div className="mb-4"><Alert variant={aviso.tipo}>{aviso.texto}</Alert></div>}

      <Card className="mb-6">
        <CardHeader title="Subir documento" />
        <CardBody className="space-y-4">
          <div className="max-w-sm">
            <FormField label="Tipo de documento" htmlFor="tipo-doc">
              <select id="tipo-doc" className="input" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                {TIPOS_DOCUMENTO.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </FormField>
          </div>
          <FileUploader onUpload={subir} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Documentos cargados" />
        {error ? (
          <CardBody><Alert variant="error">{error}</Alert></CardBody>
        ) : (
          <DataTable
            columns={columnas}
            data={data ?? []}
            rowKey={(d) => d.id}
            loading={loading}
            emptyMessage="Todavía no has subido documentos"
          />
        )}
      </Card>

      <ConfirmDialog
        open={!!aEliminar}
        titulo="Eliminar documento"
        mensaje={<>¿Seguro que quieres eliminar <strong>{aEliminar?.nombre_original}</strong>? Esta acción no se puede deshacer.</>}
        confirmarTexto="Eliminar"
        peligro
        loading={eliminando}
        onConfirm={confirmarEliminar}
        onCancel={() => setAEliminar(null)}
      />
    </>
  );
}