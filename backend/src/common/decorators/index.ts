import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { AuthUser } from '../interfaces/auth.interfaces';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';
export const PERMISOS_KEY = 'permisos';

/** Ruta sin autenticación */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Requiere AL MENOS UNO de los roles indicados */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

/** Requiere AL MENOS UNO de los permisos indicados */
export const Permisos = (...permisos: string[]) =>
  SetMetadata(PERMISOS_KEY, permisos);

/** Inyecta el usuario autenticado */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest().user,
);