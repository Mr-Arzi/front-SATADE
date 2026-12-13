import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import { metaPaginacion } from '../common/dto/paginacion.dto.js';
import {
  esViolacionDeReferencia,
  esViolacionDeRegla,
  indiceUnicoViolado,
} from '../database/errores-prisma.js';
import { PrismaService } from '../database/prisma.service.js';
import { type Prisma, Rol } from '../generated/prisma/client.js';
import type { ActualizarEstudianteDto } from './dto/actualizar-estudiante.dto.js';
import type { AsignarTutorDto } from './dto/asignar-tutor.dto.js';
import type { CrearEstudianteDto } from './dto/crear-estudiante.dto.js';
import type {
  EstudianteDetalleDto,
  EstudianteResumenDto,
  PaginaEstudiantesDto,
} from './dto/estudiante-respuesta.dto.js';
import type { ListarEstudiantesQueryDto } from './dto/listar-estudiantes.query.js';

type Tx = Prisma.TransactionClient;

export const MENSAJES = {
  noEncontrado: 'Estudiante no encontrado',
  dadoDeBaja:
    'El estudiante está dado de baja; reactívelo antes de modificarlo',
  yaDadoDeBaja: 'El estudiante ya está dado de baja',
  yaActivo: 'El estudiante ya está activo',
  matriculaDuplicada: 'Ya existe un estudiante con esa matrícula',
  correoDuplicado: 'Ya existe un estudiante con ese correo institucional',
  carreraInexistente: 'La carrera indicada no existe',
  carreraInactiva: 'La carrera indicada está inactiva',
  tutorInexistente: 'El tutor indicado no existe',
  tutorSinRol: 'El usuario indicado no tiene rol TUTOR',
  tutorInactivo: 'El tutor indicado está inactivo',
  fechaFutura: 'fechaNacimiento no puede ser una fecha futura',
  sinCambios: 'No se indicó ningún campo para modificar',
  filtroNoPermitido: 'Su rol no permite filtrar por tutor ni por estado',
  conflictoConcurrente:
    'La operación entra en conflicto con las reglas de integridad del estudiante; recargue los datos e inténtelo de nuevo',
} as const;

const SELECCION_RESUMEN = {
  id: true,
  matricula: true,
  nombre: true,
  grupo: true,
  activo: true,
  carrera: { select: { id: true, nombre: true } },
  tutor: { select: { id: true, nombre: true } },
  evaluaciones: {
    select: { nivel: true, fechaEvaluacion: true },
    orderBy: [{ fechaEvaluacion: 'desc' }, { id: 'desc' }],
    take: 1,
  },
} satisfies Prisma.EstudianteSelect;

const SELECCION_DETALLE = {
  ...SELECCION_RESUMEN,
  correoInstitucional: true,
  telefono: true,
  fechaNacimiento: true,
  semestreActual: true,
  fotoUrl: true,
  creadoEn: true,
  actualizadoEn: true,
  asignaciones: {
    select: {
      id: true,
      fechaInicio: true,
      fechaFin: true,
      motivo: true,
      tutor: { select: { id: true, nombre: true } },
      asignadoPor: { select: { id: true, nombre: true } },
    },
    orderBy: [{ fechaInicio: 'desc' }, { id: 'desc' }],
  },
} satisfies Prisma.EstudianteSelect;

type FilaResumen = Prisma.EstudianteGetPayload<{
  select: typeof SELECCION_RESUMEN;
}>;
type FilaDetalle = Prisma.EstudianteGetPayload<{
  select: typeof SELECCION_DETALLE;
}>;

function aResumen({
  evaluaciones,
  ...fila
}: FilaResumen): EstudianteResumenDto {
  return { ...fila, riesgoActual: evaluaciones[0] ?? null };
}

function aDetalle(fila: FilaDetalle): EstudianteDetalleDto {
  const { evaluaciones, fechaNacimiento, ...resto } = fila;
  return {
    ...resto,
    riesgoActual: evaluaciones[0] ?? null,
    fechaNacimiento: fechaNacimiento
      ? fechaNacimiento.toISOString().slice(0, 10)
      : null,
  };
}

/** 'AAAA-MM-DD' validado por el DTO -> Date (UTC, columna DATE). */
function aFecha(valor: string | null | undefined): Date | null | undefined {
  if (valor === undefined || valor === null) return valor;
  const fecha = new Date(`${valor}T00:00:00.000Z`);
  if (fecha.getTime() > Date.now())
    throw new BadRequestException(MENSAJES.fechaFutura);
  return fecha;
}

const esAdministrativo = (usuario: UsuarioAutenticado) =>
  usuario.rol === Rol.ADMINISTRADOR || usuario.rol === Rol.COORDINADOR;

/**
 * Gestion de estudiantes con autorizacion a nivel de datos: el alcance del
 * rol forma parte de cada consulta. Las escrituras son transaccionales y las
 * reglas tambien las garantiza la base de datos (restricciones y triggers).
 */
@Injectable()
export class EstudiantesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Estudiantes que el usuario puede ver:
   * - ADMINISTRADOR y COORDINADOR: todos (activos e inactivos).
   * - TUTOR: solo los activos de los que es tutor actual.
   */
  static alcance(usuario: UsuarioAutenticado): Prisma.EstudianteWhereInput {
    switch (usuario.rol) {
      case Rol.ADMINISTRADOR:
      case Rol.COORDINADOR:
        return {};
      case Rol.TUTOR:
        return { tutorId: usuario.id, activo: true };
      default:
        return { id: -1 }; // rol desconocido: denegar por defecto
    }
  }

  // ─────────────────────────────── Consultas ───────────────────────────────

  async listar(
    usuario: UsuarioAutenticado,
    query: ListarEstudiantesQueryDto,
  ): Promise<PaginaEstudiantesDto> {
    if (
      !esAdministrativo(usuario) &&
      (query.tutorId !== undefined || query.estado !== undefined)
    ) {
      throw new ForbiddenException(MENSAJES.filtroNoPermitido);
    }

    const estado = query.estado ?? 'activos';
    const filtros: Prisma.EstudianteWhereInput[] = [
      EstudiantesService.alcance(usuario),
    ];
    if (estado !== 'todos') filtros.push({ activo: estado === 'activos' });
    if (query.carreraId !== undefined)
      filtros.push({ carreraId: query.carreraId });
    if (query.grupo !== undefined) filtros.push({ grupo: query.grupo });
    if (query.tutorId !== undefined) filtros.push({ tutorId: query.tutorId });
    if (query.q) {
      filtros.push({
        OR: [
          { nombre: { contains: query.q, mode: 'insensitive' } },
          { matricula: { contains: query.q, mode: 'insensitive' } },
        ],
      });
    }
    const where: Prisma.EstudianteWhereInput = { AND: filtros };

    const [total, filas] = await this.prisma.$transaction([
      this.prisma.estudiante.count({ where }),
      this.prisma.estudiante.findMany({
        where,
        select: SELECCION_RESUMEN,
        orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      data: filas.map(aResumen),
      meta: metaPaginacion(total, query.page, query.limit),
    };
  }

  /** Fuera del alcance responde 404, igual que si no existiera. */
  async obtener(
    usuario: UsuarioAutenticado,
    id: number,
  ): Promise<EstudianteDetalleDto> {
    const fila = await this.prisma.estudiante.findFirst({
      where: { AND: [{ id }, EstudiantesService.alcance(usuario)] },
      select: SELECCION_DETALLE,
    });
    if (!fila) throw new NotFoundException(MENSAJES.noEncontrado);
    return aDetalle(fila);
  }

  // ─────────────────────────────── Escrituras ──────────────────────────────

  async crear(
    usuario: UsuarioAutenticado,
    dto: CrearEstudianteDto,
  ): Promise<EstudianteDetalleDto> {
    const fechaNacimiento = aFecha(dto.fechaNacimiento);

    const id = await this.escribir(async (tx) => {
      await this.validarCarrera(tx, dto.carreraId);
      await this.validarUnicos(tx, {
        matricula: dto.matricula,
        correoInstitucional: dto.correoInstitucional,
      });
      if (dto.tutorId !== undefined) await this.validarTutor(tx, dto.tutorId);

      const estudiante = await tx.estudiante.create({
        data: {
          matricula: dto.matricula,
          nombre: dto.nombre,
          carreraId: dto.carreraId,
          grupo: dto.grupo,
          tutorId: dto.tutorId ?? null,
          correoInstitucional: dto.correoInstitucional ?? null,
          telefono: dto.telefono ?? null,
          fechaNacimiento: fechaNacimiento ?? null,
          semestreActual: dto.semestreActual ?? null,
          fotoUrl: dto.fotoUrl ?? null,
        },
        select: { id: true },
      });
      if (dto.tutorId !== undefined) {
        await tx.asignacionTutor.create({
          data: {
            estudianteId: estudiante.id,
            tutorId: dto.tutorId,
            asignadoPorId: usuario.id,
            motivo: 'Asignación inicial',
          },
        });
      }
      return estudiante.id;
    });
    return this.obtener(usuario, id);
  }

  async actualizar(
    usuario: UsuarioAutenticado,
    id: number,
    dto: ActualizarEstudianteDto,
  ): Promise<EstudianteDetalleDto> {
    const campos = Object.entries(dto).filter(
      ([, valor]) => valor !== undefined,
    );
    if (campos.length === 0) throw new BadRequestException(MENSAJES.sinCambios);
    const fechaNacimiento = aFecha(dto.fechaNacimiento);

    await this.escribir(async (tx) => {
      const actual = await this.bloquear(tx, id);
      if (!actual.activo) throw new ConflictException(MENSAJES.dadoDeBaja);

      if (dto.carreraId !== undefined && dto.carreraId !== actual.carreraId) {
        await this.validarCarrera(tx, dto.carreraId);
        const incompatibles = await tx.inscripcion.count({
          where: {
            estudianteId: id,
            materia: { carreraId: { not: dto.carreraId } },
          },
        });
        if (incompatibles > 0) {
          throw new ConflictException(
            `No se puede cambiar la carrera: el estudiante tiene ${incompatibles} inscripción(es) en materias de su carrera actual. ` +
              'Las inscripciones no se eliminan ni se reasignan automáticamente.',
          );
        }
      }
      await this.validarUnicos(tx, {
        matricula: dto.matricula,
        correoInstitucional: dto.correoInstitucional ?? undefined,
        excluirId: id,
      });

      await tx.estudiante.update({
        where: { id },
        data: {
          matricula: dto.matricula,
          nombre: dto.nombre,
          carreraId: dto.carreraId,
          grupo: dto.grupo,
          correoInstitucional: dto.correoInstitucional,
          telefono: dto.telefono,
          fechaNacimiento,
          semestreActual: dto.semestreActual,
          fotoUrl: dto.fotoUrl,
        },
      });
    });
    return this.obtener(usuario, id);
  }

  /**
   * Baja logica: marca al estudiante como inactivo y cierra su asignacion de
   * tutor vigente (queda en el historial). No borra nada: evaluaciones,
   * alertas, intervenciones e inscripciones se conservan.
   */
  async darDeBaja(
    usuario: UsuarioAutenticado,
    id: number,
  ): Promise<EstudianteDetalleDto> {
    await this.escribir(async (tx) => {
      const actual = await this.bloquear(tx, id);
      if (!actual.activo) throw new ConflictException(MENSAJES.yaDadoDeBaja);
      await this.cerrarAsignacionVigente(tx, id);
      await tx.estudiante.update({
        where: { id },
        data: { activo: false, tutorId: null },
      });
    });
    return this.obtener(usuario, id);
  }

  /** Reactiva a un estudiante dado de baja, sin tutor (se asigna despues). */
  async reactivar(
    usuario: UsuarioAutenticado,
    id: number,
  ): Promise<EstudianteDetalleDto> {
    await this.escribir(async (tx) => {
      const actual = await this.bloquear(tx, id);
      if (actual.activo) throw new ConflictException(MENSAJES.yaActivo);
      await tx.estudiante.update({ where: { id }, data: { activo: true } });
    });
    return this.obtener(usuario, id);
  }

  /**
   * Asigna, cambia o quita (tutorId = null) el tutor. Cierra la asignacion
   * vigente y abre una nueva en el historial, todo en una transaccion. Si el
   * tutor no cambia, no se registra nada.
   */
  async asignarTutor(
    usuario: UsuarioAutenticado,
    id: number,
    dto: AsignarTutorDto,
  ): Promise<EstudianteDetalleDto> {
    await this.escribir(async (tx) => {
      const actual = await this.bloquear(tx, id);
      if (!actual.activo) throw new ConflictException(MENSAJES.dadoDeBaja);
      if (dto.tutorId === actual.tutorId) return;
      if (dto.tutorId !== null) await this.validarTutor(tx, dto.tutorId);

      await this.cerrarAsignacionVigente(tx, id);
      if (dto.tutorId !== null) {
        await tx.asignacionTutor.create({
          data: {
            estudianteId: id,
            tutorId: dto.tutorId,
            asignadoPorId: usuario.id,
            motivo: dto.motivo ?? null,
          },
        });
      }
      await tx.estudiante.update({
        where: { id },
        data: { tutorId: dto.tutorId },
      });
    });
    return this.obtener(usuario, id);
  }

  // ─────────────────────────────── Auxiliares ──────────────────────────────

  /**
   * Ejecuta una escritura en una transaccion y traduce las violaciones de
   * integridad de la base (carreras entre peticiones concurrentes) a errores
   * HTTP sin exponer el mensaje original de PostgreSQL.
   */
  private async escribir<T>(operacion: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(operacion);
    } catch (error) {
      const indice = indiceUnicoViolado(error);
      if (indice !== null) {
        throw new ConflictException(
          indice.includes('correo')
            ? MENSAJES.correoDuplicado
            : indice.includes('matricula')
              ? MENSAJES.matriculaDuplicada
              : MENSAJES.conflictoConcurrente,
        );
      }
      if (esViolacionDeRegla(error) || esViolacionDeReferencia(error)) {
        throw new ConflictException(MENSAJES.conflictoConcurrente);
      }
      throw error;
    }
  }

  /** Bloquea la fila del estudiante hasta el fin de la transaccion. */
  private async bloquear(tx: Tx, id: number) {
    const filas = await tx.$queryRaw<
      { activo: boolean; tutorId: number | null; carreraId: number }[]
    >`
      SELECT "activo", "tutor_id" AS "tutorId", "carrera_id" AS "carreraId"
      FROM "estudiantes" WHERE "id" = ${id} FOR UPDATE`;
    const fila = filas[0];
    if (!fila) throw new NotFoundException(MENSAJES.noEncontrado);
    return fila;
  }

  private async cerrarAsignacionVigente(
    tx: Tx,
    estudianteId: number,
  ): Promise<void> {
    await tx.asignacionTutor.updateMany({
      where: { estudianteId, fechaFin: null },
      data: { fechaFin: new Date() },
    });
  }

  private async validarCarrera(tx: Tx, carreraId: number): Promise<void> {
    const carrera = await tx.carrera.findUnique({
      where: { id: carreraId },
      select: { activo: true },
    });
    if (!carrera) throw new BadRequestException(MENSAJES.carreraInexistente);
    if (!carrera.activo)
      throw new BadRequestException(MENSAJES.carreraInactiva);
  }

  private async validarTutor(tx: Tx, tutorId: number): Promise<void> {
    const tutor = await tx.usuario.findUnique({
      where: { id: tutorId },
      select: { rol: true, activo: true },
    });
    if (!tutor) throw new BadRequestException(MENSAJES.tutorInexistente);
    if (tutor.rol !== Rol.TUTOR)
      throw new BadRequestException(MENSAJES.tutorSinRol);
    if (!tutor.activo) throw new BadRequestException(MENSAJES.tutorInactivo);
  }

  private async validarUnicos(
    tx: Tx,
    datos: {
      matricula?: string;
      correoInstitucional?: string | null;
      excluirId?: number;
    },
  ): Promise<void> {
    const excluir =
      datos.excluirId !== undefined ? { NOT: { id: datos.excluirId } } : {};
    if (datos.matricula !== undefined) {
      const existe = await tx.estudiante.findFirst({
        where: { matricula: datos.matricula, ...excluir },
        select: { id: true },
      });
      if (existe) throw new ConflictException(MENSAJES.matriculaDuplicada);
    }
    if (datos.correoInstitucional) {
      const existe = await tx.estudiante.findFirst({
        where: { correoInstitucional: datos.correoInstitucional, ...excluir },
        select: { id: true },
      });
      if (existe) throw new ConflictException(MENSAJES.correoDuplicado);
    }
  }
}
