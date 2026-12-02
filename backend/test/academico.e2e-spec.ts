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
 * Proteccion HTTP de las rutas academicas (guards, roles y validacion), sin
 * base de datos. El comportamiento con datos reales esta en
 * test/database/academico.db-spec.ts.
 */
const CONTRASENA = 'frase-de-paso-de-prueba-2026';

describe('Informacion academica: proteccion de rutas (e2e)', () => {
  let app: INestApplication;
  const tokens: Record<string, string> = {};
  let accesosADatos = 0;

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

  // Cualquier acceso a datos academicos se contabiliza: un guard que dejara
  // pasar una peticion prohibida se notaria aqui.
  const modelo = () =>
    new Proxy(
      {},
      {
        get: () => async () => {
          accesosADatos++;
          return null;
        },
      },
    );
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
    periodoAcademico: modelo(),
    inscripcion: modelo(),
    calificacion: modelo(),
    asistencia: modelo(),
    estudiante: modelo(),
    $transaction: async () => {
      accesosADatos++;
      return null;
    },
    $disconnect: async () => undefined,
  };

  const servidor = () => app.getHttpServer();
  type Metodo = 'get' | 'post' | 'patch';
  const llamar = (metodo: Metodo, ruta: string) =>
    (
      request(servidor()) as unknown as Record<
        Metodo,
        (r: string) => request.Test
      >
    )[metodo](ruta);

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
    ] as const) {
      const { body } = await request(servidor())
        .post('/api/v1/auth/login')
        .send({ correo, contrasena: CONTRASENA })
        .expect(200);
      tokens[rol] = body.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    accesosADatos = 0;
  });

  const escrituras: Array<[Metodo, string, object]> = [
    [
      'post',
      '/api/v1/periodos',
      {
        clave: '2027-1',
        nombre: 'Enero - Junio 2027',
        fechaInicio: '2027-01-11',
        fechaFin: '2027-06-18',
      },
    ],
    ['patch', '/api/v1/periodos/1', { nombre: 'Otro nombre' }],
    ['patch', '/api/v1/periodos/1/estado', { estado: 'EN_CURSO' }],
    [
      'post',
      '/api/v1/inscripciones',
      { estudianteId: 1, materiaId: 1, periodoId: 1 },
    ],
    [
      'patch',
      '/api/v1/inscripciones/1/estado',
      { estado: 'BAJA', motivo: 'Solicitud' },
    ],
    [
      'post',
      '/api/v1/inscripciones/1/calificaciones',
      { tipo: 'PARCIAL', valor: 9 },
    ],
    ['patch', '/api/v1/calificaciones/1', { valor: 10, motivo: 'Cambio' }],
    [
      'post',
      '/api/v1/inscripciones/1/asistencias',
      { fecha: '2027-03-15', estado: 'PRESENTE' },
    ],
    [
      'patch',
      '/api/v1/asistencias/1',
      { estado: 'PRESENTE', motivo: 'Cambio' },
    ],
  ];
  const lecturas: Array<[Metodo, string, object]> = [
    ['get', '/api/v1/periodos', {}],
    ['get', '/api/v1/periodos/1', {}],
    ['get', '/api/v1/estudiantes/1/inscripciones', {}],
    ['get', '/api/v1/inscripciones/1', {}],
    ['get', '/api/v1/inscripciones/1/calificaciones', {}],
    ['get', '/api/v1/calificaciones/1', {}],
    ['get', '/api/v1/inscripciones/1/asistencias', {}],
    ['get', '/api/v1/asistencias/1', {}],
    ['get', '/api/v1/estudiantes/1/historial-academico', {}],
    ['get', '/api/v1/estudiantes/1/resumen-academico', {}],
    ['get', '/api/v1/catalogos/materias', {}],
  ];

  it.each([...escrituras, ...lecturas])(
    'sin autenticacion %s %s responde 401',
    async (metodo, ruta, cuerpo) => {
      const { body } = await llamar(metodo, ruta).send(cuerpo).expect(401);
      expect(body.message).toBe('Sesión inválida o expirada');
      expect(accesosADatos).toBe(0);
    },
  );

  it.each(escrituras)(
    'el TUTOR no puede %s %s (403): no administra periodos ni modifica datos academicos',
    async (metodo, ruta, cuerpo) => {
      const { body } = await llamar(metodo, ruta)
        .set('Authorization', `Bearer ${tokens.tutor}`)
        .send(cuerpo)
        .expect(403);
      expect(body.message).toBe(
        'No tiene permisos para realizar esta operación',
      );
      expect(accesosADatos).toBe(0);
    },
  );

  it.each(['abc', '0', '1e3', '01', '-5'])(
    'un id no valido (%s) responde 400 sin consultar datos',
    async (id) => {
      await llamar('get', `/api/v1/inscripciones/${id}/calificaciones`)
        .set('Authorization', `Bearer ${tokens.admin}`)
        .expect(400);
      await llamar('patch', `/api/v1/asistencias/${id}`)
        .set('Authorization', `Bearer ${tokens.admin}`)
        .send({ estado: 'PRESENTE', motivo: 'x' })
        .expect(400);
      expect(accesosADatos).toBe(0);
    },
  );

  it('rechaza cuerpos invalidos o con campos no declarados (400) sin consultar datos', async () => {
    const con = { Authorization: `Bearer ${tokens.admin}` };
    await llamar('post', '/api/v1/inscripciones/1/calificaciones')
      .set(con)
      .send({ tipo: 'PARCIAL', valor: -1 })
      .expect(400);
    await llamar('post', '/api/v1/inscripciones/1/calificaciones')
      .set(con)
      .send({ tipo: 'PARCIAL', valor: 8, promedio: 8 })
      .expect(400);
    await llamar('patch', '/api/v1/calificaciones/1')
      .set(con)
      .send({ valor: 9 })
      .expect(400); // sin motivo
    await llamar('post', '/api/v1/inscripciones/1/asistencias')
      .set(con)
      .send({ fecha: '2027-03-15', estado: 'FALTA' })
      .expect(400);
    await llamar('post', '/api/v1/periodos')
      .set(con)
      .send({
        clave: 'X',
        nombre: 'Periodo',
        fechaInicio: '2027-01-01',
        fechaFin: '2027-06-01',
        estado: 'FINALIZADO',
      })
      .expect(400);
    expect(accesosADatos).toBe(0);
  });

  it('todas las rutas academicas estan documentadas en Swagger con seguridad Bearer', async () => {
    const { body } = await request(servidor())
      .get('/api/docs-json')
      .expect(200);
    const esperadas: Record<string, string[]> = {
      '/api/v1/periodos': ['get', 'post'],
      '/api/v1/periodos/{id}': ['get', 'patch'],
      '/api/v1/periodos/{id}/estado': ['patch'],
      '/api/v1/estudiantes/{id}/inscripciones': ['get'],
      '/api/v1/inscripciones': ['post'],
      '/api/v1/inscripciones/{id}': ['get'],
      '/api/v1/inscripciones/{id}/estado': ['patch'],
      '/api/v1/inscripciones/{id}/calificaciones': ['get', 'post'],
      '/api/v1/calificaciones/{id}': ['get', 'patch'],
      '/api/v1/inscripciones/{id}/asistencias': ['get', 'post'],
      '/api/v1/asistencias/{id}': ['get', 'patch'],
      '/api/v1/estudiantes/{id}/historial-academico': ['get'],
      '/api/v1/estudiantes/{id}/resumen-academico': ['get'],
      '/api/v1/catalogos/materias': ['get'],
    };
    for (const [ruta, metodos] of Object.entries(esperadas)) {
      expect(Object.keys(body.paths[ruta] ?? {}).sort()).toEqual(
        metodos.sort(),
      );
      for (const m of metodos)
        expect(body.paths[ruta][m].security).toEqual([{ bearer: [] }]);
    }
  });
});
