import { Rol } from '../models';

/** Simula una sesión iniciada (mismas claves que AuthService). Solo para pruebas. */
export function iniciarSesionDePrueba(rol: Rol): void {
  localStorage.setItem('satade_token', 'token-de-prueba');
  localStorage.setItem('satade_expira', String(Date.now() + 3600_000));
  localStorage.setItem(
    'satade_usuario',
    JSON.stringify({ id: 9, nombre: 'Usuario Prueba', correo: 'u@x.mx', rol, iniciales: 'UP' })
  );
}

export function cerrarSesionDePrueba(): void {
  localStorage.removeItem('satade_token');
  localStorage.removeItem('satade_expira');
  localStorage.removeItem('satade_usuario');
}

/** Página vacía con la forma de la respuesta paginada del backend. */
export function paginaVacia() {
  return { data: [], meta: { total: 0, page: 1, limit: 10, totalPages: 0 } };
}

/**
 * Responde la consulta de notificaciones del encabezado
 * (GET /alertas?estado=ABIERTA&limit=5) que hace cada pantalla al cargar.
 */
export function atenderNotificaciones(
  http: import('@angular/common/http/testing').HttpTestingController,
  apiUrl: string,
  respuesta: object = paginaVacia()
): void {
  http
    .match((r) => r.url === `${apiUrl}/alertas` && r.params.get('estado') === 'ABIERTA' && r.params.get('limit') === '5')
    .forEach((req) => req.flush(respuesta));
}
