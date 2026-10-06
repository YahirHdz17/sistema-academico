import { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import Button from './Button';
import EmptyState from './EmptyState';
import Spinner from './Spinner';

export interface Column<T> {
  key: string;
  header: string;
  /** Si se omite, muestra row[key] */
  render?: (row: T) => ReactNode;
  className?: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  onPageChange: (page: number) => void;
}

interface Props<T> {
  columns: Column<T>[];
  data: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  emptyMessage?: string;
  pagination?: Pagination;
}

export default function DataTable<T>({
  columns, data, rowKey, loading, emptyMessage = 'No hay registros para mostrar', pagination,
}: Props<T>) {
  if (loading) return <Spinner />;
  if (!data.length) return <EmptyState mensaje={emptyMessage} />;

  const celda = (row: T, col: Column<T>): ReactNode => {
    if (col.render) return col.render(row);
    const valor = (row as Record<string, unknown>)[col.key];
    return valor === null || valor === undefined || valor === '' ? '—' : (valor as ReactNode);
  };

  const totalPaginas = pagination ? Math.max(1, Math.ceil(pagination.total / pagination.limit)) : 1;

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-brand-50 text-xs uppercase tracking-wide text-brand-800">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={cn('whitespace-nowrap px-4 py-3 font-semibold', c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-slate-50">
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-4 py-3 text-slate-700', c.className)}>
                    {celda(row, c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pagination && (
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
          <span>
            Página {pagination.page} de {totalPaginas} · {pagination.total} registros
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline" size="sm" aria-label="Página anterior"
              disabled={pagination.page <= 1}
              onClick={() => pagination.onPageChange(pagination.page - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline" size="sm" aria-label="Página siguiente"
              disabled={pagination.page >= totalPaginas}
              onClick={() => pagination.onPageChange(pagination.page + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}