import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';

/**
 * Hash de contrasenas con Argon2id (parametros por defecto de la libreria:
 * m=64 MiB, t=3, p=4), por encima del minimo recomendado por OWASP.
 * Modulo sin dependencias de NestJS: lo usan la API y el CLI de cuentas.
 */
export const OPCIONES_ARGON2 = {
  type: argon2.argon2id,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 4,
} as const;

export const CONTRASENA_MIN = 12;
export const CONTRASENA_MAX = 128;

export function hashContrasena(contrasena: string): Promise<string> {
  return argon2.hash(contrasena, OPCIONES_ARGON2);
}

let hashFicticio: Promise<string> | undefined;
/** Hash de una contrasena aleatoria, para igualar el tiempo de respuesta. */
function obtenerHashFicticio(): Promise<string> {
  hashFicticio ??= hashContrasena(randomBytes(32).toString('base64'));
  return hashFicticio;
}

/**
 * Verifica una contrasena contra un hash. Si no hay hash utilizable (usuario
 * inexistente o cuenta bloqueada, p. ej. "!bloqueado-sin-contrasena"), se
 * verifica igualmente contra un hash ficticio para que el tiempo de respuesta
 * no revele si el correo existe, y se devuelve `false`.
 */
export async function verificarContrasena(
  hash: string | null | undefined,
  contrasena: string,
): Promise<boolean> {
  const utilizable = typeof hash === 'string' && hash.startsWith('$argon2');
  const objetivo = utilizable ? hash : await obtenerHashFicticio();
  try {
    const coincide = await argon2.verify(objetivo, contrasena);
    return utilizable && coincide;
  } catch {
    return false;
  }
}

/** Indica si el hash se creo con parametros distintos a los actuales. */
export function necesitaRehash(hash: string): boolean {
  try {
    return argon2.needsRehash(hash, OPCIONES_ARGON2);
  } catch {
    return false;
  }
}

/**
 * Politica de contrasenas. Devuelve la lista de incumplimientos (vacia si es
 * valida). Los mensajes nunca incluyen la contrasena.
 */
export function validarPoliticaContrasena(
  contrasena: string,
  correo: string,
): string[] {
  const problemas: string[] = [];
  if (contrasena.length < CONTRASENA_MIN) {
    problemas.push(`Debe tener al menos ${CONTRASENA_MIN} caracteres.`);
  }
  if (contrasena.length > CONTRASENA_MAX) {
    problemas.push(`Debe tener como maximo ${CONTRASENA_MAX} caracteres.`);
  }
  if (contrasena.trim().length === 0) {
    problemas.push('No puede estar formada solo por espacios.');
  }
  const local = correo.trim().toLowerCase().split('@')[0] ?? '';
  if (local.length >= 4 && contrasena.toLowerCase().includes(local)) {
    problemas.push('No puede contener el nombre de usuario del correo.');
  }
  return problemas;
}
