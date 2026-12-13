import { ConflictException } from '@nestjs/common';
import {
  esViolacionDeReferencia,
  esViolacionDeRegla,
  indiceUnicoViolado,
} from '../database/errores-prisma.js';
import type { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

export type Tx = Prisma.TransactionClient;

/**
 * Ejecuta una escritura en una transaccion. Si la base de datos rechaza la
 * operacion (indice unico, CHECK, trigger o clave foranea) por una carrera
 * entre peticiones concurrentes, responde 409 con un mensaje generico: nunca
 * se devuelve el error original, que puede incluir datos personales.
 */
export async function transaccion<T>(
  prisma: PrismaService,
  operacion: (tx: Tx) => Promise<T>,
  mensajeConflicto: string,
): Promise<T> {
  try {
    return await prisma.$transaction(operacion);
  } catch (error) {
    if (
      indiceUnicoViolado(error) !== null ||
      esViolacionDeRegla(error) ||
      esViolacionDeReferencia(error)
    ) {
      throw new ConflictException(mensajeConflicto);
    }
    throw error;
  }
}

/** Referencia minima del estudiante incluida en alertas e intervenciones. */
export const SELECCION_ESTUDIANTE_REF = {
  id: true,
  matricula: true,
  nombre: true,
  grupo: true,
  activo: true,
  carrera: { select: { id: true, nombre: true } },
} satisfies Prisma.EstudianteSelect;

export const SELECCION_USUARIO_REF = {
  select: { id: true, nombre: true },
} as const;
