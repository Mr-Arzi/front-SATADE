import { Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthConfig } from '../config/auth.config.js';
import type { PrismaService } from '../database/prisma.service.js';
import { Rol } from '../generated/prisma/client.js';
import { AuthService, CREDENCIALES_INVALIDAS } from './auth.service.js';
import { hashContrasena } from './contrasenas.js';

const CONTRASENA = 'frase-de-paso-segura-2026';
const config: AuthConfig = {
  jwtSecret: 's'.repeat(48),
  jwtExpiresInSeconds: 28_800,
  loginLimit: 5,
  loginTtlMs: 60_000,
};

describe('AuthService', () => {
  let usuarios: Array<Record<string, unknown>>;
  let actualizaciones: number;
  let service: AuthService;
  const jwt = new JwtService({
    secret: config.jwtSecret,
    signOptions: { expiresIn: config.jwtExpiresInSeconds },
  });

  beforeAll(() => Logger.overrideLogger(false));

  beforeEach(async () => {
    const hash = await hashContrasena(CONTRASENA);
    usuarios = [
      {
        id: 1,
        nombre: 'Carmen Ibarra Solís',
        correo: 'coordinacion@universidad.example',
        rol: Rol.COORDINADOR,
        activo: true,
        passwordHash: hash,
      },
      {
        id: 2,
        nombre: 'Cuenta Inactiva',
        correo: 'inactiva@universidad.example',
        rol: Rol.TUTOR,
        activo: false,
        passwordHash: hash,
      },
      {
        id: 3,
        nombre: 'Cuenta Bloqueada',
        correo: 'bloqueada@universidad.example',
        rol: Rol.TUTOR,
        activo: true,
        passwordHash: '!bloqueado-sin-contrasena',
      },
    ];
    actualizaciones = 0;
    const prisma = {
      usuario: {
        findUnique: async ({
          where,
        }: {
          where: { correo?: string; id?: number };
        }) =>
          usuarios.find((u) =>
            where.correo ? u.correo === where.correo : u.id === where.id,
          ) ?? null,
        update: async () => {
          actualizaciones++;
        },
      },
    } as unknown as PrismaService;
    service = new AuthService(prisma, jwt, config);
  });

  it('inicia sesion con credenciales correctas (correo sin distinguir mayusculas)', async () => {
    const respuesta = await service.login({
      correo: ' Coordinacion@Universidad.example ',
      contrasena: CONTRASENA,
    });

    expect(respuesta).toEqual({
      accessToken: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: 28_800,
      usuario: {
        id: 1,
        nombre: 'Carmen Ibarra Solís',
        correo: 'coordinacion@universidad.example',
        rol: Rol.COORDINADOR,
        iniciales: 'CI',
      },
    });
    expect(JSON.stringify(respuesta)).not.toMatch(/passwordHash|argon2|activo/);
    // El token solo identifica al usuario; el rol se consulta en cada peticion.
    const payload = jwt.decode<Record<string, unknown>>(respuesta.accessToken);
    expect(payload).toMatchObject({ sub: '1' });
    expect(payload).not.toHaveProperty('rol');
    expect(actualizaciones).toBe(0);
  });

  it.each([
    [
      'contrasena incorrecta',
      'coordinacion@universidad.example',
      'contrasena-equivocada',
    ],
    ['correo inexistente', 'nadie@universidad.example', CONTRASENA],
    ['usuario desactivado', 'inactiva@universidad.example', CONTRASENA],
    [
      'cuenta sin contrasena (hash bloqueado)',
      'bloqueada@universidad.example',
      '!bloqueado-sin-contrasena',
    ],
  ])(
    'rechaza con el mismo error generico: %s',
    async (_caso, correo, contrasena) => {
      const intento = service.login({ correo, contrasena });
      await expect(intento).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(intento).rejects.toThrow(CREDENCIALES_INVALIDAS);
    },
  );

  it('actualiza el hash si se creo con parametros antiguos', async () => {
    const argon2 = (await import('argon2')).default;
    usuarios[0]!.passwordHash = await argon2.hash(CONTRASENA, {
      type: argon2.argon2id,
      timeCost: 2,
      memoryCost: 19_456,
      parallelism: 1,
    });
    await service.login({
      correo: 'coordinacion@universidad.example',
      contrasena: CONTRASENA,
    });
    expect(actualizaciones).toBe(1);
  });
});
