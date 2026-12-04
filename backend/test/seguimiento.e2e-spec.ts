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
 * Proteccion HTTP de alertas, intervenciones, dashboard y reportes (guards
 * globales y validacion de entrada) sin base de datos. El comportamiento con
 * datos reales se prueba en test/database/seguimiento.db-spec.ts.
 */
const CONTRASENA = 'frase-de-paso-de-prueba-2026';

describe('Alertas, intervenciones, dashboard y reportes: protección de rutas (e2e)', () => {
  let app: INestApplication;
  let token = '';
  let consultas = 0;

  const usuario = {
    id: 1,
    nombre: 'Admin',
    correo: 'admin@universidad.example',
    rol: Rol.ADMINISTRADOR,
    activo: true,
    passwordHash: '',
    credencialesActualizadasEn: null,
  };

  // Cualquier acceso a datos fuera de la autenticacion se cuenta.
  const espia = new Proxy(
    {},
    {
      get: () => async () => {
        consultas++;
        return null;
      },
    },
  );
  const prismaFalso = {
    usuario: {
      findUnique: async ({ where }: { where: { correo?: string; id?: number } }) =>
        where.correo === usuario.correo || where.id === usuario.id ? usuario : null,
      update: async () => undefined,
    },
    alerta: espia,
    intervencion: espia,
    estudiante: espia,
    $transaction: async () => {
      consultas++;
      return null;
    },
    $disconnect: async () => undefined,
  };

  const servidor = () => app.getHttpServer();
  const llamar = (metodo: string, ruta: string) =>
    (request(servidor()) as unknown as Record<string, (r: string) => request.Test>)[
      metodo
    ]!(ruta);

  beforeAll(async () => {
    usuario.passwordHash = await hashContrasena(CONTRASENA);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prismaFalso)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, app.get<AppConfig>(appConfig.KEY));
    await app.init();
    const { body } = await request(servidor())
      .post('/api/v1/auth/login')
      .send({ correo: usuario.correo, contrasena: CONTRASENA })
      .expect(200);
    token = body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    consultas = 0;
  });

  const rutas: Array<[string, string]> = [
    ['get', '/api/v1/alertas'],
    ['get', '/api/v1/alertas/1'],
    ['post', '/api/v1/alertas'],
    ['patch', '/api/v1/alertas/1/estado'],
    ['get', '/api/v1/intervenciones'],
    ['get', '/api/v1/intervenciones/1'],
    ['post', '/api/v1/intervenciones'],
    ['patch', '/api/v1/intervenciones/1'],
    ['patch', '/api/v1/intervenciones/1/estado'],
    ['post', '/api/v1/intervenciones/1/seguimientos'],
    ['get', '/api/v1/dashboard'],
    ['get', '/api/v1/reportes'],
    ['get', '/api/v1/reportes/exportar'],
    ['get', '/api/v1/catalogos/tipos-intervencion'],
    ['get', '/api/v1/catalogos/responsables'],
  ];

  it.each(rutas)('sin autenticación %s %s responde 401', async (metodo, ruta) => {
    const { body } = await llamar(metodo, ruta).send({}).expect(401);
    expect(body.message).toBe('Sesión inválida o expirada');
    expect(consultas).toBe(0);
  });

  it.each([
    ['post', '/api/v1/alertas', { estudianteId: 1, motivo: 'Motivo', nivel: 'ALTO', fuenteDeteccion: 'Entrevista', origen: 'AUTOMATICA' }],
    ['post', '/api/v1/alertas', { estudianteId: 1, motivo: 'Motivo', nivel: 'CRITICO', fuenteDeteccion: 'Entrevista' }],
    ['post', '/api/v1/alertas', { estudianteId: 1, motivo: '  ', nivel: 'ALTO', fuenteDeteccion: 'Entrevista' }],
    ['patch', '/api/v1/alertas/1/estado', { estado: 'BORRADA' }],
    ['post', '/api/v1/intervenciones', { estudianteId: 1, tipoId: 1, responsableId: 2, fechaProgramada: '2026-02-30' }],
    ['post', '/api/v1/intervenciones', { estudianteId: 1, tipoId: 1, responsableId: 2, fechaProgramada: '2026-03-01', estado: 'REALIZADA' }],
    ['patch', '/api/v1/intervenciones/1/estado', { estado: 'REALIZADA', fechaRealizada: '01/03/2026' }],
    ['patch', '/api/v1/intervenciones/1/estado', { estado: 'REALIZADA', resultado: 'EXCELENTE' }],
    ['post', '/api/v1/intervenciones/1/seguimientos', { descripcion: '' }],
  ])('%s %s con datos inválidos responde 400 sin consultar la base', async (metodo, ruta, cuerpo) => {
    await llamar(metodo, ruta).set({ Authorization: `Bearer ${token}` }).send(cuerpo).expect(400);
    expect(consultas).toBe(0);
  });

  it.each([
    '/api/v1/alertas?estado=BORRADA',
    '/api/v1/alertas?limit=1000',
    '/api/v1/alertas?origen=X',
    '/api/v1/intervenciones?desde=2026-13-01',
    '/api/v1/intervenciones?resultado=X',
    '/api/v1/reportes?carreraId=abc',
    '/api/v1/reportes/exportar?grupo=%3D1',
    '/api/v1/alertas/abc',
    '/api/v1/intervenciones/0',
  ])('GET %s responde 400', async (ruta) => {
    await request(servidor()).get(ruta).set({ Authorization: `Bearer ${token}` }).expect(400);
    expect(consultas).toBe(0);
  });

  it('las rutas nuevas están documentadas en Swagger', async () => {
    const { body } = await request(servidor()).get('/api/docs-json').expect(200);
    for (const ruta of [
      '/api/v1/alertas',
      '/api/v1/alertas/{id}',
      '/api/v1/alertas/{id}/estado',
      '/api/v1/intervenciones',
      '/api/v1/intervenciones/{id}',
      '/api/v1/intervenciones/{id}/estado',
      '/api/v1/intervenciones/{id}/seguimientos',
      '/api/v1/dashboard',
      '/api/v1/reportes',
      '/api/v1/reportes/exportar',
    ]) {
      expect(body.paths).toHaveProperty([ruta]);
    }
    // Las intervenciones no se borran: se cancelan.
    expect(body.paths['/api/v1/intervenciones/{id}']).not.toHaveProperty('delete');
  });
});
