import { useEffect, useState } from 'react';
import { KeyRound, LockOpen } from 'lucide-react';
import { getErrorMessage } from '@/api/client';
import { CuentaBloqueada, operacionesApi } from '@/api/operaciones.api';
import { Alert, Badge, Button, Card, CardBody, DataTable, PageHeader } from '@/components/ui';
import type { Column } from '@/components/ui';
import JustificarDialog, { Justificacion } from '@/components/JustificarDialog';
import { useAsync } from '@/hooks/useAsync';
import { formatDateTime } from '@/lib/format';

type Accion = { tipo: 'desbloquear' | 'restablecer'; cuenta: CuentaBloqueada };

const nombre = (c: CuentaBloqueada) =>
  [c.nombre, c.apellido_paterno, c.apellido_materno].filter(Boolean).join(' ');

export default function CuentasBloqueadas() {
  const { data, loading, error, reload } = useAsync(() => operacionesApi.cuentasBloqueadas());
  const [accion, setAccion] = useState<Accion | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [errAccion, setErrAccion] = useState('');
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  // El bloqueo dura 30 min: se refresca la lista cada 30 s
  useEffect(() => {
    const t = setInterval(() => void reload(), 30_000);
    return () => clearInterval(t);
  }, [reload]);

  async function ejecutar(j: Justificacion) {
    if (!accion) return;
    setProcesando(true);
    setErrAccion('');
    try {
      const dto = { usuarioId: accion.cuenta.id, ...j };
      const r =
        accion.tipo === 'desbloquear'
          ? await operacionesApi.desbloquear(dto)
          : await operacionesApi.reiniciarPassword(dto);
      setAviso({ tipo: 'success', texto: `${r.message}: ${r.email}` });
      setAccion(null);
      await reload();
    } catch (e) {
      setErrAccion(getErrorMessage(e));
    } finally {
      setProcesando(false);
    }
  }

  const columnas: Column<CuentaBloqueada>[] = [
    {
      key: 'nombre',
      header: 'Usuario',
      render: (c) => (
        <div>
          <p className="font-medium">{nombre(c)}</p>
          <p className="text-xs text-slate-500">{c.email}</p>
        </div>
      ),
    },
    { key: 'roles', header: 'Rol' },
    {
      key: 'bloqueado_hasta',
      header: 'Bloqueada hasta',
      render: (c) => <Badge tone="yellow">{formatDateTime(c.bloqueado_hasta)}</Badge>,
    },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (c) => (
        <div className="flex justify-end gap-1">
          <Button variant="outline" size="sm" onClick={() => { setErrAccion(''); setAccion({ tipo: 'desbloquear', cuenta: c }); }}>
            <LockOpen className="h-4 w-4" /> Desbloquear
          </Button>
          <Button variant="outline" size="sm" onClick={() => { setErrAccion(''); setAccion({ tipo: 'restablecer', cuenta: c }); }}>
            <KeyRound className="h-4 w-4" /> Restablecer contraseña
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Cuentas bloqueadas"
        descripcion="Cuentas bloqueadas por 4 intentos fallidos (30 minutos). Solo aquí se puede desbloquear o restablecer una contraseña."
      />
      {aviso && <div className="mb-4"><Alert variant={aviso.tipo}>{aviso.texto}</Alert></div>}
      <Card>
        {error ? (
          <CardBody><Alert variant="error">{error}</Alert></CardBody>
        ) : (
          <DataTable
            columns={columnas} data={data ?? []} rowKey={(c) => c.id}
            loading={loading && !data} emptyMessage="No hay cuentas bloqueadas en este momento"
          />
        )}
      </Card>

      <JustificarDialog
        open={!!accion}
        titulo={accion?.tipo === 'desbloquear' ? 'Desbloquear cuenta' : 'Restablecer contraseña'}
        mensaje={
          accion?.tipo === 'desbloquear' ? (
            <>Se quitará el bloqueo de <strong>{accion && nombre(accion.cuenta)}</strong>. Conserva su contraseña actual.</>
          ) : (
            <>
              Se enviará una contraseña temporal por correo a <strong>{accion?.cuenta.email}</strong> (tú no la ves),
              se cerrará su sesión y se quitará el bloqueo.
            </>
          )
        }
        porQue="Solo se puede actuar sobre cuentas bloqueadas, y queda registrado quién lo hizo y por qué."
        confirmarTexto={accion?.tipo === 'desbloquear' ? 'Desbloquear' : 'Restablecer'}
        peligro
        loading={procesando}
        error={errAccion}
        onConfirm={ejecutar}
        onCancel={() => setAccion(null)}
      />
    </>
  );
}