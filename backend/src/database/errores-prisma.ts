/**
 * Clasificacion de errores de Prisma 7 (adaptador @prisma/adapter-pg).
 *
 * Los servicios validan antes de escribir para dar mensajes claros; estas
 * funciones cubren el caso de una carrera entre peticiones concurrentes, en
 * el que la ultima palabra la tiene la base de datos. Nunca devuelva al
 * cliente el mensaje original: puede incluir la fila completa con datos
 * personales.
 */
interface ErrorPrisma {
  code?: string;
  meta?: {
    driverAdapterError?: {
      cause?: {
        originalCode?: string;
        originalMessage?: string;
        constraint?: { index?: string; fields?: string[] };
      };
    };
  };
}

const causa = (error: unknown) =>
  (error as ErrorPrisma | null)?.meta?.driverAdapterError?.cause;

/** Nombre del indice unico violado (P2002), o null si es otro error. */
export function indiceUnicoViolado(error: unknown): string | null {
  if ((error as ErrorPrisma | null)?.code !== 'P2002') return null;
  return causa(error)?.constraint?.index ?? '';
}

/** Violacion de CHECK o de un trigger de integridad (SQLSTATE 23514). */
export function esViolacionDeRegla(error: unknown): boolean {
  return causa(error)?.originalCode === '23514';
}

/** Violacion de clave foranea (P2003 / SQLSTATE 23503). */
export function esViolacionDeReferencia(error: unknown): boolean {
  return (
    (error as ErrorPrisma | null)?.code === 'P2003' ||
    causa(error)?.originalCode === '23503'
  );
}
