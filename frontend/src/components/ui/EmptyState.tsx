import { Inbox } from 'lucide-react';
import { ReactNode } from 'react';

export default function EmptyState({ mensaje, accion }: { mensaje: string; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
      <Inbox className="h-10 w-10 text-brand-200" />
      <p className="text-sm text-slate-500">{mensaje}</p>
      {accion}
    </div>
  );
}