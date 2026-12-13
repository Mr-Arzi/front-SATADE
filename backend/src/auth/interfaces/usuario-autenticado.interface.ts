import type { Rol } from '../../generated/prisma/client.js';

/** Usuario adjunto a la peticion (`request.user`) tras validar el JWT. */
export interface UsuarioAutenticado {
  id: number;
  nombre: string;
  correo: string;
  /** Rol actual leido de la base de datos (no del token). */
  rol: Rol;
}

/** Contenido del JWT. Solo el identificador: el rol se consulta en cada peticion. */
export interface JwtPayload {
  sub: string;
  iat?: number;
  exp?: number;
}
