import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../models';

/**
 * Convierte un error HTTP de la API en un mensaje para el usuario.
 * - 400/404/409: el backend ya responde mensajes en español pensados para el
 *   usuario (p. ej. "Ya existe un estudiante con esa matrícula").
 * - 401 lo gestiona el interceptor (cierra la sesión).
 * - Errores 5xx o desconocidos: mensaje genérico (`porDefecto`).
 */
export function mensajeDeError(error: unknown, porDefecto: string): string {
  if (!(error instanceof HttpErrorResponse)) {
    return porDefecto;
  }

  switch (error.status) {
    case 0:
      return 'No se pudo conectar con el servidor. Verifica tu conexion e intenta de nuevo.';
    case 401:
      return 'Tu sesion expiro. Inicia sesion nuevamente.';
    case 403:
      return 'No tienes permisos para realizar esta operacion.';
    case 429:
      return 'Demasiadas solicitudes. Espera un momento e intenta de nuevo.';
    case 400:
    case 404:
    case 409:
      return mensajeDelServidor(error) ?? porDefecto;
    default:
      return porDefecto;
  }
}

function mensajeDelServidor(error: HttpErrorResponse): string | null {
  const cuerpo = error.error as Partial<ApiError> | null;
  const mensaje = cuerpo?.message;
  if (Array.isArray(mensaje)) {
    return mensaje.length ? mensaje.join('. ') : null;
  }
  return typeof mensaje === 'string' && mensaje ? mensaje : null;
}
