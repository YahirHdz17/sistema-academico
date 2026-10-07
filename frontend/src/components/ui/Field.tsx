import { InputHTMLAttributes } from 'react';
import FormField from './FormField';

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (valor: string) => void;
  hint?: string;
  error?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'value' | 'onChange'>;

export default function Field({ id, label, value, onChange, hint, error, ...rest }: Props) {
  return (
    <FormField label={label} htmlFor={id} hint={hint} error={error}>
      <input id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
    </FormField>
  );
}