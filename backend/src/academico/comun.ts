import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import {
  esViolacionDeReferencia,
  esViolacionDeRegla,
  indiceUnicoViolado,
} from '../database/errores-prisma.js';
import type { PrismaService } from '../database/prisma.service.js';
import { EstudiantesService } from '../estudiantes/estudiantes.service.js';
import {
  EstadoInscripcion,
  EstadoPeriodo,
  type Prisma,
  Rol,
} from '../generated/prisma/client.js';

export type Tx = Prisma.TransactionClient;

export const MENSAJES = {
  periodoNoEncontrado: 'Periodo académico no encontrado',
  inscripcionNoEncontrada: 'Inscripción no encontrada',
  calificacionNoEncontrada: 'Calificación no encontrada',
  asistenciaNoEncontrada: 'Asistencia no encontrada',
  estudianteNoEncontrado: 'Estudiante no encontrado',
  claveDuplicada: 'Ya existe un periodo con esa clave',
  inscripcionDuplicada:
    'El estudiante ya está inscrito en esa materia en ese periodo',
  evaluacionDuplicada:
    'Ya existe una calificación para esa evaluación (tipo y número) en la inscripción',
  nombreEvaluacionDuplicado:
    'Ya existe una evaluación con ese nombre en la inscripción',
  asistenciaDuplicada:
    'Ya existe un registro de asistencia para esa fecha y sesión',
  fechasPeriodo:
    'La fecha de inicio debe ser anterior a la fecha de finalización',
  conflictoConcurrente:
    'La operación entra en conflicto con las reglas de integridad académica; recargue los datos e inténtelo de nuevo',
  sinCambios: 'No se indicó ningún cambio',
  correccionSoloAdmin:
    'El periodo o la inscripción ya están cerrados: solo el ADMINISTRADOR puede hacer correcciones',
  motivoObligatorio: 'El motivo es obligatorio para esta operación',
  registroNoVigente:
    'Solo se registran calificaciones y asistencias nuevas en inscripciones CURSANDO, de un periodo EN_CURSO y de un estudiante activo',
} as const;

/** Inscripciones visibles para el usuario: las de sus estudiantes (mismo alcance que el modulo de estudiantes). */
export function alcanceInscripcion(
  usuario: UsuarioAutenticado,
): Prisma.InscripcionWhereInput {
  return { estudiante: EstudiantesService.alcance(usuario) };
}

export const esAdministrador = (usuario: UsuarioAutenticado) =>
  usuario.rol === Rol.ADMINISTRADOR;

// ───────────────────────────── Fechas y numeros ────────────────────────────

/** 'AAAA-MM-DD' -> Date (UTC, columna DATE). */
export function aFecha(valor: string): Date {
  return new Date(`${valor}T00:00:00.000Z`);
}

export function textoFecha(valor: Date): string;
export function textoFecha(valor: Date | null): string | null;
export function textoFecha(valor: Date | null): string | null {
  return valor ? valor.toISOString().slice(0, 10) : null;
}

/** 'HH:MM' -> Date (columna TIME). */
export function aHora(valor: string): Date {
  return new Date(`1970-01-01T${valor}:00.000Z`);
}

export function textoHora(valor: Date | null): string | null {
  return valor ? valor.toISOString().slice(11, 16) : null;
}

export function hoy(): Date {
  return aFecha(new Date().toISOString().slice(0, 10));
}

/** Decimal de Prisma (DECIMAL(6,2)) -> number. */
export function num(valor: Prisma.Decimal): number;
export function num(valor: Prisma.Decimal | null): number | null;
export function num(valor: Prisma.Decimal | null): number | null {
  return valor === null ? null : Number(valor);
}

// ────────────────────────────── Contexto de una inscripcion ────────────────

export interface ContextoInscripcion {
  id: number;
  estado: EstadoInscripcion;
  estudianteId: number;
  estudianteActivo: boolean;
  periodoId: number;
  periodoEstado: EstadoPeriodo;
  fechaInicio: Date;
  fechaFin: Date;
}

/**
 * Lee y bloquea la inscripcion (y su periodo para lectura) hasta el fin de la
 * transaccion: los cambios concurrentes de estado esperan.
 */
export async function bloquearInscripcion(
  tx: Tx,
  inscripcionId: number,
  modo: 'UPDATE' | 'SHARE',
): Promise<ContextoInscripcion> {
  const filas = await tx.$queryRawUnsafe<ContextoInscripcion[]>(
    `SELECT i."id", i."estado"::text AS "estado", i."estudiante_id" AS "estudianteId",
            e."activo" AS "estudianteActivo", i."periodo_id" AS "periodoId",
            p."estado"::text AS "periodoEstado", p."fecha_inicio" AS "fechaInicio", p."fecha_fin" AS "fechaFin"
       FROM "inscripciones" i
       JOIN "periodos_academicos" p ON p."id" = i."periodo_id"
       JOIN "estudiantes" e ON e."id" = i."estudiante_id"
      WHERE i."id" = $1
      FOR ${modo === 'UPDATE' ? 'UPDATE' : 'SHARE'} OF i FOR SHARE OF p`,
    inscripcionId,
  );
  const fila = filas[0];
  if (!fila) throw new NotFoundException(MENSAJES.inscripcionNoEncontrada);
  return fila;
}

/** Inscripcion CURSANDO, periodo EN_CURSO y estudiante activo. */
export function esVigente(ctx: ContextoInscripcion): boolean {
  return (
    ctx.estado === EstadoInscripcion.CURSANDO &&
    ctx.periodoEstado === EstadoPeriodo.EN_CURSO &&
    ctx.estudianteActivo
  );
}

/**
 * Edicion de un registro existente (calificacion o asistencia). Si la
 * inscripcion esta vigente, es una edicion normal (ADMIN o COORD). Si no, es
 * una correccion administrativa: solo ADMINISTRADOR (decision del Bloque 6).
 * Devuelve si la operacion es una correccion administrativa.
 */
export function exigirPermisoDeEdicion(
  usuario: UsuarioAutenticado,
  ctx: ContextoInscripcion,
): boolean {
  if (esVigente(ctx)) return false;
  if (!esAdministrador(usuario))
    throw new ForbiddenException(MENSAJES.correccionSoloAdmin);
  return true;
}

/** Diferencias { campo: { antes, despues } } entre el estado actual y los cambios pedidos. */
export function diferencias(
  actual: Record<string, unknown>,
  cambios: Record<string, unknown>,
): Record<string, { antes: unknown; despues: unknown }> {
  const resultado: Record<string, { antes: unknown; despues: unknown }> = {};
  for (const [campo, despues] of Object.entries(cambios)) {
    if (despues === undefined) continue;
    const antes = actual[campo] ?? null;
    if (JSON.stringify(antes) !== JSON.stringify(despues))
      resultado[campo] = { antes, despues };
  }
  return resultado;
}

// ───────────────────────────── Transacciones ───────────────────────────────

const MENSAJES_POR_INDICE: Array<[string, string]> = [
  ['periodos_academicos_clave', MENSAJES.claveDuplicada],
  [
    'inscripciones_estudiante_id_materia_id_periodo_id',
    MENSAJES.inscripcionDuplicada,
  ],
  ['calificaciones_inscripcion_id_tipo_numero', MENSAJES.evaluacionDuplicada],
  ['calificaciones_inscripcion_id_nombre', MENSAJES.nombreEvaluacionDuplicado],
  [
    'asistencias_inscripcion_id_fecha_numero_sesion',
    MENSAJES.asistenciaDuplicada,
  ],
];

/**
 * Ejecuta una escritura en una transaccion y traduce las violaciones de
 * integridad de PostgreSQL (incluidas las de peticiones concurrentes) a 409,
 * sin exponer el mensaje original de la base de datos.
 */
export async function escribir<T>(
  prisma: PrismaService,
  operacion: (tx: Tx) => Promise<T>,
): Promise<T> {
  try {
    return await prisma.$transaction(operacion, { timeout: 15_000 });
  } catch (error) {
    const indice = indiceUnicoViolado(error);
    if (indice !== null) {
      const mensaje = MENSAJES_POR_INDICE.find(([prefijo]) =>
        indice.startsWith(prefijo),
      )?.[1];
      throw new ConflictException(mensaje ?? MENSAJES.conflictoConcurrente);
    }
    if (esViolacionDeRegla(error) || esViolacionDeReferencia(error)) {
      throw new ConflictException(MENSAJES.conflictoConcurrente);
    }
    throw error;
  }
}

export function exigirMotivo(motivo: string | undefined): string {
  if (!motivo || motivo.trim() === '')
    throw new BadRequestException(MENSAJES.motivoObligatorio);
  return motivo.trim();
}
