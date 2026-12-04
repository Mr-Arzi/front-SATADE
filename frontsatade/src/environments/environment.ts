// Configuración por defecto (build de producción).
// Ajuste `apiUrl` a la URL pública del backend antes de desplegar (ver README).
export const environment = {
  production: true,
  /** Base de la API de SATADE (NestJS): puerto 3000 y prefijo global `api/v1`. */
  apiUrl: 'http://localhost:3000/api/v1',
};
