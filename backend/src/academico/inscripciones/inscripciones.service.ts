import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UsuarioAutenticado } from '../../auth/interfaces/usuario-autenticado.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { EstudiantesService } from '../../estudiantes/estudiantes.service.js';
import {
  EstadoInscripcion,
  EstadoPeriodo,
  type Prisma,
} from '../../generated/prisma/client.js';
import {
  alcanceInscripcion,
  bloquearInscripcion,
  esAdministrador,
  escribir,
  exigirMotivo,
  MENSAJES,
} from '../comun.js';
import type {
  CambiarEstadoInscripcionDto,
  CrearInscripcionDto,
  InscripcionDetalleDto,
  InscripcionDto,
  ListarInscripcionesQueryDto,
} from './inscripciones.dto.js';

/** Transiciones normales (ADMIN y COORD, con el periodo abierto). */
export const TRANSICIONES_INSCRIPCION: Record<
  EstadoInscripcion,
  EstadoInscripcion[]
> = {
  INSCRITA: [EstadoInscripcion.CURSANDO, EstadoInscripcion.BAJA],
  CURSANDO: [
    EstadoInscripcion.APROBADA,
    EstadoInscripcion.REPROBADA,
    EstadoInscripcion.BAJA,
  ],
  APROBADA: [],
  REPROBADA: [],
  BAJA: [],
};

export const MENSAJES_INSCRIPCION = {
  estudianteInexistente: 'El estudiante indicado no existe',
  estudianteInactivo: 'El estudiante está dado de baja y no puede inscribirse',
  materiaInexistente: 'La materia indicada no existe',
  materiaInactiva: 'La materia indicada está inactiva',
  materiaOtraCarrera: 'La materia no pertenece a la carrera del estudiante',
  periodoInexistente: 'El periodo indicado no existe',
  periodoCerrado:
    'El periodo no admite inscripciones (debe estar PLANIFICADO o EN_CURSO)',
  inscritaSoloPlanificado:
    'Solo una inscripción de un periodo PLANIFICADO puede quedar INSCRITA',
  cursandoRequiereEnCurso:
    'Una inscripción pasa a CURSANDO cuando su periodo está EN_CURSO',
} as const;

const SELECCION = {
  id: true,
  estado: true,
  creadoEn: true,
  fechaBaja: true,
  estudiante: { select: { id: true, matricula: true, nombre: true } },
  materia: { select: { id: true, clave: true, nombre: true } },
  periodo: { select: { id: true, clave: true, nombre: true, estado: true } },
  _count: { select: { calificaciones: true, asistencias: true } },
} satisfies Prisma.InscripcionSelect;

type Fila = Prisma.InscripcionGetPayload<{ select: typeof SELECCION }>;

export function aInscripcion({
  _count,
  creadoEn,
  ...fila
}: Fila): InscripcionDto {
  return {
    ...fila,
    fechaInscripcion: creadoEn,
    calificaciones: _count.calificaciones,
    asistencias: _count.asistencias,
  };
}

@Injectable()
export class InscripcionesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Inscripciones de un estudiante visible para el usuario (404 si no lo es). */
  async listarDeEstudiante(
    usuario: UsuarioAutenticado,
    estudianteId: number,
    query: ListarInscripcionesQueryDto,
  ): Promise<InscripcionDto[]> {
    await exigirEstudianteVisible(this.prisma, usuario, estudianteId);
    const filas = await this.prisma.inscripcion.findMany({
      where: { estudianteId, periodoId: query.periodoId, estado: query.estado },
      select: SELECCION,
      orderBy: [
        { periodo: { fechaInicio: 'desc' } },
        { materia: { nombre: 'asc' } },
      ],
    });
    return filas.map(aInscripcion);
  }

  async obtener(
    usuario: UsuarioAutenticado,
    id: number,
  ): Promise<InscripcionDetalleDto> {
    const fila = await this.prisma.inscripcion.findFirst({
      where: { AND: [{ id }, alcanceInscripcion(usuario)] },
      select: {
        ...SELECCION,
        historial: {
          select: {
            estadoAnterior: true,
            estadoNuevo: true,
            motivo: true,
            correccionAdministrativa: true,
            fecha: true,
            cambiadoPor: { select: { id: true, nombre: true } },
          },
          orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!fila) throw new NotFoundException(MENSAJES.inscripcionNoEncontrada);
    const { historial, ...resto } = fila;
    return { ...aInscripcion(resto), historial };
  }

  /**
   * Inscribe a un estudiante. Se bloquean el estudiante y el periodo para que
   * un cambio de estado concurrente no deje una inscripcion inconsistente; el
   * duplicado concurrente lo rechaza el indice unico (409).
   */
  async crear(
    usuario: UsuarioAutenticado,
    dto: CrearInscripcionDto,
  ): Promise<InscripcionDetalleDto> {
    const id = await escribir(this.prisma, async (tx) => {
      const [estudiante] = await tx.$queryRaw<
        { activo: boolean; carreraId: number }[]
      >`
        SELECT "activo", "carrera_id" AS "carreraId" FROM "estudiantes" WHERE "id" = ${dto.estudianteId} FOR SHARE`;
      if (!estudiante)
        throw new BadRequestException(
          MENSAJES_INSCRIPCION.estudianteInexistente,
        );
      if (!estudiante.activo)
        throw new ConflictException(MENSAJES_INSCRIPCION.estudianteInactivo);

      const materia = await tx.materia.findUnique({
        where: { id: dto.materiaId },
        select: { activo: true, carreraId: true },
      });
      if (!materia)
        throw new BadRequestException(MENSAJES_INSCRIPCION.materiaInexistente);
      if (!materia.activo)
        throw new BadRequestException(MENSAJES_INSCRIPCION.materiaInactiva);
      if (materia.carreraId !== estudiante.carreraId)
        throw new BadRequestException(MENSAJES_INSCRIPCION.materiaOtraCarrera);

      const [periodo] = await tx.$queryRaw<{ estado: EstadoPeriodo }[]>`
        SELECT "estado"::text AS "estado" FROM "periodos_academicos" WHERE "id" = ${dto.periodoId} FOR SHARE`;
      if (!periodo)
        throw new BadRequestException(MENSAJES_INSCRIPCION.periodoInexistente);
      if (
        periodo.estado !== EstadoPeriodo.PLANIFICADO &&
        periodo.estado !== EstadoPeriodo.EN_CURSO
      ) {
        throw new ConflictException(MENSAJES_INSCRIPCION.periodoCerrado);
      }

      const existe = await tx.inscripcion.findUnique({
        where: {
          estudianteId_materiaId_periodoId: {
            estudianteId: dto.estudianteId,
            materiaId: dto.materiaId,
            periodoId: dto.periodoId,
          },
        },
        select: { id: true },
      });
      if (existe) throw new ConflictException(MENSAJES.inscripcionDuplicada);

      const estado =
        periodo.estado === EstadoPeriodo.PLANIFICADO
          ? EstadoInscripcion.INSCRITA
          : EstadoInscripcion.CURSANDO;
      const inscripcion = await tx.inscripcion.create({
        data: {
          estudianteId: dto.estudianteId,
          materiaId: dto.materiaId,
          periodoId: dto.periodoId,
          estado,
        },
      });
      await tx.historialEstadoInscripcion.create({
        data: {
          inscripcionId: inscripcion.id,
          estadoNuevo: estado,
          cambiadoPorId: usuario.id,
        },
      });
      return inscripcion.id;
    });
    return this.obtener(usuario, id);
  }

  /**
   * Cambia el estado de una inscripcion sin borrar nada (las calificaciones y
   * asistencias se conservan siempre).
   * - Normal (ADMIN o COORD): transiciones de TRANSICIONES_INSCRIPCION con el
   *   periodo abierto. BAJA exige motivo.
   * - Correccion administrativa (solo ADMINISTRADOR, motivo obligatorio):
   *   cualquier otro cambio o en periodos FINALIZADOS o CANCELADOS.
   */
  async cambiarEstado(
    usuario: UsuarioAutenticado,
    id: number,
    dto: CambiarEstadoInscripcionDto,
  ): Promise<InscripcionDetalleDto> {
    await escribir(this.prisma, async (tx) => {
      const ctx = await bloquearInscripcion(tx, id, 'UPDATE');
      if (ctx.estado === dto.estado)
        throw new ConflictException(`La inscripción ya está ${dto.estado}`);

      if (
        dto.estado === EstadoInscripcion.INSCRITA &&
        ctx.periodoEstado !== EstadoPeriodo.PLANIFICADO
      ) {
        throw new ConflictException(
          MENSAJES_INSCRIPCION.inscritaSoloPlanificado,
        );
      }
      if (
        dto.estado === EstadoInscripcion.CURSANDO &&
        ctx.periodoEstado === EstadoPeriodo.PLANIFICADO
      ) {
        throw new ConflictException(
          MENSAJES_INSCRIPCION.cursandoRequiereEnCurso,
        );
      }

      const periodoAbierto =
        ctx.periodoEstado === EstadoPeriodo.PLANIFICADO ||
        ctx.periodoEstado === EstadoPeriodo.EN_CURSO;
      const transicionNormal =
        periodoAbierto &&
        TRANSICIONES_INSCRIPCION[ctx.estado].includes(dto.estado);
      const correccion = !transicionNormal;

      if (correccion) {
        if (!esAdministrador(usuario))
          throw new ForbiddenException(MENSAJES.correccionSoloAdmin);
        exigirMotivo(dto.motivo);
      } else if (dto.estado === EstadoInscripcion.BAJA) {
        exigirMotivo(dto.motivo);
      }

      await tx.inscripcion.update({
        where: { id },
        data: {
          estado: dto.estado,
          fechaBaja: dto.estado === EstadoInscripcion.BAJA ? new Date() : null,
        },
      });
      await tx.historialEstadoInscripcion.create({
        data: {
          inscripcionId: id,
          estadoAnterior: ctx.estado,
          estadoNuevo: dto.estado,
          cambiadoPorId: usuario.id,
          motivo: dto.motivo ?? null,
          correccionAdministrativa: correccion,
        },
      });
    });
    return this.obtener(usuario, id);
  }
}

/** 404 si el estudiante no existe o no esta en el alcance del usuario. */
export async function exigirEstudianteVisible(
  prisma: PrismaService,
  usuario: UsuarioAutenticado,
  estudianteId: number,
): Promise<void> {
  const visible = await prisma.estudiante.findFirst({
    where: { AND: [{ id: estudianteId }, EstudiantesService.alcance(usuario)] },
    select: { id: true },
  });
  if (!visible) throw new NotFoundException(MENSAJES.estudianteNoEncontrado);
}
