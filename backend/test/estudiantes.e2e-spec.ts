import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { hashContrasena } from '../src/auth/contrasenas.js';
import appConfig, { type AppConfig } from '../src/config/configuration.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { Rol } from '../src/generated/prisma/client.js';

/**
 * Proteccion HTTP de las rutas de estudiantes y catalogos (guards globales,
 * roles y validacion de parametros), sin base de datos. El comportamiento
 * con datos reales se prueba en test/database/estudiantes.db-spec.ts.
 */
const CONTRASENA = 'frase-de-paso-de-prueba-2026';

describe('Estudiantes: proteccion de rutas (e2e)', () => {
  let app: INestApplication;
  const tokens: Record<string, string> = {};
  let consultasAEstudiantes = 0;

  const usuarios = [
    {
      id: 1,
      nombre: 'Admin',
      correo: 'admin@universidad.example',
      rol: Rol.ADMINISTRADOR,
    },
    {
      id: 3,
      nombre: 'Laura Méndez',
      correo: 'tutora@universidad.example',
      rol: Rol.TUTOR,
    },
  ].map((u) => ({
    ...u,
    activo: true,
    passwordHash: '',
    credencialesActualizadasEn: null,
  }));

  const prismaFalso = {
    usuario: {
      findUnique: async ({
        where,
      }: {
        where: { correo?: string; id?: number };
      }) =>
        usuarios.find((u) =>
          where.correo !== undefined
            ? u.correo === where.correo
            : u.id === where.id,
        ) ?? null,
      update: async () => undefined,
    },
    // Si un guard dejara pasar una peticion prohibida, se notaria aqui.
    estudiante: new Proxy(
      {},
      {
        get: () => async () => {
          consultasAEstudiantes++;
          return null;
        },
      },
    ),
    $transaction: async () => {
      consultasAEstudiantes++;
      return null;
    },
    $disconnect: async () => undefined,
  };

  const servidor = () => app.getHttpServer();
  const con = (rol: string) => ({ Authorization: `Bearer ${tokens[rol]}` });

  beforeAll(async () => {
    const hash = await hashContrasena(CONTRASENA);
    for (const u of usuarios) u.passwordHash = hash;

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prismaFalso)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, app.get<AppConfig>(appConfig.KEY));
    await app.init();

    for (const [rol, correo] of [
      ['admin', 'admin@universidad.example'],
      ['tutor', 'tutora@universidad.example'],
    ]) {
      const { body } = await request(servidor())
        .post('/api/v1/auth/login')
        .send({ correo, contrasena: CONTRASENA })
        .expect(200);
      tokens[rol!] = body.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    consultasAEstudiantes = 0;
  });

  const rutas: Array<[string, string, object | null]> = [
    ['get', '/api/v1/estudiantes', null],
    ['get', '/api/v1/estudiantes/1', null],
    [
      'post',
      '/api/v1/estudiantes',
      { matricula: 'S1', nombre: 'Ana Ruiz', carreraId: 1, grupo: '101' },
    ],
    ['patch', '/api/v1/estudiantes/1', { nombre: 'Otro Nombre' }],
    ['delete', '/api/v1/estudiantes/1', null],
    ['post', '/api/v1/estudiantes/1/reactivar', null],
    ['put', '/api/v1/estudiantes/1/tutor', { tutorId: 3 }],
    ['get', '/api/v1/catalogos/carreras', null],
    ['get', '/api/v1/catalogos/grupos', null],
    ['get', '/api/v1/catalogos/tutores', null],
  ];

  it.each(rutas)(
    'sin autenticacion %s %s responde 401',
    async (metodo, ruta, cuerpo) => {
      const { body } = await (
        request(servidor()) as unknown as Record<
          string,
          (r: string) => request.Test
        >
      )[metodo]!(ruta)
        .send(cuerpo ?? {})
        .expect(401);
      expect(body.message).toBe('Sesión inválida o expirada');
      expect(consultasAEstudiantes).toBe(0);
    },
  );

  it.each(rutas.filter(([m, r]) => m !== 'get' || r.endsWith('/tutores')))(
    'el TUTOR no puede %s %s (403)',
    async (metodo, ruta, cuerpo) => {
      const { body } = await (
        request(servidor()) as unknown as Record<
          string,
          (r: string) => request.Test
        >
      )[metodo]!(ruta)
        .set(con('tutor'))
        .send(cuerpo ?? {})
        .expect(403);
      expect(body.message).toBe(
        'No tiene permisos para realizar esta operación',
      );
      expect(consultasAEstudiantes).toBe(0);
    },
  );

  it.each(['abc', '1.5', '1e3', '-1', '0', '01'])(
    'un id no numerico (%s) responde 400 sin consultar la base',
    async (id) => {
      await request(servidor())
        .get(`/api/v1/estudiantes/${id}`)
        .set(con('admin'))
        .expect(400);
      expect(consultasAEstudiantes).toBe(0);
    },
  );

  it('rechaza propiedades no declaradas y filtros invalidos (400)', async () => {
    await request(servidor())
      .post('/api/v1/estudiantes')
      .set(con('admin'))
      .send({
        matricula: 'S1',
        nombre: 'Ana Ruiz',
        carreraId: 1,
        grupo: '101',
        promedio: 10,
      })
      .expect(400);
    await request(servidor())
      .get('/api/v1/estudiantes?limit=1000')
      .set(con('admin'))
      .expect(400);
    await request(servidor())
      .get('/api/v1/estudiantes?estado=borrados')
      .set(con('admin'))
      .expect(400);
    expect(consultasAEstudiantes).toBe(0);
  });

  it('las rutas de estudiantes estan documentadas en Swagger con seguridad Bearer', async () => {
    const { body } = await request(servidor())
      .get('/api/docs-json')
      .expect(200);
    for (const ruta of [
      '/api/v1/estudiantes',
      '/api/v1/estudiantes/{id}',
      '/api/v1/estudiantes/{id}/tutor',
      '/api/v1/estudiantes/{id}/reactivar',
      '/api/v1/catalogos/tutores',
    ]) {
      expect(body.paths).toHaveProperty([ruta]);
    }
    expect(Object.keys(body.paths['/api/v1/estudiantes/{id}']).sort()).toEqual([
      'delete',
      'get',
      'patch',
    ]);
    expect(body.paths['/api/v1/estudiantes'].post.security).toEqual([
      { bearer: [] },
    ]);
  });
});
