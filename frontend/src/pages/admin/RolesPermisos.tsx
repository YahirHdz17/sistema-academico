import { Fragment, useEffect, useMemo, useState } from 'react';
import { getErrorMessage } from '@/api/client';
import { rolesApi } from '@/api/roles.api';
import { Alert, Badge, Button, Card, PageHeader, Spinner } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import type { PermisoItem, RolItem } from '@/types/admin';

const igual = (a: string[] = [], b: string[] = []) => {
  const sa = new Set(a);
  return sa.size === new Set(b).size && b.every((x) => sa.has(x));
};

export default function RolesPermisos() {
  const { data, loading, error } = useAsync(async () => {
    const [roles, permisos] = await Promise.all([rolesApi.listar(), rolesApi.permisos()]);
    return { roles, permisos };
  });

  const [original, setOriginal] = useState<Record<number, string[]>>({});
  const [drafts, setDrafts] = useState<Record<number, string[]>>({});
  const [guardando, setGuardando] = useState<number | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    const base: Record<number, string[]> = {};
    for (const r of data.roles) base[r.id] = [...r.permisos];
    setOriginal(base);
    setDrafts(base);
  }, [data]);

  const porModulo = useMemo(() => {
    const mapa = new Map<string, PermisoItem[]>();
    for (const p of data?.permisos ?? []) mapa.set(p.modulo, [...(mapa.get(p.modulo) ?? []), p]);
    return [...mapa.entries()];
  }, [data]);

  if (loading) return <Spinner />;
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!data) return null;

  const sucio = (id: number) => !igual(original[id], drafts[id]);

  function alternar(rolId: number, codigo: string) {
    setDrafts((p) => {
      const actual = p[rolId] ?? [];
      return { ...p, [rolId]: actual.includes(codigo) ? actual.filter((c) => c !== codigo) : [...actual, codigo] };
    });
  }

  async function guardar(rol: RolItem) {
    setAviso(null);
    setGuardando(rol.id);
    try {
      await rolesApi.actualizarPermisos(rol.id, drafts[rol.id]);
      setOriginal((p) => ({ ...p, [rol.id]: [...drafts[rol.id]] }));
      setAviso({ tipo: 'success', texto: `Permisos del rol ${rol.nombre} actualizados` });
    } catch (e) {
      setAviso({ tipo: 'error', texto: getErrorMessage(e) });
    } finally {
      setGuardando(null);
    }
  }

  const { roles } = data;

  return (
    <>
      <PageHeader
        titulo="Roles y Permisos"
        descripcion="Define qué puede hacer cada rol. Los cambios afectan a todos los usuarios con ese rol."
      />

      <div className="mb-4 space-y-3">
        <Alert variant="info">
          Los permisos del rol Administrador están bloqueados para evitar que el sistema quede sin acceso.
        </Alert>
        {aviso && <Alert variant={aviso.tipo}>{aviso.texto}</Alert>}
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-brand-50 text-brand-800">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">Permiso</th>
                {roles.map((r) => (
                  <th key={r.id} className="min-w-[8rem] px-4 py-3 text-center align-top">
                    <p className="font-semibold">{r.nombre}</p>
                    <p className="mb-2 text-xs font-normal text-slate-500">{r.usuarios} usuario(s)</p>
                    {r.codigo === 'ADMIN' ? (
                      <Badge tone="gray">Bloqueado</Badge>
                    ) : (
                      <Button
                        size="sm" disabled={!sucio(r.id)} loading={guardando === r.id}
                        onClick={() => guardar(r)}
                      >
                        Guardar
                      </Button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {porModulo.map(([modulo, permisos]) => (
                <Fragment key={modulo}>
                  <tr className="bg-slate-50">
                    <td colSpan={roles.length + 1} className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-brand-800">
                      {modulo}
                    </td>
                  </tr>
                  {permisos.map((p) => (
                    <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50">
                      <td className="px-4 py-2">
                        <p className="font-medium text-slate-800">{p.codigo}</p>
                        {p.descripcion && <p className="text-xs text-slate-500">{p.descripcion}</p>}
                      </td>
                      {roles.map((r) => (
                        <td key={r.id} className="px-4 py-2 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${p.codigo} para ${r.nombre}`}
                            className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500 disabled:opacity-50"
                            disabled={r.codigo === 'ADMIN' || guardando === r.id}
                            checked={(drafts[r.id] ?? []).includes(p.codigo)}
                            onChange={() => alternar(r.id, p.codigo)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}