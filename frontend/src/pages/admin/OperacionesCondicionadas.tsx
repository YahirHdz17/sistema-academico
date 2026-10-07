import { ReactNode, useId, useState } from 'react';
import { getErrorMessage } from '@/api/client';
import { Confirmacion, operacionesApi } from '@/api/operaciones.api';
import { Alert, Button, Card, CardBody, CardHeader, ConfirmDialog, FormField, PageHeader } from '@/components/ui';
import Field from '@/components/ui/Field';
import UserPicker from '@/components/UserPicker';

interface CardProps {
  titulo: string;
  descripcion: string;
  confirmarTexto: string;
  children: ReactNode;
  /** Ejecuta la operación y devuelve el mensaje de éxito. Debe lanzar error si falla. */
  ejecutar: (c: Confirmacion) => Promise<string>;
}

/** Formulario común: campos propios + motivo + contraseña + diálogo de confirmación */
function OperacionCard({ titulo, descripcion, confirmarTexto, children, ejecutar }: CardProps) {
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
              id={`${uid}-motivo`} className="input" rows={3} required minLength={10} maxLength={500}
              value={motivo} onChange={(e) => setMotivo(e.target.value)}
            />
          </FormField>

          <FormField label="Tu contraseña (confirmación)" htmlFor={`${uid}-pass`}>
            <input
              id={`${uid}-pass`} type="password" className="input" required maxLength={128}
              autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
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

function CerrarPeriodo() {
  const [periodo, setPeriodo] = useState('');
  return (
    <OperacionCard
      titulo="Cerrar periodo"
      descripcion="Cierra todos los grupos activos del periodo indicado: dejan de aceptar inscripciones y los profesores ya no podrán editar sus calificaciones (si aplicaste el ajuste opcional de la Parte 7). Un jefe de carrera puede reabrir grupos individuales."
      confirmarTexto="Cerrar periodo"
      ejecutar={async (c) => {
        const r = await operacionesApi.cerrarPeriodo({ periodo: periodo.trim(), ...c });
        setPeriodo('');
        return `Periodo ${r.periodo} cerrado: ${r.gruposCerrados} grupo(s) afectado(s)`;
      }}
    >
      <Field
        id="op-periodo" label="Periodo" required placeholder="ENE-JUN 2026" pattern="^(ENE-JUN|AGO-DIC) \d{4}$"
        title="Formato ENE-JUN AAAA o AGO-DIC AAAA" hint="Formato ENE-JUN AAAA o AGO-DIC AAAA (ej. ENE-JUN 2026)"
        value={periodo} onChange={setPeriodo}
      />
    </OperacionCard>
  );
}

function LimpiarCalificacion() {
  const [id, setId] = useState('');
  return (
    <OperacionCard
      titulo="Limpiar calificación"
      descripcion="Borra los parciales y la final de una calificación (por ejemplo, para poder retirar a un alumno de un grupo). El valor anterior queda guardado en la auditoría."
      confirmarTexto="Limpiar calificación"
      ejecutar={async (c) => {
        const r = await operacionesApi.limpiarCalificacion({ calificacionId: Number(id), ...c });
        setId('');
        return `${r.message} (ID ${r.id})`;
      }}
    >
      <Field
        id="op-cal" label="ID de la calificación" type="number" min={1} required
        hint="Búscalo en Audit logs (tabla calificaciones, columna registro) o en la lista de alumnos del grupo."
        value={id} onChange={setId}
      />
    </OperacionCard>
  );
}

function ReiniciarPassword() {
  const [usuarioId, setUsuarioId] = useState('');
  const [nueva, setNueva] = useState('');
  const [pickerKey, setPickerKey] = useState(0);
  return (
    <OperacionCard
      titulo="Reiniciar contraseña"
      descripcion="Asigna una contraseña nueva a un usuario y cierra todas sus sesiones. Compártela con él por un canal seguro."
      confirmarTexto="Reiniciar contraseña"
      ejecutar={async (c) => {
        if (!usuarioId) throw new Error('Selecciona un usuario');
        const r = await operacionesApi.reiniciarPassword({ usuarioId, nuevaPassword: nueva, ...c });
        setUsuarioId('');
        setNueva('');
        setPickerKey((k) => k + 1);
        return `${r.message}: ${r.email}`;
      }}
    >
      <FormField label="Usuario" htmlFor="op-user">
        <UserPicker key={pickerKey} id="op-user" onChange={(u) => setUsuarioId(u?.id ?? '')} />
      </FormField>
      <Field
        id="op-nueva" label="Nueva contraseña" type="password" required minLength={8} maxLength={128}
        autoComplete="new-password" hint="Mínimo 8 caracteres" value={nueva} onChange={setNueva}
      />
    </OperacionCard>
  );
}

export default function OperacionesCondicionadas() {
  return (
    <>
      <PageHeader
        titulo="Operaciones condicionadas"
        descripcion="Acciones sensibles: requieren tu contraseña y un motivo, y quedan registradas en la auditoría"
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <CerrarPeriodo />
        <LimpiarCalificacion />
        <ReiniciarPassword />
      </div>
    </>
  );
}