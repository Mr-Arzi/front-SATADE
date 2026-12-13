import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Rol } from '../../generated/prisma/client.js';
import { Roles } from '../decorators/roles.decorator.js';
import { RolesGuard } from './roles.guard.js';

class Controlador {
  @Roles(Rol.ADMINISTRADOR)
  soloAdmin(): void {}

  @Roles(Rol.ADMINISTRADOR, Rol.COORDINADOR)
  adminOCoordinador(): void {}

  cualquierAutenticado(): void {}
}

function contexto(metodo: keyof Controlador, rol?: Rol): ExecutionContext {
  return {
    getHandler: () => Controlador.prototype[metodo],
    getClass: () => Controlador,
    switchToHttp: () => ({
      getRequest: () => ({
        user: rol
          ? { id: 1, nombre: 'U', correo: 'u@x.example', rol }
          : undefined,
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('permite el acceso a los roles indicados', () => {
    expect(guard.canActivate(contexto('soloAdmin', Rol.ADMINISTRADOR))).toBe(
      true,
    );
    expect(
      guard.canActivate(contexto('adminOCoordinador', Rol.COORDINADOR)),
    ).toBe(true);
  });

  it('deniega el acceso a otros roles con 403', () => {
    expect(() => guard.canActivate(contexto('soloAdmin', Rol.TUTOR))).toThrow(
      ForbiddenException,
    );
    expect(() =>
      guard.canActivate(contexto('soloAdmin', Rol.COORDINADOR)),
    ).toThrow(ForbiddenException);
    expect(() =>
      guard.canActivate(contexto('adminOCoordinador', Rol.TUTOR)),
    ).toThrow(ForbiddenException);
  });

  it('deniega si la ruta exige rol y no hay usuario', () => {
    expect(() => guard.canActivate(contexto('soloAdmin'))).toThrow(
      ForbiddenException,
    );
  });

  it('sin @Roles admite a cualquier usuario autenticado', () => {
    expect(guard.canActivate(contexto('cualquierAutenticado', Rol.TUTOR))).toBe(
      true,
    );
  });
});
