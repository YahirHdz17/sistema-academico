import { useMemo, useState } from 'react';
import { ArrowLeft, ClipboardList, Search } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { gruposApi } from '@/api/grupos.api';
import { Alert, Badge, Card, CardBody, DataTable, PageHeader, Spinner } from '@/components/ui';
import type { Column } from '@/components/ui';
import { NOTA_APROBATORIA } from '@/config/catalogos';
import { useAsync } from '@/hooks/useAsync';
import type { AlumnoGrupo } from '@/types/profesor';

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nota = (v: number | null) => (v === null ? '—' : v.toFixed(1));
const nombreCompleto = (a: AlumnoGrupo) =>
  [a.apellido_paterno, a.apellido_materno, a.nombre].filter(Boolean).join(' ');

function Stat({ label, valor }: { label: string; valor: string | number }) {
  return (
    <div className="card p-4">
      <p className="text-2xl font-bold text-brand-900">{valor}</p>
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  );
}

const columnas: Column<AlumnoGrupo>[] = [
  { key: 'matricula', header: 'Matrícula' },
  { key: 'alumno', header: 'Alumno', render: (a) => <span className="font-medium">{nombreCompleto(a)}</span> },
  { key: 'email', header: 'Correo' },
  { key: 'parcial_1', header: 'P1', render: (a) => nota(a.parcial_1) },
  { key: 'parcial_2', header: 'P2', render: (a) => nota(a.parcial_2) },
  { key: 'parcial_3', header: 'P3', render: (a) => nota(a.parcial_3) },
    { key: 'parcial_4', header: 'P4', render: (a) => nota(a.parcial_4) },
  { key: 'parcial_5', header: 'P5', render: (a) => nota(a.parcial_5) },
  {
    key: 'final',
    header: 'Final',
    render: (a) =>
      a.final === null ? (
        <Badge tone="gray">Sin captura</Badge>
      ) : (
        <Badge tone={a.final >= NOTA_APROBATORIA ? 'green' : 'red'}>{a.final.toFixed(1)}</Badge>
      ),
  },
];

function Contenido({ grupoId }: { grupoId: number }) {
  const { data, loading, error } = useAsync(() => gruposApi.detalle(grupoId));
  const [busqueda, setBusqueda] = useState('');

  const alumnos = data?.alumnos;
  const filtrados = useMemo(() => {
    const q = sinAcentos(busqueda.trim());
    if (!q) return alumnos ?? [];
    return (alumnos ?? []).filter((a) => sinAcentos(`${a.matricula} ${nombreCompleto(a)} ${a.email}`).includes(q));
  }, [alumnos, busqueda]);

  const stats = useMemo(() => {
    const lista = alumnos ?? [];
    const finales = lista.filter((a) => a.final !== null).map((a) => a.final as number);
    return {
      total: lista.length,
      conFinal: finales.length,
      promedio: finales.length ? finales.reduce((x, y) => x + y, 0) / finales.length : null,
      aprobados: finales.filter((f) => f >= NOTA_APROBATORIA).length,
    };
  }, [alumnos]);

  if (loading) return <Spinner />;
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!data) return null;

  const { grupo } = data;

  return (
    <>
      <PageHeader
        titulo="Lista de Alumnos"
        descripcion={grupo ? `${grupo.materia} · ${grupo.clave} · ${grupo.periodo}` : `Grupo ${grupoId}`}
        acciones={
          <>
            <Link to="/profesor/grupos" className="btn-outline"><ArrowLeft className="h-4 w-4" /> Mis grupos</Link>
            <Link to={`/profesor/grupos/${grupoId}/calificaciones`} className="btn-primary">
              <ClipboardList className="h-4 w-4" /> Capturar calificaciones
            </Link>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Alumnos inscritos" valor={stats.total} />
        <Stat label="Con calificación final" valor={stats.conFinal} />
        <Stat label="Promedio del grupo" valor={stats.promedio !== null ? stats.promedio.toFixed(1) : '—'} />
        <Stat label={`Aprobados (≥ ${NOTA_APROBATORIA})`} valor={stats.aprobados} />
      </div>

      <Card>
        <CardBody className="border-b border-slate-100">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              className="input pl-9"
              placeholder="Buscar por nombre, matrícula o correo"
              aria-label="Buscar alumno"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
        </CardBody>
        <DataTable
          columns={columnas}
          data={filtrados}
          rowKey={(a) => a.inscripcion_id}
          emptyMessage={busqueda ? 'Ningún alumno coincide con la búsqueda' : 'Este grupo aún no tiene alumnos'}
        />
      </Card>
    </>
  );
}

export default function ListaAlumnos() {
  const { grupoId } = useParams();
  // key: si cambia el grupo en la URL, el componente se reinicia y vuelve a cargar
  return <Contenido key={grupoId} grupoId={Number(grupoId)} />;
}