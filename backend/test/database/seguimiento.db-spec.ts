import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HASH_BLOQUEADO } from '../../prisma/seed.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import appConfig, { type AppConfig } from '../../src/config/configuration.js';
import {
  EstadoAlerta,
  NivelRiesgo,
  OrigenAlerta,
  type PrismaClient,
  Rol,
} from '../../src/generated/prisma/client.js';
import { establecerContrasena } from '../../src/usuarios/cuentas.js';
import { createTestPrisma, resetDatabase } from './test-prisma.js';

/**
 * Alertas, intervenciones, dashboard y reportes de extremo a extremo
 * (HTTP -> NestJS -> PostgreSQL real en satade_test).
 */
describe('Alertas, intervenciones, dashboard y reportes (HTTP + PostgreSQL)', () => {
  const CONTRASENA = 'frase-de-paso-de-prueba-2026';
  let prisma: PrismaClient;
  let app: INestApplication;
  const id: Record<string, number> = {};
  const token: Record<string, string> = {};

  const servidor = () => app.getHttpServer();
  const como = (rol: string) => ({ Authorization: `Bearer ${token[rol]}` });
  const api = {
    get: (ruta: string, rol: string) =>
      request(servidor()).get(`/api/v1${ruta}`).set(como(rol)),
    post: (ruta: string, rol: string, cuerpo: object = {}) =>
      request(servidor()).post(`/api/v1${ruta}`).set(como(rol)).send(cuerpo),
    patch: (ruta: string, rol: string, cuerpo: object) =>
      request(servidor()).patch(`/api/v1${ruta}`).set(como(rol)).send(cuerpo),
  };
  const hoy = () => new Date().toISOString().slice(0, 10);

  beforeAll(async () => {
    prisma = createTestPrisma();
    await resetDatabase(prisma);

    for (const [clave, rol, activo] of [
      ['admin', Rol.ADMINISTRADOR, true],
      ['coordinacion', Rol.COORDINADOR, true],
      ['tutora', Rol.TUTOR, true],
      ['tutor', Rol.TUTOR, true],
      ['exTutor', Rol.TUTOR, false],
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
      await prisma.carrera.create({ data: { nombre: 'Ingeniería de software' } })
    ).id;
    id.medicina = (
      await prisma.carrera.create({ data: { nombre: 'Medicina' } })
    ).id;

    const estudiante = async (
      clave: string,
      datos: { carreraId: number; tutorId?: number; activo?: boolean; nombre?: string },
    ) => {
      const e = await prisma.estudiante.create({
        data: {
          matricula: clave.toUpperCase(),
          nombre: datos.nombre ?? `Estudiante ${clave}`,
          carreraId: datos.carreraId,
          grupo: '101',
          tutorId: datos.tutorId ?? null,
          activo: datos.activo ?? true,
        },
      });
      if (datos.tutorId)
        await prisma.asignacionTutor.create({
          data: { estudianteId: e.id, tutorId: datos.tutorId, asignadoPorId: id.coordinacion! },
        });
      id[clave] = e.id;
    };
    await estudiante('ana', { carreraId: id.software!, tutorId: id.tutora });
    await estudiante('beto', { carreraId: id.software!, tutorId: id.tutor });
    await estudiante('carla', { carreraId: id.medicina!, activo: false });
    await estudiante('dante', { carreraId: id.medicina!, nombre: '=HIPERVINCULO("x")' });

    const reglas = await prisma.versionReglasRiesgo.create({
      data: { version: 't-1', parametros: {}, activa: true, creadoPorId: id.coordinacion! },
    });
    const evaluacion = async (estudianteId: number, nivel: NivelRiesgo, fecha: string) =>
      prisma.evaluacionRiesgo.create({
        data: {
          estudianteId,
          versionReglasId: reglas.id,
          nivel,
          fechaEvaluacion: new Date(fecha),
          indicadores: {
            create: [
              { clave: 'PROMEDIO_GENERAL', valor: 6.5, umbral: 7, activado: true },
              { clave: 'PORCENTAJE_ASISTENCIA', valor: 90, umbral: 80, activado: false },
            ],
          },
        },
      });
    // La evaluacion vigente de Ana es la mas reciente (ALTO), no la anterior.
    await evaluacion(id.ana!, NivelRiesgo.BAJO, '2026-01-10T12:00:00Z');
    const evAna = await evaluacion(id.ana!, NivelRiesgo.ALTO, '2026-03-10T12:00:00Z');
    id.evaluacionAna = evAna.id;
    id.evaluacionBeto = (await evaluacion(id.beto!, NivelRiesgo.MEDIO, '2026-03-10T12:00:00Z')).id;

    id.alertaAuto = (
      await prisma.alerta.create({
        data: {
          origen: OrigenAlerta.AUTOMATICA,
          estudianteId: id.ana!,
          evaluacionId: evAna.id,
          motivo: 'Baja calificación',
          nivel: NivelRiesgo.ALTO,
          fechaGeneracion: new Date('2026-03-10T12:05:00Z'),
          historial: { create: { estadoNuevo: EstadoAlerta.ABIERTA, comentario: 'Alerta generada' } },
        },
      })
    ).id;
    id.alertaBeto = (
      await prisma.alerta.create({
        data: {
          origen: OrigenAlerta.AUTOMATICA,
          estudianteId: id.beto!,
          evaluacionId: id.evaluacionBeto,
          motivo: 'Ausencias recurrentes',
          nivel: NivelRiesgo.MEDIO,
          historial: { create: { estadoNuevo: EstadoAlerta.ABIERTA } },
        },
      })
    ).id;
    await prisma.periodoAcademico.create({
      data: {
        clave: '2026-1',
        nombre: 'Enero-Junio 2026',
        fechaInicio: new Date('2026-01-01'),
        fechaFin: new Date('2026-06-30'),
      },
    });

    id.tutoria = (await prisma.tipoIntervencion.create({ data: { nombre: 'Tutoría académica' } })).id;
    id.tipoInactivo = (
      await prisma.tipoIntervencion.create({ data: { nombre: 'Tipo retirado', activo: false } })
    ).id;

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, app.get<AppConfig>(appConfig.KEY));
    await app.init();

    for (const clave of ['admin', 'coordinacion', 'tutora', 'tutor']) {
      const { body } = await request(servidor())
        .post('/api/v1/auth/login')
        .send({ correo: `${clave.toLowerCase()}@prueba.example`, contrasena: CONTRASENA })
        .expect(200);
      token[clave] = body.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  // ─────────────────────────────── Alertas ───────────────────────────────
  describe('Alertas', () => {
    it('el TUTOR solo ve las alertas de sus estudiantes; ADMINISTRADOR ve todas', async () => {
      const tutora = (await api.get('/alertas', 'tutora').expect(200)).body;
      expect(tutora.data.map((a: { id: number }) => a.id)).toEqual([id.alertaAuto]);
      expect(tutora.meta).toEqual({ total: 1, page: 1, limit: 10, totalPages: 1 });
      const admin = (await api.get('/alertas', 'admin').expect(200)).body;
      expect(admin.meta.total).toBe(2);
      await api.get(`/alertas/${id.alertaBeto}`, 'tutora').expect(404);
    });

    it('filtra por nivel, estado, origen, carrera y búsqueda', async () => {
      const ids = async (q: string) =>
        (await api.get(`/alertas?${q}`, 'admin').expect(200)).body.data.map(
          (a: { id: number }) => a.id,
        );
      expect(await ids('nivel=MEDIO')).toEqual([id.alertaBeto]);
      expect(await ids('origen=MANUAL')).toEqual([]);
      expect(await ids('q=estudiante%20ana')).toEqual([id.alertaAuto]);
      expect(await ids(`carreraId=${id.medicina}`)).toEqual([]);
      expect(await ids('estado=CERRADA')).toEqual([]);
    });

    it('detalle de una automática: evaluación con indicadores, sin registrador', async () => {
      const { body } = await api.get(`/alertas/${id.alertaAuto}`, 'tutora').expect(200);
      expect(body).toMatchObject({
        origen: 'AUTOMATICA',
        registradoPor: null,
        estudiante: { id: id.ana, carrera: { nombre: 'Ingeniería de software' } },
        evaluacion: { id: id.evaluacionAna, nivel: 'ALTO', versionReglas: 't-1' },
        historial: [{ estadoAnterior: null, estadoNuevo: 'ABIERTA', cambiadoPor: null }],
      });
      expect(body.evaluacion.indicadores[0]).toEqual({
        clave: 'PROMEDIO_GENERAL',
        valor: 6.5,
        umbral: 7,
        activado: true,
        descripcion: null,
      });
    });

    it('registra una alerta MANUAL con registrador e historial', async () => {
      const { body } = await api
        .post('/alertas', 'tutora', {
          estudianteId: id.ana,
          motivo: ' Refiere dificultades económicas ',
          nivel: 'MEDIO',
          fuenteDeteccion: 'Entrevista de tutoría',
        })
        .expect(201);
      expect(body).toMatchObject({
        origen: 'MANUAL',
        estado: 'ABIERTA',
        motivo: 'Refiere dificultades económicas',
        registradoPor: { id: id.tutora },
        evaluacionId: null,
        historial: [{ estadoNuevo: 'ABIERTA', cambiadoPor: { id: id.tutora } }],
      });
      id.alertaManual = body.id;
      const fila = await prisma.alerta.findUniqueOrThrow({ where: { id: body.id } });
      expect(fila).toMatchObject({ registradoPorId: id.tutora, fuenteDeteccion: 'Entrevista de tutoría' });
    });

    it('rechaza estudiante ajeno (404), dado de baja (409) y evaluación de otro estudiante (400)', async () => {
      const base = { motivo: 'Motivo válido', nivel: 'ALTO', fuenteDeteccion: 'Reporte docente' };
      await api.post('/alertas', 'tutora', { ...base, estudianteId: id.beto }).expect(404);
      await api.post('/alertas', 'admin', { ...base, estudianteId: id.carla }).expect(409);
      await api
        .post('/alertas', 'admin', { ...base, estudianteId: id.ana, evaluacionId: id.evaluacionBeto })
        .expect(400);
      // Con la evaluacion propia si se permite.
      await api
        .post('/alertas', 'coordinacion', { ...base, estudianteId: id.beto, evaluacionId: id.evaluacionBeto })
        .expect(201);
    });

    it('cambia el estado y lo registra en el historial con el usuario', async () => {
      const { body } = await api
        .patch(`/alertas/${id.alertaAuto}/estado`, 'tutora', {
          estado: 'EN_SEGUIMIENTO',
          comentario: 'Se programa tutoría',
        })
        .expect(200);
      expect(body.estado).toBe('EN_SEGUIMIENTO');
      expect(body.historial.at(-1)).toMatchObject({
        estadoAnterior: 'ABIERTA',
        estadoNuevo: 'EN_SEGUIMIENTO',
        cambiadoPor: { id: id.tutora },
        comentario: 'Se programa tutoría',
      });
      await api
        .patch(`/alertas/${id.alertaAuto}/estado`, 'tutora', { estado: 'EN_SEGUIMIENTO' })
        .expect(409);
      await api
        .patch(`/alertas/${id.alertaBeto}/estado`, 'tutora', { estado: 'CERRADA' })
        .expect(404);
      expect(
        await prisma.historialEstadoAlerta.count({ where: { alertaId: id.alertaAuto } }),
      ).toBe(2);
    });
  });

  // ──────────────────────────── Intervenciones ────────────────────────────
  describe('Intervenciones', () => {
    const datos = (extra: object = {}) => ({
      estudianteId: id.ana,
      tipoId: id.tutoria,
      responsableId: id.tutora,
      fechaProgramada: '2026-03-20',
      ...extra,
    });

    it('programa una intervención ligada a una alerta del mismo estudiante', async () => {
      const { body } = await api
        .post('/intervenciones', 'tutora', datos({ alertaId: id.alertaAuto, descripcion: 'Metas semanales' }))
        .expect(201);
      expect(body).toMatchObject({
        estado: 'PROGRAMADA',
        fechaProgramada: '2026-03-20',
        fechaRealizada: null,
        resultado: null,
        responsable: { id: id.tutora },
        responsableExterno: null,
        registradoPor: { id: id.tutora },
        alerta: { id: id.alertaAuto, estado: 'EN_SEGUIMIENTO' },
        tipo: { nombre: 'Tutoría académica' },
        descripcion: 'Metas semanales',
        seguimientos: [],
      });
      id.intervencion = body.id;
    });

    it('valida responsable, tipo, alerta, alcance y estado del estudiante', async () => {
      await api.post('/intervenciones', 'admin', datos({ responsableExterno: 'Psicología' })).expect(400);
      await api.post('/intervenciones', 'admin', datos({ responsableId: undefined })).expect(400);
      await api.post('/intervenciones', 'admin', datos({ responsableId: id.exTutor })).expect(400);
      await api.post('/intervenciones', 'admin', datos({ tipoId: id.tipoInactivo })).expect(400);
      await api.post('/intervenciones', 'admin', datos({ alertaId: id.alertaBeto })).expect(400);
      await api.post('/intervenciones', 'tutora', datos({ estudianteId: id.beto })).expect(404);
      await api.post('/intervenciones', 'admin', datos({ estudianteId: id.carla })).expect(409);
      const externo = await api
        .post('/intervenciones', 'coordinacion', datos({ responsableId: undefined, responsableExterno: 'Departamento de Psicología' }))
        .expect(201);
      expect(externo.body).toMatchObject({ responsable: null, responsableExterno: 'Departamento de Psicología' });
      id.intervencionExterna = externo.body.id;
    });

    it('la base de datos también impide ligar la alerta de otro estudiante (trigger)', async () => {
      await expect(
        prisma.intervencion.create({
          data: {
            estudianteId: id.ana!,
            alertaId: id.alertaBeto!,
            tipoId: id.tutoria!,
            responsableId: id.tutora!,
            registradoPorId: id.tutora!,
            fechaProgramada: new Date('2026-03-20'),
          },
        }),
      ).rejects.toThrow();
    });

    it('edita datos y deja constancia en un seguimiento', async () => {
      const { body } = await api
        .patch(`/intervenciones/${id.intervencion}`, 'tutora', {
          fechaProgramada: '2026-03-22',
          responsableExterno: 'Orientación educativa',
        })
        .expect(200);
      expect(body).toMatchObject({
        fechaProgramada: '2026-03-22',
        responsable: null,
        responsableExterno: 'Orientación educativa',
      });
      expect(body.seguimientos).toHaveLength(1);
      expect(body.seguimientos[0].descripcion).toContain('fecha programada: 2026-03-20 → 2026-03-22');
      expect(body.seguimientos[0].registradoPor).toEqual({ id: id.tutora, nombre: 'Usuario tutora' });
      await api.patch(`/intervenciones/${id.intervencion}`, 'tutora', { fechaProgramada: '2026-03-22' }).expect(409);
      await api.patch(`/intervenciones/${id.intervencion}`, 'tutora', {}).expect(400);
    });

    it('recorre PROGRAMADA → EN_PROCESO → REALIZADA con fecha y resultado', async () => {
      const ruta = `/intervenciones/${id.intervencion}/estado`;
      await api.patch(ruta, 'tutora', { estado: 'EN_PROCESO' }).expect(200);
      await api.patch(ruta, 'tutora', { estado: 'PROGRAMADA' }).expect(409);
      await api.patch(ruta, 'tutora', { estado: 'REALIZADA' }).expect(400);
      await api.patch(ruta, 'tutora', { estado: 'REALIZADA', fechaRealizada: '2999-01-01' }).expect(400);
      const { body } = await api
        .patch(ruta, 'tutora', { estado: 'REALIZADA', fechaRealizada: '2026-03-22', resultado: 'NO_DETERMINADO' })
        .expect(200);
      expect(body).toMatchObject({ estado: 'REALIZADA', fechaRealizada: '2026-03-22', resultado: 'NO_DETERMINADO' });

      // Corregir el resultado de una REALIZADA se permite y se registra.
      const corregida = await api.patch(ruta, 'tutora', { estado: 'REALIZADA', resultado: 'MEJORO' }).expect(200);
      expect(corregida.body.resultado).toBe('MEJORO');
      expect(corregida.body.seguimientos.at(-1).descripcion).toBe('Resultado: No determinado → Mejoró.');

      // Estado final: no se edita ni se cancela.
      await api.patch(ruta, 'tutora', { estado: 'CANCELADA' }).expect(409);
      await api.patch(`/intervenciones/${id.intervencion}`, 'tutora', { descripcion: 'x' }).expect(409);

      const fila = await prisma.intervencion.findUniqueOrThrow({ where: { id: id.intervencion! } });
      expect(fila.fechaRealizada?.toISOString().slice(0, 10)).toBe('2026-03-22');
      expect(fila.resultado).toBe('MEJORO');
    });

    it('cancela (no borra) y registra seguimientos manuales', async () => {
      const ruta = `/intervenciones/${id.intervencionExterna}`;
      await api.patch(`${ruta}/estado`, 'coordinacion', { estado: 'CANCELADA', comentario: 'Se reprograma' }).expect(200);
      const { body } = await api
        .post(`${ruta}/seguimientos`, 'admin', { descripcion: 'Se informó a la familia.' })
        .expect(201);
      expect(body.estado).toBe('CANCELADA');
      expect(body.seguimientos.map((s: { descripcion: string }) => s.descripcion)).toEqual([
        'Cambio de estado: Programada → Cancelada. Comentario: Se reprograma',
        'Se informó a la familia.',
      ]);
      await api
        .post(`${ruta}/seguimientos`, 'admin', { descripcion: 'Futuro', fecha: '2999-01-01T00:00:00Z' })
        .expect(400);
      expect(await prisma.intervencion.count({ where: { id: id.intervencionExterna! } })).toBe(1);
    });

    it('lista con filtros y alcance', async () => {
      const lista = async (q: string, rol = 'admin') =>
        (await api.get(`/intervenciones?${q}`, rol).expect(200)).body;
      expect((await lista('estado=CANCELADA')).data.map((i: { id: number }) => i.id)).toEqual([id.intervencionExterna]);
      expect((await lista(`alertaId=${id.alertaAuto}`)).meta.total).toBe(1);
      expect((await lista('resultado=MEJORO')).data[0].totalSeguimientos).toBeGreaterThan(0);
      expect((await lista('desde=2026-03-21&hasta=2026-03-31')).meta.total).toBe(1);
      await api.get('/intervenciones?desde=2026-04-01&hasta=2026-03-01', 'admin').expect(400);
      expect((await lista('', 'tutor')).meta.total).toBe(0);
      await api.get(`/intervenciones/${id.intervencion}`, 'tutor').expect(404);
    });
  });

  // ───────────────────────── Dashboard y reportes ─────────────────────────
  describe('Dashboard', () => {
    it('ADMINISTRADOR: totales reales de su alcance', async () => {
      const { body } = await api.get('/dashboard', 'admin').expect(200);
      expect(body.estudiantes).toEqual({
        activos: 3,
        porNivel: { ALTO: 1, MEDIO: 1, BAJO: 0, SIN_EVALUACION: 1 },
      });
      expect(body.alertas.porEstado).toEqual({
        ABIERTA: await prisma.alerta.count({ where: { estado: 'ABIERTA' } }),
        EN_SEGUIMIENTO: 1,
        CERRADA: 0,
        DESCARTADA: 0,
      });
      expect(body.alertas.recientes.length).toBeLessThanOrEqual(5);
      expect(body.intervenciones.porEstado).toEqual({
        PROGRAMADA: 0,
        EN_PROCESO: 0,
        REALIZADA: 1,
        CANCELADA: 1,
      });
      expect(body.carrerasConMayorRiesgo).toEqual([
        { carrera: { id: id.software, nombre: 'Ingeniería de software' }, activos: 2, alto: 1, medio: 1 },
      ]);
    });

    it('TUTOR: solo sus estudiantes', async () => {
      const { body } = await api.get('/dashboard', 'tutor').expect(200);
      expect(body.estudiantes).toEqual({
        activos: 1,
        porNivel: { ALTO: 0, MEDIO: 1, BAJO: 0, SIN_EVALUACION: 0 },
      });
      expect(body.alertas.recientes.every((a: { estudiante: { id: number } }) => a.estudiante.id === id.beto)).toBe(true);
      expect(body.intervenciones.porEstado.REALIZADA).toBe(0);
    });

    it('cuenta las próximas intervenciones programadas', async () => {
      await api.post('/intervenciones', 'admin', {
        estudianteId: id.dante,
        tipoId: id.tutoria,
        responsableId: id.coordinacion,
        fechaProgramada: hoy(),
      }).expect(201);
      const { body } = await api.get('/dashboard', 'admin').expect(200);
      expect(body.intervenciones.proximas).toBe(1);
    });
  });

  describe('Reportes', () => {
    it('resumen con distribución, bajas, factores, periodos y efectividad', async () => {
      const { body } = await api.get('/reportes', 'admin').expect(200);
      expect(body.estudiantesActivos).toBe(3);
      expect(body.distribucionRiesgo).toEqual({ ALTO: 1, MEDIO: 1, BAJO: 0, SIN_EVALUACION: 1 });
      expect(body.bajasPorCarrera).toEqual([
        { carrera: { id: id.medicina, nombre: 'Medicina' }, total: 2, inactivos: 1, porcentaje: 50 },
        { carrera: { id: id.software, nombre: 'Ingeniería de software' }, total: 2, inactivos: 0, porcentaje: 0 },
      ]);
      expect(body.factores).toEqual([
        expect.objectContaining({ clave: 'PROMEDIO_GENERAL', activados: 2, evaluados: 2, umbral: 7 }),
        expect.objectContaining({ clave: 'PORCENTAJE_ASISTENCIA', activados: 0, evaluados: 2, umbral: 80 }),
      ]);
      const periodo = body.alertasPorPeriodo.find((p: { periodo: { clave: string } }) => p.periodo.clave === '2026-1');
      expect(periodo.automaticas).toBeGreaterThanOrEqual(1);
      expect(body.fuentesAlertasManuales).toEqual(
        expect.arrayContaining([{ fuente: 'Entrevista de tutoría', total: 1 }]),
      );
      expect(body.efectividad).toEqual([
        expect.objectContaining({
          tipo: { id: id.tutoria, nombre: 'Tutoría académica' },
          total: 3,
          realizadas: 1,
          estudiantesAtendidos: 1,
          mejoraron: 1,
          canceladas: 1,
          pendientes: 1,
        }),
      ]);
    });

    it('aplica los filtros y el alcance', async () => {
      const medicina = (await api.get(`/reportes?carreraId=${id.medicina}`, 'admin').expect(200)).body;
      expect(medicina.estudiantesActivos).toBe(1);
      expect(medicina.distribucionRiesgo.SIN_EVALUACION).toBe(1);
      const tutora = (await api.get('/reportes', 'tutora').expect(200)).body;
      expect(tutora.estudiantesActivos).toBe(1);
      expect(tutora.bajasPorCarrera).toEqual([
        { carrera: { id: id.software, nombre: 'Ingeniería de software' }, total: 1, inactivos: 0, porcentaje: 0 },
      ]);
    });

    it('exporta CSV (Excel) con un renglón por estudiante y fórmulas neutralizadas', async () => {
      const res = await api.get('/reportes/exportar', 'admin').expect(200);
      expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
      expect(res.headers['content-disposition']).toMatch(/^attachment; filename="satade-reporte-\d{4}-\d{2}-\d{2}\.csv"$/);
      const texto = res.text;
      expect(texto.charCodeAt(0)).toBe(0xfeff);
      const lineas = texto.slice(1).trimEnd().split('\r\n');
      expect(lineas[0]).toBe(
        'Matrícula,Nombre,Carrera,Grupo,Estado,Tutor,Riesgo actual,Fecha de evaluación,Alertas activas,Alertas totales,Intervenciones realizadas,Intervenciones pendientes',
      );
      expect(lineas).toHaveLength(5);
      expect(lineas).toContain('ANA,Estudiante ana,Ingeniería de software,101,Activo,Usuario tutora,Alto,2026-03-10,2,2,1,0');
      expect(lineas).toContain('CARLA,Estudiante carla,Medicina,101,Baja,Sin tutor,Sin evaluación,,0,0,0,0');
      expect(lineas.find((l) => l.startsWith('DANTE'))).toContain(`"'=HIPERVINCULO(""x"")"`);

      const tutora = await api.get('/reportes/exportar', 'tutora').expect(200);
      expect(tutora.text.trimEnd().split('\r\n')).toHaveLength(2);
    });
  });

  describe('Catálogos de intervención', () => {
    it('tipos activos y responsables activos sin correo', async () => {
      const tipos = (await api.get('/catalogos/tipos-intervencion', 'tutora').expect(200)).body;
      expect(tipos).toEqual([{ id: id.tutoria, nombre: 'Tutoría académica' }]);
      const responsables = (await api.get('/catalogos/responsables', 'tutora').expect(200)).body;
      expect(responsables).toHaveLength(4);
      expect(Object.keys(responsables[0]).sort()).toEqual(['id', 'nombre', 'rol']);
    });
  });
});
