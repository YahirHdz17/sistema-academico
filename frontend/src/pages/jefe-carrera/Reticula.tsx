import { FormEvent, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { getErrorMessage } from '@/api/client';
import { reticulaApi, ResumenImportacion } from '@/api/reticula.api';
import {
  Alert, Badge, Button, Card, CardBody, ConfirmDialog, DataTable, FormField, Modal, PageHeader,
} from '@/components/ui';
import type { Column } from '@/components/ui';
import Field from '@/components/ui/Field';
import ImportadorCsv from '@/components/ImportadorCsv';
import { useAsync } from '@/hooks/useAsync';
import type { Materia } from '@/types/jefe';

const SEMESTRES = Array.from({ length: 12 }, (_, i) => i + 1);
const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const PLANTILLA = `nombre,semestre
Cálculo Diferencial,1
Fundamentos de Programación,1
Cálculo Integral,2
Estructura de Datos,3
`;

export default function Reticula() {
  const { data, loading, error, reload } = useAsync(() => reticulaApi.listar());
  const [busqueda, setBusqueda] = useState('');
  const [semestre, setSemestre] = useState('');
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  // Crear / editar
  const [modal, setModal] = useState<{ editando: Materia | null } | null>(null);
  const [nombre, setNombre] = useState('');
  const [sem, setSem] = useState('1');
  const [errForm, setErrForm] = useState('');
  const [guardando, setGuardando] = useState(false);

  // Eliminar
  const [aBorrar, setABorrar] = useState<Materia | null>(null);
  const [borrando, setBorrando] = useState(false);

  const materias = data ?? [];
  const lista = useMemo(() => {
    const q = sinAcentos(busqueda.trim());
    return materias.filter(
      (m) => (!semestre || m.semestre === Number(semestre)) && (!q || sinAcentos(m.nombre).includes(q)),
    );
  }, [materias, busqueda, semestre]);

  function abrirNueva() {
    setNombre('');
    setSem('1');
    setErrForm('');
    setModal({ editando: null });
  }

  function abrirEdicion(m: Materia) {
    setNombre(m.nombre);
    setSem(String(m.semestre));
    setErrForm('');
    setModal({ editando: m });
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!modal) return;
    setErrForm('');
    setGuardando(true);
    try {
      if (modal.editando) {
        await reticulaApi.actualizar(modal.editando.id, { nombre: nombre.trim(), semestre: Number(sem) });
        setAviso({ tipo: 'success', texto: 'Materia actualizada' });
      } else {
        await reticulaApi.crear({ nombre: nombre.trim(), semestre: Number(sem) });
        setAviso({ tipo: 'success', texto: 'Materia agregada' });
      }
      setModal(null);
      await reload();
    } catch (err) {
      setErrForm(getErrorMessage(err, 'No se pudo guardar la materia'));
    } finally {
      setGuardando(false);
    }
  }

  async function borrar() {
    if (!aBorrar) return;
    setBorrando(true);
    try {
      await reticulaApi.eliminar(aBorrar.id);
      setAviso({ tipo: 'success', texto: `Materia "${aBorrar.nombre}" eliminada` });
      await reload();
    } catch (err) {
      setAviso({ tipo: 'error', texto: getErrorMessage(err) });
    } finally {
      setBorrando(false);
      setABorrar(null);
    }
  }

  const columnas: Column<Materia>[] = [
    { key: 'semestre', header: 'Semestre', render: (m) => `${m.semestre}°` },
    { key: 'nombre', header: 'Materia', render: (m) => <span className="font-medium">{m.nombre}</span> },
    {
      key: 'grupos',
      header: 'Grupos',
      render: (m) => (m.grupos ? <Badge tone="blue">{m.grupos}</Badge> : <Badge tone="gray">0</Badge>),
    },
    {
      key: 'acciones',
      header: '',
      className: 'text-right',
      render: (m) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" aria-label="Editar" onClick={() => abrirEdicion(m)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost" size="sm" aria-label="Eliminar"
            disabled={m.grupos > 0} title={m.grupos > 0 ? 'Hay grupos que usan esta materia' : undefined}
            onClick={() => setABorrar(m)}
          >
            <Trash2 className="h-4 w-4 text-red-600" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Retícula"
        descripcion="Materias de tu carrera y el semestre en que se cursan. Los grupos solo se crean con estas materias."
        acciones={<Button onClick={abrirNueva}><Plus className="h-4 w-4" /> Agregar materia</Button>}
      />

      {aviso && <div className="mb-4"><Alert variant={aviso.tipo}>{aviso.texto}</Alert></div>}
      {!loading && !error && materias.length === 0 && (
        <div className="mb-4">
          <Alert variant="info">Tu carrera aún no tiene retícula. Sube el archivo CSV para poder crear grupos.</Alert>
        </div>
      )}

      <div className="mb-6">
        <ImportadorCsv<ResumenImportacion>
          titulo="Importar retícula (CSV)"
          descripcion={
            <>
              Columnas: <code>nombre</code> y <code>semestre</code> (1 a 12). Máximo 500 filas. Si una materia ya existe,
              solo se actualiza su semestre. Puedes separar con coma o punto y coma (Excel en español).
            </>
          }
          plantillaNombre="plantilla_reticula.csv"
          plantillaCsv={PLANTILLA}
          vistaPrevia={(csv) => reticulaApi.importar(csv, true)}
          puedeConfirmar={(p) => (p.totalErrores ?? 0) === 0 && p.validas > 0}
          etiquetaConfirmar={(p) => `Importar ${p.validas} materia(s)`}
          confirmar={async (csv) => {
            const r = await reticulaApi.importar(csv, false);
            return `Retícula importada: ${r.nuevas} nueva(s) y ${r.actualizadas} actualizada(s).`;
          }}
          onTerminado={reload}
          renderVista={(p) => (
            <div className="space-y-2 text-sm">
              <p>
                <strong>{p.total}</strong> fila(s) · <strong>{p.nuevas}</strong> nueva(s) ·{' '}
                <strong>{p.actualizadas}</strong> por actualizar ·{' '}
                <strong className={p.totalErrores ? 'text-red-600' : ''}>{p.totalErrores ?? 0}</strong> con error
              </p>
              {!!p.errores?.length && (
                <Alert variant="error">
                  <p className="mb-1 font-medium">Corrige estas filas y vuelve a subir el archivo:</p>
                  <ul className="list-disc pl-5">
                    {p.errores.map((e) => <li key={e.fila}>Fila {e.fila}: {e.mensaje}</li>)}
                  </ul>
                </Alert>
              )}
            </div>
          )}
        />
      </div>

      <Card>
        <CardBody className="flex flex-wrap items-center gap-3 border-b border-slate-100">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              className="input pl-9" aria-label="Buscar materia" placeholder="Nombre de la materia"
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <select className="input w-40" aria-label="Filtrar por semestre" value={semestre} onChange={(e) => setSemestre(e.target.value)}>
            <option value="">Todos los semestres</option>
            {SEMESTRES.map((s) => <option key={s} value={s}>{s}°</option>)}
          </select>
        </CardBody>
        {error ? (
          <CardBody><Alert variant="error">{error}</Alert></CardBody>
        ) : (
          <DataTable columns={columnas} data={lista} rowKey={(m) => m.id} loading={loading} emptyMessage="No hay materias que coincidan" />
        )}
      </Card>

      <Modal
        open={!!modal}
        onClose={() => !guardando && setModal(null)}
        title={modal?.editando ? 'Editar materia' : 'Agregar materia'}
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)} disabled={guardando}>Cancelar</Button>
            <Button type="submit" form="form-materia" loading={guardando}>Guardar</Button>
          </>
        }
      >
        <form id="form-materia" onSubmit={guardar} className="space-y-4">
          {errForm && <Alert variant="error">{errForm}</Alert>}
          <Field id="m-nombre" label="Nombre de la materia" required minLength={2} maxLength={150} value={nombre} onChange={setNombre} />
          <FormField label="Semestre" htmlFor="m-sem">
            <select id="m-sem" className="input" value={sem} onChange={(e) => setSem(e.target.value)}>
              {SEMESTRES.map((s) => <option key={s} value={s}>{s}°</option>)}
            </select>
          </FormField>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!aBorrar}
        titulo="Eliminar materia"
        mensaje={<>Se eliminará <strong>{aBorrar?.nombre}</strong> de la retícula.</>}
        confirmarTexto="Eliminar"
        peligro
        loading={borrando}
        onConfirm={borrar}
        onCancel={() => setABorrar(null)}
      />
    </>
  );
}