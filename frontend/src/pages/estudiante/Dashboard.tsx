import { ReactNode } from 'react';
import { BookOpen, FileClock, Inbox, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { estudiantesApi } from '@/api/estudiantes.api';
import { Alert, Card, CardBody, CardHeader, EstatusBadge, PageHeader, Spinner } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';

function Stat({ icon, label, valor, to }: { icon: ReactNode; label: string; valor: string | number; to: string }) {
  return (
    <Link to={to} className="card flex items-center gap-4 p-5 transition-shadow hover:shadow-md">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
        {icon}
      </span>
      <div>
        <p className="text-2xl font-bold text-brand-900">{valor}</p>
        <p className="text-sm text-slate-500">{label}</p>
      </div>
    </Link>
  );
}

export default function Dashboard() {
  const { data, loading, error } = useAsync(() => estudiantesApi.miResumen());

  if (loading) return <Spinner />;
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!data) return null;

  return (
    <>
      <PageHeader
        titulo={`Hola, ${data.nombre}`}
        descripcion="Este es el resumen de tu situación académica"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat to="/estudiante/kardex" icon={<TrendingUp />} label="Promedio general"
              valor={data.promedio !== null ? data.promedio.toFixed(1) : '—'} />
        <Stat to="/estudiante/kardex" icon={<BookOpen />} label="Materias en curso"
              valor={data.materias_cursando} />
        <Stat to="/estudiante/documentos" icon={<FileClock />} label="Documentos pendientes"
              valor={data.documentos_pendientes} />
        <Stat to="/estudiante/solicitudes" icon={<Inbox />} label="Solicitudes abiertas"
              valor={data.solicitudes_abiertas} />
      </div>

      <Card className="mt-6">
        <CardHeader title="Datos del estudiante" />
        <CardBody>
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="text-slate-500">Matrícula</dt><dd className="font-medium">{data.matricula}</dd></div>
            <div><dt className="text-slate-500">Carrera</dt><dd className="font-medium">{data.carrera}</dd></div>
            <div><dt className="text-slate-500">Semestre</dt><dd className="font-medium">{data.semestre}°</dd></div>
            <div><dt className="text-slate-500">Estatus</dt><dd><EstatusBadge estatus={data.estatus} /></dd></div>
          </dl>
        </CardBody>
      </Card>
    </>
  );
}