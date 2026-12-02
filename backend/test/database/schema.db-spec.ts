import {
  EstadoAlerta,
  EstadoIntervencion,
  EstadoPeriodo,
  NivelRiesgo,
  OrigenAlerta,
  type PrismaClient,
  ResultadoIntervencion,
  Rol,
  TipoCalificacion,
} from '../../src/generated/prisma/client.js';
import { createTestPrisma, resetDatabase } from './test-prisma.js';

/**
 * Integridad del esquema contra PostgreSQL real: claves, unicidad, indices
 * parciales, CHECK, triggers, politicas de borrado, relaciones y transacciones.
 */
describe('Esquema SATADE (PostgreSQL)', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrisma();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  // ── Fabricas minimas ──
  let n = 0;
  const usuario = (rol: Rol = Rol.TUTOR) =>
    prisma.usuario.create({
      data: {
        nombre: `Usuario ${++n}`,
        correo: `u${n}@prueba.example`,
        passwordHash: '!',
        rol,
      },
    });
  const carrera = () =>
    prisma.carrera.create({ data: { nombre: `Carrera ${++n}` } });
  const materia = (carreraId: number, clave = `MAT-${++n}`) =>
    prisma.materia.create({
      data: { carreraId, clave, nombre: `Materia ${clave}` },
    });
  const periodo = () =>
    prisma.periodoAcademico.create({
      data: {
        clave: `P-${++n}`,
        nombre: 'Periodo',
        fechaInicio: new Date('2026-02-01'),
        fechaFin: new Date('2026-06-30'),
        // Desde el Bloque 6 solo se registran calificaciones y asistencias
        // nuevas en periodos EN_CURSO.
        estado: EstadoPeriodo.EN_CURSO,
      },
    });
  const estudiante = async (tutorId?: number, carreraId?: number) =>
    prisma.estudiante.create({
      data: {
        matricula: `M${++n}`,
        nombre: 'Estudiante de prueba',
        grupo: '101',
        carreraId: carreraId ?? (await carrera()).id,
        tutorId,
      },
    });
  const reglas = async () =>
    prisma.versionReglasRiesgo.create({
      data: {
        version: `v${++n}`,
        parametros: {},
        creadoPorId: (await usuario(Rol.COORDINADOR)).id,
      },
    });
  const evaluacion = async (estudianteId: number) =>
    prisma.evaluacionRiesgo.create({
      data: {
        estudianteId,
        versionReglasId: (await reglas()).id,
        nivel: NivelRiesgo.ALTO,
      },
    });
  const tipoIntervencion = () =>
    prisma.tipoIntervencion.create({ data: { nombre: `Tipo ${++n}` } });

  it('conecta y tiene las migraciones aplicadas', async () => {
    const migraciones = await prisma.$queryRaw<{ migration_name: string }[]>`
      SELECT migration_name FROM _prisma_migrations
      WHERE finished_at IS NOT NULL ORDER BY migration_name`;
    expect(migraciones.map((m) => m.migration_name)).toEqual([
      '20261130000000_esquema_inicial',
      '20261130180000_consolidacion_modelo',
      '20261130230000_credenciales_usuario',
      '20261201000000_gestion_estudiantes',
      '20261202000000_informacion_academica',
    ]);
  });

  // ──────────────────────────────── Usuarios ────────────────────────────────
  describe('usuarios', () => {
    it('exige correo unico', async () => {
      const data = {
        nombre: 'A',
        correo: 'a@prueba.example',
        passwordHash: '!',
        rol: Rol.TUTOR,
      };
      await prisma.usuario.create({ data });
      await expect(
        prisma.usuario.create({ data: { ...data, nombre: 'B' } }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });

    it('exige correo en minusculas', async () => {
      await expect(
        prisma.usuario.create({
          data: {
            nombre: 'A',
            correo: 'Mayus@prueba.example',
            passwordHash: '!',
            rol: Rol.TUTOR,
          },
        }),
      ).rejects.toThrow(/usuarios_correo_minusculas_chk/);
    });

    it('un tutor con estudiantes no puede perder el rol ni desactivarse', async () => {
      const tutor = await usuario();
      await estudiante(tutor.id);

      await expect(
        prisma.usuario.update({
          where: { id: tutor.id },
          data: { rol: Rol.COORDINADOR },
        }),
      ).rejects.toThrow(/tiene estudiantes asignados/);
      await expect(
        prisma.usuario.update({
          where: { id: tutor.id },
          data: { activo: false },
        }),
      ).rejects.toThrow(/tiene estudiantes asignados/);

      // Sin estudiantes, si puede.
      const libre = await usuario();
      await expect(
        prisma.usuario.update({
          where: { id: libre.id },
          data: { activo: false },
        }),
      ).resolves.toMatchObject({ activo: false });
    });
  });

  // ───────────────────────── Estudiantes y tutores ──────────────────────────
  describe('estudiantes y tutores', () => {
    it('exige matricula unica', async () => {
      const carreraId = (await carrera()).id;
      const data = { matricula: 'X1', nombre: 'Uno', grupo: '101', carreraId };
      await prisma.estudiante.create({ data });
      await expect(
        prisma.estudiante.create({ data: { ...data, nombre: 'Dos' } }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });

    it('solo acepta como tutor a un usuario activo con rol TUTOR', async () => {
      const coordinador = await usuario(Rol.COORDINADOR);
      await expect(estudiante(coordinador.id)).rejects.toThrow(
        /no tiene rol TUTOR/,
      );

      const inactivo = await usuario();
      await prisma.usuario.update({
        where: { id: inactivo.id },
        data: { activo: false },
      });
      await expect(estudiante(inactivo.id)).rejects.toThrow(/inactivo/);

      await expect(
        estudiante((await usuario(Rol.TUTOR)).id),
      ).resolves.toBeDefined();
    });

    it('solo un ADMINISTRADOR o COORDINADOR asigna tutores', async () => {
      const [tutor, otroTutor] = [await usuario(), await usuario()];
      const e = await estudiante(tutor.id);
      await expect(
        prisma.asignacionTutor.create({
          data: {
            estudianteId: e.id,
            tutorId: tutor.id,
            asignadoPorId: otroTutor.id,
          },
        }),
      ).rejects.toThrow(/no puede asignar tutores/);

      const admin = await usuario(Rol.ADMINISTRADOR);
      await expect(
        prisma.asignacionTutor.create({
          data: {
            estudianteId: e.id,
            tutorId: tutor.id,
            asignadoPorId: admin.id,
          },
        }),
      ).resolves.toBeDefined();
    });

    it('permite una sola asignacion de tutor vigente y conserva el historial', async () => {
      const [tutorA, tutorB, coordinador] = [
        await usuario(),
        await usuario(),
        await usuario(Rol.COORDINADOR),
      ];
      const e = await estudiante(tutorA.id);
      const vigente = await prisma.asignacionTutor.create({
        data: {
          estudianteId: e.id,
          tutorId: tutorA.id,
          asignadoPorId: coordinador.id,
        },
      });

      await expect(
        prisma.asignacionTutor.create({
          data: {
            estudianteId: e.id,
            tutorId: tutorB.id,
            asignadoPorId: coordinador.id,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });

      // Reasignacion: cerrar la vigente, abrir la nueva y actualizar el tutor
      // actual, todo en una transaccion.
      await prisma.$transaction([
        prisma.asignacionTutor.update({
          where: { id: vigente.id },
          data: { fechaFin: new Date() },
        }),
        prisma.asignacionTutor.create({
          data: {
            estudianteId: e.id,
            tutorId: tutorB.id,
            asignadoPorId: coordinador.id,
          },
        }),
        prisma.estudiante.update({
          where: { id: e.id },
          data: { tutorId: tutorB.id },
        }),
      ]);

      const historial = await prisma.asignacionTutor.findMany({
        where: { estudianteId: e.id },
        orderBy: { id: 'asc' },
      });
      expect(historial).toHaveLength(2);
      expect(historial[0]!.fechaFin).not.toBeNull();
      expect(historial[1]!.fechaFin).toBeNull();
    });

    it('revierte toda la transaccion si una operacion falla', async () => {
      const [tutorA, coordinador] = [
        await usuario(),
        await usuario(Rol.COORDINADOR),
      ];
      const e = await estudiante(tutorA.id);

      await expect(
        prisma.$transaction(async (tx) => {
          await tx.asignacionTutor.create({
            data: {
              estudianteId: e.id,
              tutorId: tutorA.id,
              asignadoPorId: coordinador.id,
            },
          });
          // Falla: el coordinador no puede ser tutor.
          await tx.estudiante.update({
            where: { id: e.id },
            data: { tutorId: coordinador.id },
          });
        }),
      ).rejects.toThrow();

      expect(await prisma.asignacionTutor.count()).toBe(0);
    });

    it('no permite borrar un estudiante con historial (desactivacion logica)', async () => {
      const e = await estudiante();
      await evaluacion(e.id);
      await expect(
        prisma.estudiante.delete({ where: { id: e.id } }),
      ).rejects.toMatchObject({ code: 'P2003' });

      const desactivado = await prisma.estudiante.update({
        where: { id: e.id },
        data: { activo: false },
      });
      expect(desactivado.activo).toBe(false);
      expect(
        await prisma.evaluacionRiesgo.count({ where: { estudianteId: e.id } }),
      ).toBe(1);
    });
  });

  // ──────────────────────────────── Materias ────────────────────────────────
  describe('materias', () => {
    it('se relaciona con una carrera valida', async () => {
      const c = await carrera();
      const m = await prisma.materia.create({
        data: { carreraId: c.id, clave: 'MAT-101', nombre: 'Cálculo' },
        include: { carrera: true },
      });
      expect(m.carrera.id).toBe(c.id);
    });

    it('no se puede registrar sin carrera ni con una carrera inexistente', async () => {
      // Directamente en SQL: la columna es NOT NULL.
      await expect(
        prisma.$executeRaw`INSERT INTO materias (clave, nombre) VALUES ('SIN-1', 'Sin carrera')`,
      ).rejects.toThrow(/carrera_id/);

      await expect(
        prisma.materia.create({
          data: { carreraId: 999_999, clave: 'X', nombre: 'X' },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });

    it('no admite clave ni nombre duplicados dentro de una carrera', async () => {
      const [c1, c2] = [await carrera(), await carrera()];
      await prisma.materia.create({
        data: { carreraId: c1.id, clave: 'MAT-101', nombre: 'Cálculo' },
      });

      await expect(
        prisma.materia.create({
          data: { carreraId: c1.id, clave: 'MAT-101', nombre: 'Otra' },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
      await expect(
        prisma.materia.create({
          data: { carreraId: c1.id, clave: 'MAT-999', nombre: 'Cálculo' },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });

      // La misma materia en otra carrera si es valida.
      await expect(
        prisma.materia.create({
          data: { carreraId: c2.id, clave: 'MAT-101', nombre: 'Cálculo' },
        }),
      ).resolves.toBeDefined();
    });

    it('solo permite inscribirse en materias de la carrera del estudiante', async () => {
      const [c1, c2] = [await carrera(), await carrera()];
      const e = await estudiante(undefined, c1.id);
      const p = await periodo();

      await expect(
        prisma.inscripcion.create({
          data: {
            estudianteId: e.id,
            materiaId: (await materia(c2.id)).id,
            periodoId: p.id,
          },
        }),
      ).rejects.toThrow(/no pertenece a la carrera del estudiante/);

      const propia = await materia(c1.id);
      const inscripcion = await prisma.inscripcion.create({
        data: { estudianteId: e.id, materiaId: propia.id, periodoId: p.id },
      });
      expect(inscripcion.materiaId).toBe(propia.id);

      // Con inscripciones, la materia ya no puede cambiar de carrera.
      await expect(
        prisma.materia.update({
          where: { id: propia.id },
          data: { carreraId: c2.id },
        }),
      ).rejects.toThrow(/no puede cambiar de carrera/);
    });
  });

  // ─────────────────────────── Informacion academica ────────────────────────
  describe('informacion academica', () => {
    it('valida periodos, unicidad de inscripcion y rango de calificaciones', async () => {
      await expect(
        prisma.periodoAcademico.create({
          data: {
            clave: 'MAL',
            nombre: 'Fechas invertidas',
            fechaInicio: new Date('2026-06-01'),
            fechaFin: new Date('2026-01-01'),
          },
        }),
      ).rejects.toThrow(/periodos_academicos_fechas_chk/);

      const c = await carrera();
      const tutor = await usuario();
      const e = await estudiante(tutor.id, c.id);
      const data = {
        estudianteId: e.id,
        materiaId: (await materia(c.id)).id,
        periodoId: (await periodo()).id,
      };
      const inscripcion = await prisma.inscripcion.create({ data });

      await expect(prisma.inscripcion.create({ data })).rejects.toMatchObject({
        code: 'P2002',
      });

      await expect(
        prisma.calificacion.create({
          data: {
            inscripcionId: inscripcion.id,
            tipo: TipoCalificacion.FINAL,
            nombre: 'Final',
            valor: 10.5,
            registradoPorId: tutor.id,
          },
        }),
      ).rejects.toThrow(/calificaciones_valor_rango_chk/);

      const calificacion = await prisma.calificacion.create({
        data: {
          inscripcionId: inscripcion.id,
          tipo: TipoCalificacion.FINAL,
          nombre: 'Final',
          valor: 8.75,
          registradoPorId: tutor.id,
        },
      });
      expect(calificacion.valor.toString()).toBe('8.75');
    });
  });

  // ───────────────────────────── Riesgo y alertas ───────────────────────────
  describe('evaluaciones de riesgo', () => {
    it('permite una sola version de reglas activa', async () => {
      const creadoPorId = (await usuario(Rol.COORDINADOR)).id;
      await prisma.versionReglasRiesgo.create({
        data: { version: '1', parametros: {}, activa: true, creadoPorId },
      });
      await prisma.versionReglasRiesgo.create({
        data: { version: '2', parametros: {}, activa: false, creadoPorId },
      });
      await expect(
        prisma.versionReglasRiesgo.create({
          data: { version: '3', parametros: {}, activa: true, creadoPorId },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });
  });

  describe('alertas', () => {
    it('registra una alerta manual sin evaluacion', async () => {
      const [e, tutor] = [await estudiante(), await usuario()];
      const alerta = await prisma.alerta.create({
        data: {
          origen: OrigenAlerta.MANUAL,
          estudianteId: e.id,
          registradoPorId: tutor.id,
          fuenteDeteccion: 'Entrevista de tutoría',
          motivo: 'Dificultades económicas',
          nivel: NivelRiesgo.MEDIO,
        },
        include: { registradoPor: true, evaluacion: true },
      });
      expect(alerta).toMatchObject({
        origen: OrigenAlerta.MANUAL,
        evaluacion: null,
        estado: EstadoAlerta.ABIERTA,
      });
      expect(alerta.registradoPor?.id).toBe(tutor.id);
    });

    it('registra una alerta manual que cita una evaluacion del mismo estudiante', async () => {
      const [e, tutor] = [await estudiante(), await usuario()];
      const ev = await evaluacion(e.id);
      await expect(
        prisma.alerta.create({
          data: {
            origen: OrigenAlerta.MANUAL,
            estudianteId: e.id,
            evaluacionId: ev.id,
            registradoPorId: tutor.id,
            fuenteDeteccion: 'Reporte de docente',
            motivo: 'Dejó de entregar actividades',
            nivel: NivelRiesgo.MEDIO,
          },
        }),
      ).resolves.toMatchObject({ evaluacionId: ev.id });
    });

    it('registra una alerta automatica vinculada a una evaluacion', async () => {
      const e = await estudiante();
      const ev = await evaluacion(e.id);
      const alerta = await prisma.alerta.create({
        data: {
          origen: OrigenAlerta.AUTOMATICA,
          estudianteId: e.id,
          evaluacionId: ev.id,
          motivo: 'Baja calificación',
          nivel: NivelRiesgo.ALTO,
        },
        include: { evaluacion: true },
      });
      expect(alerta.evaluacion?.estudianteId).toBe(e.id);
      expect(alerta.registradoPorId).toBeNull();
    });

    it('rechaza una alerta automatica sin evaluacion o con datos de alerta manual', async () => {
      const [e, tutor] = [await estudiante(), await usuario()];
      const base = {
        origen: OrigenAlerta.AUTOMATICA,
        estudianteId: e.id,
        motivo: 'Motivo',
        nivel: NivelRiesgo.ALTO,
      };
      await expect(prisma.alerta.create({ data: base })).rejects.toThrow(
        /alertas_origen_automatica_chk/,
      );

      const evaluacionId = (await evaluacion(e.id)).id;
      await expect(
        prisma.alerta.create({
          data: { ...base, evaluacionId, registradoPorId: tutor.id },
        }),
      ).rejects.toThrow(/alertas_origen_automatica_chk/);
      await expect(
        prisma.alerta.create({
          data: { ...base, evaluacionId, fuenteDeteccion: 'Docente' },
        }),
      ).rejects.toThrow(/alertas_origen_automatica_chk/);
    });

    it('rechaza una alerta manual sin usuario responsable o sin fuente de deteccion', async () => {
      const [e, tutor] = [await estudiante(), await usuario()];
      const base = {
        origen: OrigenAlerta.MANUAL,
        estudianteId: e.id,
        motivo: 'Motivo',
        nivel: NivelRiesgo.MEDIO,
      };
      await expect(
        prisma.alerta.create({
          data: { ...base, fuenteDeteccion: 'Entrevista' },
        }),
      ).rejects.toThrow(/alertas_origen_manual_chk/);
      await expect(
        prisma.alerta.create({ data: { ...base, registradoPorId: tutor.id } }),
      ).rejects.toThrow(/alertas_origen_manual_chk/);
      await expect(
        prisma.alerta.create({
          data: { ...base, registradoPorId: tutor.id, fuenteDeteccion: '   ' },
        }),
      ).rejects.toThrow(/alertas_origen_manual_chk/);
    });

    it('no vincula una evaluacion de otro estudiante (automatica ni manual)', async () => {
      const [e1, e2, tutor] = [
        await estudiante(),
        await estudiante(),
        await usuario(),
      ];
      const evaluacionE1 = await evaluacion(e1.id);

      await expect(
        prisma.alerta.create({
          data: {
            origen: OrigenAlerta.AUTOMATICA,
            estudianteId: e2.id,
            evaluacionId: evaluacionE1.id,
            motivo: 'Cruzada',
            nivel: NivelRiesgo.ALTO,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
      await expect(
        prisma.alerta.create({
          data: {
            origen: OrigenAlerta.MANUAL,
            estudianteId: e2.id,
            evaluacionId: evaluacionE1.id,
            registradoPorId: tutor.id,
            fuenteDeteccion: 'Docente',
            motivo: 'Cruzada',
            nivel: NivelRiesgo.ALTO,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });

    it('guarda evaluacion, indicadores, alerta e historial relacionados', async () => {
      const e = await estudiante();
      const ev = await prisma.evaluacionRiesgo.create({
        data: {
          estudianteId: e.id,
          versionReglasId: (await reglas()).id,
          nivel: NivelRiesgo.MEDIO,
          indicadores: {
            create: [
              {
                clave: 'PORCENTAJE_ASISTENCIA',
                valor: 68,
                umbral: 80,
                activado: true,
              },
            ],
          },
          alertas: {
            create: {
              // Sin estudianteId: Prisma lo toma de la clave compuesta.
              origen: OrigenAlerta.AUTOMATICA,
              motivo: 'Ausencias recurrentes',
              nivel: NivelRiesgo.MEDIO,
              historial: { create: { estadoNuevo: EstadoAlerta.ABIERTA } },
            },
          },
        },
        include: {
          indicadores: true,
          alertas: { include: { historial: true } },
        },
      });

      expect(ev.indicadores).toHaveLength(1);
      const alerta = ev.alertas[0]!;
      expect(alerta).toMatchObject({
        estudianteId: e.id,
        estado: EstadoAlerta.ABIERTA,
      });
      expect(alerta.historial[0]).toMatchObject({
        estadoAnterior: null,
        estadoNuevo: EstadoAlerta.ABIERTA,
      });

      await expect(
        prisma.historialEstadoAlerta.create({
          data: {
            alertaId: alerta.id,
            estadoAnterior: EstadoAlerta.ABIERTA,
            estadoNuevo: EstadoAlerta.ABIERTA,
          },
        }),
      ).rejects.toThrow(/alertas_historial_estados_cambio_chk/);

      // El historial impide borrar la alerta.
      await expect(
        prisma.alerta.delete({ where: { id: alerta.id } }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });
  });

  // ────────────────────────────── Intervenciones ────────────────────────────
  describe('intervenciones', () => {
    const base = async () => {
      const tutor = await usuario();
      const e = await estudiante(tutor.id);
      const tipo = await tipoIntervencion();
      return {
        tutor,
        e,
        data: {
          estudianteId: e.id,
          tipoId: tipo.id,
          responsableId: tutor.id,
          registradoPorId: tutor.id,
          fechaProgramada: new Date('2026-03-01'),
        },
      };
    };
    const realizada = {
      estado: EstadoIntervencion.REALIZADA,
      fechaRealizada: new Date('2026-03-02'),
    };

    it('acepta los cuatro estados definidos', async () => {
      const { data } = await base();
      for (const estado of [
        EstadoIntervencion.PROGRAMADA,
        EstadoIntervencion.EN_PROCESO,
        EstadoIntervencion.CANCELADA,
      ]) {
        await expect(
          prisma.intervencion.create({ data: { ...data, estado } }),
        ).resolves.toMatchObject({ estado, resultado: null });
      }
      await expect(
        prisma.intervencion.create({ data: { ...data, ...realizada } }),
      ).resolves.toMatchObject({ estado: EstadoIntervencion.REALIZADA });
      expect(Object.values(EstadoIntervencion)).toEqual([
        'PROGRAMADA',
        'EN_PROCESO',
        'REALIZADA',
        'CANCELADA',
      ]);
    });

    it('acepta los cuatro resultados en una intervencion realizada', async () => {
      const { data } = await base();
      for (const resultado of Object.values(ResultadoIntervencion)) {
        await expect(
          prisma.intervencion.create({
            data: { ...data, ...realizada, resultado },
          }),
        ).resolves.toMatchObject({ resultado });
      }
      expect(Object.values(ResultadoIntervencion)).toEqual([
        'MEJORO',
        'SIN_CAMBIOS',
        'EMPEORO',
        'NO_DETERMINADO',
      ]);
    });

    it('una intervencion realizada no recibe un resultado por defecto', async () => {
      const { data } = await base();
      await expect(
        prisma.intervencion.create({ data: { ...data, ...realizada } }),
      ).resolves.toMatchObject({ resultado: null });
    });

    it.each([
      EstadoIntervencion.PROGRAMADA,
      EstadoIntervencion.EN_PROCESO,
      EstadoIntervencion.CANCELADA,
    ])('no permite resultado con estado %s', async (estado) => {
      const { data } = await base();
      await expect(
        prisma.intervencion.create({
          data: { ...data, estado, resultado: ResultadoIntervencion.MEJORO },
        }),
      ).rejects.toThrow(/intervenciones_resultado_chk/);

      // Tampoco al pasar a ese estado una intervencion realizada con resultado.
      const hecha = await prisma.intervencion.create({
        data: {
          ...data,
          ...realizada,
          resultado: ResultadoIntervencion.MEJORO,
        },
      });
      await expect(
        prisma.intervencion.update({
          where: { id: hecha.id },
          data: { estado, fechaRealizada: null },
        }),
      ).rejects.toThrow(/intervenciones_resultado_chk/);
    });

    it('rechaza valores fuera de los enums definidos', async () => {
      const { data } = await base();
      const hecha = await prisma.intervencion.create({
        data: { ...data, ...realizada },
      });

      // En la base: NO_MEJORO ya no existe; tampoco un estado inventado.
      await expect(
        prisma.$executeRaw`UPDATE intervenciones SET resultado = 'NO_MEJORO' WHERE id = ${hecha.id}`,
      ).rejects.toThrow(/resultado_intervencion/);
      await expect(
        prisma.$executeRaw`UPDATE intervenciones SET estado = 'SUSPENDIDA' WHERE id = ${hecha.id}`,
      ).rejects.toThrow(/estado_intervencion/);
      await expect(
        prisma.$executeRaw`UPDATE alertas SET origen = 'IMPORTADA'`,
      ).rejects.toThrow(/origen_alerta/);

      // En el cliente de Prisma: la validacion rechaza el valor.
      await expect(
        prisma.intervencion.update({
          where: { id: hecha.id },
          data: { resultado: 'NO_MEJORO' as ResultadoIntervencion },
        }),
      ).rejects.toThrow(/ResultadoIntervencion/);
    });

    it('exige fecha de realizacion solo en estado REALIZADA', async () => {
      const { data } = await base();
      await expect(
        prisma.intervencion.create({
          data: { ...data, estado: EstadoIntervencion.REALIZADA },
        }),
      ).rejects.toThrow(/intervenciones_realizada_chk/);
      await expect(
        prisma.intervencion.create({
          data: {
            ...data,
            estado: EstadoIntervencion.EN_PROCESO,
            fechaRealizada: new Date('2026-03-02'),
          },
        }),
      ).rejects.toThrow(/intervenciones_realizada_chk/);
    });

    it('exige exactamente un responsable (usuario o externo)', async () => {
      const { tutor, data } = await base();
      const sinResponsable = { ...data, responsableId: undefined };

      await expect(
        prisma.intervencion.create({ data: sinResponsable }),
      ).rejects.toThrow(/intervenciones_un_responsable_chk/);
      await expect(
        prisma.intervencion.create({
          data: { ...data, responsableExterno: 'Psicología' },
        }),
      ).rejects.toThrow(/intervenciones_un_responsable_chk/);

      await expect(
        prisma.intervencion.create({
          data: { ...sinResponsable, responsableExterno: 'Psicología' },
        }),
      ).resolves.toBeDefined();
      await expect(
        prisma.intervencion.create({
          data: {
            ...data,
            ...realizada,
            responsableId: tutor.id,
            seguimientos: {
              create: { descripcion: 'Seguimiento', registradoPorId: tutor.id },
            },
          },
          include: { seguimientos: true },
        }),
      ).resolves.toMatchObject({ seguimientos: [expect.any(Object)] });
    });

    it('solo vincula una intervencion a una alerta del mismo estudiante', async () => {
      const { data } = await base();
      const otro = await estudiante();
      const alertaDeOtro = await prisma.alerta.create({
        data: {
          origen: OrigenAlerta.AUTOMATICA,
          estudianteId: otro.id,
          evaluacionId: (await evaluacion(otro.id)).id,
          motivo: 'Motivo',
          nivel: NivelRiesgo.ALTO,
        },
      });

      await expect(
        prisma.intervencion.create({
          data: { ...data, alertaId: alertaDeOtro.id },
        }),
      ).rejects.toThrow(/no pertenece al estudiante/);
    });
  });
});
