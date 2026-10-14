import { BadRequestException, ForbiddenException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../interfaces/auth.interfaces';

/**
 * Exige motivo (>= 10 caracteres) y la contraseña de quien ejecuta la acción.
 * Devuelve el motivo ya limpio para guardarlo en la auditoría.
 */
export async function exigirConfirmacion(
  db: DatabaseService,
  user: AuthUser,
  motivo?: string,
  password?: string,
): Promise<string> {
  const m = (motivo ?? '').trim();
  if (m.length < 10) throw new BadRequestException('Indica el motivo (mínimo 10 caracteres)');
  if (!password) throw new BadRequestException('Confirma la acción con tu contraseña');

  const { rows } = await db.query(`SELECT password_hash FROM usuarios WHERE id = $1 AND activo`, [user.userId]);
  if (!rows[0] || !(await bcrypt.compare(password, rows[0].password_hash))) {
    throw new ForbiddenException('Confirmación de contraseña incorrecta');
  }
  return m;
}