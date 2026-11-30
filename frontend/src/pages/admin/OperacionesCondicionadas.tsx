import { FormEvent, ReactNode, useEffect, useId, useState } from 'react';
import { getErrorMessage } from '@/api/client';
import { Confirmacion, operacionesApi } from '@/api/operaciones.api';
import { periodosApi, PeriodoSiguiente } from '@/api/periodos.api';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  FormField,
  PageHeader,
} from '@/components/ui';
import Field from '@/components/ui/Field';
import { useAsync } from '@/hooks/useAsync';

interface CardProps {
  titulo: string;
  descripcion: string;
  confirmarTexto: string;
  /** Por qué la acción está condicionada */
  porQue: string;
  children: ReactNode;
  /** Ejecuta la operación y devuelve el mensaje de éxito. Debe lanzar error si falla. */
  ejecutar: (c: Confirmacion) => Promise<string>;
}

/** Formulario común: campos propios + motivo + contraseña + diálogo de confirmación */
function OperacionCard({ titulo, descripcion, confirmarTexto, porQue, children, ejecutar }: CardProps) {
  const uid = useId();
  const [motivo, setMotivo] = useState('');
  const [password, setPassword] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const [ejecutando, setEjecutando] = useState(false);
  const [resultado, setResultado] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  async function correr() {
    setEjecutando(true);
    setResultado(null);
    try {
      const msg = await ejecutar({ motivo: motivo.trim(), passwordConfirmacion: password });
      setResultado({ tipo: 'success', texto: msg });
      setMotivo('');
      setPassword('');
    } catch (e) {
      setResultado({ tipo: 'error', texto: getErrorMessage(e) });
    } finally {
      setEjecutando(false);
      setConfirmando(false);
    }
  }

  return (
    <Card>
      <CardHeader title={titulo} />
      <CardBody className="space-y-4">
        <p className="text-sm text-slate-600">{descripcion}</p>
        <p className="text-xs italic text-slate-500">¿Por qué está condicionada? {porQue}</p>

        <form
          onSubmit={(e) => {
            e.preventDefault(); // la validación nativa ya se ejecutó
            setConfirmando(true);
          }}
          className="space-y-4"
        >
          {children}

          <FormField label="Motivo" htmlFor={`${uid}-motivo`} hint="Mínimo 10 caracteres. Queda registrado en la auditoría.">
            <textarea
              id={`${uid}-motivo`}
              className="input"
              rows={3}
              required
              minLength={10}
              maxLength={500}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </FormField>

          <FormField label="Tu contraseña (confirmación)" htmlFor={`${uid}-pass`}>
            <input
              id={`${uid}-pass`}
              type="password"
              className="input"
              required
              maxLength={128}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </FormField>

          {resultado && <Alert variant={resultado.tipo}>{resultado.texto}</Alert>}

          <Button type="submit" variant="danger">{confirmarTexto}</Button>
        </form>
      </CardBody>

      <ConfirmDialog
        open={confirmando}
        titulo={titulo}
        mensaje="Esta operación es sensible y quedará registrada en la auditoría con tu usuario y el motivo. ¿Deseas continuar?"
        confirmarTexto="Sí, ejecutar"
        peligro
        loading={ejecutando}
        onConfirm={correr}
        onCancel={() => setConfirmando(false)}
      />
    </Card>
  );
}

function CerrarPeriodo({ onCambio }: { onCambio: () => void }) {
  const prev = useAsync(() => operacionesApi.vistaPreviaCierre());
  const p = prev.data;
  return (
    <OperacionCard
      titulo="Cerrar periodo"
      descripcion="Cierra el periodo vigente: bloquea las calificaciones, libera la carga docente, promueve +1 semestre a los alumnos inscritos y registra las materias aprobadas en su Kárdex."
      confirmarTexto="Cerrar periodo"
      porQue="Modifica semestres, grupos y Kárdex de todos los alumnos a la vez y no se puede deshacer."
      ejecutar={async (c) => {
        const r = await operacionesApi.cerrarPeriodo(c);
        onCambio();
        return `Periodo ${r.periodo} cerrado: ${r.gruposCerrados} grupo(s), ${r.profesoresLiberados} profesor(es) liberados, ${r.alumnosPromovidos} alumno(s) promovidos, ${r.materiasAlKardex} materia(s) al Kárdex (${r.materiasOmitidas} omitidas por no aprobar).`;
      }}
    >
      {p?.periodo && (
        <div className="rounded-lg border border-brand-100 bg-brand-50/50 p-3 text-sm">
          <p className="font-semibold text-brand-900">Se aplicará a {p.periodo}:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-700">
            <li>{p.gruposCerrados} grupo(s) se cerrarán</li>
            <li>{p.profesoresLiberados} profesor(es) quedarán sin esos grupos</li>
            <li>{p.alumnosPromovidos} alumno(s) subirán de semestre</li>
            <li>{p.alumnosEnSemestre12} alumno(s) ya están en semestre 12 y no suben</li>
            <li>{p.materiasAlKardex} materia(s) aprobadas pasarán al Kárdex</li>
            <li>{p.materiasOmitidas} materia(s) sin aprobar no se reflejarán</li>
            <li>{p.solicitudesCanceladas} solicitud(es) pendientes se cancelarán</li>
          </ul>
        </div>
      )}
    </OperacionCard>
  );
}

function AbrirPeriodo({
  onCambio, deshabilitado, siguiente,
}: { onCambio: () => void; deshabilitado: boolean; siguiente: PeriodoSiguiente | null }) {
  const anioActual = new Date().getFullYear();
  const ANIOS = Array.from({ length: 5 }, (_, i) => anioActual + i); // solo del año en curso en adelante
  const [tipo, setTipo] = useState<'ENE-JUN' | 'AGO-DIC'>('ENE-JUN');
  const [anio, setAnio] = useState(anioActual);
  const [cargando, setCargando] = useState(false);
  const [res, setRes] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  // Preselecciona el único periodo permitido
  useEffect(() => {
    if (siguiente) {
      setTipo(siguiente.tipo);
      setAnio(siguiente.anio);
    }
  }, [siguiente]);

  const noCoincide = !!siguiente && (siguiente.tipo !== tipo || siguiente.anio !== anio);

  async function abrir(e: FormEvent) {
    e.preventDefault();
    setCargando(true);
    setRes(null);
    try {
      const p = await periodosApi.abrir(tipo, anio);
      setRes({ tipo: 'success', texto: `Periodo abierto: ${p.etiqueta}` });
      onCambio();
    } catch (err) {
      setRes({ tipo: 'error', texto: getErrorMessage(err) });
    } finally {
      setCargando(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Abrir un nuevo periodo" />
      <CardBody>
        <form onSubmit={abrir} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Periodo" htmlFor="per-tipo">
              <select id="per-tipo" className="input" value={tipo} disabled={deshabilitado}
                      onChange={(e) => setTipo(e.target.value as 'ENE-JUN' | 'AGO-DIC')}>
                <option value="ENE-JUN">ENERO - JUNIO</option>
                <option value="AGO-DIC">AGOSTO - DICIEMBRE</option>
              </select>
            </FormField>
            <FormField label="Año" htmlFor="per-anio">
              <select id="per-anio" className="input" value={anio} disabled={deshabilitado}
                      onChange={(e) => setAnio(Number(e.target.value))}>
                {ANIOS.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </FormField>
          </div>

          {siguiente && !deshabilitado && (
            <Alert variant="info">
              Periodo permitido: <strong>{siguiente.etiqueta}</strong> (el inmediato siguiente al último registrado).
            </Alert>
          )}
          {deshabilitado && <Alert variant="info">Ya hay un periodo activo. Ciérralo para abrir uno nuevo.</Alert>}
          {noCoincide && !deshabilitado && (
            <Alert variant="error">Solo puedes abrir {siguiente?.etiqueta}. No se permiten saltos ni periodos repetidos.</Alert>
          )}
          {res && <Alert variant={res.tipo}>{res.texto}</Alert>}

          <Button type="submit" loading={cargando} disabled={deshabilitado || noCoincide}>Abrir periodo</Button>
        </form>
      </CardBody>
    </Card>
  );
}

export function CierrePeriodo() {
  const activo = useAsync(() => periodosApi.activo());
  const historial = useAsync(() => periodosApi.listar());
  const siguiente = useAsync(() => periodosApi.siguiente());

  const refrescar = () => {
    void activo.reload();
    void historial.reload();
    void siguiente.reload();
  };
  const vigente = activo.data;

  return (
    <>
      <PageHeader
        titulo="Periodo académico"
        descripcion="Apertura y cierre. El cierre requiere tu contraseña y un motivo, y queda en la auditoría"
        acciones={
          vigente ? <Badge tone="green">Periodo vigente: {vigente.etiqueta}</Badge> : <Badge tone="yellow">Sin periodo activo</Badge>
        }
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <AbrirPeriodo
          onCambio={refrescar}
          deshabilitado={!!vigente}
          siguiente={siguiente.data ?? null}
        />
        {vigente ? (
          <CerrarPeriodo key={vigente.id} onCambio={refrescar} />
        ) : (
          <Card><CardBody><p className="text-sm text-slate-600">No hay un periodo activo que cerrar.</p></CardBody></Card>
        )}
      </div>

      <Card className="mt-6">
        <CardHeader title="Historial de periodos" />
        <CardBody>
          <ul className="divide-y divide-slate-100 text-sm">
            {(historial.data ?? []).map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2">
                <span className="font-medium">{p.etiqueta}</span>
                <Badge tone={p.activo ? 'green' : 'gray'}>{p.activo ? 'Activo' : 'Cerrado'}</Badge>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </>
  );
}

function LimpiarCalificacion() {
  const [id, setId] = useState('');
  return (
    <OperacionCard
      titulo="Limpiar calificación"
      descripcion="Borra los parciales y la final de una calificación (por ejemplo, para poder retirar a un alumno de un grupo). El valor anterior queda guardado en la auditoría."
      confirmarTexto="Limpiar calificación"
      porQue="Borra notas ya capturadas. También es el paso previo para que un jefe pueda retirar a un alumno que ya tiene calificaciones."
      ejecutar={async (c) => {
        const r = await operacionesApi.limpiarCalificacion({ calificacionId: Number(id), ...c });
        setId('');
        return `${r.message} (ID ${r.id})`;
      }}
    >
      <Field
        id="op-cal"
        label="ID de la calificación"
        type="number"
        min={1}
        required
        hint="Búscalo en Audit logs (tabla calificaciones, columna registro) o en la lista de alumnos del grupo."
        value={id}
        onChange={setId}
      />
    </OperacionCard>
  );
}

export function CorreccionCalificaciones() {
  return (
    <>
      <PageHeader
        titulo="Corrección de calificaciones"
        descripcion="Acción sensible: requiere tu contraseña y un motivo, y queda registrada en la auditoría"
      />
      <div className="max-w-2xl"><LimpiarCalificacion /></div>
    </>
  );
}