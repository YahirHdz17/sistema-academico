import { ReactNode } from 'react';
import Button from './Button';
import Modal from './Modal';

interface Props {
  open: boolean;
  titulo: string;
  mensaje: ReactNode;
  confirmarTexto?: string;
  peligro?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  open, titulo, mensaje, confirmarTexto = 'Confirmar', peligro = false, loading, onConfirm, onCancel,
}: Props) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={titulo}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={loading}>Cancelar</Button>
          <Button variant={peligro ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmarTexto}
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">{mensaje}</p>
    </Modal>
  );
}