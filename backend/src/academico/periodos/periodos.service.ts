import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UsuarioAutenticado } from '../../auth/interfaces/usuario-autenticado.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  EstadoInscripcion,
  EstadoPeriodo,
  type Prisma,
} from '../../generated/prisma/client.js';
import { aFecha, escribir, MENSAJES, textoFecha, type Tx } from '../comun.js';
import type {
  ActualizarPeriodoDto,
  CambiarEstadoPeriodoDto,
  CrearPeriodoDto,
  ListarPeriodosQueryDto,
  PeriodoDetalleDto,
  PeriodoDto,
} from './periodos.dto.js';

/** Transiciones permitidas (tambien las impone un trigger en la base). */
export const TRANSICIONES_PERIODO: Record<EstadoPeriodo, EstadoPeriodo[]> = {
  PLANIFICADO: [EstadoPeriodo.EN_CURSO, EstadoPeriodo.CANCELADO],
  EN_CURSO: [EstadoPeriodo.FINALIZADO, EstadoPeriodo.CANCELADO],
  FINALIZADO: [],
  CANCELADO: [],
};

const ABIERTOS: EstadoPeriodo[] = [
  EstadoPeriodo.PLANIFICADO,
  EstadoPeriodo.EN_CURSO,
];

type FilaPeriodo = Prisma.PeriodoAcademicoGetPayload<{
  include: { _count: { select: { inscripciones: true } } };
}>;

function aPeriodo(p: FilaPeriodo): PeriodoDto {
  return {
    id: p.id,
    clave: p.clave,
    nombre: p.nombre,
    fechaInicio: textoFecha(p.fechaInicio),
    fechaFin: textoFecha(p.fechaFin),
    estado: p.estado,
    creadoEn: p.creadoEn,
    inscripciones: p._count.inscripciones,
  };
}

@Injectable()
export class PeriodosService {
  constructor(private readonly prisma: PrismaService) {}

  /** Todos los roles pueden consultar los periodos (son informacion institucional). */
  async listar(query: ListarPeriodosQueryDto): Promise<PeriodoDto[]> {
    const periodos = await this.prisma.periodoAcademico.findMany({
      where: query.estado ? { estado: query.estado } : {},
      include: { _count: { select: { inscripciones: true } } },
      orderBy: [{ fechaInicio: 'desc' }, { id: 'desc' }],
    });
    return periodos.map(aPeriodo);
  }

  async obtener(id: number): Promise<PeriodoDetalleDto> {
    const periodo = await this.prisma.periodoAcademico.findUnique({
      where: { id },
      include: {
        _count: { select: { inscripciones: true } },
        historial: {
          select: {
            estadoAnterior: true,
            estadoNuevo: true,
            motivo: true,
            fecha: true,
            cambiadoPor: { select: { id: true, nombre: true } },
          },
          orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!periodo) throw new NotFoundException(MENSAJES.periodoNoEncontrado);
    const inscripcionesAbiertas = await this.prisma.inscripcion.count({
      where: {
        periodoId: id,
        estado: {
          in: [EstadoInscripcion.INSCRITA, EstadoInscripcion.CURSANDO],
        },
      },
    });
    return {
      ...aPeriodo(periodo),
      inscripcionesAbiertas,
      historial: periodo.historial,
    };
  }

  async crear(
    usuario: UsuarioAutenticado,
    dto: CrearPeriodoDto,
  ): Promise<PeriodoDetalleDto> {
    validarFechas(dto.fechaInicio, dto.fechaFin);
    const estado = dto.estado ?? EstadoPeriodo.PLANIFICADO;
    const id = await escribir(this.prisma, async (tx) => {
      await exigirClaveLibre(tx, dto.clave);
      const periodo = await tx.periodoAcademico.create({
        data: {
          clave: dto.clave,
          nombre: dto.nombre,
          fechaInicio: aFecha(dto.fechaInicio),
          fechaFin: aFecha(dto.fechaFin),
          estado,
        },
      });
      await tx.historialEstadoPeriodo.create({
        data: {
          periodoId: periodo.id,
          estadoNuevo: estado,
          cambiadoPorId: usuario.id,
          motivo: 'Registro del periodo',
        },
      });
      return periodo.id;
    });
    return this.obtener(id);
  }

  /** Edita clave, nombre y fechas de un periodo PLANIFICADO o EN_CURSO. */
  async actualizar(
    id: number,
    dto: ActualizarPeriodoDto,
  ): Promise<PeriodoDetalleDto> {
    if (Object.values(dto).every((v) => v === undefined))
      throw new BadRequestException(MENSAJES.sinCambios);
    await escribir(this.prisma, async (tx) => {
      const actual = await bloquear(tx, id);
      if (!ABIERTOS.includes(actual.estado)) {
        throw new ConflictException(
          `El periodo está ${actual.estado} y no se puede editar`,
        );
      }
      const inicio = dto.fechaInicio ?? textoFecha(actual.fechaInicio);
      const fin = dto.fechaFin ?? textoFecha(actual.fechaFin);
      validarFechas(inicio, fin);
      if (dto.clave !== undefined && dto.clave !== actual.clave)
        await exigirClaveLibre(tx, dto.clave);

      const fuera = await tx.asistencia.count({
        where: {
          inscripcion: { periodoId: id },
          OR: [
            { fecha: { lt: aFecha(inicio) } },
            { fecha: { gt: aFecha(fin) } },
          ],
        },
      });
      if (fuera > 0) {
        throw new ConflictException(
          `Las nuevas fechas dejarían ${fuera} asistencia(s) fuera del periodo`,
        );
      }
      await tx.periodoAcademico.update({
        where: { id },
        data: {
          clave: dto.clave,
          nombre: dto.nombre,
          fechaInicio: dto.fechaInicio ? aFecha(dto.fechaInicio) : undefined,
          fechaFin: dto.fechaFin ? aFecha(dto.fechaFin) : undefined,
        },
      });
    });
    return this.obtener(id);
  }

  /**
   * Cambia el estado. Al iniciar el periodo (EN_CURSO), sus inscripciones
   * INSCRITA pasan a CURSANDO en la misma transaccion, con historial. Al
   * finalizar o cancelar no se modifica ninguna inscripcion: su resultado no
   * se inventa.
   */
  async cambiarEstado(
    usuario: UsuarioAutenticado,
    id: number,
    dto: CambiarEstadoPeriodoDto,
  ): Promise<PeriodoDetalleDto> {
    await escribir(this.prisma, async (tx) => {
      const actual = await bloquear(tx, id);
      if (actual.estado === dto.estado)
        throw new ConflictException(`El periodo ya está ${dto.estado}`);
      if (!TRANSICIONES_PERIODO[actual.estado].includes(dto.estado)) {
        throw new ConflictException(
          `Transición no permitida: ${actual.estado} → ${dto.estado}`,
        );
      }
      if (dto.estado === EstadoPeriodo.CANCELADO && !dto.motivo) {
        throw new BadRequestException(MENSAJES.motivoObligatorio);
      }

      await tx.periodoAcademico.update({
        where: { id },
        data: { estado: dto.estado },
      });
      await tx.historialEstadoPeriodo.create({
        data: {
          periodoId: id,
          estadoAnterior: actual.estado,
          estadoNuevo: dto.estado,
          cambiadoPorId: usuario.id,
          motivo: dto.motivo ?? null,
        },
      });

      if (dto.estado === EstadoPeriodo.EN_CURSO) {
        const inscritas = await tx.inscripcion.findMany({
          where: { periodoId: id, estado: EstadoInscripcion.INSCRITA },
          select: { id: true },
        });
        if (inscritas.length > 0) {
          const ids = inscritas.map((i) => i.id);
          await tx.inscripcion.updateMany({
            where: { id: { in: ids } },
            data: { estado: EstadoInscripcion.CURSANDO },
          });
          await tx.historialEstadoInscripcion.createMany({
            data: ids.map((inscripcionId) => ({
              inscripcionId,
              estadoAnterior: EstadoInscripcion.INSCRITA,
              estadoNuevo: EstadoInscripcion.CURSANDO,
              cambiadoPorId: usuario.id,
              motivo: 'Inicio del periodo',
            })),
          });
        }
      }
    });
    return this.obtener(id);
  }
}

function validarFechas(inicio: string, fin: string): void {
  if (aFecha(inicio).getTime() >= aFecha(fin).getTime())
    throw new BadRequestException(MENSAJES.fechasPeriodo);
}

async function exigirClaveLibre(tx: Tx, clave: string): Promise<void> {
  const existe = await tx.periodoAcademico.findFirst({
    where: { clave: { equals: clave, mode: 'insensitive' } },
    select: { id: true },
  });
  if (existe) throw new ConflictException(MENSAJES.claveDuplicada);
}

async function bloquear(tx: Tx, id: number) {
  const filas = await tx.$queryRaw<
    {
      estado: EstadoPeriodo;
      clave: string;
      fechaInicio: Date;
      fechaFin: Date;
    }[]
  >`
    SELECT "estado"::text AS "estado", "clave", "fecha_inicio" AS "fechaInicio", "fecha_fin" AS "fechaFin"
    FROM "periodos_academicos" WHERE "id" = ${id} FOR UPDATE`;
  const fila = filas[0];
  if (!fila) throw new NotFoundException(MENSAJES.periodoNoEncontrado);
  return fila;
}
