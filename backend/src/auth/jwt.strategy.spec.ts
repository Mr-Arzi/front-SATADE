import { UnauthorizedException } from '@nestjs/common';
import type { AuthConfig } from '../config/auth.config.js';
import type { PrismaService } from '../database/prisma.service.js';
import { Rol } from '../generated/prisma/client.js';
import { JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy.validate', () => {
  const ahora = Math.floor(Date.now() / 1000);
  let usuario: Record<string, unknown> | null;
  let strategy: JwtStrategy;

  beforeEach(() => {
    usuario = {
      id: 7,
      nombre: 'Laura Méndez Ortiz',
      correo: 'laura.mendez@universidad.example',
      rol: Rol.TUTOR,
      activo: true,
      credencialesActualizadasEn: new Date((ahora - 3600) * 1000),
    };
    const prisma = {
      usuario: { findUnique: async () => usuario },
    } as unknown as PrismaService;
    strategy = new JwtStrategy(
      { jwtSecret: 's'.repeat(48) } as AuthConfig,
      prisma,
    );
  });

  it('devuelve el usuario con su rol actual de la base de datos', async () => {
    await expect(strategy.validate({ sub: '7', iat: ahora })).resolves.toEqual({
      id: 7,
      nombre: 'Laura Méndez Ortiz',
      correo: 'laura.mendez@universidad.example',
      rol: Rol.TUTOR,
    });
  });

  it('rechaza usuarios inexistentes o desactivados', async () => {
    usuario!.activo = false;
    await expect(
      strategy.validate({ sub: '7', iat: ahora }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    usuario = null;
    await expect(
      strategy.validate({ sub: '7', iat: ahora }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rechaza tokens emitidos antes del ultimo cambio de contrasena', async () => {
    await expect(
      strategy.validate({ sub: '7', iat: ahora - 7200 }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it.each(['abc', '0', '-1', '1.5', ''])(
    'rechaza un sub no valido: %j',
    async (sub) => {
      await expect(
        strategy.validate({ sub, iat: ahora }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    },
  );
});
