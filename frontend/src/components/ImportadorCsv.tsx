import { ReactNode, useRef, useState } from 'react';
import { Download, FileUp } from 'lucide-react';
import { getErrorMessage } from '@/api/client';
import { Alert, Button, Card, CardBody, CardHeader } from '@/components/ui';

/** El body del API admite 100 kb; dejamos margen */
const MAX_BYTES = 90 * 1024;

interface Props<P> {
  titulo: string;
  descripcion: ReactNode;
  plantillaNombre: string;
  plantillaCsv: string;
  /** Llama al API con simular = true */
  vistaPrevia: (csv: string) => Promise<P>;
  renderVista: (p: P) => ReactNode;
  puedeConfirmar: (p: P) => boolean;
  etiquetaConfirmar: (p: P) => string;
  /** Llama al API con simular = false y devuelve lo que se muestra como resultado */
  confirmar: (csv: string) => Promise<ReactNode>;
  onTerminado?: () => void;
}

export default function ImportadorCsv<P>({
  titulo, descripcion, plantillaNombre, plantillaCsv, vistaPrevia, renderVista,
  puedeConfirmar, etiquetaConfirmar, confirmar, onTerminado,
}: Props<P>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState('');
  const [nombreArchivo, setNombreArchivo] = useState('');
  const [vista, setVista] = useState<P | null>(null);
  const [resultado, setResultado] = useState<ReactNode>(null);
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);

  function reiniciar() {
    setCsv('');
    setNombreArchivo('');
    setVista(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  function descargarPlantilla() {
    const blob = new Blob(['\uFEFF' + plantillaCsv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = plantillaNombre;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function elegirArchivo(file: File | undefined) {
    setError('');
    setResultado(null);
    setVista(null);
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) return setError('El archivo debe ser .csv');
    if (file.size > MAX_BYTES) return setError('El archivo es demasiado grande (máximo 90 KB)');

    setTrabajando(true);
    try {
      const texto = await file.text();
      setCsv(texto);
      setNombreArchivo(file.name);
      setVista(await vistaPrevia(texto));
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo leer el archivo'));
      reiniciar();
    } finally {
      setTrabajando(false);
    }
  }

  async function ejecutar() {
    setError('');
    setTrabajando(true);
    try {
      setResultado(await confirmar(csv));
      reiniciar();
      onTerminado?.();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <Card>
      <CardHeader title={titulo} />
      <CardBody className="space-y-4">
        <div className="text-sm text-slate-600">{descripcion}</div>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={descargarPlantilla}>
            <Download className="h-4 w-4" /> Descargar plantilla CSV
          </Button>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-800">
            <FileUp className="h-4 w-4" /> Elegir archivo CSV
            <input
              ref={inputRef} type="file" accept=".csv,text/csv" className="sr-only"
              onChange={(e) => void elegirArchivo(e.target.files?.[0])}
            />
          </label>
          {nombreArchivo && <span className="text-sm text-slate-500">{nombreArchivo}</span>}
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {resultado && <Alert variant="success">{resultado}</Alert>}

        {vista && (
          <div className="space-y-3">
            {renderVista(vista)}
            <div className="flex gap-2">
              <Button onClick={ejecutar} loading={trabajando} disabled={!puedeConfirmar(vista)}>
                {etiquetaConfirmar(vista)}
              </Button>
              <Button variant="outline" onClick={reiniciar} disabled={trabajando}>Cancelar</Button>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}