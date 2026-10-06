import { DragEvent, useRef, useState } from 'react';
import { FileText, Trash2, UploadCloud } from 'lucide-react';
import { getErrorMessage } from '@/api/client';
import { cn } from '@/lib/cn';
import { formatBytes } from '@/lib/format';
import Alert from './Alert';
import Button from './Button';

interface Props {
  /** Se ejecuta al pulsar "Subir". Debe lanzar error si falla. */
  onUpload: (file: File) => Promise<void>;
  maxSizeMB?: number;
  disabled?: boolean;
}

// Mismos tipos y límite que el backend (PDF, JPG, PNG, 10 MB)
const TIPOS = ['application/pdf', 'image/jpeg', 'image/png'];

export default function FileUploader({ onUpload, maxSizeMB = 10, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [arrastrando, setArrastrando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);

  function elegir(file: File | undefined) {
    setError('');
    if (!file) return;
    if (!TIPOS.includes(file.type)) {
      setError('Solo se permiten archivos PDF, JPG o PNG');
      return;
    }
    if (file.size > maxSizeMB * 1024 * 1024) {
      setError(`El archivo supera el límite de ${maxSizeMB} MB`);
      return;
    }
    setArchivo(file);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setArrastrando(false);
    if (!disabled) elegir(e.dataTransfer.files?.[0]);
  }

  async function subir() {
    if (!archivo) return;
    setSubiendo(true);
    setError('');
    try {
      await onUpload(archivo);
      setArchivo(null);
      if (inputRef.current) inputRef.current.value = '';
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo subir el archivo'));
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={onDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed',
          'px-6 py-8 text-center transition-colors',
          arrastrando ? 'border-brand-500 bg-brand-50' : 'border-brand-200 bg-white hover:bg-brand-50',
          disabled && 'cursor-not-allowed opacity-60',
        )}
      >
        <UploadCloud className="h-9 w-9 text-brand-600" />
        <p className="text-sm font-medium text-brand-900">
          Arrastra un archivo aquí o <span className="text-brand-700 underline">selecciónalo</span>
        </p>
        <p className="text-xs text-slate-500">PDF, JPG o PNG · máximo {maxSizeMB} MB</p>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          className="hidden"
          disabled={disabled}
          onChange={(e) => elegir(e.target.files?.[0])}
        />
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {archivo && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="h-5 w-5 shrink-0 text-brand-600" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-800">{archivo.name}</p>
              <p className="text-xs text-slate-500">{formatBytes(archivo.size)}</p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="ghost" size="sm" aria-label="Quitar archivo" onClick={() => setArchivo(null)} disabled={subiendo}>
              <Trash2 className="h-4 w-4" />
            </Button>
            <Button size="sm" onClick={subir} loading={subiendo}>Subir</Button>
          </div>
        </div>
      )}
    </div>
  );
}