import { useMemo } from 'react';
import { calificacionesApi } from '@/api/calificaciones.api';
import { Alert, Badge, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, Spinner } from '@/components/ui';
import type { Column } from '@/components/ui';
import { NOTA_APROBATORIA } from '@/config/catalogos';
import { useAsync } from '@/hooks/useAsync';
import type { CalificacionKardex } from '@/types/estudiante';

const nota = (v: number | null) => (v === null ? '—' : v.toFixed(1));

const columnas: Column<CalificacionKardex>[] = [
  { key: 'clave', header: 'Clave' },
  { key: 'materia', header: 'Materia' },
  { key: 'parcial_1', header: 'Parcial 1', render: (r) => nota(r.parcial_1) },
  { key: 'parcial_2', header: 'Parcial 2', render: (r) => nota(r.parcial_2) },
  { key: 'parcial_3', header: 'Parcial 3', render: (r) => nota(r.parcial_3) },
  { key: 'parcial_4', header: 'Parcial 4', render: (r) => nota(r.parcial_4) },
  { key: 'parcial_5', header: 'Parcial 5', render: (r) => nota(r.parcial_5) },
  {
    key: 'final',
    header: 'Final',
    render: (r) =>
      r.en_curso ? (
        <Badge tone="blue">En curso</Badge>
      ) : r.final === null ? (
        <Badge tone="gray">Sin captura</Badge>
      ) : (
        <Badge tone="green">{r.final.toFixed(1)}</Badge>
      ),
  },
  { key: 'observaciones', header: 'Observaciones' },
];

export default function Kardex() {
  const { data, loading, error } = useAsync(() => calificacionesApi.mias());

  const { porPeriodo, promedio } = useMemo(() => {
    const filas = data ?? [];
    const mapa = new Map<string, CalificacionKardex[]>();
    for (const f of filas) mapa.set(f.periodo, [...(mapa.get(f.periodo) ?? []), f]);
    // El promedio solo cuenta materias ya aprobadas (Kárdex oficial), no las que están en curso
    const finales = filas.filter((f) => !f.en_curso && f.final !== null).map((f) => f.final as number);
    return {
      porPeriodo: [...mapa.entries()], // el backend ya ordena por periodo descendente
      promedio: finales.length ? finales.reduce((a, b) => a + b, 0) / finales.length : null,
    };
  }, [data]);

  if (loading) return <Spinner />;
  if (error) return <Alert variant="error">{error}</Alert>;

  return (
    <>
      <PageHeader
        titulo="Mi Kárdex"
        descripcion={`Materias aprobadas y las que cursas actualmente · aprobatoria: ${NOTA_APROBATORIA}`}
        acciones={
          promedio !== null ? (
            <Badge tone="blue">Promedio general: {promedio.toFixed(1)}</Badge>
          ) : undefined
        }
      />

      {porPeriodo.length === 0 ? (
        <Card><EmptyState mensaje="Aún no tienes materias aprobadas ni cursando" /></Card>
      ) : (
        <div className="space-y-6">
          {porPeriodo.map(([periodo, filas]) => (
            <Card key={periodo}>
              <CardHeader title={`Periodo ${periodo}`} />
              <CardBody className="p-0">
                <DataTable
                  columns={columnas}
                  data={filas}
                  rowKey={(r) => `${r.periodo}-${r.clave}`}
                />
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}