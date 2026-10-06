import { useMemo, useState } from 'react';
import { ClipboardList, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { gruposApi } from '@/api/grupos.api';
import { Alert, Badge, Card, EmptyState, FormField, PageHeader, Spinner } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';

export default function MisGrupos() {
  const { data, loading, error } = useAsync(() => gruposApi.misGrupos());
  const [periodo, setPeriodo] = useState('');

  const periodos = useMemo(() => [...new Set((data ?? []).map((g) => g.periodo))], [data]);
  const lista = useMemo(
    () => (data ?? []).filter((g) => !periodo || g.periodo === periodo),
    [data, periodo],
  );

  if (loading) return <Spinner />;
  if (error) return <Alert variant="error">{error}</Alert>;

  return (
    <>
      <PageHeader
        titulo="Mis Grupos"
        descripcion="Grupos que tienes asignados"
        acciones={
          periodos.length > 1 ? (
            <div className="w-44">
              <FormField label="" htmlFor="f-periodo">
                <select id="f-periodo" className="input" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
                  <option value="">Todos los periodos</option>
                  {periodos.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </FormField>
            </div>
          ) : undefined
        }
      />

      {lista.length === 0 ? (
        <Card><EmptyState mensaje="No tienes grupos asignados" /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {lista.map((g) => (
            <div key={g.id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-brand-900">{g.materia}</h2>
                  <p className="text-sm text-slate-500">{g.clave} · {g.carrera}</p>
                </div>
                <Badge tone={g.activo ? 'green' : 'gray'}>{g.activo ? 'Activo' : 'Cerrado'}</Badge>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-slate-500">Periodo</dt><dd className="font-medium">{g.periodo}</dd></div>
                <div>
                  <dt className="text-slate-500">Inscritos</dt>
                  <dd className="font-medium">{g.inscritos} / {g.cupo_maximo}</dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-wrap gap-2">
                <Link to={`${g.id}/alumnos`} className="btn-outline">
                  <Users className="h-4 w-4" /> Alumnos
                </Link>
                <Link to={`${g.id}/calificaciones`} className="btn-primary">
                  <ClipboardList className="h-4 w-4" /> Calificaciones
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}