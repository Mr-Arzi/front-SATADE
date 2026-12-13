import { HASH_BLOQUEADO } from '../../prisma/seed.js';
import { verificarContrasena } from '../../src/auth/contrasenas.js';
import { type PrismaClient, Rol } from '../../src/generated/prisma/client.js';
import {
  CUENTAS_DEMO,
  habilitarCuentasDemo,
} from '../../src/usuarios/cuentas.js';
import { createTestPrisma, resetDatabase } from './test-prisma.js';

/** Cuentas de demostracion (instalacion Docker) contra PostgreSQL real. */
describe('Cuentas de demostracion (PostgreSQL)', () => {
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrisma();
    await resetDatabase(prisma);
    for (const [correo, rol] of [
      ['coordinacion@universidad.example', Rol.COORDINADOR],
      ['admin@universidad.example', Rol.ADMINISTRADOR],
      ['laura.mendez@universidad.example', Rol.TUTOR],
      ['hector.navarro@universidad.example', Rol.TUTOR],
    ] as const) {
      await prisma.usuario.create({
        data: {
          nombre: `Usuario ${correo}`,
          correo,
          rol,
          passwordHash: HASH_BLOQUEADO,
        },
      });
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const hash = async (correo: string) =>
    (await prisma.usuario.findUniqueOrThrow({ where: { correo } }))
      .passwordHash;

  it('el primer arranque habilita las 3 cuentas con contrasenas aleatorias y validas', async () => {
    const cuentas = await habilitarCuentasDemo(prisma, { regenerar: false });
    expect(cuentas.map((c) => [c.correo, c.estado])).toEqual(
      CUENTAS_DEMO.map((c) => [c, 'GENERADA']),
    );

    const contrasenas = cuentas.map((c) => c.contrasena!);
    expect(new Set(contrasenas).size).toBe(3);
    for (const c of cuentas) {
      expect(c.contrasena).toMatch(/^[A-Za-z0-9_-]{24}$/);
      const guardado = await hash(c.correo);
      expect(guardado).toMatch(/^\$argon2id\$/);
      expect(guardado).not.toContain(c.contrasena);
      await expect(verificarContrasena(guardado, c.contrasena!)).resolves.toBe(
        true,
      );
    }
    // Las cuentas que no son de demostracion siguen bloqueadas.
    expect(await hash('hector.navarro@universidad.example')).toBe(
      HASH_BLOQUEADO,
    );
  });

  it('los arranques siguientes no cambian contrasenas existentes', async () => {
    const antes = await Promise.all(CUENTAS_DEMO.map(hash));
    const cuentas = await habilitarCuentasDemo(prisma, { regenerar: false });
    expect(
      cuentas.every((c) => c.estado === 'CONSERVADA' && c.contrasena === null),
    ).toBe(true);
    expect(await Promise.all(CUENTAS_DEMO.map(hash))).toEqual(antes);
  });

  it('--regenerar crea contrasenas nuevas e invalida las anteriores', async () => {
    const antes = await Promise.all(CUENTAS_DEMO.map(hash));
    const cuentas = await habilitarCuentasDemo(prisma, { regenerar: true });
    expect(cuentas.every((c) => c.estado === 'GENERADA')).toBe(true);
    const despues = await Promise.all(CUENTAS_DEMO.map(hash));
    despues.forEach((h, i) => expect(h).not.toBe(antes[i]));
    for (const [i, c] of cuentas.entries()) {
      await expect(
        verificarContrasena(despues[i]!, c.contrasena!),
      ).resolves.toBe(true);
    }
  });

  it('respeta cuentas desactivadas o inexistentes', async () => {
    await prisma.usuario.update({
      where: { correo: 'laura.mendez@universidad.example' },
      data: { activo: false },
    });
    const cuentas = await habilitarCuentasDemo(prisma, {
      regenerar: true,
      correos: [
        'laura.mendez@universidad.example',
        'nadie@universidad.example',
      ],
    });
    expect(cuentas.map((c) => c.estado)).toEqual(['INACTIVA', 'NO_EXISTE']);
  });
});
