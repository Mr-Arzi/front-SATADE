import { SetMetadata } from '@nestjs/common';
import type { Rol } from '../../generated/prisma/client.js';

export const ROLES_PERMITIDOS = 'satade:roles';

/**
 * Restringe una ruta (o controlador) a los roles indicados. Sin este
 * decorador, la ruta admite a cualquier usuario autenticado. La autorizacion
 * sobre datos concretos (p. ej. estudiantes de un tutor) se aplica ademas en
 * los servicios y consultas.
 */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES_PERMITIDOS, roles);
