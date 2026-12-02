import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HASH_BLOQUEADO } from '../../prisma/seed.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import appConfig, { type AppConfig } from '../../src/config/configuration.js';
import { type PrismaClient, Rol } from '../../src/generated/prisma/client.js';
import {
  crearUsuario,
  ErrorCuenta,
  establecerContrasena,
} from '../../src/usuarios/cuentas.js';
import { createTestPrisma, resetDatabase } from './test-prisma.js';

/**
 * Autenticacion y autorizacion contra PostgreSQL real (base satade_test):
 * contrasenas iniciales con las funciones del CLI, revocacion de tokens y
 * alcance de los tutores aplicado en las consultas.
 */
describe('Autenticacion y autorizacion (PostgreSQL)', () => {
  const CONTRASENA = 'frase-de-paso-de-prueba-2026';
  let prisma: PrismaClient;
  let app: INestApplication;
  const ids: Record<string, number> = {};

  const servidor = () => app.getHttpServer();
  const login = (correo: string, contrasena = CONTRASENA) =>
    request(servidor()).post('/api/v1/auth/login').send({ correo, contrasena });
  const tokenDe = async (correo: string) =>
    (await login(correo).expect(200)).body.accessToken as string;
  const get = (ruta: string, token: string) =>
    request(servidor()).get(ruta).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    prisma = createTestPrisma();
    await resetDatabase(prisma);

    // Cuentas como las del seed: hash bloqueado, sin contrasena utilizable.
    const cuentas = [
      ['admin', 'Administración SATADE', Rol.ADMINISTRADOR],
      ['coordinacion', 'Carmen Ibarra Solís', Rol.COORDINADOR],
      ['tutora', 'Laura Méndez Ortiz', Rol.TUTOR],
      ['tutor', 'Héctor Navarro Ruiz', Rol.TUTOR],
    ] as const;
    for (const [clave, nombre, rol] of cuentas) {
      const u = await prisma.usuario.create({
        data: {
          nombre,
          correo: `${clave}@prueba.example`,
          rol,
          passwordHash: HASH_BLOQUEADO,
        },
      });
      ids[clave] = u.id;
    }

    const carrera = await prisma.carrera.create({
      data: { nombre: 'Ingeniería de software' },
    });
    const estudiante = (
      matricula: string,
      nombre: string,
      tutorId: number,
      activo = true,
    ) =>
      prisma.estudiante.create({
        data: {
          matricula,
          nombre,
          grupo: '101',
          carreraId: carrera.id,
          // Desde el Bloque 5 un estudiante inactivo no tiene tutor (la baja
          // cierra la asignacion); el tutor de origen ya no lo ve.
          tutorId: activo ? tutorId : null,
          activo,
        },
      });
    ids.deTutora1 = (await estudiante('A1', 'Ana Ruiz', ids.tutora!)).id;
    ids.deTutora2 = (await estudiante('A2', 'Bruno Díaz', ids.tutora!)).id;
    ids.deTutoraInactivo = (
      await estudiante('A3', 'Ciro Paz', ids.tutora!, false)
    ).id;
    ids.deOtroTutor = (await estudiante('B1', 'Diana Luna', ids.tutor!)).id;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, app.get<AppConfig>(appConfig.KEY));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  describe('contrasenas iniciales (funciones del CLI)', () => {
    it('una cuenta con hash bloqueado no puede iniciar sesion', async () => {
      const { body } = await login(
        'admin@prueba.example',
        HASH_BLOQUEADO,
      ).expect(401);
      expect(body.message).toBe('Credenciales inválidas');
    });

    it('rechaza contrasenas que no cumplen la politica sin modificar la cuenta', async () => {
      await expect(
        establecerContrasena(prisma, 'admin@prueba.example', 'corta'),
      ).rejects.toBeInstanceOf(ErrorCuenta);
      await expect(
        establecerContrasena(prisma, 'no-existe@prueba.example', CONTRASENA),
      ).rejects.toThrow(/No existe/);
      const admin = await prisma.usuario.findUniqueOrThrow({
        where: { id: ids.admin! },
      });
      expect(admin.passwordHash).toBe(HASH_BLOQUEADO);
      expect(admin.credencialesActualizadasEn).toBeNull();
    });

    it('establece la contrasena (hash Argon2id) y habilita el login', async () => {
      for (const clave of ['admin', 'coordinacion', 'tutora', 'tutor']) {
        await establecerContrasena(
          prisma,
          `${clave.toUpperCase()}@prueba.example`,
          CONTRASENA,
        );
      }
      const admin = await prisma.usuario.findUniqueOrThrow({
        where: { id: ids.admin! },
      });
      expect(admin.passwordHash).toMatch(/^\$argon2id\$/);
      expect(admin.passwordHash).not.toContain(CONTRASENA);
      expect(admin.credencialesActualizadasEn).toBeInstanceOf(Date);

      const { body } = await login('admin@prueba.example').expect(200);
      expect(body.usuario).toMatchObject({
        id: ids.admin,
        rol: 'ADMINISTRADOR',
        iniciales: 'AS',
      });
    });

    it('cambiar la contrasena revoca los tokens emitidos antes', async () => {
      const anterior = await tokenDe('coordinacion@prueba.example');
      await get('/api/v1/auth/profile', anterior).expect(200);

      // El token anterior se emitio en un segundo previo al cambio.
      await new Promise((r) => setTimeout(r, 1100));
      await establecerContrasena(
        prisma,
        'coordinacion@prueba.example',
        `${CONTRASENA}-nueva`,
      );

      await get('/api/v1/auth/profile', anterior).expect(401);
      await login('coordinacion@prueba.example').expect(401);
      const nuevo = await tokenDe2(
        'coordinacion@prueba.example',
        `${CONTRASENA}-nueva`,
      );
      await get('/api/v1/auth/profile', nuevo).expect(200);
      await establecerContrasena(
        prisma,
        'coordinacion@prueba.example',
        CONTRASENA,
      );
    });

    it('crea una cuenta nueva con contrasena y rechaza duplicados', async () => {
      const creado = await crearUsuario(
        prisma,
        {
          nombre: 'Nueva Coordinadora',
          correo: 'Nueva@Prueba.example',
          rol: Rol.COORDINADOR,
        },
        CONTRASENA,
      );
      expect(creado).toMatchObject({
        correo: 'nueva@prueba.example',
        rol: Rol.COORDINADOR,
      });
      await login('nueva@prueba.example').expect(200);
      await expect(
        crearUsuario(
          prisma,
          { nombre: 'Otra', correo: 'nueva@prueba.example', rol: Rol.TUTOR },
          CONTRASENA,
        ),
      ).rejects.toThrow(/Ya existe/);
    });

    it('un usuario desactivado no inicia sesion y su token deja de valer', async () => {
      const token = await tokenDe('nueva@prueba.example');
      await prisma.usuario.update({
        where: { correo: 'nueva@prueba.example' },
        data: { activo: false },
      });
      await login('nueva@prueba.example').expect(401);
      await get('/api/v1/auth/profile', token).expect(401);
    });
  });

  describe('13. alcance del TUTOR sobre estudiantes', () => {
    it('el tutor solo lista sus estudiantes activos', async () => {
      const { body } = await get(
        '/api/v1/estudiantes',
        await tokenDe('tutora@prueba.example'),
      ).expect(200);
      expect(body.data.map((e: { id: number }) => e.id).sort()).toEqual(
        [ids.deTutora1, ids.deTutora2].sort(),
      );
      expect(
        body.data.every(
          (e: { tutor: { id: number } }) => e.tutor.id === ids.tutora,
        ),
      ).toBe(true);
    });

    it('el tutor consulta un estudiante propio, pero uno ajeno responde 404 (como si no existiera)', async () => {
      const token = await tokenDe('tutora@prueba.example');
      await get(`/api/v1/estudiantes/${ids.deTutora1}`, token).expect(200);

      const ajeno = await get(
        `/api/v1/estudiantes/${ids.deOtroTutor}`,
        token,
      ).expect(404);
      const inexistente = await get('/api/v1/estudiantes/999999', token).expect(
        404,
      );
      expect(ajeno.body.message).toBe(inexistente.body.message);
      expect(JSON.stringify(ajeno.body)).not.toContain('Diana');
    });

    it('al reasignar al estudiante, el tutor anterior pierde el acceso y el nuevo lo obtiene', async () => {
      const tokenTutora = await tokenDe('tutora@prueba.example');
      const tokenTutor = await tokenDe('tutor@prueba.example');
      await prisma.estudiante.update({
        where: { id: ids.deTutora2! },
        data: { tutorId: ids.tutor! },
      });
      try {
        await get(`/api/v1/estudiantes/${ids.deTutora2}`, tokenTutora).expect(
          404,
        );
        await get(`/api/v1/estudiantes/${ids.deTutora2}`, tokenTutor).expect(
          200,
        );
      } finally {
        await prisma.estudiante.update({
          where: { id: ids.deTutora2! },
          data: { tutorId: ids.tutora! },
        });
      }
    });

    it('COORDINADOR y ADMINISTRADOR consultan todos los estudiantes', async () => {
      for (const correo of [
        'coordinacion@prueba.example',
        'admin@prueba.example',
      ]) {
        const token = await tokenDe(correo);
        const { body } = await get('/api/v1/estudiantes', token).expect(200);
        // Listado paginado (Bloque 5): activos de ambos tutores.
        expect(body.data).toHaveLength(3);
        expect(body.meta).toMatchObject({ total: 3, page: 1 });
        await get(`/api/v1/estudiantes/${ids.deOtroTutor}`, token).expect(200);
      }
    });

    it('solo el ADMINISTRADOR consulta usuarios', async () => {
      await get(
        '/api/v1/usuarios',
        await tokenDe('admin@prueba.example'),
      ).expect(200);
      await get(
        '/api/v1/usuarios',
        await tokenDe('coordinacion@prueba.example'),
      ).expect(403);
      await get(
        '/api/v1/usuarios',
        await tokenDe('tutora@prueba.example'),
      ).expect(403);
    });
  });

  async function tokenDe2(correo: string, contrasena: string): Promise<string> {
    return (await login(correo, contrasena).expect(200)).body
      .accessToken as string;
  }
});
