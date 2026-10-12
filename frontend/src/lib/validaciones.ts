export const TELEFONO_VALIDO = /^\d{10}$/;
export const MSG_TELEFONO = 'El teléfono debe tener exactamente 10 dígitos';

/** Solo dígitos, máximo 10 */
export const soloDigitos = (v: string) => v.replace(/\D/g, '').slice(0, 10);

/** Misma regla que el backend: solo @gmail.com, sin "+" */
export const GMAIL_VALIDO = /^[a-z0-9._-]+@gmail\.com$/;
export const MSG_GMAIL = 'Solo se aceptan correos @gmail.com (sin "+")';