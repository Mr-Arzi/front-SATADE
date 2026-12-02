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
