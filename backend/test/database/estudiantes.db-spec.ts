import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HASH_BLOQUEADO } from '../../prisma/seed.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import appConfig, { type AppConfig } from '../../src/config/configuration.js';
import {
  EstadoIntervencion,
  EstadoPeriodo,
  NivelRiesgo,
  OrigenAlerta,
  type PrismaClient,
  Rol,
  TipoCalificacion,
} from '../../src/generated/prisma/client.js';
import { establecerContrasena } from '../../src/usuarios/cuentas.js';
import { createTestPrisma, resetDatabase } from './test-prisma.js';

/**
 * Gestion de estudiantes de extremo a extremo (HTTP -> NestJS -> PostgreSQL
 * real en satade_test), mas las reglas de integridad de la base.
 */
describe('Gestion de estudiantes (HTTP + PostgreSQL)', () => {
  const CONTRASENA = 'frase-de-paso-de-prueba-2026';
  let prisma: PrismaClient;
  let app: INestApplication;
  const id: Record<string, number> = {};
  const token: Record<string, string> = {};
  let secuencia = 0;

  const servidor = () => app.getHttpServer();
  const como = (rol: string) => ({ Authorization: `Bearer ${token[rol]}` });
  const api = {
    get: (ruta: string, rol: string) =>
      request(servidor()).get(`/api/v1${ruta}`).set(como(rol)),
    post: (ruta: string, rol: string, cuerpo: object = {}) =>
      request(servidor()).post(`/api/v1${ruta}`).set(como(rol)).send(cuerpo),
    patch: (ruta: string, rol: string, cuerpo: object) =>
      request(servidor()).patch(`/api/v1${ruta}`).set(como(rol)).send(cuerpo),
    put: (ruta: string, rol: string, cuerpo: object) =>
      request(servidor()).put(`/api/v1${ruta}`).set(como(rol)).send(cuerpo),
    delete: (ruta: string, rol: string) =>
      request(servidor()).delete(`/api/v1${ruta}`).set(como(rol)),
  };
  const datos = (extra: object = {}) => ({
    matricula: `E${++secuencia}`,
    nombre: `Estudiante ${secuencia}`,
    carreraId: id.software,
    grupo: '101',
    ...extra,
  });
  /** Registra por la API (como COORDINADOR) y devuelve el detalle. */
  const registrar = async (extra: object = {}) =>
    (await api.post('/estudiantes', 'coordinacion', datos(extra)).expect(201))
      .body;

  beforeAll(async () => {
    prisma = createTestPrisma();
    await resetDatabase(prisma);

    for (const [clave, rol, activo] of [
      ['admin', Rol.ADMINISTRADOR, true],
      ['coordinacion', Rol.COORDINADOR, true],
      ['tutora', Rol.TUTOR, true],
      ['tutor', Rol.TUTOR, true],
      ['tutorInactivo', Rol.TUTOR, false],
    ] as const) {
      const u = await prisma.usuario.create({
        data: {
          nombre: `Usuario ${clave}`,
          correo: `${clave.toLowerCase()}@prueba.example`,
          rol,
          activo,
          passwordHash: HASH_BLOQUEADO,
        },
      });
      id[clave] = u.id;
      if (activo) await establecerContrasena(prisma, u.correo, CONTRASENA);
    }
    id.software = (
      await prisma.carrera.create({
        data: { nombre: 'Ingeniería de software' },
      })
    ).id;
    id.medicina = (
      await prisma.carrera.create({ data: { nombre: 'Medicina' } })
    ).id;
    id.cerrada = (
      await prisma.carrera.create({
        data: { nombre: 'Carrera cerrada', activo: false },
      })
    ).id;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, app.get<AppConfig>(appConfig.KEY));
    await app.init();

    for (const clave of ['admin', 'coordinacion', 'tutora', 'tutor']) {
      const { body } = await request(servidor())
        .post('/api/v1/auth/login')
        .send({ correo: `${clave}@prueba.example`, contrasena: CONTRASENA })
        .expect(200);
      token[clave] = body.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  // ──────────────────────────────── Registro ────────────────────────────────
  describe('POST /estudiantes', () => {
    it('ADMINISTRADOR y COORDINADOR registran; el tutor queda en el historial', async () => {
      for (const rol of ['admin', 'coordinacion']) {
        const { body } = await api
          .post(
            '/estudiantes',
            rol,
            datos({
              tutorId: id.tutora,
              correoInstitucional: `X${secuencia}@U.example`,
              fechaNacimiento: '2005-04-18',
            }),
          )
          .expect(201);
        expect(body).toMatchObject({
          activo: true,
          carrera: { id: id.software, nombre: 'Ingeniería de software' },
          tutor: { id: id.tutora },
          fechaNacimiento: '2005-04-18',
          riesgoActual: null,
          asignaciones: [
            {
              tutor: { id: id.tutora },
              asignadoPor: { id: id[rol] },
              fechaFin: null,
              motivo: 'Asignación inicial',
            },
          ],
        });
        expect(body.correoInstitucional).toBe(
          body.correoInstitucional.toLowerCase(),
        );
        expect(JSON.stringify(body)).not.toMatch(/passwordHash|argon2/);
      }
    });

    it('el TUTOR no puede registrar (403) y no se crea nada', async () => {
      const antes = await prisma.estudiante.count();
      await api.post('/estudiantes', 'tutora', datos()).expect(403);
      expect(await prisma.estudiante.count()).toBe(antes);
    });

    it('rechaza matricula duplicada (sin distinguir mayusculas) con 409', async () => {
      const { matricula } = await registrar();
      const { body } = await api
        .post(
          '/estudiantes',
          'admin',
          datos({ matricula: matricula.toLowerCase() }),
        )
        .expect(409);
      expect(body.message).toBe('Ya existe un estudiante con esa matrícula');
    });

    it('dos registros simultaneos con la misma matricula: solo uno se crea', async () => {
      const cuerpo = datos();
      const respuestas = await Promise.all(
        [1, 2, 3].map(() => api.post('/estudiantes', 'admin', cuerpo)),
      );
      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409, 409]);
      expect(
        await prisma.estudiante.count({
          where: { matricula: cuerpo.matricula },
        }),
      ).toBe(1);
    });

    it.each([
      [
        'carrera inexistente',
        { carreraId: 999_999 },
        'La carrera indicada no existe',
      ],
      [
        'carrera inactiva',
        () => ({ carreraId: id.cerrada }),
        'La carrera indicada está inactiva',
      ],
      [
        'tutor inexistente',
        { tutorId: 999_999 },
        'El tutor indicado no existe',
      ],
      [
        'tutor inactivo',
        () => ({ tutorId: id.tutorInactivo }),
        'El tutor indicado está inactivo',
      ],
      [
        'usuario sin rol TUTOR',
        () => ({ tutorId: id.coordinacion }),
        'El usuario indicado no tiene rol TUTOR',
      ],
    ])('rechaza %s con 400', async (_caso, extra, mensaje) => {
      const antes = await prisma.estudiante.count();
      const { body } = await api
        .post(
          '/estudiantes',
          'admin',
          datos(typeof extra === 'function' ? extra() : extra),
        )
        .expect(400);
      expect(body.message).toBe(mensaje);
      expect(await prisma.estudiante.count()).toBe(antes);
    });

    it('no acepta nombres en lugar de identificadores (contrato actual del frontend)', async () => {
      await api
        .post('/estudiantes', 'admin', {
          matricula: 'NOMB1',
          nombre: 'Ana Ruiz',
          carrera: 'Medicina',
          grupo: '101',
          tutor: 'Rosa Martinez',
        })
        .expect(400);
    });
  });

  // ──────────────────────────── Listado y consulta ──────────────────────────
  describe('GET /estudiantes y /estudiantes/:id', () => {
    let deTutora: number;
    let deTutor: number;

    beforeAll(async () => {
      deTutora = (
        await registrar({
          nombre: 'Zoe Alcántara',
          grupo: '3A',
          tutorId: id.tutora,
        })
      ).id;
      deTutor = (
        await registrar({
          nombre: 'Zacarías Bravo',
          grupo: '3A',
          carreraId: id.medicina,
          tutorId: id.tutor,
        })
      ).id;
    });

    it('ADMINISTRADOR y COORDINADOR ven a todos, con paginacion consistente', async () => {
      const total = await prisma.estudiante.count({ where: { activo: true } });
      for (const rol of ['admin', 'coordinacion']) {
        const { body } = await api
          .get('/estudiantes?limit=2&page=1', rol)
          .expect(200);
        expect(body.meta).toEqual({
          total,
          page: 1,
          limit: 2,
          totalPages: Math.ceil(total / 2),
        });
        expect(body.data).toHaveLength(2);

        const ultima = await api
          .get(`/estudiantes?limit=2&page=${body.meta.totalPages}`, rol)
          .expect(200);
        expect(ultima.body.data.length).toBeGreaterThan(0);
        const fuera = await api
          .get(`/estudiantes?limit=2&page=${body.meta.totalPages + 1}`, rol)
          .expect(200);
        expect(fuera.body.data).toEqual([]);
      }
      await api.get(`/estudiantes/${deTutor}`, 'coordinacion').expect(200);
    });

    it('filtra por busqueda, carrera, grupo y tutor', async () => {
      const ids = async (query: string) =>
        (
          await api.get(`/estudiantes?${query}`, 'admin').expect(200)
        ).body.data.map((e: { id: number }) => e.id);

      expect(await ids('q=ZOE ALC')).toEqual([deTutora]);
      expect(await ids(`q=${encodeURIComponent('zacarías')}`)).toEqual([
        deTutor,
      ]);
      expect(await ids(`grupo=3a&carreraId=${id.medicina}`)).toEqual([deTutor]);
      expect(await ids(`grupo=3A&tutorId=${id.tutora}`)).toEqual([deTutora]);
    });

    it('el TUTOR solo ve a sus estudiantes asignados', async () => {
      const { body } = await api
        .get('/estudiantes?limit=100', 'tutora')
        .expect(200);
      expect(body.data.length).toBeGreaterThan(0);
      expect(
        body.data.every(
          (e: { tutor: { id: number } }) => e.tutor.id === id.tutora,
        ),
      ).toBe(true);
      expect(body.meta.total).toBe(
        await prisma.estudiante.count({
          where: { tutorId: id.tutora, activo: true },
        }),
      );
    });

    it('el TUTOR no puede alterar filtros para evadir su alcance', async () => {
      await api.get(`/estudiantes?tutorId=${id.tutor}`, 'tutora').expect(403);
      await api.get(`/estudiantes?tutorId=${id.tutora}`, 'tutora').expect(403);
      await api.get('/estudiantes?estado=todos', 'tutora').expect(403);
      await api.get('/estudiantes?estado=inactivos', 'tutora').expect(403);
      // Los filtros permitidos se combinan con su alcance, nunca lo amplian.
      const { body } = await api
        .get(`/estudiantes?q=Zacar&carreraId=${id.medicina}`, 'tutora')
        .expect(200);
      expect(body.data).toEqual([]);
    });

    it('el TUTOR recibe 404 al consultar por ID a un estudiante ajeno, igual que uno inexistente', async () => {
      await api.get(`/estudiantes/${deTutora}`, 'tutora').expect(200);
      const ajeno = await api
        .get(`/estudiantes/${deTutor}`, 'tutora')
        .expect(404);
      const inexistente = await api
        .get('/estudiantes/999999', 'tutora')
        .expect(404);
      expect(ajeno.body.message).toBe(inexistente.body.message);
      expect(JSON.stringify(ajeno.body)).not.toContain('Zacarías');
    });

    it('el detalle incluye el riesgo actual de la ultima evaluacion existente (sin inventar datos)', async () => {
      const reglas = await prisma.versionReglasRiesgo.create({
        data: {
          version: 'v-test',
          parametros: {},
          creadoPorId: id.coordinacion,
        },
      });
      await prisma.evaluacionRiesgo.create({
        data: {
          estudianteId: deTutora,
          versionReglasId: reglas.id,
          nivel: NivelRiesgo.BAJO,
          fechaEvaluacion: new Date('2026-01-01'),
        },
      });
      await prisma.evaluacionRiesgo.create({
        data: {
          estudianteId: deTutora,
          versionReglasId: reglas.id,
          nivel: NivelRiesgo.ALTO,
          fechaEvaluacion: new Date('2026-03-01'),
        },
      });

      const { body } = await api
        .get(`/estudiantes/${deTutora}`, 'tutora')
        .expect(200);
      expect(body.riesgoActual).toEqual({
        nivel: 'ALTO',
        fechaEvaluacion: '2026-03-01T00:00:00.000Z',
      });
      expect(body).not.toHaveProperty('promedio');
      expect(body).not.toHaveProperty('asistencia');
    });

    it('sin autenticacion responde 401', async () => {
      await request(servidor()).get('/api/v1/estudiantes').expect(401);
      await request(servidor())
        .get(`/api/v1/estudiantes/${deTutora}`)
        .expect(401);
    });
  });

  // ──────────────────────────────── Edicion ─────────────────────────────────
  describe('PATCH /estudiantes/:id', () => {
    it('edita campos validos y borra los de contacto con null', async () => {
      const e = await registrar({ telefono: '228 123 4567' });
      const { body } = await api
        .patch(`/estudiantes/${e.id}`, 'admin', {
          nombre: 'Nombre Editado',
          grupo: '2b',
          telefono: null,
        })
        .expect(200);
      expect(body).toMatchObject({
        nombre: 'Nombre Editado',
        grupo: '2B',
        telefono: null,
        matricula: e.matricula,
      });
    });

    it('rechaza una matricula de otro estudiante (409), pero acepta la propia', async () => {
      const [a, b] = [await registrar(), await registrar()];
      await api
        .patch(`/estudiantes/${a.id}`, 'coordinacion', {
          matricula: b.matricula,
        })
        .expect(409);
      await api
        .patch(`/estudiantes/${a.id}`, 'coordinacion', {
          matricula: a.matricula,
        })
        .expect(200);
    });

    it('rechaza cambiar de carrera si hay inscripciones de su carrera; sin inscripciones lo permite', async () => {
      const e = await registrar({ tutorId: id.tutora });
      const materia = await prisma.materia.create({
        data: {
          carreraId: id.software,
          clave: `M-${e.id}`,
          nombre: `Materia ${e.id}`,
        },
      });
      const periodo = await prisma.periodoAcademico.create({
        data: {
          clave: `P-${e.id}`,
          nombre: 'Periodo',
          fechaInicio: new Date('2026-02-01'),
          fechaFin: new Date('2026-06-30'),
          estado: EstadoPeriodo.EN_CURSO,
        },
      });
      const inscripcion = await prisma.inscripcion.create({
        data: {
          estudianteId: e.id,
          materiaId: materia.id,
          periodoId: periodo.id,
        },
      });

      const { body } = await api
        .patch(`/estudiantes/${e.id}`, 'admin', { carreraId: id.medicina })
        .expect(409);
      expect(body.message).toMatch(/1 inscripción\(es\)/);
      expect(
        (await prisma.estudiante.findUniqueOrThrow({ where: { id: e.id } }))
          .carreraId,
      ).toBe(id.software);
      expect(
        await prisma.inscripcion.findUnique({ where: { id: inscripcion.id } }),
      ).not.toBeNull();

      const libre = await registrar();
      await api
        .patch(`/estudiantes/${libre.id}`, 'admin', { carreraId: id.medicina })
        .expect(200);
      await api
        .patch(`/estudiantes/${libre.id}`, 'admin', { carreraId: id.cerrada })
        .expect(400);
    });

    it('no permite modificar tutor, estado ni campos calculados por PATCH (400)', async () => {
      const e = await registrar();
      for (const cuerpo of [
        { tutorId: id.tutora },
        { activo: false },
        { promedio: 10 },
        { nivelRiesgo: 'bajo' },
        { creadoEn: '2020-01-01' },
      ]) {
        await api.patch(`/estudiantes/${e.id}`, 'admin', cuerpo).expect(400);
      }
    });

    it('el TUTOR no puede editar ni dar de baja, ni siquiera a sus estudiantes (403)', async () => {
      const e = await registrar({ tutorId: id.tutora });
      await api
        .patch(`/estudiantes/${e.id}`, 'tutora', { nombre: 'Cambio Indebido' })
        .expect(403);
      await api.delete(`/estudiantes/${e.id}`, 'tutora').expect(403);
      await api
        .put(`/estudiantes/${e.id}/tutor`, 'tutora', { tutorId: id.tutor })
        .expect(403);
      await api
        .put(`/estudiantes/${e.id}/tutor`, 'tutora', { tutorId: null })
        .expect(403);
      const actual = await prisma.estudiante.findUniqueOrThrow({
        where: { id: e.id },
      });
      expect(actual).toMatchObject({
        nombre: e.nombre,
        activo: true,
        tutorId: id.tutora,
      });
    });
  });

  // ───────────────────────── Asignacion de tutor ────────────────────────────
  describe('PUT /estudiantes/:id/tutor', () => {
    it('cambia, repite (sin efecto) y quita el tutor conservando el historial', async () => {
      const e = await registrar({ tutorId: id.tutora });

      await api
        .put(`/estudiantes/${e.id}/tutor`, 'coordinacion', {
          tutorId: id.tutor,
          motivo: 'Cambio de horario',
        })
        .expect(200);
      await api
        .put(`/estudiantes/${e.id}/tutor`, 'admin', { tutorId: id.tutor })
        .expect(200); // sin cambio
      const { body } = await api
        .put(`/estudiantes/${e.id}/tutor`, 'admin', { tutorId: null })
        .expect(200);

      expect(body.tutor).toBeNull();
      expect(body.asignaciones).toHaveLength(2);
      expect(
        body.asignaciones.every(
          (a: { fechaFin: string | null }) => a.fechaFin !== null,
        ),
      ).toBe(true);
      expect(body.asignaciones[0]).toMatchObject({
        tutor: { id: id.tutor },
        asignadoPor: { id: id.coordinacion },
        motivo: 'Cambio de horario',
      });

      // La tutora anterior pierde el acceso; el nuevo tutor tambien, al quitarse.
      await api.get(`/estudiantes/${e.id}`, 'tutora').expect(404);
      await api.get(`/estudiantes/${e.id}`, 'tutor').expect(404);
    });

    it('valida al tutor en la base de datos', async () => {
      const e = await registrar();
      await api
        .put(`/estudiantes/${e.id}/tutor`, 'admin', {
          tutorId: id.tutorInactivo,
        })
        .expect(400);
      await api
        .put(`/estudiantes/${e.id}/tutor`, 'admin', { tutorId: id.admin })
        .expect(400);
      await api
        .put(`/estudiantes/${e.id}/tutor`, 'admin', { tutorId: 999_999 })
        .expect(400);
      await api
        .put('/estudiantes/999999/tutor', 'admin', { tutorId: id.tutora })
        .expect(404);
      expect(
        await prisma.asignacionTutor.count({ where: { estudianteId: e.id } }),
      ).toBe(0);
    });

    it('asignaciones simultaneas dejan un estado consistente (una sola vigente, igual al tutor actual)', async () => {
      const e = await registrar();
      const respuestas = await Promise.all(
        [id.tutora, id.tutor, id.tutora, id.tutor].map((tutorId) =>
          api.put(`/estudiantes/${e.id}/tutor`, 'admin', { tutorId }),
        ),
      );
      expect(respuestas.every((r) => r.status === 200)).toBe(true);

      const estudiante = await prisma.estudiante.findUniqueOrThrow({
        where: { id: e.id },
      });
      const vigentes = await prisma.asignacionTutor.findMany({
        where: { estudianteId: e.id, fechaFin: null },
      });
      expect(vigentes).toHaveLength(1);
      expect(vigentes[0]!.tutorId).toBe(estudiante.tutorId);
    });
  });

  // ──────────────────────── Baja logica y reactivacion ──────────────────────
  describe('DELETE /estudiantes/:id y POST /estudiantes/:id/reactivar', () => {
    it('la baja conserva todo el historial, cierra la asignacion y oculta al estudiante', async () => {
      const e = await registrar({ tutorId: id.tutora });

      // Historial completo del estudiante.
      const materia = await prisma.materia.create({
        data: {
          carreraId: id.software,
          clave: `H-${e.id}`,
          nombre: `Historia ${e.id}`,
        },
      });
      const periodo = await prisma.periodoAcademico.create({
        data: {
          clave: `PH-${e.id}`,
          nombre: 'Periodo',
          fechaInicio: new Date('2026-02-01'),
          fechaFin: new Date('2026-06-30'),
          estado: EstadoPeriodo.EN_CURSO,
        },
      });
      const inscripcion = await prisma.inscripcion.create({
        data: {
          estudianteId: e.id,
          materiaId: materia.id,
          periodoId: periodo.id,
        },
      });
      await prisma.calificacion.create({
        data: {
          inscripcionId: inscripcion.id,
          tipo: TipoCalificacion.PARCIAL,
          nombre: 'Parcial 1',
          valor: 6.5,
          registradoPorId: id.tutora,
        },
      });
      const reglas = await prisma.versionReglasRiesgo.create({
        data: {
          version: `vh-${e.id}`,
          parametros: {},
          creadoPorId: id.coordinacion,
        },
      });
      const evaluacion = await prisma.evaluacionRiesgo.create({
        data: {
          estudianteId: e.id,
          versionReglasId: reglas.id,
          nivel: NivelRiesgo.ALTO,
        },
      });
      const alerta = await prisma.alerta.create({
        data: {
          origen: OrigenAlerta.AUTOMATICA,
          estudianteId: e.id,
          evaluacionId: evaluacion.id,
          motivo: 'Baja calificación',
          nivel: NivelRiesgo.ALTO,
        },
      });
      const tipo = await prisma.tipoIntervencion.create({
        data: { nombre: `Tutoría ${e.id}` },
      });
      await prisma.intervencion.create({
        data: {
          estudianteId: e.id,
          alertaId: alerta.id,
          tipoId: tipo.id,
          responsableId: id.tutora,
          registradoPorId: id.tutora,
          fechaProgramada: new Date('2026-03-01'),
          estado: EstadoIntervencion.PROGRAMADA,
        },
      });
      const historial = async () => ({
        inscripciones: await prisma.inscripcion.count({
          where: { estudianteId: e.id },
        }),
        calificaciones: await prisma.calificacion.count({
          where: { inscripcion: { estudianteId: e.id } },
        }),
        evaluaciones: await prisma.evaluacionRiesgo.count({
          where: { estudianteId: e.id },
        }),
        alertas: await prisma.alerta.count({ where: { estudianteId: e.id } }),
        intervenciones: await prisma.intervencion.count({
          where: { estudianteId: e.id },
        }),
        asignaciones: await prisma.asignacionTutor.count({
          where: { estudianteId: e.id },
        }),
      });
      const antes = await historial();

      const { body } = await api
        .delete(`/estudiantes/${e.id}`, 'coordinacion')
        .expect(200);
      expect(body).toMatchObject({
        activo: false,
        tutor: null,
        riesgoActual: { nivel: 'ALTO' },
      });
      expect(body.asignaciones[0].fechaFin).not.toBeNull();
      expect(await historial()).toEqual(antes);

      // Fuera de los listados por defecto; visible si se pide explicitamente.
      const activos = await api
        .get(`/estudiantes?q=${e.matricula}`, 'admin')
        .expect(200);
      expect(activos.body.data).toEqual([]);
      const inactivos = await api
        .get(`/estudiantes?q=${e.matricula}&estado=inactivos`, 'admin')
        .expect(200);
      expect(inactivos.body.data.map((x: { id: number }) => x.id)).toEqual([
        e.id,
      ]);
      await api.get(`/estudiantes/${e.id}`, 'coordinacion').expect(200);
      await api.get(`/estudiantes/${e.id}`, 'tutora').expect(404);

      // Operaciones incompatibles con la baja.
      await api
        .patch(`/estudiantes/${e.id}`, 'admin', { nombre: 'No Debe' })
        .expect(409);
      await api
        .put(`/estudiantes/${e.id}/tutor`, 'admin', { tutorId: id.tutora })
        .expect(409);
      await api.delete(`/estudiantes/${e.id}`, 'admin').expect(409);

      // Reactivacion: sin tutor; se reasigna despues y el historial crece.
      const reactivado = await api
        .post(`/estudiantes/${e.id}/reactivar`, 'admin')
        .expect(200);
      expect(reactivado.body).toMatchObject({ activo: true, tutor: null });
      await api.post(`/estudiantes/${e.id}/reactivar`, 'admin').expect(409);
      const reasignado = await api
        .put(`/estudiantes/${e.id}/tutor`, 'admin', { tutorId: id.tutor })
        .expect(200);
      expect(reasignado.body.asignaciones).toHaveLength(2);
      expect(await historial()).toEqual({ ...antes, asignaciones: 2 });
    });

    it('el TUTOR no puede reactivar (403)', async () => {
      const e = await registrar();
      await api.delete(`/estudiantes/${e.id}`, 'admin').expect(200);
      await api.post(`/estudiantes/${e.id}/reactivar`, 'tutora').expect(403);
    });

    it('la baja de su ultimo estudiante permite desactivar al tutor (trigger del Bloque 3)', async () => {
      const tutorTemporal = await prisma.usuario.create({
        data: {
          nombre: 'Tutor Temporal',
          correo: 'temporal@prueba.example',
          rol: Rol.TUTOR,
          passwordHash: HASH_BLOQUEADO,
        },
      });
      const e = await registrar({ tutorId: tutorTemporal.id });
      await expect(
        prisma.usuario.update({
          where: { id: tutorTemporal.id },
          data: { activo: false },
        }),
      ).rejects.toThrow(/tiene estudiantes asignados/);
      await api.delete(`/estudiantes/${e.id}`, 'admin').expect(200);
      await expect(
        prisma.usuario.update({
          where: { id: tutorTemporal.id },
          data: { activo: false },
        }),
      ).resolves.toMatchObject({ activo: false });
    });
  });

  // ─────────────────────── Usuario desactivado ──────────────────────────────
  it('un usuario desactivado no puede continuar operando con su token', async () => {
    const usuario = await prisma.usuario.create({
      data: {
        nombre: 'Coordinación Temporal',
        correo: 'coord.temporal@prueba.example',
        rol: Rol.COORDINADOR,
        passwordHash: HASH_BLOQUEADO,
      },
    });
    await establecerContrasena(prisma, usuario.correo, CONTRASENA);
    const { body } = await request(servidor())
      .post('/api/v1/auth/login')
      .send({ correo: usuario.correo, contrasena: CONTRASENA })
      .expect(200);
    const autorizacion = { Authorization: `Bearer ${body.accessToken}` };

    await request(servidor())
      .get('/api/v1/estudiantes')
      .set(autorizacion)
      .expect(200);
    await prisma.usuario.update({
      where: { id: usuario.id },
      data: { activo: false },
    });
    await request(servidor())
      .get('/api/v1/estudiantes')
      .set(autorizacion)
      .expect(401);
    await request(servidor())
      .post('/api/v1/estudiantes')
      .set(autorizacion)
      .send(datos())
      .expect(401);
  });

  // ────────────────────── Catalogos para el formulario ──────────────────────
  it('catalogos: carreras activas, grupos del alcance y tutores asignables', async () => {
    const carreras = (
      await api.get('/catalogos/carreras', 'tutora').expect(200)
    ).body;
    expect(carreras.map((c: { id: number }) => c.id)).not.toContain(id.cerrada);

    const tutores = (
      await api.get('/catalogos/tutores', 'coordinacion').expect(200)
    ).body;
    expect(tutores.map((t: { id: number }) => t.id).sort()).toEqual(
      [id.tutora, id.tutor].sort(),
    );
    expect(JSON.stringify(tutores)).not.toMatch(/passwordHash|argon2/);
    await api.get('/catalogos/tutores', 'tutora').expect(403);

    const gruposTutora = (
      await api.get('/catalogos/grupos', 'tutora').expect(200)
    ).body as string[];
    const esperados = await prisma.estudiante.findMany({
      where: { tutorId: id.tutora, activo: true },
      distinct: ['grupo'],
      select: { grupo: true },
    });
    expect(gruposTutora.sort()).toEqual(esperados.map((g) => g.grupo).sort());
  });

  // ─────────────────── Reglas de integridad en PostgreSQL ───────────────────
  describe('reglas de la base de datos (independientes de la API)', () => {
    it('matricula unica', async () => {
      const e = await registrar();
      await expect(
        prisma.estudiante.create({
          data: {
            matricula: e.matricula,
            nombre: 'Duplicado',
            grupo: '1',
            carreraId: id.software,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });

    it('un estudiante inactivo no puede tener tutor', async () => {
      await expect(
        prisma.estudiante.create({
          data: { ...datos(), tutorId: id.tutora, activo: false },
        }),
      ).rejects.toThrow(/estudiantes_inactivo_sin_tutor_chk/);
    });

    it('no se da de baja con asignacion vigente, ni se abre una asignacion para un inactivo', async () => {
      const e = await registrar({ tutorId: id.tutora });
      await expect(
        prisma.estudiante.update({
          where: { id: e.id },
          data: { activo: false, tutorId: null },
        }),
      ).rejects.toThrow(/asignacion de tutor vigente/);

      const inactivo = await prisma.estudiante.create({
        data: { ...datos(), activo: false },
      });
      await expect(
        prisma.asignacionTutor.create({
          data: {
            estudianteId: inactivo.id,
            tutorId: id.tutora,
            asignadoPorId: id.admin,
          },
        }),
      ).rejects.toThrow(/dado de baja/);
      // Una asignacion historica (cerrada) si se puede registrar.
      await expect(
        prisma.asignacionTutor.create({
          data: {
            estudianteId: inactivo.id,
            tutorId: id.tutora,
            asignadoPorId: id.admin,
            fechaInicio: new Date('2025-01-01'),
            fechaFin: new Date('2025-06-01'),
          },
        }),
      ).resolves.toBeDefined();
    });

    it('no se cambia la carrera con inscripciones de otra carrera', async () => {
      const e = await registrar();
      const materia = await prisma.materia.create({
        data: {
          carreraId: id.software,
          clave: `C-${e.id}`,
          nombre: `Carrera ${e.id}`,
        },
      });
      const periodo = await prisma.periodoAcademico.create({
        data: {
          clave: `PC-${e.id}`,
          nombre: 'P',
          fechaInicio: new Date('2026-02-01'),
          fechaFin: new Date('2026-06-30'),
          estado: EstadoPeriodo.EN_CURSO,
        },
      });
      await prisma.inscripcion.create({
        data: {
          estudianteId: e.id,
          materiaId: materia.id,
          periodoId: periodo.id,
        },
      });
      await expect(
        prisma.estudiante.update({
          where: { id: e.id },
          data: { carreraId: id.medicina },
        }),
      ).rejects.toThrow(/no puede cambiar de carrera/);
    });

    it('los triggers anteriores siguen vigentes (rol y estado del tutor y del asignador)', async () => {
      const e = await registrar();
      await expect(
        prisma.estudiante.update({
          where: { id: e.id },
          data: { tutorId: id.coordinacion },
        }),
      ).rejects.toThrow(/no tiene rol TUTOR/);
      await expect(
        prisma.estudiante.update({
          where: { id: e.id },
          data: { tutorId: id.tutorInactivo },
        }),
      ).rejects.toThrow(/inactivo/);
      await expect(
        prisma.asignacionTutor.create({
          data: {
            estudianteId: e.id,
            tutorId: id.tutora,
            asignadoPorId: id.tutor,
          },
        }),
      ).rejects.toThrow(/no puede asignar tutores/);
    });

    it('no hay eliminacion fisica en cascada: un estudiante con historial no se puede borrar', async () => {
      const e = await registrar({ tutorId: id.tutora });
      await expect(
        prisma.estudiante.delete({ where: { id: e.id } }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });
  });
});
