import { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Tone = 'blue' | 'green' | 'yellow' | 'red' | 'gray';

const TONES: Record<Tone, string> = {
  blue: 'bg-brand-100 text-brand-800',
  green: 'bg-emerald-100 text-emerald-800',
  yellow: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-800',
  gray: 'bg-slate-100 text-slate-700',
};

export default function Badge({ tone = 'gray', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', TONES[tone])}>
      {children}
    </span>
  );
}

/** Estatus del backend (documentos, solicitudes, estudiantes) -> color y texto */
const ESTATUS: Record<string, { tone: Tone; label: string }> = {
  PENDIENTE: { tone: 'yellow', label: 'Pendiente' },
  EN_REVISION: { tone: 'blue', label: 'En revisión' },
  APROBADO: { tone: 'green', label: 'Aprobado' },
  APROBADA: { tone: 'green', label: 'Aprobada' },
  RECHAZADO: { tone: 'red', label: 'Rechazado' },
  RECHAZADA: { tone: 'red', label: 'Rechazada' },
  CANCELADA: { tone: 'gray', label: 'Cancelada' },
  ACTIVO: { tone: 'green', label: 'Activo' },
  INACTIVO: { tone: 'gray', label: 'Inactivo' },
  EGRESADO: { tone: 'blue', label: 'Egresado' },
  BAJA: { tone: 'red', label: 'Baja' },
};

export function EstatusBadge({ estatus }: { estatus: string }) {
  const e = ESTATUS[estatus] ?? { tone: 'gray' as Tone, label: estatus };
  return <Badge tone={e.tone}>{e.label}</Badge>;
}