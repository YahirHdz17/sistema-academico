import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Save, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getErrorMessage } from '@/api/client';
import { ActualizarCalificacion, calificacionesApi } from '@/api/calificaciones.api';
import { gruposApi } from '@/api/grupos.api';
import { Alert, Badge, Button, Card, DataTable, PageHeader, Spinner } from '@/components/ui';
import type { Column } from '@/components/ui';
import { NOTA_APROBATORIA } from '@/config/catalogos';
import { useAsync } from '@/hooks/useAsync';
import { cn } from '@/lib/cn';
import type { AlumnoGrupo } from '@/types/profesor';

type CampoNota = 'parcial_1' | 'parcial_2' | 'parcial_3' | 'parcial_4' | 'parcial_5';
type Campo = CampoNota | 'observaciones';
type Draft = Record<Campo, string>;

const CAMPOS_NOTA: CampoNota[] = ['parcial_1', 'parcial_2', 'parcial_3', 'parcial_4', 'parcial_5'];
const CAMPOS: Campo[] = [...CAMPOS_NOTA, 'observaciones'];

// Campo de la fila -> campo del DTO del backend
const DTO_KEY: Record<Campo, keyof ActualizarCalificacion> = {
  parcial_1: 'parcial1',
  parcial_2: 'parcial2',
  parcial_3: 'parcial3',
  parcial_4: 'parcial4',
  parcial_5: 'parcial5',
  observaciones: 'observaciones',
};

const aTexto = (v: number | null) => (v === null ? '' : String(v));

const aDraft = (a: AlumnoGrupo): Draft => ({
  parcial_1: aTexto(a.parcial_1 === null ? null : Number(a.parcial_1)),
  parcial_2: aTexto(a.parcial_2 === null ? null : Number(a.parcial_2)),
  parcial_3: aTexto(a.parcial_3 === null ? null : Number(a.parcial_3)),
  parcial_4: aTexto(a.parcial_4 === null ? null : Number(a.parcial_4)),
  parcial_5: aTexto(a.parcial_5 === null ? null : Number(a.parcial_5)),
  observaciones: a.observaciones ?? '',
});

/** Construye el borrador a partir de la fila que devuelve el backend tras guardar */
function deRespuesta(r: any, observaciones: string): Draft {
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    parcial_1: aTexto(num(r.parcial_1)),
    parcial_2: aTexto(num(r.parcial_2)),
    parcial_3: aTexto(num(r.parcial_3)),
    parcial_4: aTexto(num(r.parcial_4)),
    parcial_5: aTexto(num(r.parcial_5)),
    observaciones,
  };
}

/** Solo permite dígitos y un punto decimal (máx. 3 enteros y 2 decimales). También limpia lo pegado */
function soloNumero(v: string): string {
  let t = v.replace(/,/g, '.').replace(/[^\d.]/g, '');
  const i = t.indexOf('.');
  if (i !== -1) t = t.slice(0, i + 1) + t.slice(i + 1).replace(/\./g, '');
  const [ent, dec] = t.split('.');
  return dec === undefined ? ent.slice(0, 3) : `${ent.slice(0, 3)}.${dec.slice(0, 2)}`;
}

/** Regla: una calificación menor a 70 se convierte en 0 */
function aplicarRegla(valor: string): string {
  const t = valor.trim().replace(/,/g, '.');
  if (t === '' || t === '.') return '';
  const n = Number(t);
  if (Number.isNaN(n)) return '';
  return n < NOTA_APROBATORIA ? '0' : t;
}

/** Promedio de los parciales capturados; si alguno es 0 => 0; sin parciales => null */
function calcularFinal(d: Draft): number | null {
  const vals = CAMPOS_NOTA.map((c) => aplicarRegla(d[c]))
    .filter((v) => v !== '')
    .map(Number)
    .filter((n) => n <= 100);
  if (!vals.length) return null;
  if (vals.some((n) => n < NOTA_APROBATORIA)) return 0;
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
}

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
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return 'Solo números, máximo 2 decimales';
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
    const limpio = campo === 'observaciones' ? valor : soloNumero(valor);
    setDrafts((p) => ({ ...p, [id]: { ...p[id], [campo]: limpio } }));
    setEstado((p) => ({ ...p, [id]: {} }));
  }

  // Al salir de la casilla: < 70 pasa a 0 automáticamente
  function alSalir(id: number, campo: CampoNota) {
    setDrafts((p) => {
      if (!p[id]) return p;
      return { ...p, [id]: { ...p[id], [campo]: aplicarRegla(p[id][campo]) } };
    });
  }

  async function guardarFila(id: number): Promise<boolean> {
    const d0 = drafts[id];
    const o = original[id];
    if (!d0 || !o) return true;

    // Se aplica la regla (< 70 => 0) antes de validar y enviar
    const d: Draft = { ...d0 };
    for (const c of CAMPOS_NOTA) d[c] = aplicarRegla(d0[c]);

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
      const r = await calificacionesApi.actualizar(id, dto as ActualizarCalificacion);
      // Se sincroniza con lo que realmente quedó guardado en el servidor
      const guardado = deRespuesta(r, d.observaciones);
      setOriginal((p) => ({ ...p, [id]: guardado }));
      setDrafts((p) => ({ ...p, [id]: guardado }));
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

  const inputNota = (a: AlumnoGrupo, campo: CampoNota, etiqueta: string) => {
    const id = a.calificacion_id;
    if (id === null) return '—';
    const d = drafts[id];
    if (!d) return null;
    const err = errorNota(d[campo]);
    return (
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        maxLength={6}
        aria-label={`${etiqueta} de ${nombreCompleto(a)}`}
        title={err}
        disabled={cerrado}
        value={d[campo]}
        onChange={(e) => cambiar(id, campo, e.target.value)}
        onBlur={() => alSalir(id, campo)}
        className={cn(
          'input w-16 text-center',
          d[campo] === '0' && 'font-semibold text-red-600',
          err && 'border-red-500 focus:border-red-500 focus:ring-red-200',
        )}
      />
    );
  };

  const columnas: Column<AlumnoGrupo>[] = [
    { key: 'matricula', header: 'Matrícula' },
    { key: 'alumno', header: 'Alumno', render: (a) => <span className="font-medium">{nombreCompleto(a)}</span> },
    { key: 'parcial_1', header: 'Parcial 1', render: (a) => inputNota(a, 'parcial_1', 'Parcial 1') },
    { key: 'parcial_2', header: 'Parcial 2', render: (a) => inputNota(a, 'parcial_2', 'Parcial 2') },
    { key: 'parcial_3', header: 'Parcial 3', render: (a) => inputNota(a, 'parcial_3', 'Parcial 3') },
    { key: 'parcial_4', header: 'Parcial 4', render: (a) => inputNota(a, 'parcial_4', 'Parcial 4') },
    { key: 'parcial_5', header: 'Parcial 5', render: (a) => inputNota(a, 'parcial_5', 'Parcial 5') },
    {
      key: 'final',
      header: 'Final',
      render: (a) => {
        const id = a.calificacion_id;
        if (id === null || !drafts[id]) return '—';
        const f = calcularFinal(drafts[id]);
        if (f === null) return <Badge tone="gray">—</Badge>;
        return <Badge tone={f >= NOTA_APROBATORIA ? 'green' : 'red'}>{f.toFixed(2)}</Badge>;
      },
    },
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
          Solo números de 0 a 100 (máximo 2 decimales). Una calificación menor a {NOTA_APROBATORIA} se convierte
          en 0 automáticamente y el final queda en 0. El final es el promedio de los parciales capturados.
          Deja una celda vacía para borrar la calificación.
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