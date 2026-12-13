import {
  CARRERAS,
  HASH_BLOQUEADO,
  MATERIAS,
  seed,
  TIPOS_INTERVENCION,
} from '../../prisma/seed.js';
import {
  EstadoIntervencion,
  OrigenAlerta,
  type PrismaClient,
} from '../../src/generated/prisma/client.js';
import { createTestPrisma, resetDatabase } from './test-prisma.js';

describe('seed de desarrollo', () => {
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrisma();
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  /** Conteo de todas las tablas, para comparar ejecuciones. */
  const conteos = async () => ({
    usuarios: await prisma.usuario.count(),
    carreras: await prisma.carrera.count(),
    materias: await prisma.materia.count(),
    estudiantes: await prisma.estudiante.count(),
    asignaciones: await prisma.asignacionTutor.count(),
    inscripciones: await prisma.inscripcion.count(),
    calificaciones: await prisma.calificacion.count(),
    asistencias: await prisma.asistencia.count(),
    evaluaciones: await prisma.evaluacionRiesgo.count(),
    alertas: await prisma.alerta.count(),
    historial: await prisma.historialEstadoAlerta.count(),
    intervenciones: await prisma.intervencion.count(),
    seguimientos: await prisma.seguimientoIntervencion.count(),
  });

  it('crea catalogos, usuarios y datos de demostracion coherentes', async () => {
    const resumen = await seed(prisma);
    expect(resumen).toMatchObject({ demo: 'creada', ejemplos: 'creados' });

    expect(await prisma.carrera.count()).toBe(CARRERAS.length);
    expect(await prisma.materia.count()).toBe(MATERIAS.length);
    expect(await prisma.tipoIntervencion.count()).toBe(
      TIPOS_INTERVENCION.length,
    );
    expect(await prisma.estudiante.count()).toBe(4);

    // Ningun usuario tiene una contrasena utilizable.
    const usuarios = await prisma.usuario.findMany();
    expect(usuarios.every((u) => u.passwordHash === HASH_BLOQUEADO)).toBe(true);

    // Cada estudiante: una asignacion vigente, igual a su tutor actual, y solo
    // inscripciones en materias de su carrera.
    const estudiantes = await prisma.estudiante.findMany({
      include: {
        asignaciones: { where: { fechaFin: null } },
        inscripciones: { include: { materia: true } },
      },
    });
    for (const e of estudiantes) {
      expect(e.asignaciones).toHaveLength(1);
      expect(e.asignaciones[0]!.tutorId).toBe(e.tutorId);
      expect(e.inscripciones.length).toBeGreaterThan(0);
      for (const i of e.inscripciones) {
        expect(i.materia.carreraId).toBe(e.carreraId);
      }
    }
  });

  it('incluye alertas automaticas y manuales que cumplen sus reglas', async () => {
    const alertas = await prisma.alerta.findMany({
      include: { evaluacion: true, historial: true },
    });
    const automaticas = alertas.filter(
      (a) => a.origen === OrigenAlerta.AUTOMATICA,
    );
    const manuales = alertas.filter((a) => a.origen === OrigenAlerta.MANUAL);

    expect(automaticas.length).toBeGreaterThan(0);
    expect(manuales.length).toBeGreaterThan(0);
    for (const a of automaticas) {
      expect(a.evaluacion?.estudianteId).toBe(a.estudianteId);
      expect(a.registradoPorId).toBeNull();
    }
    for (const a of manuales) {
      expect(a.registradoPorId).not.toBeNull();
      expect(a.fuenteDeteccion?.trim()).toBeTruthy();
      if (a.evaluacion) expect(a.evaluacion.estudianteId).toBe(a.estudianteId);
    }
    for (const a of alertas) expect(a.historial.length).toBeGreaterThan(0);
  });

  it('incluye intervenciones en los cuatro estados, con resultado solo si estan realizadas', async () => {
    const intervenciones = await prisma.intervencion.findMany();
    expect(new Set(intervenciones.map((i) => i.estado))).toEqual(
      new Set(Object.values(EstadoIntervencion)),
    );
    for (const i of intervenciones) {
      if (i.resultado !== null) {
        expect(i.estado).toBe(EstadoIntervencion.REALIZADA);
      }
    }
    const resultados = intervenciones
      .map((i) => i.resultado)
      .filter((r) => r !== null);
    expect(new Set(resultados).size).toBeGreaterThanOrEqual(3);
  });

  it('es idempotente: una segunda ejecucion no cambia ningun dato', async () => {
    const ultimaActualizacion = async () =>
      Promise.all([
        prisma.usuario.aggregate({ _max: { actualizadoEn: true } }),
        prisma.materia.aggregate({ _max: { actualizadoEn: true } }),
        prisma.carrera.aggregate({ _max: { actualizadoEn: true } }),
        prisma.tipoIntervencion.aggregate({ _max: { actualizadoEn: true } }),
      ]);
    const antes = {
      conteos: await conteos(),
      fechas: await ultimaActualizacion(),
    };
    const resumen = await seed(prisma);
    expect(resumen).toMatchObject({ demo: 'omitida', ejemplos: 'omitidos' });
    expect({
      conteos: await conteos(),
      fechas: await ultimaActualizacion(),
    }).toEqual(antes);
  });
});
