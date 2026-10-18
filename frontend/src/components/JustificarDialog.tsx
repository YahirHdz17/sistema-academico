import { FormEvent, ReactNode, useEffect, useId, useState } from 'react';
import { Alert, Button, FormField, Modal } from '@/components/ui';
import PasswordInput from '@/components/PasswordInput';

export interface Justificacion {
  motivo: string;
  passwordConfirmacion: string;
}

interface Props {
  open: boolean;
  titulo: string;
  mensaje?: ReactNode;
  /** Línea que explica por qué la acción está condicionada */
  porQue?: string;
  confirmarTexto?: string;
  peligro?: boolean;
  loading?: boolean;
  error?: string;
  /** Campos extra de la acción (por ejemplo, un select de estatus) */
  children?: ReactNode;
  onConfirm: (j: Justificacion) => void;
  onCancel: () => void;
}

/** Acción sensible: pide motivo (mín. 10 caracteres) y la contraseña de quien la ejecuta */
export default function JustificarDialog({
  open, titulo, mensaje, porQue, confirmarTexto = 'Confirmar', peligro = false,
  loading, error, children, onConfirm, onCancel,
}: Props) {
  const uid = useId();
  const [motivo, setMotivo] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (open) {
      setMotivo('');
      setPassword('');
    }
  }, [open]);

  function enviar(e: FormEvent) {
    e.preventDefault();
    onConfirm({ motivo: motivo.trim(), passwordConfirmacion: password });
  }

  return (
    <Modal
      open={open}
      onClose={() => !loading && onCancel()}
      title={titulo}
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={loading}>Cancelar</Button>
          <Button type="submit" form={`${uid}-form`} variant={peligro ? 'danger' : 'primary'} loading={loading}>
            {confirmarTexto}
          </Button>
        </>
      }
    >
      <form id={`${uid}-form`} onSubmit={enviar} className="space-y-4">
        {error && <Alert variant="error">{error}</Alert>}
        {mensaje && <div className="text-sm text-slate-600">{mensaje}</div>}
        {porQue && <p className="text-xs italic text-slate-500">¿Por qué está condicionada? {porQue}</p>}
        {children}
        <FormField label="Motivo" htmlFor={`${uid}-motivo`} hint="Mínimo 10 caracteres. Queda registrado en la auditoría.">
          <textarea
            id={`${uid}-motivo`} className="input" rows={3} required minLength={10} maxLength={500}
            value={motivo} onChange={(e) => setMotivo(e.target.value)}
          />
        </FormField>
        <FormField label="Tu contraseña (confirmación)" htmlFor={`${uid}-pass`}>
          <PasswordInput
            id={`${uid}-pass`} required maxLength={128} autoComplete="current-password"
            value={password} onChange={setPassword}
          />
        </FormField>
      </form>
    </Modal>
  );
}