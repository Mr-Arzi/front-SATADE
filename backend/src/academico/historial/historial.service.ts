import { Injectable, NotFoundException } from '@nestjs/common';
import type { UsuarioAutenticado } from '../../auth/interfaces/usuario-autenticado.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { EstudiantesService } from '../../estudiantes/estudiantes.service.js';
import {
  EstadoAsistencia,
  EstadoInscripcion,
  type Prisma,
} from '../../generated/prisma/client.js';
import { MENSAJES, num, textoFecha } from '../comun.js';
import type {
  ConteoAsistenciasDto,
  HistorialAcademicoDto,
  IndicadoresPendientesDto,
  MateriaHistorialDto,
  ResumenAcademicoDto,
} from './historial.dto.js';

/**
 * No existe una formula aprobada para el promedio ni para el porcentaje de
 * asistencia, ni un plan de evaluacion por materia del que deducir las
 * evaluaciones pendientes: se devuelven los datos capturados y conteos, y los
 * indicadores calculados quedan en null. Nada se guarda como dato calculado.
 */
export const INDICADORES_PENDIENTES: IndicadoresPendientesDto = {
  promedio: null,
  porcentajeAsistencia: null,
  evaluacionesPendientes: null,
  nota: 'Pendientes de definición institucional (fórmula de promedio, criterio de asistencia y plan de evaluación por materia); no se calculan.',
};

const conteoVacio = (): ConteoAsistenciasDto => ({
  sesionesRegistradas: 0,
  PRESENTE: 0,
  AUSENTE: 0,
  RETARDO: 0,
  JUSTIFICADA: 0,
});

@Injectable()
export class HistorialAcademicoService {
  constructor(private readonly prisma: PrismaService) {}

  async historial(
    usuario: UsuarioAutenticado,
    estudianteId: number,
    periodoId?: number,
  ): Promise<HistorialAcademicoDto> {
    const estudiante = await this.prisma.estudiante.findFirst({
      where: {
        AND: [{ id: estudianteId }, EstudiantesService.alcance(usuario)],
      },
      select: {
        id: true,
        matricula: true,
        nombre: true,
        carrera: { select: { id: true, nombre: true } },
      },
    });
    if (!estudiante)
      throw new NotFoundException(MENSAJES.estudianteNoEncontrado);

    const where: Prisma.InscripcionWhereInput = { estudianteId, periodoId };
    const [inscripciones, conteos] = await this.prisma.$transaction([
      this.prisma.inscripcion.findMany({
        where,
        select: {
          id: true,
          estado: true,
          creadoEn: true,
          fechaBaja: true,
          materia: { select: { id: true, clave: true, nombre: true } },
          periodo: {
            select: {
              id: true,
              clave: true,
              nombre: true,
              estado: true,
              fechaInicio: true,
              fechaFin: true,
            },
          },
          calificaciones: {
            select: {
              id: true,
              tipo: true,
              numero: true,
              nombre: true,
              valor: true,
              valorMaximo: true,
              ponderacion: true,
              fechaEvaluacion: true,
            },
            orderBy: [
              { fechaEvaluacion: { sort: 'asc', nulls: 'last' } },
              { tipo: 'asc' },
              { numero: 'asc' },
            ],
          },
        },
        orderBy: [
          { periodo: { fechaInicio: 'desc' } },
          { materia: { nombre: 'asc' } },
        ],
      }),
      this.prisma.asistencia.groupBy({
        by: ['inscripcionId', 'estado'],
        where: { inscripcion: where },
        _count: { _all: true },
        orderBy: [{ inscripcionId: 'asc' }, { estado: 'asc' }],
      }),
    ]);

    const asistencias = new Map<number, ConteoAsistenciasDto>();
    for (const c of conteos) {
      const conteo = asistencias.get(c.inscripcionId) ?? conteoVacio();
      const total = typeof c._count === 'object' ? (c._count._all ?? 0) : 0;
      conteo[c.estado as EstadoAsistencia] = total;
      conteo.sesionesRegistradas += total;
      asistencias.set(c.inscripcionId, conteo);
    }

    const periodos = new Map<
      number,
      HistorialAcademicoDto['periodos'][number]
    >();
    for (const i of inscripciones) {
      let grupo = periodos.get(i.periodo.id);
      if (!grupo) {
        grupo = {
          periodo: {
            ...i.periodo,
            fechaInicio: textoFecha(i.periodo.fechaInicio),
            fechaFin: textoFecha(i.periodo.fechaFin),
          },
          materias: [],
        };
        periodos.set(i.periodo.id, grupo);
      }
      const materia: MateriaHistorialDto = {
        inscripcionId: i.id,
        estado: i.estado,
        fechaInscripcion: i.creadoEn,
        fechaBaja: i.fechaBaja,
        materia: i.materia,
        calificaciones: i.calificaciones.map((c) => ({
          ...c,
          valor: num(c.valor),
          valorMaximo: num(c.valorMaximo),
          ponderacion: num(c.ponderacion),
          fechaEvaluacion: textoFecha(c.fechaEvaluacion),
        })),
        asistencias: asistencias.get(i.id) ?? conteoVacio(),
      };
      grupo.materias.push(materia);
    }
    return { estudiante, periodos: [...periodos.values()] };
  }

  async resumen(
    usuario: UsuarioAutenticado,
    estudianteId: number,
    periodoId?: number,
  ): Promise<ResumenAcademicoDto> {
    const { estudiante, periodos } = await this.historial(
      usuario,
      estudianteId,
      periodoId,
    );
    return {
      estudiante,
      indicadores: INDICADORES_PENDIENTES,
      periodos: periodos.map(({ periodo, materias }) => {
        const inscripcionesPorEstado = Object.fromEntries(
          Object.values(EstadoInscripcion).map((estado) => [
            estado,
            materias.filter((m) => m.estado === estado).length,
          ]),
        ) as Record<EstadoInscripcion, number>;
        return {
          periodo,
          inscripcionesPorEstado,
          materias: materias.map((m) => {
            const ponderaciones = m.calificaciones
              .map((c) => c.ponderacion)
              .filter((p): p is number => p !== null);
            return {
              inscripcionId: m.inscripcionId,
              materia: m.materia,
              estado: m.estado,
              evaluacionesRegistradas: m.calificaciones.length,
              ponderacionRegistrada:
                ponderaciones.length > 0
                  ? Math.round(ponderaciones.reduce((a, b) => a + b, 0) * 100) /
                    100
                  : null,
              asistencias: m.asistencias,
              indicadores: INDICADORES_PENDIENTES,
            };
          }),
        };
      }),
    };
  }
}
