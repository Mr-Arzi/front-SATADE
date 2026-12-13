import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UsuarioAutenticado } from '../../auth/interfaces/usuario-autenticado.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { exigirInscripcionVisible } from '../calificaciones/calificaciones.service.js';
import {
  aFecha,
  aHora,
  alcanceInscripcion,
  bloquearInscripcion,
  diferencias,
  escribir,
  esVigente,
  exigirPermisoDeEdicion,
  hoy,
  MENSAJES,
  textoFecha,
  textoHora,
} from '../comun.js';
import type {
  AsistenciaDetalleDto,
  AsistenciaDto,
  CorregirAsistenciaDto,
  CrearAsistenciaDto,
  ListarAsistenciasQueryDto,
} from './asistencias.dto.js';

export const MENSAJES_ASISTENCIA = {
  fueraDePeriodo: 'La fecha de la asistencia está fuera del periodo académico',
  futura: 'No se puede registrar asistencia de una fecha futura',
} as const;

const SELECCION = {
  id: true,
  inscripcionId: true,
  fecha: true,
  numeroSesion: true,
  horaInicio: true,
  estado: true,
  observaciones: true,
  creadoEn: true,
  actualizadoEn: true,
  registradoPor: { select: { id: true, nombre: true } },
  _count: { select: { historial: true } },
} satisfies Prisma.AsistenciaSelect;

type Fila = Prisma.AsistenciaGetPayload<{ select: typeof SELECCION }>;

function aAsistencia({
  _count,
  fecha,
  horaInicio,
  ...fila
}: Fila): AsistenciaDto {
  return {
    ...fila,
    fecha: textoFecha(fecha),
    horaInicio: textoHora(horaInicio),
    correcciones: _count.historial,
  };
}

@Injectable()
export class AsistenciasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(
    usuario: UsuarioAutenticado,
    inscripcionId: number,
    query: ListarAsistenciasQueryDto,
  ): Promise<AsistenciaDto[]> {
    await exigirInscripcionVisible(this.prisma, usuario, inscripcionId);
    const filas = await this.prisma.asistencia.findMany({
      where: {
        inscripcionId,
        fecha: {
          gte: query.desde ? aFecha(query.desde) : undefined,
          lte: query.hasta ? aFecha(query.hasta) : undefined,
        },
      },
      select: SELECCION,
      orderBy: [{ fecha: 'asc' }, { numeroSesion: 'asc' }],
    });
    return filas.map(aAsistencia);
  }

  async obtener(
    usuario: UsuarioAutenticado,
    id: number,
  ): Promise<AsistenciaDetalleDto> {
    const fila = await this.prisma.asistencia.findFirst({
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
    if (!fila) throw new NotFoundException(MENSAJES.asistenciaNoEncontrada);
    const { historial, ...resto } = fila;
    return {
      ...aAsistencia(resto),
      historial: historial.map((h) => ({
        ...h,
        cambios:
          h.cambios as AsistenciaDetalleDto['historial'][number]['cambios'],
      })),
    };
  }

  /** Un registro por (inscripcion, fecha, sesion); un duplicado responde 409, tambien bajo concurrencia. */
  async crear(
    usuario: UsuarioAutenticado,
    inscripcionId: number,
    dto: CrearAsistenciaDto,
  ): Promise<AsistenciaDetalleDto> {
    const fecha = aFecha(dto.fecha);
    if (fecha > hoy())
      throw new BadRequestException(MENSAJES_ASISTENCIA.futura);
    const numeroSesion = dto.numeroSesion ?? 1;

    const id = await escribir(this.prisma, async (tx) => {
      const ctx = await bloquearInscripcion(tx, inscripcionId, 'SHARE');
      if (!esVigente(ctx))
        throw new ConflictException(MENSAJES.registroNoVigente);
      if (fecha < ctx.fechaInicio || fecha > ctx.fechaFin)
        throw new BadRequestException(MENSAJES_ASISTENCIA.fueraDePeriodo);

      const existe = await tx.asistencia.findUnique({
        where: {
          inscripcionId_fecha_numeroSesion: {
            inscripcionId,
            fecha,
            numeroSesion,
          },
        },
        select: { id: true },
      });
      if (existe) throw new ConflictException(MENSAJES.asistenciaDuplicada);

      const asistencia = await tx.asistencia.create({
        data: {
          inscripcionId,
          fecha,
          numeroSesion,
          horaInicio: dto.horaInicio ? aHora(dto.horaInicio) : null,
          estado: dto.estado,
          observaciones: dto.observaciones ?? null,
          registradoPorId: usuario.id,
        },
      });
      return asistencia.id;
    });
    return this.obtener(usuario, id);
  }

  /** Correccion con motivo obligatorio y registro en el historial (antes/despues). */
  async corregir(
    usuario: UsuarioAutenticado,
    id: number,
    dto: CorregirAsistenciaDto,
  ): Promise<AsistenciaDetalleDto> {
    await escribir(this.prisma, async (tx) => {
      const [actual] = await tx.$queryRaw<{ inscripcionId: number }[]>`
        SELECT "inscripcion_id" AS "inscripcionId" FROM "asistencias" WHERE "id" = ${id} FOR UPDATE`;
      if (!actual) throw new NotFoundException(MENSAJES.asistenciaNoEncontrada);
      const ctx = await bloquearInscripcion(tx, actual.inscripcionId, 'SHARE');
      const correccion = exigirPermisoDeEdicion(usuario, ctx);

      const fila = await tx.asistencia.findUniqueOrThrow({ where: { id } });
      const cambios = diferencias(
        {
          estado: fila.estado,
          horaInicio: textoHora(fila.horaInicio),
          observaciones: fila.observaciones,
        },
        {
          estado: dto.estado,
          horaInicio: dto.horaInicio,
          observaciones: dto.observaciones,
        },
      );
      if (Object.keys(cambios).length === 0)
        throw new BadRequestException(MENSAJES.sinCambios);

      await tx.asistencia.update({
        where: { id },
        data: {
          estado: dto.estado,
          horaInicio:
            dto.horaInicio === undefined
              ? undefined
              : dto.horaInicio === null
                ? null
                : aHora(dto.horaInicio),
          observaciones: dto.observaciones,
        },
      });
      await tx.historialAsistencia.create({
        data: {
          asistenciaId: id,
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
