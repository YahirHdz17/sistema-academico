import { ROLES } from '@/config/roles';
import { ROLE_LABEL } from '@/routes/roleRoutes';
import type { Rol } from '@/types';

interface Props {
  value: Rol[];
  onChange: (roles: Rol[]) => void;
  idPrefix: string;
}

export default function RolesChecklist({ value, onChange, idPrefix }: Props) {
  const alternar = (rol: Rol) =>
    onChange(value.includes(rol) ? value.filter((r) => r !== rol) : [...value, rol]);

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {ROLES.map((rol) => (
        <label
          key={rol}
          htmlFor={`${idPrefix}-${rol}`}
          className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-brand-50"
        >
          <input
            id={`${idPrefix}-${rol}`}
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
            checked={value.includes(rol)}
            onChange={() => alternar(rol)}
          />
          {ROLE_LABEL[rol]}
        </label>
      ))}
    </div>
  );
}