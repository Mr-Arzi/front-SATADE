import { NotFoundException } from '@nestjs/common';
import type { UsuarioAutenticado } from '../../auth/interfaces/usuario-autenticado.interface.js';
import type { PrismaService } from '../../database/prisma.service.js';
import {
  Prisma,
  Rol,
  TipoCalificacion,
} from '../../generated/prisma/client.js';
import { aFecha } from '../comun.js';
import {
  HistorialAcademicoService,
  INDICADORES_PENDIENTES,
} from './historial.service.js';

const tutor = { id: 3, rol: Rol.TUTOR } as UsuarioAutenticado;

function entorno(visible = true) {
  const consultas: unknown[] = [];
  const periodo = (id: number, clave: string) => ({
    id,
    clave,
    nombre: clave,
    estado: 'FINALIZADO',
    fechaInicio: aFecha(`${clave.slice(0, 4)}-02-01`),
    fechaFin: aFecha(`${clave.slice(0, 4)}-06-30`),
  });
  const inscripcion = (
    id: number,
    p: ReturnType<typeof periodo>,
    estado: string,
    calificaciones: Array<[number, number | null]>,
  ) => ({
    id,
    estado,
    creadoEn: new Date(0),
    fechaBaja: null,
    materia: { id: id * 10, clave: `M${id}`, nombre: `Materia ${id}` },
    periodo: p,
    calificaciones: calificaciones.map(([valor, ponderacion], k) => ({
      id: id * 100 + k,
      tipo: TipoCalificacion.PARCIAL,
      numero: k + 1,
      nombre: `Parcial ${k + 1}`,
      valor: new Prisma.Decimal(valor),
      valorMaximo: new Prisma.Decimal(10),
      ponderacion:
        ponderacion === null ? null : new Prisma.Decimal(ponderacion),
      fechaEvaluacion: null,
    })),
  });
  const p2027 = periodo(2, '2027-1');
  const p2026 = periodo(1, '2026-1');
  const prisma = {
    estudiante: {
      findFirst: async ({ where }: { where: unknown }) => {
        consultas.push(where);
        return visible
          ? {
              id: 1,
              matricula: 'S1',
              nombre: 'Ana',
              carrera: { id: 1, nombre: 'Software' },
            }
          : null;
      },
    },
    inscripcion: {
      findMany: async () => [
        inscripcion(11, p2027, 'CURSANDO', [
          [8, 30],
          [6.5, 20],
        ]),
        inscripcion(12, p2027, 'BAJA', []),
        inscripcion(5, p2026, 'APROBADA', [[9, null]]),
      ],
    },
    asistencia: {
      groupBy: async () => [
        { inscripcionId: 11, estado: 'PRESENTE', _count: { _all: 8 } },
        { inscripcionId: 11, estado: 'RETARDO', _count: { _all: 1 } },
        { inscripcionId: 11, estado: 'JUSTIFICADA', _count: { _all: 1 } },
      ],
    },
    $transaction: async (consultasLote: Promise<unknown>[]) =>
      Promise.all(consultasLote),
  } as unknown as PrismaService;
  return { service: new HistorialAcademicoService(prisma), consultas };
}

describe('HistorialAcademicoService', () => {
  it('agrupa por periodo y devuelve los datos capturados y los conteos por estado de asistencia', async () => {
    const { service } = entorno();
    const historial = await service.historial(tutor, 1);
    expect(historial.periodos.map((p) => p.periodo.clave)).toEqual([
      '2027-1',
      '2026-1',
    ]);
    const [cursando, baja] = historial.periodos[0]!.materias;
    expect(cursando!.calificaciones.map((c) => c.valor)).toEqual([8, 6.5]);
    // Los retardos y las faltas justificadas no se convierten en ausencias.
    expect(cursando!.asistencias).toEqual({
      sesionesRegistradas: 10,
      PRESENTE: 8,
      AUSENTE: 0,
      RETARDO: 1,
      JUSTIFICADA: 1,
    });
    expect(baja!.asistencias.sesionesRegistradas).toBe(0);
  });

  it('el resumen no inventa promedios ni porcentajes: los deja pendientes', async () => {
    const { service } = entorno();
    const resumen = await service.resumen(tutor, 1);
    expect(resumen.indicadores).toEqual(INDICADORES_PENDIENTES);
    expect(resumen.indicadores).toMatchObject({
      promedio: null,
      porcentajeAsistencia: null,
      evaluacionesPendientes: null,
    });

    const [actual, anterior] = resumen.periodos;
    expect(actual!.inscripcionesPorEstado).toEqual({
      INSCRITA: 0,
      CURSANDO: 1,
      APROBADA: 0,
      REPROBADA: 0,
      BAJA: 1,
    });
    expect(actual!.materias[0]).toMatchObject({
      evaluacionesRegistradas: 2,
      ponderacionRegistrada: 50,
      indicadores: { promedio: null },
    });
    expect(anterior!.materias[0]).toMatchObject({
      evaluacionesRegistradas: 1,
      ponderacionRegistrada: null,
    });
  });

  it('aplica el alcance del rol al buscar al estudiante y responde 404 fuera de el', async () => {
    const { service, consultas } = entorno(false);
    await expect(service.historial(tutor, 1)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(consultas[0]).toEqual({
      AND: [{ id: 1 }, { tutorId: 3, activo: true }],
    });
  });
});
