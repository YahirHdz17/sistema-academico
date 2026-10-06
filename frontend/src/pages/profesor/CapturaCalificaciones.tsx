import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Save, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getErrorMessage } from '@/api/client';
import { ActualizarCalificacion, calificacionesApi } from '@/api/calificaciones.api';
import { gruposApi } from '@/api/grupos.api';
import { Alert, Button, Card, DataTable, PageHeader, Spinner } from '@/components/ui';
import type { Column } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { cn } from '@/lib/cn';
import type { AlumnoGrupo } from '@/types/profesor';

type Campo = 'parcial_1' | 'parcial_2' | 'parcial_3' | 'final' | 'observaciones';
type Draft = Record<Campo, string>;

const CAMPOS_NOTA: Campo[] = ['parcial_1', 'parcial_2', 'parcial_3', 'final'];
const CAMPOS: Campo[] = [...CAMPOS_NOTA, 'observaciones'];

// Campo de la fila -> campo del DTO del backend
const DTO_KEY: Record<Campo, keyof ActualizarCalificacion> = {
  parcial_1: 'parcial1',
  parcial_2: 'parcial2',
  parcial_3: 'parcial3',
  final: 'final',
  observaciones: 'observaciones',
};

const aTexto = (v: number | null) => (v === null ? '' : String(v));

const aDraft = (a: AlumnoGrupo): Draft => ({
  parcial_1: aTexto(a.parcial_1),
  parcial_2: aTexto(a.parcial_2),
  parcial_3: aTexto(a.parcial_3),
  final: aTexto(a.final),
  observaciones: a.observaciones ?? '',
});

/** Valor comparable: "85,50" y "85.5" son iguales; las observaciones se recortan */
function normalizar(campo: Campo, valor: string): string {
  const t = valor.trim();
  if (campo === 'observaciones') return t;
  const n = t.replace(',', '.');
  return n !== '' && !Number.isNaN(Number(n)) ? String(Number(n)) : n;
}

/** Misma regla que el backend: 0 a 100 con máximo 2 decimales */
function errorNota(valor: string): string | undefined {
  const t = valor.trim().replace(',', '.');
  if (t === '') return undefined;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return 'Número con máximo 2 decimales';
  if (Number(t) > 100) return 'El máximo es 100';
  return undefined;
}

const hayCambios = (d?: Draft, o?: Draft) =>
  !!d && !!o && CAMPOS.some((c) => normalizar(c, d[c]) !== normalizar(c, o[c]));

const nombreCompleto = (a: AlumnoGrupo) =>
  [a.apellido_paterno, a.apellido_materno, a.nombre].filter(Boolean).join(' ');

interface EstadoFila { saving?: boolean; error?: string }

function Contenido({ grupoId }: { grupoId: number }) {
  const { data, loading, error } = useAsync(() => gruposApi.detalle(grupoId));
  const [original, setOriginal] = useState<Record<number, Draft>>({});
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [estado, setEstado] = useState<Record<number, EstadoFila>>({});
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);
  const [guardandoTodo, setGuardandoTodo] = useState(false);

  // Al cargar los datos, se inicializan los borradores
  useEffect(() => {
    if (!data) return;
    const base: Record<number, Draft> = {};
    for (const a of data.alumnos) if (a.calificacion_id !== null) base[a.calificacion_id] = aDraft(a);
    setOriginal(base);
    setDrafts(base);
  }, [data]);

  const sucios = useMemo(
    () => Object.keys(drafts).map(Number).filter((id) => hayCambios(drafts[id], original[id])),
    [drafts, original],
  );

  // Avisa si se cierra o recarga la pestaña con cambios sin guardar
  useEffect(() => {
    if (!sucios.length) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [sucios.length]);

  function cambiar(id: number, campo: Campo, valor: string) {
    setDrafts((p) => ({ ...p, [id]: { ...p[id], [campo]: valor } }));
    setEstado((p) => ({ ...p, [id]: {} }));
  }

  async function guardarFila(id: number): Promise<boolean> {
    const d = drafts[id];
    const o = original[id];
    if (!d || !o) return true;

    if (CAMPOS_NOTA.some((c) => errorNota(d[c]))) {
      setEstado((p) => ({ ...p, [id]: { error: 'Corrige las calificaciones marcadas' } }));
      return false;
    }

    // Solo se envían los campos que cambiaron ('' => null para borrar el valor)
    const dto: Record<string, number | string | null> = {};
    for (const c of CAMPOS) {
      const n = normalizar(c, d[c]);
      if (n === normalizar(c, o[c])) continue;
      dto[DTO_KEY[c]] = n === '' ? null : c === 'observaciones' ? n : Number(n);
    }
    if (!Object.keys(dto).length) return true;

    setEstado((p) => ({ ...p, [id]: { saving: true } }));
    try {
      await calificacionesApi.actualizar(id, dto as ActualizarCalificacion);
      setOriginal((p) => ({ ...p, [id]: { ...d } }));
      setEstado((p) => ({ ...p, [id]: {} }));
      return true;
    } catch (e) {
      setEstado((p) => ({ ...p, [id]: { error: getErrorMessage(e, 'No se pudo guardar') } }));
      return false;
    }
  }

  async function guardarUna(id: number) {
    setAviso(null);
    if (await guardarFila(id)) setAviso({ tipo: 'success', texto: 'Calificación guardada' });
  }

  async function guardarTodo() {
    setAviso(null);
    setGuardandoTodo(true);
    let ok = 0;
    let fallos = 0;
    for (const id of sucios) {
      if (await guardarFila(id)) ok++;
      else fallos++;
    }
    setGuardandoTodo(false);
    setAviso(
      fallos
        ? { tipo: 'error', texto: `${ok} guardada(s) y ${fallos} con error. Revisa las filas marcadas.` }
        : { tipo: 'success', texto: `${ok} fila(s) guardada(s) correctamente` },
    );
  }

  if (loading) return <Spinner />;
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!data) return null;

  const { grupo, alumnos } = data;
  const cerrado = grupo ? !grupo.activo : false;

  const inputNota = (a: AlumnoGrupo, campo: Campo, etiqueta: string) => {
    const id = a.calificacion_id;
    if (id === null) return '—';
    const d = drafts[id];
    if (!d) return null;
    const err = errorNota(d[campo]);
    return (
      <input
        inputMode="decimal"
        aria-label={`${etiqueta} de ${nombreCompleto(a)}`}
        title={err}
        disabled={cerrado}
        value={d[campo]}
        onChange={(e) => cambiar(id, campo, e.target.value)}
        className={cn('input w-20 text-center', err && 'border-red-500 focus:border-red-500 focus:ring-red-200')}
      />
    );
  };

  const columnas: Column<AlumnoGrupo>[] = [
    { key: 'matricula', header: 'Matrícula' },
    { key: 'alumno', header: 'Alumno', render: (a) => <span className="font-medium">{nombreCompleto(a)}</span> },
    { key: 'parcial_1', header: 'Parcial 1', render: (a) => inputNota(a, 'parcial_1', 'Parcial 1') },
    { key: 'parcial_2', header: 'Parcial 2', render: (a) => inputNota(a, 'parcial_2', 'Parcial 2') },
    { key: 'parcial_3', header: 'Parcial 3', render: (a) => inputNota(a, 'parcial_3', 'Parcial 3') },
    { key: 'final', header: 'Final', render: (a) => inputNota(a, 'final', 'Final') },
    {
      key: 'observaciones',
      header: 'Observaciones',
      render: (a) => {
        const id = a.calificacion_id;
        if (id === null || !drafts[id]) return '—';
        return (
          <input
            aria-label={`Observaciones de ${nombreCompleto(a)}`}
            maxLength={500}
            disabled={cerrado}
            className="input w-56"
            value={drafts[id].observaciones}
            onChange={(e) => cambiar(id, 'observaciones', e.target.value)}
          />
        );
      },
    },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (a) => {
        const id = a.calificacion_id;
        if (id === null) return null;
        const st = estado[id];
        const sucio = hayCambios(drafts[id], original[id]);
        return (
          <div className="flex flex-col items-end gap-1">
            {sucio && (
              <Button size="sm" loading={st?.saving} disabled={guardandoTodo} onClick={() => guardarUna(id)}>
                Guardar
              </Button>
            )}
            {st?.error && <p className="max-w-[11rem] text-right text-xs text-red-600">{st.error}</p>}
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Captura de Calificaciones"
        descripcion={grupo ? `${grupo.materia} · ${grupo.clave} · ${grupo.periodo}` : `Grupo ${grupoId}`}
        acciones={
          <>
            <Link to="/profesor/grupos" className="btn-outline"><ArrowLeft className="h-4 w-4" /> Mis grupos</Link>
            <Link to={`/profesor/grupos/${grupoId}/alumnos`} className="btn-outline">
              <Users className="h-4 w-4" /> Lista
            </Link>
            <Button onClick={guardarTodo} loading={guardandoTodo} disabled={sucios.length === 0}>
              <Save className="h-4 w-4" />
              Guardar todo{sucios.length ? ` (${sucios.length})` : ''}
            </Button>
          </>
        }
      />

      <div className="mb-4 space-y-3">
        {cerrado && (
          <Alert variant="info">Este grupo está cerrado: las calificaciones son de solo lectura.</Alert>
        )}
        {aviso && <Alert variant={aviso.tipo}>{aviso.texto}</Alert>}
        <p className="text-xs text-slate-500">
          Escala de 0 a 100 (máximo 2 decimales). Deja una celda vacía para borrar la calificación.
        </p>
      </div>

      <Card>
        <DataTable
          columns={columnas}
          data={alumnos}
          rowKey={(a) => a.inscripcion_id}
          emptyMessage="Este grupo aún no tiene alumnos inscritos"
        />
      </Card>
    </>
  );
}

export default function CapturaCalificaciones() {
  const { grupoId } = useParams();
  return <Contenido key={grupoId} grupoId={Number(grupoId)} />;
}