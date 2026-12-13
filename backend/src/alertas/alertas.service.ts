import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { textoFecha } from '../academico/comun.js';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import { metaPaginacion } from '../common/dto/paginacion.dto.js';
import {
  SELECCION_ESTUDIANTE_REF,
  SELECCION_USUARIO_REF,
  transaccion,
  type Tx,
} from '../common/transaccion.js';
import { PrismaService } from '../database/prisma.service.js';
import { EstudiantesService } from '../estudiantes/estudiantes.service.js';
import {
  EstadoAlerta,
  OrigenAlerta,
  type Prisma,
} from '../generated/prisma/client.js';
import type {
  AlertaDetalleDto,
  AlertaResumenDto,
  CambiarEstadoAlertaDto,
  CrearAlertaDto,
  ListarAlertasQueryDto,
  PaginaAlertasDto,
} from './dto/alertas.dto.js';

export const MENSAJES_ALERTAS = {
  noEncontrada: 'Alerta no encontrada',
  estudianteNoEncontrado: 'Estudiante no encontrado',
  estudianteDeBaja:
    'El estudiante está dado de baja; no se pueden registrar alertas nuevas',
  evaluacionAjena:
    'La evaluación indicada no existe o no pertenece al estudiante',
  mismoEstado: 'La alerta ya se encuentra en ese estado',
  conflicto:
    'La operación entra en conflicto con las reglas de integridad de la alerta; recargue los datos e inténtelo de nuevo',
} as const;

export const COMENTARIO_ALTA_MANUAL = 'Alerta registrada manualmente';

export const SELECCION_RESUMEN_ALERTA = {
  id: true,
  origen: true,
  estado: true,
  nivel: true,
  motivo: true,
  fuenteDeteccion: true,
  fechaGeneracion: true,
  actualizadoEn: true,
  evaluacionId: true,
  estudiante: { select: SELECCION_ESTUDIANTE_REF },
  registradoPor: SELECCION_USUARIO_REF,
  _count: { select: { intervenciones: true } },
} satisfies Prisma.AlertaSelect;

const SELECCION_DETALLE = {
  ...SELECCION_RESUMEN_ALERTA,
  historial: {
    select: {
      id: true,
      estadoAnterior: true,
      estadoNuevo: true,
      comentario: true,
      fecha: true,
      cambiadoPor: SELECCION_USUARIO_REF,
    },
    orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
  },
  evaluacion: {
    select: {
      id: true,
      nivel: true,
      fechaEvaluacion: true,
      versionReglas: { select: { version: true } },
      indicadores: {
        select: {
          clave: true,
          valor: true,
          umbral: true,
          activado: true,
          descripcion: true,
        },
        orderBy: { id: 'asc' },
      },
    },
  },
  intervenciones: {
    select: {
      id: true,
      estado: true,
      fechaProgramada: true,
      resultado: true,
      tipo: { select: { id: true, nombre: true } },
    },
    orderBy: [{ fechaProgramada: 'desc' }, { id: 'desc' }],
  },
} satisfies Prisma.AlertaSelect;

type FilaResumen = Prisma.AlertaGetPayload<{
  select: typeof SELECCION_RESUMEN_ALERTA;
}>;
type FilaDetalle = Prisma.AlertaGetPayload<{
  select: typeof SELECCION_DETALLE;
}>;

export function aResumenAlerta({
  _count,
  ...fila
}: FilaResumen): AlertaResumenDto {
  return { ...fila, totalIntervenciones: _count.intervenciones };
}

function aDetalle(fila: FilaDetalle): AlertaDetalleDto {
  const { historial, evaluacion, intervenciones, ...resumen } = fila;
  return {
    ...aResumenAlerta(resumen),
    historial,
    evaluacion: evaluacion
      ? {
          id: evaluacion.id,
          nivel: evaluacion.nivel,
          fechaEvaluacion: evaluacion.fechaEvaluacion,
          versionReglas: evaluacion.versionReglas.version,
          indicadores: evaluacion.indicadores.map((i) => ({
            ...i,
            valor: Number(i.valor),
            umbral: i.umbral === null ? null : Number(i.umbral),
          })),
        }
      : null,
    intervenciones: intervenciones.map((i) => ({
      ...i,
      fechaProgramada: textoFecha(i.fechaProgramada),
    })),
  };
}

/** Alertas visibles: las de los estudiantes del alcance del usuario. */
export function alcanceAlerta(
  usuario: UsuarioAutenticado,
): Prisma.AlertaWhereInput {
  return { estudiante: EstudiantesService.alcance(usuario) };
}

/**
 * Alertas tempranas.
 *
 * - Solo se registran alertas MANUALES; las AUTOMATICAS las generaria el
 *   motor de riesgo, que todavia no existe (decision pendiente: reglas y
 *   formulas de promedio y asistencia no aprobadas).
 * - Cada cambio de estado queda en `alertas_historial_estados` con el usuario
 *   que lo hizo. No hay una maquina de estados aprobada: se acepta cualquier
 *   cambio a un estado distinto (lo mismo que garantiza la base de datos) y la
 *   politica queda documentada como decision pendiente.
 */
@Injectable()
export class AlertasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(
    usuario: UsuarioAutenticado,
    query: ListarAlertasQueryDto,
  ): Promise<PaginaAlertasDto> {
    const estudiante: Prisma.EstudianteWhereInput[] = [];
    if (query.carreraId !== undefined)
      estudiante.push({ carreraId: query.carreraId });
    if (query.grupo !== undefined) estudiante.push({ grupo: query.grupo });
    if (query.q) {
      estudiante.push({
        OR: [
          { nombre: { contains: query.q, mode: 'insensitive' } },
          { matricula: { contains: query.q, mode: 'insensitive' } },
        ],
      });
    }
    const where: Prisma.AlertaWhereInput = {
      AND: [
        alcanceAlerta(usuario),
        estudiante.length ? { estudiante: { AND: estudiante } } : {},
        query.estudianteId !== undefined
          ? { estudianteId: query.estudianteId }
          : {},
        query.nivel !== undefined ? { nivel: query.nivel } : {},
        query.estado !== undefined ? { estado: query.estado } : {},
        query.origen !== undefined ? { origen: query.origen } : {},
      ],
    };

    const [total, filas] = await this.prisma.$transaction([
      this.prisma.alerta.count({ where }),
      this.prisma.alerta.findMany({
        where,
        select: SELECCION_RESUMEN_ALERTA,
        orderBy: [{ fechaGeneracion: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    return {
      data: filas.map(aResumenAlerta),
      meta: metaPaginacion(total, query.page, query.limit),
    };
  }

  /** Fuera del alcance responde 404, igual que si no existiera. */
  async obtener(
    usuario: UsuarioAutenticado,
    id: number,
    tx: Tx | PrismaService = this.prisma,
  ): Promise<AlertaDetalleDto> {
    const fila = await tx.alerta.findFirst({
      where: { AND: [{ id }, alcanceAlerta(usuario)] },
      select: SELECCION_DETALLE,
    });
    if (!fila) throw new NotFoundException(MENSAJES_ALERTAS.noEncontrada);
    return aDetalle(fila);
  }

  async crear(
    usuario: UsuarioAutenticado,
    dto: CrearAlertaDto,
  ): Promise<AlertaDetalleDto> {
    return transaccion(
      this.prisma,
      async (tx) => {
        const estudiante = await tx.estudiante.findFirst({
          where: {
            AND: [
              { id: dto.estudianteId },
              EstudiantesService.alcance(usuario),
            ],
          },
          select: { id: true, activo: true },
        });
        if (!estudiante)
          throw new NotFoundException(MENSAJES_ALERTAS.estudianteNoEncontrado);
        if (!estudiante.activo)
          throw new ConflictException(MENSAJES_ALERTAS.estudianteDeBaja);

        if (dto.evaluacionId !== undefined) {
          const evaluacion = await tx.evaluacionRiesgo.findFirst({
            where: { id: dto.evaluacionId, estudianteId: estudiante.id },
            select: { id: true },
          });
          if (!evaluacion)
            throw new BadRequestException(MENSAJES_ALERTAS.evaluacionAjena);
        }

        const alerta = await tx.alerta.create({
          data: {
            origen: OrigenAlerta.MANUAL,
            estudianteId: estudiante.id,
            evaluacionId: dto.evaluacionId ?? null,
            registradoPorId: usuario.id,
            fuenteDeteccion: dto.fuenteDeteccion,
            motivo: dto.motivo,
            nivel: dto.nivel,
            historial: {
              create: {
                estadoNuevo: EstadoAlerta.ABIERTA,
                cambiadoPorId: usuario.id,
                comentario: COMENTARIO_ALTA_MANUAL,
              },
            },
          },
          select: { id: true },
        });
        return this.obtener(usuario, alerta.id, tx);
      },
      MENSAJES_ALERTAS.conflicto,
    );
  }

  async cambiarEstado(
    usuario: UsuarioAutenticado,
    id: number,
    dto: CambiarEstadoAlertaDto,
  ): Promise<AlertaDetalleDto> {
    return transaccion(
      this.prisma,
      async (tx) => {
        // Bloquea la fila: dos cambios simultaneos no pueden registrar el
        // mismo estado anterior.
        const bloqueadas = await tx.$queryRaw<{ id: number }[]>`
          SELECT "id" FROM "alertas" WHERE "id" = ${id} FOR UPDATE`;
        if (bloqueadas.length === 0)
          throw new NotFoundException(MENSAJES_ALERTAS.noEncontrada);

        const actual = await tx.alerta.findFirst({
          where: { AND: [{ id }, alcanceAlerta(usuario)] },
          select: { estado: true },
        });
        if (!actual) throw new NotFoundException(MENSAJES_ALERTAS.noEncontrada);
        if (actual.estado === dto.estado)
          throw new ConflictException(MENSAJES_ALERTAS.mismoEstado);

        await tx.alerta.update({
          where: { id },
          data: {
            estado: dto.estado,
            historial: {
              create: {
                estadoAnterior: actual.estado,
                estadoNuevo: dto.estado,
                cambiadoPorId: usuario.id,
                comentario: dto.comentario ?? null,
              },
            },
          },
        });
        return this.obtener(usuario, id, tx);
      },
      MENSAJES_ALERTAS.conflicto,
    );
  }
}
