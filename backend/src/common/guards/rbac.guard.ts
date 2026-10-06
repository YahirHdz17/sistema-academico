import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  IS_PUBLIC_KEY,
  PERMISOS_KEY,
  ROLES_KEY,
} from '../decorators';
import { AuthUser } from '../interfaces/auth.interfaces';
import { PermisosService } from '../../modules/auth/permisos.service';

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permisosService: PermisosService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }

    const user: AuthUser | undefined = ctx.switchToHttp().getRequest().user;
    if (!user) throw new ForbiddenException('Acceso denegado');

    // Cargamos los permisos efectivos de los roles del token
    user.permisos = await this.permisosService.porRoles(user.roles);

    const rolesReq = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, targets);
    const permisosReq = this.reflector.getAllAndOverride<string[]>(PERMISOS_KEY, targets);

    if (rolesReq?.length && !rolesReq.some((r) => user.roles.includes(r))) {
      throw new ForbiddenException('Rol insuficiente');
    }
    if (permisosReq?.length && !permisosReq.some((p) => user.permisos.includes(p))) {
      throw new ForbiddenException('Permiso insuficiente');
    }
    return true;
  }
}