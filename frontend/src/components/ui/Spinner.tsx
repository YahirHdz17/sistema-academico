import { Loader2 } from 'lucide-react';

export default function Spinner({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
      <Loader2 className="h-5 w-5 animate-spin text-brand-700" />
      {texto}
    </div>
  );
}