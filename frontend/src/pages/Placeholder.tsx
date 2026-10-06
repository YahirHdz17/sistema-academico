import { Card, CardBody, PageHeader } from '@/components/ui';

/** Página temporal; se reemplaza por las vistas reales en el paso 4. */
export default function Placeholder({ titulo }: { titulo: string }) {
  return (
    <>
      <PageHeader titulo={titulo} descripcion="Vista en construcción" />
      <Card>
        <CardBody>
          <p className="text-sm text-slate-600">
            Esta pantalla se conectará a la API en el siguiente paso.
          </p>
        </CardBody>
      </Card>
    </>
  );
}