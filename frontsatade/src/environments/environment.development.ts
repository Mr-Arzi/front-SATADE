// Configuración de desarrollo local (`ng serve` / `ng build --configuration development`).
// Sustituye a environment.ts mediante `fileReplacements` en angular.json.
export const environment = {
  production: false,
  /** Backend local: backend/src/config/configuration.ts (PORT=3000, API_PREFIX='api/v1'). */
  apiUrl: 'http://localhost:3000/api/v1',
};
