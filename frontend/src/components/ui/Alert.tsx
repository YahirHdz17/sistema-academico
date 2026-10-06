import { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'error' | 'success' | 'info';

const STYLES: Record<Variant, string> = {
  error: 'border-red-200 bg-red-50 text-red-700',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  info: 'border-brand-200 bg-brand-50 text-brand-800',
};

export default function Alert({ variant = 'info', children }: { variant?: Variant; children: ReactNode }) {
  return (
    <div role="alert" className={cn('rounded-lg border px-3 py-2 text-sm', STYLES[variant])}>
      {children}
    </div>
  );
}