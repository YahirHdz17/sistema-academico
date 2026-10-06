import { InputHTMLAttributes } from 'react';
import FormField from './FormField';

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (valor: string) => void;
  hint?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'value' | 'onChange'>;

/** Input de texto con etiqueta. Importar: import Field from '@/components/ui/Field' */
export default function Field({ id, label, value, onChange, hint, ...rest }: Props) {
  return (
    <FormField label={label} htmlFor={id} hint={hint}>
      <input id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
    </FormField>
  );
}