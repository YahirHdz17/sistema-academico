import { Alert, PageHeader } from '@/components/ui';
import ImportadorCsv from '@/components/ImportadorCsv';
import { ResumenUsuarios, usuariosApi } from '@/api/usuarios.api';

const PLANTILLA = `nombre,apellido_paterno,apellido_materno,correo,telefono,semestre
Luis,Mora,Perez,luis.mora@gmail.com,5551230001,1
Maria,Lopez,,maria.lopez@gmail.com,5551230002,3
`;

export default function ImportarAlumnos() {
  return (
    <>
      <PageHeader
        titulo="Importar alumnos"
        descripcion="Alta masiva de estudiantes de tu carrera mediante un archivo CSV"
      />
      <div className="mb-4">
        <Alert variant="info">
          Todos los alumnos se registran en <strong>tu carrera</strong>, aunque el archivo traiga otra. La matrícula se
          asigna automáticamente y cada alumno recibe su contraseña temporal por correo.
        </Alert>
      </div>
      <ImportadorCsv<ResumenUsuarios>
        titulo="Archivo CSV de alumnos"
        descripcion={
          <>
            Columnas: nombre, apellido_paterno, apellido_materno, correo (@gmail.com), telefono (10 dígitos) y semestre
            (1 a 12, si se omite será 1). Máximo 100 filas por carga.
          </>
        }
        plantillaNombre="plantilla_alumnos.csv"
        plantillaCsv={PLANTILLA}
        vistaPrevia={(csv) => usuariosApi.importar(csv, true)}
        puedeConfirmar={(p) => (p.validas ?? 0) > 0}
        etiquetaConfirmar={(p) => `Crear ${p.validas} alumno(s) válidos`}
        confirmar={async (csv) => {
          const r = await usuariosApi.importar(csv, false);
          return (
            `Alumnos creados: ${r.creados}. Con error: ${typeof r.errores === 'number' ? r.errores : 0}.` +
            (r.sinCorreo ? ` ${r.sinCorreo} sin correo enviado (deben usar "Olvidé mi contraseña").` : '') +
            (r.resultados?.length ? ' Filas con problema: ' + r.resultados.map((x) => `fila ${x.fila} (${x.mensaje})`).join('; ') : '')
          );
        }}
        renderVista={(p) => (
          <div className="space-y-2 text-sm">
            <p>
              <strong>{p.total}</strong> fila(s) · <strong>{p.validas}</strong> válida(s) ·{' '}
              <strong className={p.conErrores ? 'text-red-600' : ''}>{p.conErrores}</strong> con error. Las filas con error se omiten.
            </p>
            {Array.isArray(p.errores) && p.errores.length > 0 && (
              <Alert variant="error">
                <ul className="list-disc pl-5">
                  {p.errores.map((e) => <li key={e.fila}>Fila {e.fila} ({e.correo}): {e.mensaje}</li>)}
                </ul>
              </Alert>
            )}
          </div>
        )}
      />
    </>
  );
}