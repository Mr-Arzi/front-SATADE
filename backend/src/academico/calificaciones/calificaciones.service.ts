import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UsuarioAutenticado } from '../../auth/interfaces/usuario-autenticado.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma, TipoCalificacion } from '../../generated/prisma/client.js';
import {
  aFecha,
  alcanceInscripcion,
  bloquearInscripcion,
  type ContextoInscripcion,
  diferencias,
  escribir,
  esVigente,
  exigirPermisoDeEdicion,
  hoy,
  MENSAJES,
  num,
  textoFecha,
  type Tx,
} from '../comun.js';
import type {
  ActualizarCalificacionDto,
  CalificacionDetalleDto,
  CalificacionDto,
  CrearCalificacionDto,
} from './calificaciones.dto.js';

export const MENSAJES_CALIFICACION = {
  superaMaximo:
    'La calificación obtenida no puede superar la calificación máxima',
  fechaFueraDePeriodo:
    'La fecha de evaluación debe estar dentro del periodo y no puede ser futura',
} as const;

const NOMBRES_TIPO: Record<TipoCalificacion, string> = {
  PARCIAL: 'Parcial',
  FINAL: 'Final',
  EXTRAORDINARIO: 'Extraordinario',
  PROYECTO: 'Proyecto',
  PRACTICA: 'Práctica',
  OTRA: 'Evaluación',
};

/** "Parcial 2"; para FINAL/EXTRAORDINARIO numero 1 -> "Final". */
export function nombrePorDefecto(
  tipo: TipoCalificacion,
  numero: number,
): string {
  const base = NOMBRES_TIPO[tipo];
  return numero === 1 &&
    (tipo === TipoCalificacion.FINAL ||
      tipo === TipoCalificacion.EXTRAORDINARIO)
    ? base
    : `${base} ${numero}`;
}

const SELECCION = {
  id: true,
  inscripcionId: true,
  tipo: true,
  numero: true,
  nombre: true,
  valor: true,
  valorMaximo: true,
  ponderacion: true,
  fechaEvaluacion: true,
  observaciones: true,
  creadoEn: true,
  actualizadoEn: true,
  registradoPor: { select: { id: true, nombre: true } },
  _count: { select: { historial: true } },
} satisfies Prisma.CalificacionSelect;

type Fila = Prisma.CalificacionGetPayload<{ select: typeof SELECCION }>;

function aCalificacion({
  _count,
  valor,
  valorMaximo,
  ponderacion,
  fechaEvaluacion,
  ...fila
}: Fila): CalificacionDto {
  return {
    ...fila,
    valor: num(valor),
    valorMaximo: num(valorMaximo),
    ponderacion: num(ponderacion),
    fechaEvaluacion: textoFecha(fechaEvaluacion),
    ediciones: _count.historial,
  };
}

function validarFechaEvaluacion(
  fecha: string | null | undefined,
  ctx: ContextoInscripcion,
): void {
  if (!fecha) return;
  const valor = aFecha(fecha);
  if (valor < ctx.fechaInicio || valor > ctx.fechaFin || valor > hoy()) {
    throw new BadRequestException(MENSAJES_CALIFICACION.fechaFueraDePeriodo);
  }
}

@Injectable()
export class CalificacionesService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(
    usuario: UsuarioAutenticado,
    inscripcionId: number,
  ): Promise<CalificacionDto[]> {
    await exigirInscripcionVisible(this.prisma, usuario, inscripcionId);
    const filas = await this.prisma.calificacion.findMany({
      where: { inscripcionId },
      select: SELECCION,
      orderBy: [
        { fechaEvaluacion: { sort: 'asc', nulls: 'last' } },
        { tipo: 'asc' },
        { numero: 'asc' },
      ],
    });
    return filas.map(aCalificacion);
  }

  async obtener(
    usuario: UsuarioAutenticado,
    id: number,
  ): Promise<CalificacionDetalleDto> {
    const fila = await this.prisma.calificacion.findFirst({
      where: { id, inscripcion: alcanceInscripcion(usuario) },
      select: {
        ...SELECCION,
        historial: {
          select: {
            cambios: true,
            motivo: true,
            correccionAdministrativa: true,
            fecha: true,
            cambiadoPor: { select: { id: true, nombre: true } },
          },
          orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!fila) throw new NotFoundException(MENSAJES.calificacionNoEncontrada);
    const { historial, ...resto } = fila;
    return {
      ...aCalificacion(resto),
      historial: historial.map((h) => ({
        ...h,
        cambios:
          h.cambios as CalificacionDetalleDto['historial'][number]['cambios'],
      })),
    };
  }

  /** Nunca sobrescribe: si la evaluacion ya existe responde 409 (use PATCH para corregir). */
  async crear(
    usuario: UsuarioAutenticado,
    inscripcionId: number,
    dto: CrearCalificacionDto,
  ): Promise<CalificacionDetalleDto> {
    const numero = dto.numero ?? 1;
    const valorMaximo = dto.valorMaximo ?? 10;
    if (dto.valor > valorMaximo)
      throw new BadRequestException(MENSAJES_CALIFICACION.superaMaximo);

    const id = await escribir(this.prisma, async (tx) => {
      const ctx = await bloquearInscripcion(tx, inscripcionId, 'SHARE');
      if (!esVigente(ctx))
        throw new ConflictException(MENSAJES.registroNoVigente);
      validarFechaEvaluacion(dto.fechaEvaluacion, ctx);
      const nombre = dto.nombre ?? nombrePorDefecto(dto.tipo, numero);
      await exigirEvaluacionLibre(tx, inscripcionId, dto.tipo, numero, nombre);

      const calificacion = await tx.calificacion.create({
        data: {
          inscripcionId,
          tipo: dto.tipo,
          numero,
          nombre,
          valor: dto.valor,
          valorMaximo,
          ponderacion: dto.ponderacion ?? null,
          fechaEvaluacion: dto.fechaEvaluacion
            ? aFecha(dto.fechaEvaluacion)
            : null,
          observaciones: dto.observaciones ?? null,
          registradoPorId: usuario.id,
        },
      });
      return calificacion.id;
    });
    return this.obtener(usuario, id);
  }

  /**
   * Edicion controlada: exige motivo y guarda en el historial los valores
   * anteriores y nuevos. Fuera de una inscripcion vigente es una correccion
   * administrativa (solo ADMINISTRADOR).
   */
  async actualizar(
    usuario: UsuarioAutenticado,
    id: number,
    dto: ActualizarCalificacionDto,
  ): Promise<CalificacionDetalleDto> {
    await escribir(this.prisma, async (tx) => {
      const [actual] = await tx.$queryRaw<{ inscripcionId: number }[]>`
        SELECT "inscripcion_id" AS "inscripcionId" FROM "calificaciones" WHERE "id" = ${id} FOR UPDATE`;
      if (!actual)
        throw new NotFoundException(MENSAJES.calificacionNoEncontrada);
      const ctx = await bloquearInscripcion(tx, actual.inscripcionId, 'SHARE');
      const correccion = exigirPermisoDeEdicion(usuario, ctx);

      const fila = await tx.calificacion.findUniqueOrThrow({ where: { id } });
      const previo = {
        nombre: fila.nombre,
        valor: num(fila.valor),
        valorMaximo: num(fila.valorMaximo),
        ponderacion: num(fila.ponderacion),
        fechaEvaluacion: textoFecha(fila.fechaEvaluacion),
        observaciones: fila.observaciones,
      };
      const cambios = diferencias(previo, {
        nombre: dto.nombre,
        valor: dto.valor,
        valorMaximo: dto.valorMaximo,
        ponderacion: dto.ponderacion,
        fechaEvaluacion: dto.fechaEvaluacion,
        observaciones: dto.observaciones,
      });
      if (Object.keys(cambios).length === 0)
        throw new BadRequestException(MENSAJES.sinCambios);

      const valor = dto.valor ?? previo.valor;
      const valorMaximo = dto.valorMaximo ?? previo.valorMaximo;
      if (valor > valorMaximo)
        throw new BadRequestException(MENSAJES_CALIFICACION.superaMaximo);
      if (dto.fechaEvaluacion !== undefined)
        validarFechaEvaluacion(dto.fechaEvaluacion, ctx);
      if (dto.nombre !== undefined && dto.nombre !== fila.nombre) {
        const repetido = await tx.calificacion.findFirst({
          where: { inscripcionId: ctx.id, nombre: dto.nombre, NOT: { id } },
          select: { id: true },
        });
        if (repetido)
          throw new ConflictException(MENSAJES.nombreEvaluacionDuplicado);
      }

      await tx.calificacion.update({
        where: { id },
        data: {
          nombre: dto.nombre,
          valor: dto.valor,
          valorMaximo: dto.valorMaximo,
          ponderacion: dto.ponderacion,
          fechaEvaluacion:
            dto.fechaEvaluacion === undefined
              ? undefined
              : dto.fechaEvaluacion === null
                ? null
                : aFecha(dto.fechaEvaluacion),
          observaciones: dto.observaciones,
        },
      });
      await tx.historialCalificacion.create({
        data: {
          calificacionId: id,
          cambios: cambios as Prisma.InputJsonValue,
          motivo: dto.motivo,
          cambiadoPorId: usuario.id,
          correccionAdministrativa: correccion,
        },
      });
    });
    return this.obtener(usuario, id);
  }
}

async function exigirEvaluacionLibre(
  tx: Tx,
  inscripcionId: number,
  tipo: TipoCalificacion,
  numero: number,
  nombre: string,
): Promise<void> {
  const existente = await tx.calificacion.findFirst({
    where: { inscripcionId, OR: [{ tipo, numero }, { nombre }] },
    select: { tipo: true, numero: true },
  });
  if (existente) {
    throw new ConflictException(
      existente.tipo === tipo && existente.numero === numero
        ? MENSAJES.evaluacionDuplicada
        : MENSAJES.nombreEvaluacionDuplicado,
    );
  }
}

/** 404 si la inscripcion no existe o es de un estudiante fuera del alcance del usuario. */
export async function exigirInscripcionVisible(
  prisma: PrismaService,
  usuario: UsuarioAutenticado,
  inscripcionId: number,
): Promise<void> {
  const visible = await prisma.inscripcion.findFirst({
    where: { AND: [{ id: inscripcionId }, alcanceInscripcion(usuario)] },
    select: { id: true },
  });
  if (!visible) throw new NotFoundException(MENSAJES.inscripcionNoEncontrada);
}
