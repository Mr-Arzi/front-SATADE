import {
  type ExecutionContext,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { ES_PUBLICA } from '../decorators/public.decorator.js';

export const SESION_INVALIDA = 'Sesión inválida o expirada';

/**
 * Guard global: exige un JWT valido salvo en rutas marcadas con @Public().
 * Todos los motivos de rechazo (sin token, firma invalida, expirado, usuario
 * inactivo o credenciales cambiadas) producen el mismo 401 generico.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  override canActivate(context: ExecutionContext) {
    const esPublica = this.reflector.getAllAndOverride<boolean>(ES_PUBLICA, [
      context.getHandler(),
      context.getClass(),
    ]);
    return esPublica ? true : super.canActivate(context);
  }

  override handleRequest<TUser = unknown>(
    err: unknown,
    user: TUser | false,
  ): TUser {
    // Errores no relacionados con la autenticacion (p. ej. base de datos
    // caida) se propagan para responder 500 en lugar de un falso 401.
    if (err && !(err instanceof HttpException)) throw err;
    if (err || !user) throw new UnauthorizedException(SESION_INVALIDA);
    return user;
  }
}
