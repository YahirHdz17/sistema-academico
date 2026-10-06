import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { usuariosApi } from '@/api/usuarios.api';
import type { UsuarioItem } from '@/types/admin';

interface Props {
  id: string;
  onChange: (usuario: UsuarioItem | null) => void;
}

const nombre = (u: UsuarioItem) => `${u.nombre} ${u.apellido_paterno} (${u.email})`;

/** Busca usuarios por nombre o correo y permite elegir uno. Reinícialo cambiando su `key`. */
export default function UserPicker({ id, onChange }: Props) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<UsuarioItem[]>([]);
  const [seleccionado, setSeleccionado] = useState<UsuarioItem | null>(null);

  useEffect(() => {
    let vigente = true;
    const t = setTimeout(() => {
      usuariosApi
        .listar({ search: q.trim() || undefined, limit: 10 })
        .then((r) => vigente && setItems(r.data))
        .catch(() => vigente && setItems([]));
    }, 300);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [q]);

  // El elegido siempre permanece en la lista, aunque la búsqueda cambie
  const opciones =
    seleccionado && !items.some((u) => u.id === seleccionado.id) ? [seleccionado, ...items] : items;

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          className="input pl-9" aria-label="Buscar usuario" placeholder="Buscar por nombre o correo"
          value={q} onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <select
        id={id} required className="input" value={seleccionado?.id ?? ''}
        onChange={(e) => {
          const u = opciones.find((x) => x.id === e.target.value) ?? null;
          setSeleccionado(u);
          onChange(u);
        }}
      >
        <option value="">Selecciona un usuario…</option>
        {opciones.map((u) => <option key={u.id} value={u.id}>{nombre(u)}</option>)}
      </select>
    </div>
  );
}