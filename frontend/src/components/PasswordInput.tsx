import { useState, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';

type Props = {
  value: string;
  onChange: (valor: string) => void;
  /** Bloquea la barra espaciadora y limpia espacios pegados (default: true) */
  sinEspacios?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'>;

export default function PasswordInput({
  value, onChange, sinEspacios = true, className = '', onKeyDown, ...rest
}: Props) {
  const [ver, setVer] = useState(false);

  function teclado(e: KeyboardEvent<HTMLInputElement>) {
    if (sinEspacios && e.key === ' ') e.preventDefault();
    onKeyDown?.(e);
  }

  return (
    <div className="relative">
      <input
        {...rest}
        type={ver ? 'text' : 'password'}
        value={value}
        className={`input pr-11 ${className}`}
        onKeyDown={teclado}
        onChange={(e) => onChange(sinEspacios ? e.target.value.replace(/\s/g, '') : e.target.value)}
      />
      <button
        type="button"
        onClick={() => setVer((v) => !v)}
        aria-pressed={ver}
        aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        className="absolute inset-y-0 right-3 flex items-center text-slate-500 hover:text-brand-700"
      >
        {ver ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
      </button>
    </div>
  );
}