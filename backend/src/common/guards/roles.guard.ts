import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UsuarioAutenticado } from '../../auth/interfaces/usuario-autenticado.interface.js';
import type { Rol } from '../../generated/prisma/client.js';
import { ROLES_PERMITIDOS } from '../decorators/roles.decorator.js';

export const SIN_PERMISOS = 'No tiene permisos para realizar esta operación';

/** Guard global: aplica @Roles(). Se ejecuta despues de JwtAuthGuard. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(
      ROLES_PERMITIDOS,
      [context.getHandler(), context.getClass()],
    );
    if (!roles || roles.length === 0) return true;

    const usuario = context
      .switchToHttp()
      .getRequest<{ user?: UsuarioAutenticado }>().user;
    if (!usuario || !roles.includes(usuario.rol)) {
      throw new ForbiddenException(SIN_PERMISOS);
    }
    return true;
  }
}
