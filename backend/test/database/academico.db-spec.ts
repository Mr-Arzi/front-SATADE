import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HASH_BLOQUEADO } from '../../prisma/seed.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import appConfig, { type AppConfig } from '../../src/config/configuration.js';
import {
  EstadoAsistencia,
  EstadoPeriodo,
  type PrismaClient,
  Rol,
  TipoCalificacion,
} from '../../src/generated/prisma/client.js';
import { establecerContrasena } from '../../src/usuarios/cuentas.js';
import { createTestPrisma, resetDatabase } from './test-prisma.js';

/**
 * Informacion academica de extremo a extremo (HTTP -> NestJS -> PostgreSQL
 * real en satade_test) y reglas de integridad de la base.
 */
const dia = (desplazamiento: number) =>
  new Date(Date.now() + desplazamiento * 86_400_000).toISOString().slice(0, 10);

describe('Informacion academica (HTTP + PostgreSQL)', () => {
  const CONTRASENA = 'frase-de-paso-de-prueba-2026';
  let prisma: PrismaClient;
  let app: INestApplication;
  const id: Record<string, number> = {};
  const token: Record<string, string> = {};
  let secuencia = 0;

  const servidor = () => app.getHttpServer();
  const api = {
    get: (ruta: string, rol: string) =>
      request(servidor())
        .get(`/api/v1${ruta}`)
        .set('Authorization', `Bearer ${token[rol]}`),
    post: (ruta: string, rol: string, cuerpo: object = {}) =>
      request(servidor())
        .post(`/api/v1${ruta}`)
        .set('Authorization', `Bearer ${token[rol]}`)
        .send(cuerpo),
    patch: (ruta: string, rol: string, cuerpo: object) =>
      request(servidor())
        .patch(`/api/v1${ruta}`)
        .set('Authorization', `Bearer ${token[rol]}`)
        .send(cuerpo),
  };

  /** Periodo nuevo (por la API) que abarca de hace 30 dias a dentro de 90. */
  const crearPeriodo = async (
    estado: 'PLANIFICADO' | 'EN_CURSO' = 'EN_CURSO',
  ) =>
    (
      await api
        .post('/periodos', 'coordinacion', {
          clave: `T-${++secuencia}`,
          nombre: `Periodo de prueba ${secuencia}`,
          fechaInicio: dia(-30),
          fechaFin: dia(90),
          estado,
        })
        .expect(201)
    ).body;
  const inscribir = async (
    estudianteId: number,
    materiaId: number,
    periodoId: number,
  ) =>
    (
      await api
        .post('/inscripciones', 'coordinacion', {
          estudianteId,
          materiaId,
          periodoId,
        })
        .expect(201)
    ).body;

  beforeAll(async () => {
    prisma = createTestPrisma();
    await resetDatabase(prisma);

    for (const [clave, rol] of [
      ['admin', Rol.ADMINISTRADOR],
      ['coordinacion', Rol.COORDINADOR],
      ['tutora', Rol.TUTOR],
      ['tutor', Rol.TUTOR],
    ] as const) {
      const u = await prisma.usuario.create({
        data: {
          nombre: `Usuario ${clave}`,
          correo: `${clave}@prueba.example`,
          rol,
          passwordHash: HASH_BLOQUEADO,
        },
      });
      id[clave] = u.id;
      await establecerContrasena(prisma, u.correo, CONTRASENA);
    }
    id.software = (
      await prisma.carrera.create({
        data: { nombre: 'Ingeniería de software' },
      })
    ).id;
    id.medicina = (
      await prisma.carrera.create({ data: { nombre: 'Medicina' } })
    ).id;
    id.calculo = (
      await prisma.materia.create({
        data: { carreraId: id.software, clave: 'MAT-1', nombre: 'Cálculo' },
      })
    ).id;
    id.programacion = (
      await prisma.materia.create({
        data: {
          carreraId: id.software,
          clave: 'PRG-1',
          nombre: 'Programación',
        },
      })
    ).id;
    id.fisica = (
      await prisma.materia.create({
        data: { carreraId: id.software, clave: 'FIS-1', nombre: 'Física' },
      })
    ).id;
    id.inactiva = (
      await prisma.materia.create({
        data: {
          carreraId: id.software,
          clave: 'OLD-1',
          nombre: 'Materia retirada',
          activo: false,
        },
      })
    ).id;
    id.anatomia = (
      await prisma.materia.create({
        data: { carreraId: id.medicina, clave: 'MED-1', nombre: 'Anatomía' },
      })
    ).id;
    const estudiante = async (
      matricula: string,
      tutorId: number | null,
      activo = true,
    ) =>
      (
        await prisma.estudiante.create({
          data: {
            matricula,
            nombre: `Estudiante ${matricula}`,
            grupo: '101',
            carreraId: id.software,
            tutorId: activo ? tutorId : null,
            activo,
          },
        })
      ).id;
    id.deTutora = await estudiante('A1', null);
    id.deTutor = await estudiante('B1', null);
    id.inactivo = await estudiante('C1', null, false);
    // El tutor actual se asigna como lo hace la API: estudiante + historial.
    for (const [est, tutor] of [
      [id.deTutora, id.tutora],
      [id.deTutor, id.tutor],
    ] as const) {
      await prisma.$transaction([
        prisma.asignacionTutor.create({
          data: {
            estudianteId: est!,
            tutorId: tutor!,
            asignadoPorId: id.coordinacion!,
          },
        }),
        prisma.estudiante.update({
          where: { id: est! },
          data: { tutorId: tutor! },
        }),
      ]);
    }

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

  // ─────────────────────────────── Periodos ─────────────────────────────────
  describe('periodos', () => {
    it('ADMINISTRADOR crea y COORDINADOR administra; el historial registra cada cambio', async () => {
      const { body: creado } = await api
        .post('/periodos', 'admin', {
          clave: 'Enero-Junio 2027',
          nombre: 'Enero - Junio 2027',
          fechaInicio: '2027-01-11',
          fechaFin: '2027-06-18',
        })
        .expect(201);
      expect(creado).toMatchObject({
        estado: 'PLANIFICADO',
        fechaInicio: '2027-01-11',
        historial: [
          {
            estadoAnterior: null,
            estadoNuevo: 'PLANIFICADO',
            cambiadoPor: { id: id.admin },
          },
        ],
      });

      await api
        .patch(`/periodos/${creado.id}`, 'coordinacion', {
          nombre: 'Primer semestre 2027',
          fechaFin: '2027-06-25',
        })
        .expect(200);
      const { body } = await api
        .patch(`/periodos/${creado.id}/estado`, 'coordinacion', {
          estado: 'CANCELADO',
          motivo: 'Cambio de calendario',
        })
        .expect(200);
      expect(body).toMatchObject({
        nombre: 'Primer semestre 2027',
        fechaFin: '2027-06-25',
        estado: 'CANCELADO',
      });
      expect(
        body.historial.map((h: { estadoNuevo: string }) => h.estadoNuevo),
      ).toEqual(['PLANIFICADO', 'CANCELADO']);

      await api
        .patch(`/periodos/${creado.id}/estado`, 'admin', { estado: 'EN_CURSO' })
        .expect(409);
      await api
        .patch(`/periodos/${creado.id}`, 'admin', { nombre: 'No editable' })
        .expect(409);
    });

    it('valida fechas y claves duplicadas; el TUTOR consulta pero no administra', async () => {
      await api
        .post('/periodos', 'admin', {
          clave: 'MAL',
          nombre: 'Periodo mal',
          fechaInicio: '2027-06-01',
          fechaFin: '2027-01-01',
        })
        .expect(400);
      const p = await crearPeriodo('PLANIFICADO');
      await api
        .post('/periodos', 'admin', {
          clave: p.clave.toLowerCase(),
          nombre: 'Duplicado',
          fechaInicio: '2027-01-01',
          fechaFin: '2027-02-01',
        })
        .expect(409);

      const { body } = await api.get('/periodos', 'tutora').expect(200);
      expect(body.map((x: { id: number }) => x.id)).toContain(p.id);
      await api
        .post('/periodos', 'tutora', {
          clave: 'TUT',
          nombre: 'No permitido',
          fechaInicio: '2027-01-01',
          fechaFin: '2027-02-01',
        })
        .expect(403);
      await api
        .patch(`/periodos/${p.id}/estado`, 'tutora', { estado: 'EN_CURSO' })
        .expect(403);
    });
  });

  // ────────────────────────── Ciclo de vida completo ────────────────────────
  describe('ciclo academico de un estudiante', () => {
    it('inscripcion -> inicio del periodo -> calificaciones y asistencias -> edicion con historial -> cierre', async () => {
      const periodo = await crearPeriodo('PLANIFICADO');
      const inscripcion = await inscribir(
        id.deTutora!,
        id.calculo!,
        periodo.id,
      );
      expect(inscripcion).toMatchObject({
        estado: 'INSCRITA',
        materia: { id: id.calculo },
        periodo: { id: periodo.id, estado: 'PLANIFICADO' },
      });

      // Sin periodo en curso no se registran calificaciones.
      await api
        .post(`/inscripciones/${inscripcion.id}/calificaciones`, 'admin', {
          tipo: 'PARCIAL',
          valor: 8,
        })
        .expect(409);

      // Al iniciar el periodo, la inscripcion pasa a CURSANDO con historial.
      await api
        .patch(`/periodos/${periodo.id}/estado`, 'coordinacion', {
          estado: 'EN_CURSO',
          motivo: 'Inicio de clases',
        })
        .expect(200);
      const { body: cursando } = await api
        .get(`/inscripciones/${inscripcion.id}`, 'coordinacion')
        .expect(200);
      expect(cursando.estado).toBe('CURSANDO');
      expect(
        cursando.historial.map((h: { estadoNuevo: string }) => h.estadoNuevo),
      ).toEqual(['INSCRITA', 'CURSANDO']);

      // Calificaciones: escalas distintas, sin asumir tres parciales.
      const { body: parcial } = await api
        .post(
          `/inscripciones/${inscripcion.id}/calificaciones`,
          'coordinacion',
          {
            tipo: 'PARCIAL',
            valor: 7,
            ponderacion: 30,
            fechaEvaluacion: dia(-10),
          },
        )
        .expect(201);
      expect(parcial).toMatchObject({
        nombre: 'Parcial 1',
        valor: 7,
        valorMaximo: 10,
        ponderacion: 30,
        registradoPor: { id: id.coordinacion },
      });
      await api
        .post(`/inscripciones/${inscripcion.id}/calificaciones`, 'admin', {
          tipo: 'PROYECTO',
          nombre: 'Proyecto integrador',
          valor: 85,
          valorMaximo: 100,
          ponderacion: 40,
        })
        .expect(201);
      await api
        .post(`/inscripciones/${inscripcion.id}/calificaciones`, 'admin', {
          tipo: 'PARCIAL',
          valor: 11,
        })
        .expect(400); // > maxima
      await api
        .post(`/inscripciones/${inscripcion.id}/calificaciones`, 'admin', {
          tipo: 'PARCIAL',
          valor: 9,
        })
        .expect(409); // Parcial 1 ya existe

      // Asistencias: dos sesiones el mismo dia y estados tal cual.
      await api
        .post(`/inscripciones/${inscripcion.id}/asistencias`, 'coordinacion', {
          fecha: dia(-3),
          numeroSesion: 1,
          horaInicio: '08:00',
          estado: 'PRESENTE',
        })
        .expect(201);
      const { body: retardo } = await api
        .post(`/inscripciones/${inscripcion.id}/asistencias`, 'coordinacion', {
          fecha: dia(-3),
          numeroSesion: 2,
          horaInicio: '12:00',
          estado: 'RETARDO',
        })
        .expect(201);
      const { body: falta } = await api
        .post(`/inscripciones/${inscripcion.id}/asistencias`, 'coordinacion', {
          fecha: dia(-2),
          estado: 'AUSENTE',
        })
        .expect(201);
      await api
        .post(`/inscripciones/${inscripcion.id}/asistencias`, 'coordinacion', {
          fecha: dia(-2),
          estado: 'PRESENTE',
        })
        .expect(409);
      await api
        .post(`/inscripciones/${inscripcion.id}/asistencias`, 'coordinacion', {
          fecha: dia(-60),
          estado: 'PRESENTE',
        })
        .expect(400); // fuera del periodo
      await api
        .post(`/inscripciones/${inscripcion.id}/asistencias`, 'coordinacion', {
          fecha: dia(5),
          estado: 'PRESENTE',
        })
        .expect(400); // futura
      expect(retardo).toMatchObject({
        estado: 'RETARDO',
        numeroSesion: 2,
        horaInicio: '12:00',
      });

      // Edicion controlada: motivo obligatorio y trazabilidad.
      await api
        .patch(`/calificaciones/${parcial.id}`, 'coordinacion', { valor: 8 })
        .expect(400);
      const { body: editada } = await api
        .patch(`/calificaciones/${parcial.id}`, 'coordinacion', {
          valor: 8,
          motivo: 'Revisión de examen',
        })
        .expect(200);
      expect(editada).toMatchObject({
        valor: 8,
        ediciones: 1,
        historial: [
          {
            cambios: { valor: { antes: 7, despues: 8 } },
            motivo: 'Revisión de examen',
            cambiadoPor: { id: id.coordinacion },
            correccionAdministrativa: false,
          },
        ],
      });
      const { body: corregida } = await api
        .patch(`/asistencias/${falta.id}`, 'admin', {
          estado: 'JUSTIFICADA',
          motivo: 'Justificante médico',
        })
        .expect(200);
      expect(corregida).toMatchObject({
        estado: 'JUSTIFICADA',
        correcciones: 1,
        historial: [
          {
            cambios: { estado: { antes: 'AUSENTE', despues: 'JUSTIFICADA' } },
            cambiadoPor: { id: id.admin },
          },
        ],
      });

      // Cierre: APROBADA; despues ya no se registran datos nuevos.
      await api
        .patch(`/inscripciones/${inscripcion.id}/estado`, 'coordinacion', {
          estado: 'APROBADA',
        })
        .expect(200);
      await api
        .post(`/inscripciones/${inscripcion.id}/calificaciones`, 'admin', {
          tipo: 'FINAL',
          valor: 9,
        })
        .expect(409);

      // Historial y resumen: datos capturados, conteos e indicadores pendientes.
      const { body: historial } = await api
        .get(`/estudiantes/${id.deTutora}/historial-academico`, 'tutora')
        .expect(200);
      const materia = historial.periodos.find(
        (p: { periodo: { id: number } }) => p.periodo.id === periodo.id,
      ).materias[0];
      expect(materia).toMatchObject({
        estado: 'APROBADA',
        asistencias: {
          sesionesRegistradas: 3,
          PRESENTE: 1,
          RETARDO: 1,
          JUSTIFICADA: 1,
          AUSENTE: 0,
        },
      });
      expect(
        materia.calificaciones.map((c: { nombre: string }) => c.nombre).sort(),
      ).toEqual(['Parcial 1', 'Proyecto integrador']);

      const { body: resumen } = await api
        .get(
          `/estudiantes/${id.deTutora}/resumen-academico?periodoId=${periodo.id}`,
          'tutora',
        )
        .expect(200);
      expect(resumen.indicadores).toMatchObject({
        promedio: null,
        porcentajeAsistencia: null,
        evaluacionesPendientes: null,
      });
      expect(resumen.periodos).toHaveLength(1);
      expect(resumen.periodos[0].materias[0]).toMatchObject({
        evaluacionesRegistradas: 2,
        ponderacionRegistrada: 70,
        indicadores: { promedio: null },
      });
    });

    it('rechaza inscripciones invalidas', async () => {
      const periodo = await crearPeriodo();
      await api
        .post('/inscripciones', 'admin', {
          estudianteId: id.deTutora,
          materiaId: id.anatomia,
          periodoId: periodo.id,
        })
        .expect(400); // otra carrera
      await api
        .post('/inscripciones', 'admin', {
          estudianteId: id.deTutora,
          materiaId: id.inactiva,
          periodoId: periodo.id,
        })
        .expect(400);
      await api
        .post('/inscripciones', 'admin', {
          estudianteId: id.inactivo,
          materiaId: id.calculo,
          periodoId: periodo.id,
        })
        .expect(409);
      await api
        .post('/inscripciones', 'admin', {
          estudianteId: 999_999,
          materiaId: id.calculo,
          periodoId: periodo.id,
        })
        .expect(400);
      await api
        .post('/inscripciones', 'admin', {
          estudianteId: id.deTutora,
          materiaId: id.calculo,
          periodoId: 999_999,
        })
        .expect(400);
      await inscribir(id.deTutora!, id.calculo!, periodo.id);
      await api
        .post('/inscripciones', 'admin', {
          estudianteId: id.deTutora,
          materiaId: id.calculo,
          periodoId: periodo.id,
        })
        .expect(409);
    });

    it('una baja conserva calificaciones y asistencias, y bloquea registros nuevos', async () => {
      const periodo = await crearPeriodo();
      const inscripcion = await inscribir(
        id.deTutora!,
        id.programacion!,
        periodo.id,
      );
      await api
        .post(`/inscripciones/${inscripcion.id}/calificaciones`, 'admin', {
          tipo: 'PARCIAL',
          valor: 6,
        })
        .expect(201);
      await api
        .post(`/inscripciones/${inscripcion.id}/asistencias`, 'admin', {
          fecha: dia(-1),
          estado: 'AUSENTE',
        })
        .expect(201);

      await api
        .patch(`/inscripciones/${inscripcion.id}/estado`, 'coordinacion', {
          estado: 'BAJA',
        })
        .expect(400); // falta motivo
      const { body } = await api
        .patch(`/inscripciones/${inscripcion.id}/estado`, 'coordinacion', {
          estado: 'BAJA',
          motivo: 'Solicitud del estudiante',
        })
        .expect(200);
      expect(body).toMatchObject({
        estado: 'BAJA',
        fechaBaja: expect.any(String),
        calificaciones: 1,
        asistencias: 1,
      });

      await api
        .post(`/inscripciones/${inscripcion.id}/asistencias`, 'admin', {
          fecha: dia(-1),
          numeroSesion: 2,
          estado: 'PRESENTE',
        })
        .expect(409);
      // Volver de BAJA solo como correccion del ADMINISTRADOR.
      await api
        .patch(`/inscripciones/${inscripcion.id}/estado`, 'coordinacion', {
          estado: 'CURSANDO',
          motivo: 'Error',
        })
        .expect(403);
      const { body: reabierta } = await api
        .patch(`/inscripciones/${inscripcion.id}/estado`, 'admin', {
          estado: 'CURSANDO',
          motivo: 'Baja registrada por error',
        })
        .expect(200);
      expect(reabierta).toMatchObject({ estado: 'CURSANDO', fechaBaja: null });
      expect(reabierta.historial.at(-1)).toMatchObject({
        estadoAnterior: 'BAJA',
        estadoNuevo: 'CURSANDO',
        correccionAdministrativa: true,
      });
    });

    it('periodo FINALIZADO: sin registros nuevos; correcciones solo del ADMINISTRADOR', async () => {
      const periodo = await crearPeriodo();
      const inscripcion = await inscribir(id.deTutora!, id.fisica!, periodo.id);
      const { body: calificacion } = await api
        .post(`/inscripciones/${inscripcion.id}/calificaciones`, 'admin', {
          tipo: 'PARCIAL',
          valor: 5,
        })
        .expect(201);
      const { body: asistencia } = await api
        .post(`/inscripciones/${inscripcion.id}/asistencias`, 'admin', {
          fecha: dia(-1),
          estado: 'AUSENTE',
        })
        .expect(201);
      await api
        .patch(`/periodos/${periodo.id}/estado`, 'coordinacion', {
          estado: 'FINALIZADO',
        })
        .expect(200);

      // La inscripcion sigue CURSANDO: su resultado no se inventa.
      expect(
        (await api.get(`/inscripciones/${inscripcion.id}`, 'admin').expect(200))
          .body.estado,
      ).toBe('CURSANDO');

      await api
        .post(`/inscripciones/${inscripcion.id}/calificaciones`, 'admin', {
          tipo: 'PARCIAL',
          numero: 2,
          valor: 9,
        })
        .expect(409);
      await api
        .post(`/inscripciones/${inscripcion.id}/asistencias`, 'admin', {
          fecha: dia(-2),
          estado: 'PRESENTE',
        })
        .expect(409);
      await api
        .post('/inscripciones', 'admin', {
          estudianteId: id.deTutora,
          materiaId: id.programacion,
          periodoId: periodo.id,
        })
        .expect(409);

      await api
        .patch(`/calificaciones/${calificacion.id}`, 'coordinacion', {
          valor: 6,
          motivo: 'Revisión',
        })
        .expect(403);
      await api
        .patch(`/inscripciones/${inscripcion.id}/estado`, 'coordinacion', {
          estado: 'REPROBADA',
        })
        .expect(403);
      const { body: corregida } = await api
        .patch(`/calificaciones/${calificacion.id}`, 'admin', {
          valor: 6,
          motivo: 'Revisión de acta',
        })
        .expect(200);
      expect(corregida.historial[0]).toMatchObject({
        correccionAdministrativa: true,
      });
      await api
        .patch(`/asistencias/${asistencia.id}`, 'admin', {
          estado: 'JUSTIFICADA',
          motivo: 'Justificante',
        })
        .expect(200);
      const { body: cerrada } = await api
        .patch(`/inscripciones/${inscripcion.id}/estado`, 'admin', {
          estado: 'REPROBADA',
          motivo: 'Cierre de acta',
        })
        .expect(200);
      expect(cerrada.historial.at(-1)).toMatchObject({
        estadoNuevo: 'REPROBADA',
        correccionAdministrativa: true,
      });
    });
  });

  // ─────────────────────────── Alcance del TUTOR ────────────────────────────
  describe('alcance del TUTOR', () => {
    let propia: { id: number };
    let ajena: { id: number };
    let calificacionAjena: { id: number };
    let asistenciaAjena: { id: number };

    beforeAll(async () => {
      const periodo = await crearPeriodo();
      propia = await inscribir(id.deTutora!, id.programacion!, periodo.id);
      ajena = await inscribir(id.deTutor!, id.programacion!, periodo.id);
      calificacionAjena = (
        await api
          .post(`/inscripciones/${ajena.id}/calificaciones`, 'admin', {
            tipo: 'PARCIAL',
            valor: 9,
          })
          .expect(201)
      ).body;
      asistenciaAjena = (
        await api
          .post(`/inscripciones/${ajena.id}/asistencias`, 'admin', {
            fecha: dia(-1),
            estado: 'PRESENTE',
          })
          .expect(201)
      ).body;
      await api
        .post(`/inscripciones/${propia.id}/calificaciones`, 'admin', {
          tipo: 'PARCIAL',
          valor: 8,
        })
        .expect(201);
    });

    it('consulta inscripciones, calificaciones, asistencias e historial de sus estudiantes', async () => {
      await api
        .get(`/estudiantes/${id.deTutora}/inscripciones`, 'tutora')
        .expect(200);
      await api.get(`/inscripciones/${propia.id}`, 'tutora').expect(200);
      const { body } = await api
        .get(`/inscripciones/${propia.id}/calificaciones`, 'tutora')
        .expect(200);
      expect(body).toHaveLength(1);
      await api
        .get(`/inscripciones/${propia.id}/asistencias`, 'tutora')
        .expect(200);
      await api
        .get(`/estudiantes/${id.deTutora}/historial-academico`, 'tutora')
        .expect(200);
    });

    it('no consulta informacion academica ajena manipulando IDs (404, igual que inexistente)', async () => {
      const rutas = [
        `/estudiantes/${id.deTutor}/inscripciones`,
        `/inscripciones/${ajena.id}`,
        `/inscripciones/${ajena.id}/calificaciones`,
        `/inscripciones/${ajena.id}/asistencias`,
        `/calificaciones/${calificacionAjena.id}`,
        `/asistencias/${asistenciaAjena.id}`,
        `/estudiantes/${id.deTutor}/historial-academico`,
        `/estudiantes/${id.deTutor}/resumen-academico`,
      ];
      for (const ruta of rutas) {
        const { body } = await api.get(ruta, 'tutora').expect(404);
        expect(JSON.stringify(body)).not.toMatch(/"valor"|Estudiante B1/);
      }
      const inexistente = await api
        .get('/calificaciones/999999', 'tutora')
        .expect(404);
      const ajenaR = await api
        .get(`/calificaciones/${calificacionAjena.id}`, 'tutora')
        .expect(404);
      expect(ajenaR.body.message).toBe(inexistente.body.message);
    });

    it('no modifica calificaciones ni asistencias, ni siquiera de sus estudiantes (403)', async () => {
      const [calificacion] = (
        await api
          .get(`/inscripciones/${propia.id}/calificaciones`, 'tutora')
          .expect(200)
      ).body;
      await api
        .patch(`/calificaciones/${calificacion.id}`, 'tutora', {
          valor: 10,
          motivo: 'Intento',
        })
        .expect(403);
      await api
        .post(`/inscripciones/${propia.id}/asistencias`, 'tutora', {
          fecha: dia(-1),
          estado: 'PRESENTE',
        })
        .expect(403);
      await api
        .post(`/inscripciones/${propia.id}/calificaciones`, 'tutora', {
          tipo: 'PARCIAL',
          numero: 5,
          valor: 10,
        })
        .expect(403);
      expect(
        (
          await prisma.calificacion.findUniqueOrThrow({
            where: { id: calificacion.id },
          })
        ).valor.toString(),
      ).toBe('8');
    });

    it('usuario no autenticado no accede', async () => {
      await request(servidor())
        .get(`/api/v1/inscripciones/${propia.id}/calificaciones`)
        .expect(401);
    });
  });

  // ────────────────────────────── Concurrencia ──────────────────────────────
  describe('concurrencia', () => {
    it('inscripciones simultaneas del mismo estudiante, materia y periodo: solo una', async () => {
      const periodo = await crearPeriodo();
      const cuerpo = {
        estudianteId: id.deTutor,
        materiaId: id.calculo,
        periodoId: periodo.id,
      };
      const respuestas = await Promise.all(
        [1, 2, 3, 4].map(() => api.post('/inscripciones', 'admin', cuerpo)),
      );
      expect(respuestas.map((r) => r.status).sort()).toEqual([
        201, 409, 409, 409,
      ]);
      expect(
        await prisma.inscripcion.count({
          where: { estudianteId: id.deTutor!, periodoId: periodo.id },
        }),
      ).toBe(1);
    });

    it('asistencias simultaneas de la misma sesion: solo una; sesiones distintas: todas', async () => {
      const periodo = await crearPeriodo();
      const inscripcion = await inscribir(id.deTutor!, id.fisica!, periodo.id);
      const mismas = await Promise.all(
        [1, 2, 3].map(() =>
          api.post(`/inscripciones/${inscripcion.id}/asistencias`, 'admin', {
            fecha: dia(-4),
            estado: 'PRESENTE',
          }),
        ),
      );
      expect(mismas.map((r) => r.status).sort()).toEqual([201, 409, 409]);
      const distintas = await Promise.all(
        [2, 3, 4].map((numeroSesion) =>
          api.post(`/inscripciones/${inscripcion.id}/asistencias`, 'admin', {
            fecha: dia(-4),
            numeroSesion,
            estado: 'PRESENTE',
          }),
        ),
      );
      expect(distintas.every((r) => r.status === 201)).toBe(true);
      expect(
        await prisma.asistencia.count({
          where: { inscripcionId: inscripcion.id },
        }),
      ).toBe(4);
    });

    it('un cambio de estado del periodo concurrente con registros no deja datos inconsistentes', async () => {
      const periodo = await crearPeriodo();
      const inscripcion = await inscribir(
        id.deTutor!,
        id.programacion!,
        periodo.id,
      );
      const [registro, cierre] = await Promise.all([
        api.post(`/inscripciones/${inscripcion.id}/calificaciones`, 'admin', {
          tipo: 'PARCIAL',
          valor: 7,
        }),
        api.patch(`/periodos/${periodo.id}/estado`, 'admin', {
          estado: 'FINALIZADO',
        }),
      ]);
      expect(cierre.status).toBe(200);
      expect([201, 409]).toContain(registro.status);
      // Toda calificacion existente se registro mientras el periodo estaba EN_CURSO.
      const calificaciones = await prisma.calificacion.findMany({
        where: { inscripcionId: inscripcion.id },
      });
      expect(calificaciones.length).toBe(registro.status === 201 ? 1 : 0);
    });
  });

  // ───────────────────── Reglas de integridad en PostgreSQL ─────────────────
  describe('reglas de la base de datos', () => {
    let periodo: { id: number };
    let inscripcion: { id: number };

    beforeAll(async () => {
      periodo = await crearPeriodo();
      inscripcion = await inscribir(id.deTutora!, id.fisica!, periodo.id);
    });

    it('unicidad: inscripcion, evaluacion (tipo y numero; nombre) y sesion de asistencia', async () => {
      await expect(
        prisma.inscripcion.create({
          data: {
            estudianteId: id.deTutora!,
            materiaId: id.fisica!,
            periodoId: periodo.id,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
      const base = {
        inscripcionId: inscripcion.id,
        registradoPorId: id.admin!,
        valor: 5,
      };
      await prisma.calificacion.create({
        data: {
          ...base,
          tipo: TipoCalificacion.PRACTICA,
          numero: 1,
          nombre: 'Práctica 1',
        },
      });
      await expect(
        prisma.calificacion.create({
          data: {
            ...base,
            tipo: TipoCalificacion.PRACTICA,
            numero: 1,
            nombre: 'Otra',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
      await expect(
        prisma.calificacion.create({
          data: {
            ...base,
            tipo: TipoCalificacion.PRACTICA,
            numero: 2,
            nombre: 'Práctica 1',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
      const fecha = new Date(`${dia(-6)}T00:00:00Z`);
      await prisma.asistencia.create({
        data: {
          inscripcionId: inscripcion.id,
          fecha,
          estado: EstadoAsistencia.PRESENTE,
          registradoPorId: id.admin!,
        },
      });
      await expect(
        prisma.asistencia.create({
          data: {
            inscripcionId: inscripcion.id,
            fecha,
            estado: EstadoAsistencia.AUSENTE,
            registradoPorId: id.admin!,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });

    it('integridad referencial y sin borrado en cascada de informacion academica', async () => {
      await expect(
        prisma.calificacion.create({
          data: {
            inscripcionId: 999_999,
            tipo: TipoCalificacion.PARCIAL,
            nombre: 'X',
            valor: 1,
            registradoPorId: id.admin!,
          },
        }),
      ).rejects.toThrow();
      await expect(
        prisma.inscripcion.delete({ where: { id: inscripcion.id } }),
      ).rejects.toMatchObject({ code: 'P2003' });
      await expect(
        prisma.periodoAcademico.delete({ where: { id: periodo.id } }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });

    it('la inscripcion debe ser de la carrera del estudiante y la materia activa', async () => {
      await expect(
        prisma.inscripcion.create({
          data: {
            estudianteId: id.deTutora!,
            materiaId: id.anatomia!,
            periodoId: periodo.id,
          },
        }),
      ).rejects.toThrow(/no pertenece a la carrera/);
      await expect(
        prisma.inscripcion.create({
          data: {
            estudianteId: id.deTutora!,
            materiaId: id.inactiva!,
            periodoId: periodo.id,
          },
        }),
      ).rejects.toThrow(/inactiva/);
      await expect(
        prisma.inscripcion.create({
          data: {
            estudianteId: id.inactivo!,
            materiaId: id.calculo!,
            periodoId: periodo.id,
          },
        }),
      ).rejects.toThrow(/dado de baja/);
    });

    it('calificacion: 0 <= valor <= maxima, maxima > 0, ponderacion en (0, 100]', async () => {
      const base = {
        inscripcionId: inscripcion.id,
        registradoPorId: id.admin!,
        tipo: TipoCalificacion.OTRA,
      };
      await expect(
        prisma.calificacion.create({
          data: { ...base, numero: 10, nombre: 'a', valor: -1 },
        }),
      ).rejects.toThrow(/calificaciones_valor_rango_chk/);
      await expect(
        prisma.calificacion.create({
          data: {
            ...base,
            numero: 11,
            nombre: 'b',
            valor: 101,
            valorMaximo: 100,
          },
        }),
      ).rejects.toThrow(/calificaciones_valor_rango_chk/);
      await expect(
        prisma.calificacion.create({
          data: { ...base, numero: 12, nombre: 'c', valor: 0, valorMaximo: 0 },
        }),
      ).rejects.toThrow(/valor_maximo_positivo|valor_rango/);
      await expect(
        prisma.calificacion.create({
          data: {
            ...base,
            numero: 13,
            nombre: 'd',
            valor: 5,
            ponderacion: 150,
          },
        }),
      ).rejects.toThrow(/calificaciones_ponderacion_rango_chk/);
      await expect(
        prisma.calificacion.create({
          data: {
            ...base,
            numero: 14,
            nombre: 'e',
            valor: 95,
            valorMaximo: 100,
          },
        }),
      ).resolves.toBeDefined();
    });

    it('asistencia fuera del periodo y registros nuevos en periodos cerrados: rechazados por la base', async () => {
      await expect(
        prisma.asistencia.create({
          data: {
            inscripcionId: inscripcion.id,
            fecha: new Date(`${dia(-100)}T00:00:00Z`),
            estado: EstadoAsistencia.PRESENTE,
            registradoPorId: id.admin!,
          },
        }),
      ).rejects.toThrow(/fuera del periodo/);

      const cerrado = await crearPeriodo();
      const enCerrado = await inscribir(id.deTutora!, id.calculo!, cerrado.id);
      await prisma.periodoAcademico.update({
        where: { id: cerrado.id },
        data: { estado: EstadoPeriodo.FINALIZADO },
      });
      await expect(
        prisma.calificacion.create({
          data: {
            inscripcionId: enCerrado.id,
            tipo: TipoCalificacion.PARCIAL,
            nombre: 'P',
            valor: 5,
            registradoPorId: id.admin!,
          },
        }),
      ).rejects.toThrow(/no admite registros nuevos/);
      await expect(
        prisma.inscripcion.create({
          data: {
            estudianteId: id.deTutora!,
            materiaId: id.programacion!,
            periodoId: cerrado.id,
          },
        }),
      ).rejects.toThrow(/no admite inscripciones/);
    });

    it('transiciones de periodo y fechas que dejarian asistencias fuera: rechazadas por la base', async () => {
      const p = await crearPeriodo('PLANIFICADO');
      await expect(
        prisma.periodoAcademico.update({
          where: { id: p.id },
          data: { estado: EstadoPeriodo.FINALIZADO },
        }),
      ).rejects.toThrow(/Transicion de periodo no permitida/);
      await expect(
        prisma.periodoAcademico.create({
          data: {
            clave: `X-${p.id}`,
            nombre: 'X',
            fechaInicio: new Date('2027-01-01'),
            fechaFin: new Date('2027-02-01'),
            estado: EstadoPeriodo.FINALIZADO,
          },
        }),
      ).rejects.toThrow(/PLANIFICADO o EN_CURSO/);
      await expect(
        prisma.periodoAcademico.update({
          where: { id: periodo.id },
          data: { fechaInicio: new Date(`${dia(-1)}T00:00:00Z`) },
        }),
      ).rejects.toThrow(/fuera del periodo/);
    });

    it('la fecha de baja existe si y solo si la inscripcion esta en BAJA', async () => {
      await expect(
        prisma.inscripcion.update({
          where: { id: inscripcion.id },
          data: { fechaBaja: new Date() },
        }),
      ).rejects.toThrow(/inscripciones_fecha_baja_chk/);
    });

    it('los historiales son inmutables y consistentes con los cambios', async () => {
      const [registro] = await prisma.historialEstadoInscripcion.findMany({
        where: { inscripcionId: inscripcion.id },
      });
      expect(registro).toMatchObject({
        estadoAnterior: null,
        estadoNuevo: 'CURSANDO',
        cambiadoPorId: id.coordinacion,
      });
      await expect(
        prisma.historialEstadoInscripcion.update({
          where: { id: registro!.id },
          data: { motivo: 'alterado' },
        }),
      ).rejects.toThrow(/no se puede modificar/);
      await expect(
        prisma.historialEstadoInscripcion.delete({
          where: { id: registro!.id },
        }),
      ).rejects.toThrow(/no se puede modificar/);

      // Cada edicion por la API deja exactamente un registro.
      const { body: c } = await api
        .post(`/inscripciones/${inscripcion.id}/calificaciones`, 'admin', {
          tipo: 'PARCIAL',
          valor: 5,
        })
        .expect(201);
      for (const valor of [6, 7, 8])
        await api
          .patch(`/calificaciones/${c.id}`, 'admin', {
            valor,
            motivo: `Ajuste a ${valor}`,
          })
          .expect(200);
      const historial = await prisma.historialCalificacion.findMany({
        where: { calificacionId: c.id },
        orderBy: { id: 'asc' },
      });
      expect(historial.map((h) => h.cambios)).toEqual([
        { valor: { antes: 5, despues: 6 } },
        { valor: { antes: 6, despues: 7 } },
        { valor: { antes: 7, despues: 8 } },
      ]);
      await expect(
        prisma.historialCalificacion.deleteMany({
          where: { calificacionId: c.id },
        }),
      ).rejects.toThrow(/no se puede modificar/);
    });
  });
});
