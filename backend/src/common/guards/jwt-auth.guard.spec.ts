import {
  type ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Public } from '../decorators/public.decorator.js';
import { JwtAuthGuard, SESION_INVALIDA } from './jwt-auth.guard.js';

class Controlador {
  @Public()
  publica(): void {}
}

describe('JwtAuthGuard', () => {
  const guard = new JwtAuthGuard(new Reflector());

  it('deja pasar las rutas @Public() sin token', () => {
    const ctx = {
      getHandler: () => Controlador.prototype.publica,
      getClass: () => Controlador,
    } as unknown as ExecutionContext;
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('convierte cualquier rechazo de autenticacion en el mismo 401 generico', () => {
    for (const [err, user] of [
      [null, false],
      [new UnauthorizedException('detalle interno'), false],
      [new ForbiddenException(), false],
    ] as const) {
      expect(() => guard.handleRequest(err, user)).toThrow(
        new UnauthorizedException(SESION_INVALIDA),
      );
    }
  });

  it('propaga los errores que no son de autenticacion (p. ej. base de datos)', () => {
    const fallo = new Error('conexion rechazada');
    expect(() => guard.handleRequest(fallo, false)).toThrow(fallo);
  });

  it('devuelve el usuario cuando la estrategia lo valida', () => {
    const usuario = { id: 1 };
    expect(guard.handleRequest(null, usuario)).toBe(usuario);
  });
});
