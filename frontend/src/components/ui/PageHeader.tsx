import { ReactNode } from 'react';

interface Props {
  titulo: string;
  descripcion?: string;
  acciones?: ReactNode;
}

export default function PageHeader({ titulo, descripcion, acciones }: Props) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-brand-900">{titulo}</h1>
        {descripcion && <p className="mt-1 text-sm text-slate-500">{descripcion}</p>}
      </div>
      {acciones && <div className="flex items-center gap-2">{acciones}</div>}
    </div>
  );
}