// Datos iniciales de DESARROLLO para SATADE. Todos los datos son ficticios.
//
//   npm run db:seed
//
// - Catalogos y usuarios: se crean o actualizan (idempotente).
// - Materias: catalogo por carrera; se crean si faltan (idempotente).
// - Datos de demostracion (estudiantes, calificaciones, alertas...): solo se
//   insertan si la base no tiene estudiantes, en una unica transaccion.
// - Ejemplos del Bloque 3 (alertas manuales; intervenciones EN_PROCESO,
//   CANCELADA y con distintos resultados): se agregan una sola vez, en una
//   transaccion, si existen los estudiantes de demostracion y aun no hay
//   alertas manuales. Asi una base ya sembrada los recibe sin duplicar nada.
// - Contrasenas: NINGUNA. Los usuarios quedan con un hash bloqueado que no
//   corresponde a ninguna contrasena; el bloque de autenticacion definira como
//   asignarlas.
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  EstadoAlerta,
  EstadoAsistencia,
  EstadoInscripcion,
  EstadoPeriodo,
  EstadoIntervencion,
  NivelRiesgo,
  OrigenAlerta,
  PrismaClient,
  ResultadoIntervencion,
  Rol,
  TipoCalificacion,
} from '../src/generated/prisma/client.js';

/** Hash bloqueado: no es un hash valido de ningun algoritmo, nunca coincide. */
export const HASH_BLOQUEADO = '!bloqueado-sin-contrasena';

const DOMINIO = 'universidad.example';

// Valores tomados de las opciones del frontend.
export const CARRERAS = [
  'Ingeniería eléctrica',
  'Ingeniería de software',
  'Ingeniería química',
  'Ingeniería industrial',
  'Ingeniería en sistemas',
  'Medicina',
];

export const TIPOS_INTERVENCION = [
  'Tutoría académica',
  'Sesión con psicología',
  'Apoyo económico',
  'Comunicación con tutores',
  'Canalización a trabajo social',
  'Taller de hábitos de estudio',
];

// Materias por carrera: [carrera, clave, nombre]. Una materia comun (Calculo,
// Fisica) existe una vez por carrera con la misma clave. Coincide con el
// resultado de la migracion 20261130180000_consolidacion_modelo.
export const MATERIAS: ReadonlyArray<readonly [string, string, string]> = [
  ...[
    'Ingeniería eléctrica',
    'Ingeniería de software',
    'Ingeniería química',
    'Medicina',
  ].flatMap(
    (carrera) =>
      [
        [carrera, 'MAT-101', 'Cálculo diferencial'],
        [carrera, 'FIS-101', 'Física I'],
      ] as const,
  ),
  ['Ingeniería de software', 'PRG-101', 'Fundamentos de programación'],
  ['Medicina', 'MED-101', 'Anatomía I'],
];

const MATRICULAS_DEMO = ['S26000001', 'S26000002', 'S26000003', 'S26000004'];

const USUARIOS = [
  {
    nombre: 'Administración SATADE',
    correo: `admin@${DOMINIO}`,
    rol: Rol.ADMINISTRADOR,
  },
  {
    nombre: 'Carmen Ibarra Solís',
    correo: `coordinacion@${DOMINIO}`,
    rol: Rol.COORDINADOR,
  },
  {
    nombre: 'Laura Méndez Ortiz',
    correo: `laura.mendez@${DOMINIO}`,
    rol: Rol.TUTOR,
  },
  {
    nombre: 'Héctor Navarro Ruiz',
    correo: `hector.navarro@${DOMINIO}`,
    rol: Rol.TUTOR,
  },
  {
    nombre: 'Sofía Quintero Lara',
    correo: `sofia.quintero@${DOMINIO}`,
    rol: Rol.TUTOR,
  },
];

const fecha = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

export interface ResumenSeed {
  catalogos: { carreras: number; tiposIntervencion: number; usuarios: number };
  demo: 'creada' | 'omitida';
  ejemplos: 'creados' | 'omitidos';
}

export async function seed(prisma: PrismaClient): Promise<ResumenSeed> {
  // ── Catalogos y usuarios (idempotente) ──
  for (const nombre of CARRERAS) {
    await prisma.carrera.upsert({
      where: { nombre },
      update: {},
      create: { nombre },
    });
  }
  for (const nombre of TIPOS_INTERVENCION) {
    await prisma.tipoIntervencion.upsert({
      where: { nombre },
      update: {},
      create: { nombre },
    });
  }
  for (const u of USUARIOS) {
    await prisma.usuario.upsert({
      where: { correo: u.correo },
      // No se modifican usuarios existentes (ni siquiera su fecha de
      // actualizacion): el seed es idempotente.
      update: {},
      create: { ...u, passwordHash: HASH_BLOQUEADO },
    });
  }

  for (const [carrera, clave, nombre] of MATERIAS) {
    const { id: carreraId } = await prisma.carrera.findUniqueOrThrow({
      where: { nombre: carrera },
    });
    await prisma.materia.upsert({
      where: { carreraId_clave: { carreraId, clave } },
      update: {},
      create: { carreraId, clave, nombre },
    });
  }

  const resumen: ResumenSeed = {
    catalogos: {
      carreras: CARRERAS.length,
      tiposIntervencion: TIPOS_INTERVENCION.length,
      usuarios: USUARIOS.length,
    },
    demo: 'omitida',
    ejemplos: 'omitidos',
  };

  if ((await prisma.estudiante.count()) === 0) {
    await crearDemo(prisma);
    resumen.demo = 'creada';
  }
  if (await crearEjemplosBloque3(prisma)) resumen.ejemplos = 'creados';
  return resumen;
}

/** Estudiantes, datos academicos, evaluaciones, alertas e intervenciones base. */
async function crearDemo(prisma: PrismaClient): Promise<void> {
  // ── Datos de demostracion: todo o nada ──
  await prisma.$transaction(
    async (tx) => {
      const usuario = async (correo: string) =>
        tx.usuario.findUniqueOrThrow({ where: { correo } });
      const carrera = async (nombre: string) =>
        tx.carrera.findUniqueOrThrow({ where: { nombre } });
      const tipo = async (nombre: string) =>
        tx.tipoIntervencion.findUniqueOrThrow({ where: { nombre } });

      const coordinacion = await usuario(`coordinacion@${DOMINIO}`);
      const laura = await usuario(`laura.mendez@${DOMINIO}`);
      const hector = await usuario(`hector.navarro@${DOMINIO}`);
      const sofia = await usuario(`sofia.quintero@${DOMINIO}`);

      // Los periodos siguen su ciclo de vida real (Bloque 6): se abren
      // EN_CURSO, se registra la informacion academica y al final se cierran
      // segun sus fechas. Cada cambio de estado queda en el historial.
      const abrirPeriodo = async (
        clave: string,
        nombre: string,
        inicio: string,
        fin: string,
      ) => {
        const periodo = await tx.periodoAcademico.create({
          data: {
            clave,
            nombre,
            fechaInicio: fecha(inicio),
            fechaFin: fecha(fin),
            estado: EstadoPeriodo.EN_CURSO,
          },
        });
        await tx.historialEstadoPeriodo.create({
          data: {
            periodoId: periodo.id,
            estadoNuevo: EstadoPeriodo.EN_CURSO,
            cambiadoPorId: coordinacion.id,
            motivo: 'Apertura del periodo',
          },
        });
        return periodo;
      };
      const periodoAnterior = await abrirPeriodo(
        '2025-2',
        'Agosto - Diciembre 2025',
        '2025-08-11',
        '2025-12-12',
      );
      const periodoActual = await abrirPeriodo(
        '2026-1',
        'Febrero - Junio 2026',
        '2026-02-02',
        '2026-06-12',
      );

      /** Inscripcion CURSANDO con su registro inicial en el historial. */
      const inscribir = async (
        estudianteId: number,
        materiaId: number,
        periodoId: number,
      ) => {
        const inscripcion = await tx.inscripcion.create({
          data: {
            estudianteId,
            materiaId,
            periodoId,
            estado: EstadoInscripcion.CURSANDO,
          },
        });
        await tx.historialEstadoInscripcion.create({
          data: {
            inscripcionId: inscripcion.id,
            estadoNuevo: EstadoInscripcion.CURSANDO,
            cambiadoPorId: coordinacion.id,
          },
        });
        return inscripcion;
      };

      // Materia de la carrera del estudiante (solo puede inscribirse en esas).
      const materia = async (carreraId: number, clave: string) =>
        tx.materia.findUniqueOrThrow({
          where: { carreraId_clave: { carreraId, clave } },
        });

      // Estudiantes ficticios con su tutor; la asignacion se registra en el
      // historial en la misma transaccion.
      const datosEstudiantes = [
        {
          matricula: 'S26000001',
          nombre: 'Daniela Fuentes Arriaga',
          carrera: 'Ingeniería eléctrica',
          grupo: '101',
          tutor: laura,
          semestre: 2,
        },
        {
          matricula: 'S26000002',
          nombre: 'Mateo Cabrera Villalobos',
          carrera: 'Ingeniería de software',
          grupo: '101',
          tutor: laura,
          semestre: 2,
        },
        {
          matricula: 'S26000003',
          nombre: 'Valeria Ochoa Benítez',
          carrera: 'Ingeniería química',
          grupo: '102',
          tutor: hector,
          semestre: 2,
        },
        {
          matricula: 'S26000004',
          nombre: 'Emilio Robles Zamora',
          carrera: 'Medicina',
          grupo: '201',
          tutor: sofia,
          semestre: 4,
        },
      ];

      const estudiantes = [];
      for (const e of datosEstudiantes) {
        const estudiante = await tx.estudiante.create({
          data: {
            matricula: e.matricula,
            nombre: e.nombre,
            carreraId: (await carrera(e.carrera)).id,
            grupo: e.grupo,
            tutorId: e.tutor.id,
            semestreActual: e.semestre,
            correoInstitucional: `${e.matricula.toLowerCase()}@${DOMINIO}`,
          },
        });
        await tx.asignacionTutor.create({
          data: {
            estudianteId: estudiante.id,
            tutorId: e.tutor.id,
            asignadoPorId: coordinacion.id,
            fechaInicio: fecha('2026-02-02'),
            motivo: 'Asignación inicial',
          },
        });
        estudiantes.push(estudiante);
      }

      // Reasignacion historica para el ultimo estudiante: el historial queda
      // con una asignacion cerrada y otra vigente.
      const emilio = estudiantes[3]!;
      await tx.asignacionTutor.create({
        data: {
          estudianteId: emilio.id,
          tutorId: hector.id,
          asignadoPorId: coordinacion.id,
          fechaInicio: fecha('2025-08-11'),
          fechaFin: fecha('2026-02-01'),
          motivo: 'Tutor del periodo anterior',
        },
      });

      // Calificaciones finales y asistencias del periodo actual.
      // [promedio por materia, asistencias de 10 sesiones]
      const perfilAcademico: Array<[number, number]> = [
        [9.1, 10],
        [7.6, 8],
        [6.4, 6],
        [5.8, 5],
      ];
      const sesiones = Array.from({ length: 10 }, (_, i) =>
        fecha(`2026-03-${String(2 + i).padStart(2, '0')}`),
      );

      for (const [i, estudiante] of estudiantes.entries()) {
        const [calificacion, presentes] = perfilAcademico[i]!;
        for (const clave of ['MAT-101', 'FIS-101']) {
          const inscripcion = await inscribir(
            estudiante.id,
            (await materia(estudiante.carreraId, clave)).id,
            periodoActual.id,
          );
          await tx.calificacion.create({
            data: {
              inscripcionId: inscripcion.id,
              tipo: TipoCalificacion.PARCIAL,
              numero: 1,
              nombre: 'Parcial 1',
              valor: calificacion,
              registradoPorId: estudiante.tutorId!,
            },
          });
          await tx.asistencia.createMany({
            data: sesiones.map((dia, s) => ({
              inscripcionId: inscripcion.id,
              fecha: dia,
              estado:
                s < presentes
                  ? EstadoAsistencia.PRESENTE
                  : EstadoAsistencia.AUSENTE,
              registradoPorId: estudiante.tutorId!,
            })),
          });
        }
      }

      // Una materia aprobada en el periodo anterior (historial por semestre).
      const inscripcionAnterior = await inscribir(
        emilio.id,
        (await materia(emilio.carreraId, 'MED-101')).id,
        periodoAnterior.id,
      );
      await tx.calificacion.create({
        data: {
          inscripcionId: inscripcionAnterior.id,
          tipo: TipoCalificacion.FINAL,
          nombre: 'Final',
          valor: 7.4,
          registradoPorId: hector.id,
        },
      });
      await tx.inscripcion.update({
        where: { id: inscripcionAnterior.id },
        data: { estado: EstadoInscripcion.APROBADA },
      });
      await tx.historialEstadoInscripcion.create({
        data: {
          inscripcionId: inscripcionAnterior.id,
          estadoAnterior: EstadoInscripcion.CURSANDO,
          estadoNuevo: EstadoInscripcion.APROBADA,
          cambiadoPorId: coordinacion.id,
          motivo: 'Cierre de calificaciones',
        },
      });

      // Ambos periodos ya terminaron segun sus fechas. Las inscripciones de
      // 2026-1 quedan CURSANDO: su resultado no se inventa.
      for (const periodo of [periodoAnterior, periodoActual]) {
        await tx.periodoAcademico.update({
          where: { id: periodo.id },
          data: { estado: EstadoPeriodo.FINALIZADO },
        });
        await tx.historialEstadoPeriodo.create({
          data: {
            periodoId: periodo.id,
            estadoAnterior: EstadoPeriodo.EN_CURSO,
            estadoNuevo: EstadoPeriodo.FINALIZADO,
            cambiadoPorId: coordinacion.id,
            motivo: 'Cierre del periodo',
          },
        });
      }

      // Reglas y evaluaciones de ejemplo (valores fijos: el motor de riesgo
      // se implementa en un bloque posterior).
      const reglas = await tx.versionReglasRiesgo.create({
        data: {
          version: '1.0.0',
          descripcion: 'Reglas iniciales de ejemplo para desarrollo.',
          parametros: { promedioMinimo: 7, asistenciaMinima: 80 },
          activa: true,
          creadoPorId: coordinacion.id,
        },
      });

      const niveles = [
        NivelRiesgo.BAJO,
        NivelRiesgo.MEDIO,
        NivelRiesgo.ALTO,
        NivelRiesgo.ALTO,
      ];
      const evaluaciones = [];
      for (const [i, estudiante] of estudiantes.entries()) {
        const [promedio, presentes] = perfilAcademico[i]!;
        const asistencia = presentes * 10;
        evaluaciones.push(
          await tx.evaluacionRiesgo.create({
            data: {
              estudianteId: estudiante.id,
              periodoId: periodoActual.id,
              versionReglasId: reglas.id,
              nivel: niveles[i]!,
              fechaEvaluacion: new Date('2026-03-16T12:00:00.000Z'),
              indicadores: {
                create: [
                  {
                    clave: 'PROMEDIO_GENERAL',
                    valor: promedio,
                    umbral: 7,
                    activado: promedio < 7,
                  },
                  {
                    clave: 'PORCENTAJE_ASISTENCIA',
                    valor: asistencia,
                    umbral: 80,
                    activado: asistencia < 80,
                  },
                ],
              },
            },
          }),
        );
      }

      // Alertas para riesgo medio y alto, con su historial de estados.
      const motivos = [
        '',
        'Ausencias recurrentes',
        'Baja calificación',
        'Baja calificación y ausencias recurrentes',
      ];
      const alertas = [];
      for (const i of [1, 2, 3]) {
        const alerta = await tx.alerta.create({
          data: {
            origen: OrigenAlerta.AUTOMATICA,
            estudianteId: estudiantes[i]!.id,
            evaluacionId: evaluaciones[i]!.id,
            motivo: motivos[i]!,
            nivel: niveles[i]!,
            fechaGeneracion: new Date('2026-03-16T12:05:00.000Z'),
            historial: {
              create: {
                estadoAnterior: null,
                estadoNuevo: EstadoAlerta.ABIERTA,
                comentario: 'Alerta generada',
              },
            },
          },
        });
        alertas.push(alerta);
      }

      // Seguimiento de la alerta de Valeria: pasa a EN_SEGUIMIENTO con una
      // intervencion realizada y una nota de seguimiento.
      const alertaValeria = alertas[1]!;
      await tx.alerta.update({
        where: { id: alertaValeria.id },
        data: { estado: EstadoAlerta.EN_SEGUIMIENTO },
      });
      await tx.historialEstadoAlerta.create({
        data: {
          alertaId: alertaValeria.id,
          estadoAnterior: EstadoAlerta.ABIERTA,
          estadoNuevo: EstadoAlerta.EN_SEGUIMIENTO,
          cambiadoPorId: hector.id,
          comentario: 'Se programa tutoría',
        },
      });
      const intervencion = await tx.intervencion.create({
        data: {
          estudianteId: estudiantes[2]!.id,
          alertaId: alertaValeria.id,
          tipoId: (await tipo('Tutoría académica')).id,
          responsableId: hector.id,
          registradoPorId: hector.id,
          fechaProgramada: fecha('2026-03-20'),
          fechaRealizada: fecha('2026-03-20'),
          estado: EstadoIntervencion.REALIZADA,
          descripcion: 'Se acordaron metas de estudio semanales.',
          resultado: ResultadoIntervencion.MEJORO,
        },
      });
      await tx.seguimientoIntervencion.create({
        data: {
          intervencionId: intervencion.id,
          descripcion: 'Cumplió las metas de la primera semana.',
          registradoPorId: hector.id,
          fecha: new Date('2026-03-27T16:00:00.000Z'),
        },
      });

      // Intervencion programada con un responsable externo (sin cuenta).
      await tx.intervencion.create({
        data: {
          estudianteId: estudiantes[3]!.id,
          alertaId: alertas[2]!.id,
          tipoId: (await tipo('Sesión con psicología')).id,
          responsableExterno: 'Departamento de Psicología',
          registradoPorId: sofia.id,
          fechaProgramada: fecha('2026-03-24'),
        },
      });
    },
    { timeout: 30_000 },
  );
}

/**
 * Ejemplos del Bloque 3 sobre los estudiantes de demostracion:
 * - Alerta MANUAL sin evaluacion y alerta MANUAL que cita una evaluacion.
 * - Intervenciones EN_PROCESO, CANCELADA y REALIZADA con resultados
 *   SIN_CAMBIOS y NO_DETERMINADO (la demo base ya tiene MEJORO y PROGRAMADA).
 * Devuelve false si ya existen alertas manuales o faltan los estudiantes.
 */
async function crearEjemplosBloque3(prisma: PrismaClient): Promise<boolean> {
  if (
    (await prisma.alerta.count({ where: { origen: OrigenAlerta.MANUAL } })) > 0
  ) {
    return false;
  }
  const estudiantes = await prisma.estudiante.findMany({
    where: { matricula: { in: MATRICULAS_DEMO } },
    orderBy: { matricula: 'asc' },
  });
  if (estudiantes.length !== MATRICULAS_DEMO.length) return false;
  const [daniela, mateo, valeria, emilio] = estudiantes as [
    (typeof estudiantes)[number],
    (typeof estudiantes)[number],
    (typeof estudiantes)[number],
    (typeof estudiantes)[number],
  ];

  await prisma.$transaction(
    async (tx) => {
      const usuario = async (correo: string) =>
        tx.usuario.findUniqueOrThrow({ where: { correo } });
      const tipo = async (nombre: string) =>
        tx.tipoIntervencion.findUniqueOrThrow({ where: { nombre } });
      const coordinacion = await usuario(`coordinacion@${DOMINIO}`);
      const laura = await usuario(`laura.mendez@${DOMINIO}`);
      const hector = await usuario(`hector.navarro@${DOMINIO}`);
      const sofia = await usuario(`sofia.quintero@${DOMINIO}`);

      // Alerta manual detectada por la tutora (sin evaluacion), con seguimiento.
      const alertaManual = await tx.alerta.create({
        data: {
          origen: OrigenAlerta.MANUAL,
          estudianteId: daniela.id,
          registradoPorId: laura.id,
          fuenteDeteccion: 'Entrevista de tutoría',
          motivo: 'Refiere dificultades económicas para continuar sus estudios',
          nivel: NivelRiesgo.MEDIO,
          estado: EstadoAlerta.EN_SEGUIMIENTO,
          fechaGeneracion: new Date('2026-03-18T15:00:00.000Z'),
          historial: {
            create: [
              {
                estadoNuevo: EstadoAlerta.ABIERTA,
                cambiadoPorId: laura.id,
                comentario: 'Alerta registrada manualmente',
                fecha: new Date('2026-03-18T15:00:00.000Z'),
              },
              {
                estadoAnterior: EstadoAlerta.ABIERTA,
                estadoNuevo: EstadoAlerta.EN_SEGUIMIENTO,
                cambiadoPorId: laura.id,
                comentario: 'Se canaliza a apoyo económico',
                fecha: new Date('2026-03-19T10:00:00.000Z'),
              },
            ],
          },
        },
      });

      // Alerta manual que cita la evaluacion del estudiante (permitido).
      const evaluacionMateo = await tx.evaluacionRiesgo.findFirstOrThrow({
        where: { estudianteId: mateo.id },
        orderBy: { fechaEvaluacion: 'desc' },
      });
      await tx.alerta.create({
        data: {
          origen: OrigenAlerta.MANUAL,
          estudianteId: mateo.id,
          evaluacionId: evaluacionMateo.id,
          registradoPorId: coordinacion.id,
          fuenteDeteccion: 'Reporte de docente',
          motivo: 'El docente reporta que dejó de entregar actividades',
          nivel: NivelRiesgo.MEDIO,
          fechaGeneracion: new Date('2026-03-20T09:00:00.000Z'),
          historial: {
            create: {
              estadoNuevo: EstadoAlerta.ABIERTA,
              cambiadoPorId: coordinacion.id,
              comentario: 'Alerta registrada manualmente',
            },
          },
        },
      });

      // EN_PROCESO, ligada a la alerta manual, con responsable externo.
      await tx.intervencion.create({
        data: {
          estudianteId: daniela.id,
          alertaId: alertaManual.id,
          tipoId: (await tipo('Apoyo económico')).id,
          responsableExterno: 'Departamento de Becas',
          registradoPorId: laura.id,
          fechaProgramada: fecha('2026-03-25'),
          estado: EstadoIntervencion.EN_PROCESO,
          descripcion: 'Trámite de beca de manutención en revisión.',
        },
      });

      // CANCELADA: sin resultado.
      const alertaMateo = await tx.alerta.findFirstOrThrow({
        where: { estudianteId: mateo.id, origen: OrigenAlerta.AUTOMATICA },
      });
      await tx.intervencion.create({
        data: {
          estudianteId: mateo.id,
          alertaId: alertaMateo.id,
          tipoId: (await tipo('Taller de hábitos de estudio')).id,
          responsableId: laura.id,
          registradoPorId: laura.id,
          fechaProgramada: fecha('2026-03-26'),
          estado: EstadoIntervencion.CANCELADA,
          descripcion:
            'Cancelado: el taller se reprogramará el siguiente periodo.',
        },
      });

      // REALIZADA con resultado SIN_CAMBIOS.
      await tx.intervencion.create({
        data: {
          estudianteId: emilio.id,
          tipoId: (await tipo('Comunicación con tutores')).id,
          responsableId: sofia.id,
          registradoPorId: sofia.id,
          fechaProgramada: fecha('2026-03-27'),
          fechaRealizada: fecha('2026-03-27'),
          estado: EstadoIntervencion.REALIZADA,
          descripcion: 'Reunión con la familia sobre la carga académica.',
          resultado: ResultadoIntervencion.SIN_CAMBIOS,
        },
      });

      // REALIZADA con resultado NO_DETERMINADO (no hubo seguimiento posterior).
      await tx.intervencion.create({
        data: {
          estudianteId: valeria.id,
          tipoId: (await tipo('Taller de hábitos de estudio')).id,
          responsableId: hector.id,
          registradoPorId: hector.id,
          fechaProgramada: fecha('2026-03-30'),
          fechaRealizada: fecha('2026-03-30'),
          estado: EstadoIntervencion.REALIZADA,
          resultado: ResultadoIntervencion.NO_DETERMINADO,
        },
      });
    },
    { timeout: 30_000 },
  );
  return true;
}

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const url = process.env.DATABASE_URL;
  if (!url)
    throw new Error('DATABASE_URL no esta definida (ver .env.example).');

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  try {
    const resumen = await seed(prisma);
    console.log('Seed completado:', JSON.stringify(resumen));
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
