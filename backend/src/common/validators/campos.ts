import { applyDecorators } from '@nestjs/common';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** trim + minúsculas para correos */
export const limpiarCorreo = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** Solo @gmail.com; el "+" queda fuera porque no está en el conjunto permitido */
export const REGEX_GMAIL = /^[a-z0-9._-]+@gmail\.com$/;

/** Política única: mín. 12, máx. 128, sin espacios, con letra y número */
export const PasswordSegura = () =>
  applyDecorators(
    IsString(),
    MinLength(12, { message: 'La contraseña debe tener al menos 12 caracteres' }),
    MaxLength(128),
    Matches(/^\S+$/, { message: 'La contraseña no puede contener espacios' }),
    Matches(/[A-Za-z]/, { message: 'La contraseña debe incluir al menos una letra' }),
    Matches(/\d/, { message: 'La contraseña debe incluir al menos un número' }),
  );