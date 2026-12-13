import { randomBytes } from 'node:crypto';
import {
  hashContrasena,
  validarPoliticaContrasena,
} from '../auth/contrasenas.js';
import type { PrismaClient, Rol } from '../generated/prisma/client.js';

/**
 * Operaciones de cuentas para el CLI de administracion (`src/cli/usuarios.ts`).
 * Sin NestJS: reciben el cliente de Prisma. Nunca registran la contrasena.
 */
export class ErrorCuenta extends Error {}

function normalizarCorreo(correo: string): string {
  return correo.trim().toLowerCase();
}

function exigirPolitica(contrasena: string, correo: string): void {
  const problemas = validarPoliticaContrasena(contrasena, correo);
  if (problemas.length > 0) {
    throw new ErrorCuenta(
      `La contraseña no cumple la política: ${problemas.join(' ')}`,
    );
  }
}

/**
 * Establece (o restablece) la contrasena de una cuenta existente. Registra la
 * fecha del cambio, lo que invalida todos los tokens emitidos antes.
 */
export async function establecerContrasena(
  prisma: PrismaClient,
  correo: string,
  contrasena: string,
): Promise<{ id: number; correo: string; activo: boolean }> {
  const correoNormalizado = normalizarCorreo(correo);
  exigirPolitica(contrasena, correoNormalizado);

  const usuario = await prisma.usuario.findUnique({
    where: { correo: correoNormalizado },
    select: { id: true },
  });
  if (!usuario)
    throw new ErrorCuenta(
      `No existe un usuario con el correo ${correoNormalizado}.`,
    );

  return prisma.usuario.update({
    where: { id: usuario.id },
    data: {
      passwordHash: await hashContrasena(contrasena),
      credencialesActualizadasEn: new Date(),
    },
    select: { id: true, correo: true, activo: true },
  });
}

/** Crea una cuenta nueva con su contrasena inicial (p. ej. el primer administrador). */
export async function crearUsuario(
  prisma: PrismaClient,
  datos: { nombre: string; correo: string; rol: Rol },
  contrasena: string,
): Promise<{ id: number; correo: string; rol: Rol }> {
  const correo = normalizarCorreo(datos.correo);
  const nombre = datos.nombre.trim();
  if (nombre.length < 3)
    throw new ErrorCuenta('El nombre debe tener al menos 3 caracteres.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo))
    throw new ErrorCuenta('El correo no es válido.');
  exigirPolitica(contrasena, correo);

  if (
    await prisma.usuario.findUnique({ where: { correo }, select: { id: true } })
  ) {
    throw new ErrorCuenta(`Ya existe un usuario con el correo ${correo}.`);
  }
  return prisma.usuario.create({
    data: {
      nombre,
      correo,
      rol: datos.rol,
      passwordHash: await hashContrasena(contrasena),
      credencialesActualizadasEn: new Date(),
    },
    select: { id: true, correo: true, rol: true },
  });
}

// ─────────────────────────── Cuentas de demostracion ───────────────────────

/**
 * Cuentas del seed que se habilitan en una instalacion de demostracion
 * (Docker). Hector y Sofia existen pero quedan sin contrasena.
 */
export const CUENTAS_DEMO = [
  'coordinacion@universidad.example',
  'admin@universidad.example',
  'laura.mendez@universidad.example',
] as const;

/** Contrasena aleatoria de 24 caracteres (144 bits), distinta en cada instalacion. */
export function generarContrasenaAleatoria(correo: string): string {
  for (;;) {
    const contrasena = randomBytes(18).toString('base64url');
    if (validarPoliticaContrasena(contrasena, correo).length === 0)
      return contrasena;
  }
}

export interface CuentaDemo {
  correo: string;
  nombre: string;
  rol: Rol;
  /** Contrasena generada en esta ejecucion; null si no se cambio. */
  contrasena: string | null;
  estado: 'GENERADA' | 'CONSERVADA' | 'NO_EXISTE' | 'INACTIVA';
}

/**
 * Habilita las cuentas de demostracion con contrasenas aleatorias.
 * - `regenerar = false` (primer arranque): solo las cuentas sin contrasena
 *   utilizable; las que ya tienen una se conservan.
 * - `regenerar = true`: genera contrasenas nuevas para todas (invalida las
 *   sesiones abiertas de esas cuentas).
 * Nunca hay contrasenas fijas: el resultado se muestra una sola vez y en la
 * base solo queda el hash.
 */
export async function habilitarCuentasDemo(
  prisma: PrismaClient,
  opciones: { regenerar: boolean; correos?: readonly string[] },
): Promise<CuentaDemo[]> {
  const resultado: CuentaDemo[] = [];
  for (const correo of opciones.correos ?? CUENTAS_DEMO) {
    const usuario = await prisma.usuario.findUnique({
      where: { correo },
      select: { nombre: true, rol: true, activo: true, passwordHash: true },
    });
    if (!usuario) {
      resultado.push({
        correo,
        nombre: '',
        rol: 'TUTOR' as Rol,
        contrasena: null,
        estado: 'NO_EXISTE',
      });
      continue;
    }
    const base = { correo, nombre: usuario.nombre, rol: usuario.rol };
    if (!usuario.activo) {
      resultado.push({ ...base, contrasena: null, estado: 'INACTIVA' });
      continue;
    }
    const tieneContrasena = usuario.passwordHash.startsWith('$argon2');
    if (tieneContrasena && !opciones.regenerar) {
      resultado.push({ ...base, contrasena: null, estado: 'CONSERVADA' });
      continue;
    }
    const contrasena = generarContrasenaAleatoria(correo);
    await establecerContrasena(prisma, correo, contrasena);
    resultado.push({ ...base, contrasena, estado: 'GENERADA' });
  }
  return resultado;
}
