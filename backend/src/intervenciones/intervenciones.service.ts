import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { aFecha, textoFecha } from '../academico/comun.js';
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
import type { Prisma } from '../generated/prisma/client.js';
import type {
  ActualizarIntervencionDto,
  CambiarEstadoIntervencionDto,
  CrearIntervencionDto,
  CrearSeguimientoDto,
  IntervencionDetalleDto,
  IntervencionResumenDto,
  ListarIntervencionesQueryDto,
  PaginaIntervencionesDto,
} from './dto/intervenciones.dto.js';
import {
  exigirUnResponsable,
  MENSAJES_INTERVENCIONES as MENSAJES,
  TRANSICIONES,
  validarCambioEstado,
} from './reglas.js';

const SELECCION_RESUMEN = {
  id: true,
  estado: true,
  resultado: true,
  fechaProgramada: true,
  fechaRealizada: true,
  descripcion: true,
  responsableExterno: true,
  creadoEn: true,
  actualizadoEn: true,
  tipo: { select: { id: true, nombre: true } },
  responsable: SELECCION_USUARIO_REF,
  registradoPor: SELECCION_USUARIO_REF,
  alerta: {
    select: { id: true, motivo: true, nivel: true, estado: true, origen: true },
  },
  estudiante: { select: SELECCION_ESTUDIANTE_REF },
  _count: { select: { seguimientos: true } },
} satisfies Prisma.IntervencionSelect;

const SELECCION_DETALLE = {
  ...SELECCION_RESUMEN,
  seguimientos: {
    select: {
      id: true,
      fecha: true,
      descripcion: true,
      registradoPor: SELECCION_USUARIO_REF,
    },
    orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.IntervencionSelect;

type FilaResumen = Prisma.IntervencionGetPayload<{
  select: typeof SELECCION_RESUMEN;
}>;
type FilaDetalle = Prisma.IntervencionGetPayload<{
  select: typeof SELECCION_DETALLE;
}>;

function aResumen({
  _count,
  fechaProgramada,
  fechaRealizada,
  ...fila
}: FilaResumen): IntervencionResumenDto {
  return {
    ...fila,
    fechaProgramada: textoFecha(fechaProgramada),
    fechaRealizada: textoFecha(fechaRealizada),
    totalSeguimientos: _count.seguimientos,
  };
}

function aDetalle({ seguimientos, ...fila }: FilaDetalle): IntervencionDetalleDto {
  return { ...aResumen(fila), seguimientos };
}

const hoyTexto = () => new Date().toISOString().slice(0, 10);

/** Intervenciones visibles: las de los estudiantes del alcance del usuario. */
export function alcanceIntervencion(
  usuario: UsuarioAutenticado,
): Prisma.IntervencionWhereInput {
  return { estudiante: EstudiantesService.alcance(usuario) };
}

/**
 * Intervenciones y su seguimiento. No se eliminan: se cancelan (estado
 * CANCELADA), para conservar el historial. Cada cambio de estado o de datos
 * deja una nota en `seguimientos_intervencion` con el usuario que lo hizo.
 */
@Injectable()
export class IntervencionesService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(
    usuario: UsuarioAutenticado,
    query: ListarIntervencionesQueryDto,
  ): Promise<PaginaIntervencionesDto> {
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
    if (query.desde && query.hasta && query.desde > query.hasta) {
      throw new BadRequestException('desde no puede ser posterior a hasta');
    }
    const where: Prisma.IntervencionWhereInput = {
      AND: [
        alcanceIntervencion(usuario),
        estudiante.length ? { estudiante: { AND: estudiante } } : {},
        query.estudianteId !== undefined
          ? { estudianteId: query.estudianteId }
          : {},
        query.alertaId !== undefined ? { alertaId: query.alertaId } : {},
        query.tipoId !== undefined ? { tipoId: query.tipoId } : {},
        query.estado !== undefined ? { estado: query.estado } : {},
        query.resultado !== undefined ? { resultado: query.resultado } : {},
        query.desde ? { fechaProgramada: { gte: aFecha(query.desde) } } : {},
        query.hasta ? { fechaProgramada: { lte: aFecha(query.hasta) } } : {},
      ],
    };

    const [total, filas] = await this.prisma.$transaction([
      this.prisma.intervencion.count({ where }),
      this.prisma.intervencion.findMany({
        where,
        select: SELECCION_RESUMEN,
        orderBy: [{ fechaProgramada: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    return {
      data: filas.map(aResumen),
      meta: metaPaginacion(total, query.page, query.limit),
    };
  }

  async obtener(
    usuario: UsuarioAutenticado,
    id: number,
    tx: Tx | PrismaService = this.prisma,
  ): Promise<IntervencionDetalleDto> {
    const fila = await tx.intervencion.findFirst({
      where: { AND: [{ id }, alcanceIntervencion(usuario)] },
      select: SELECCION_DETALLE,
    });
    if (!fila) throw new NotFoundException(MENSAJES.noEncontrada);
    return aDetalle(fila);
  }

  async crear(
    usuario: UsuarioAutenticado,
    dto: CrearIntervencionDto,
  ): Promise<IntervencionDetalleDto> {
    exigirUnResponsable(dto.responsableId, dto.responsableExterno);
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
          throw new NotFoundException(MENSAJES.estudianteNoEncontrado);
        if (!estudiante.activo)
          throw new ConflictException(MENSAJES.estudianteDeBaja);

        await this.validarTipo(tx, dto.tipoId);
        if (dto.responsableId !== undefined)
          await this.validarResponsable(tx, dto.responsableId);
        if (dto.alertaId != null)
          await this.validarAlerta(tx, dto.alertaId, estudiante.id);

        const creada = await tx.intervencion.create({
          data: {
            estudianteId: estudiante.id,
            alertaId: dto.alertaId ?? null,
            tipoId: dto.tipoId,
            responsableId: dto.responsableId ?? null,
            responsableExterno: dto.responsableExterno ?? null,
            registradoPorId: usuario.id,
            fechaProgramada: aFecha(dto.fechaProgramada),
            descripcion: dto.descripcion || null,
          },
          select: { id: true },
        });
        return this.obtener(usuario, creada.id, tx);
      },
      MENSAJES.conflicto,
    );
  }

  async actualizar(
    usuario: UsuarioAutenticado,
    id: number,
    dto: ActualizarIntervencionDto,
  ): Promise<IntervencionDetalleDto> {
    if (Object.values(dto).every((v) => v === undefined))
      throw new BadRequestException(MENSAJES.sinCambios);
    if (dto.responsableId !== undefined && dto.responsableExterno !== undefined)
      throw new BadRequestException(MENSAJES.unResponsable);

    return transaccion(
      this.prisma,
      async (tx) => {
        const actual = await this.bloquear(tx, usuario, id);
        if (!TRANSICIONES[actual.estado].length)
          throw new ConflictException(MENSAJES.noEditable);

        const data: Prisma.IntervencionUncheckedUpdateInput = {};
        const cambios: string[] = [];

        if (dto.tipoId !== undefined && dto.tipoId !== actual.tipoId) {
          const tipo = await this.validarTipo(tx, dto.tipoId);
          data.tipoId = dto.tipoId;
          cambios.push(`tipo: ${actual.tipo.nombre} → ${tipo.nombre}`);
        }
        if (dto.fechaProgramada !== undefined) {
          const anterior = textoFecha(actual.fechaProgramada);
          if (dto.fechaProgramada !== anterior) {
            data.fechaProgramada = aFecha(dto.fechaProgramada);
            cambios.push(
              `fecha programada: ${anterior} → ${dto.fechaProgramada}`,
            );
          }
        }
        const responsableAnterior =
          actual.responsable?.nombre ?? actual.responsableExterno ?? '—';
        if (
          dto.responsableId !== undefined &&
          dto.responsableId !== actual.responsableId
        ) {
          const r = await this.validarResponsable(tx, dto.responsableId);
          data.responsableId = r.id;
          data.responsableExterno = null;
          cambios.push(`responsable: ${responsableAnterior} → ${r.nombre}`);
        }
        if (
          dto.responsableExterno !== undefined &&
          dto.responsableExterno !== actual.responsableExterno
        ) {
          data.responsableExterno = dto.responsableExterno;
          data.responsableId = null;
          cambios.push(
            `responsable: ${responsableAnterior} → ${dto.responsableExterno}`,
          );
        }
        if (dto.alertaId !== undefined && dto.alertaId !== actual.alertaId) {
          if (dto.alertaId !== null)
            await this.validarAlerta(tx, dto.alertaId, actual.estudianteId);
          data.alertaId = dto.alertaId;
          cambios.push(
            dto.alertaId === null
              ? 'se desvincula la alerta'
              : `alerta vinculada: #${dto.alertaId}`,
          );
        }
        const descripcion =
          dto.descripcion === undefined ? undefined : dto.descripcion || null;
        if (descripcion !== undefined && descripcion !== actual.descripcion) {
          data.descripcion = descripcion;
          cambios.push('notas');
        }

        if (cambios.length === 0)
          throw new ConflictException(MENSAJES.sinCambios);

        await tx.intervencion.update({ where: { id }, data });
        await tx.seguimientoIntervencion.create({
          data: {
            intervencionId: id,
            registradoPorId: usuario.id,
            descripcion: `Datos actualizados: ${cambios.join('; ')}.`,
          },
        });
        return this.obtener(usuario, id, tx);
      },
      MENSAJES.conflicto,
    );
  }

  async cambiarEstado(
    usuario: UsuarioAutenticado,
    id: number,
    dto: CambiarEstadoIntervencionDto,
  ): Promise<IntervencionDetalleDto> {
    return transaccion(
      this.prisma,
      async (tx) => {
        const actual = await this.bloquear(tx, usuario, id);
        const cambio = validarCambioEstado(
          {
            estado: actual.estado,
            fechaRealizada: textoFecha(actual.fechaRealizada),
            resultado: actual.resultado,
          },
          dto,
          hoyTexto(),
        );
        await tx.intervencion.update({
          where: { id },
          data: {
            estado: cambio.estado,
            fechaRealizada: cambio.fechaRealizada
              ? aFecha(cambio.fechaRealizada)
              : null,
            resultado: cambio.resultado,
          },
        });
        await tx.seguimientoIntervencion.create({
          data: {
            intervencionId: id,
            registradoPorId: usuario.id,
            descripcion: cambio.nota,
          },
        });
        return this.obtener(usuario, id, tx);
      },
      MENSAJES.conflicto,
    );
  }

  async agregarSeguimiento(
    usuario: UsuarioAutenticado,
    id: number,
    dto: CrearSeguimientoDto,
  ): Promise<IntervencionDetalleDto> {
    const fecha = dto.fecha ? new Date(dto.fecha) : new Date();
    // Margen de un minuto por diferencias de reloj con el cliente.
    if (fecha.getTime() > Date.now() + 60_000)
      throw new BadRequestException(MENSAJES.fechaFutura);

    return transaccion(
      this.prisma,
      async (tx) => {
        await this.bloquear(tx, usuario, id);
        await tx.seguimientoIntervencion.create({
          data: {
            intervencionId: id,
            registradoPorId: usuario.id,
            descripcion: dto.descripcion,
            fecha,
          },
        });
        return this.obtener(usuario, id, tx);
      },
      MENSAJES.conflicto,
    );
  }

  // ────────────────────────────── Auxiliares ──────────────────────────────

  /** Bloquea la fila y comprueba el alcance (404 fuera de el). */
  private async bloquear(tx: Tx, usuario: UsuarioAutenticado, id: number) {
    const filas = await tx.$queryRaw<{ id: number }[]>`
      SELECT "id" FROM "intervenciones" WHERE "id" = ${id} FOR UPDATE`;
    if (filas.length === 0) throw new NotFoundException(MENSAJES.noEncontrada);
    const actual = await tx.intervencion.findFirst({
      where: { AND: [{ id }, alcanceIntervencion(usuario)] },
      select: {
        estado: true,
        estudianteId: true,
        tipoId: true,
        alertaId: true,
        responsableId: true,
        responsableExterno: true,
        fechaProgramada: true,
        fechaRealizada: true,
        resultado: true,
        descripcion: true,
        tipo: { select: { nombre: true } },
        responsable: { select: { nombre: true } },
      },
    });
    if (!actual) throw new NotFoundException(MENSAJES.noEncontrada);
    return actual;
  }

  private async validarTipo(tx: Tx, tipoId: number) {
    const tipo = await tx.tipoIntervencion.findFirst({
      where: { id: tipoId, activo: true },
      select: { nombre: true },
    });
    if (!tipo) throw new BadRequestException(MENSAJES.tipoInexistente);
    return tipo;
  }

  private async validarResponsable(tx: Tx, responsableId: number) {
    const r = await tx.usuario.findFirst({
      where: { id: responsableId, activo: true },
      select: { id: true, nombre: true },
    });
    if (!r) throw new BadRequestException(MENSAJES.responsableInexistente);
    return r;
  }

  private async validarAlerta(tx: Tx, alertaId: number, estudianteId: number) {
    const alerta = await tx.alerta.findFirst({
      where: { id: alertaId, estudianteId },
      select: { id: true },
    });
    if (!alerta) throw new BadRequestException(MENSAJES.alertaAjena);
  }
}
