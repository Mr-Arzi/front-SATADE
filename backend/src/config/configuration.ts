import { registerAs, type ConfigType } from '@nestjs/config';
import { Environment } from './env.validation.js';

/** Identidad del servicio (no son secretos ni dependen del entorno). */
export const APP_NAME = 'SATADE API';
export const APP_VERSION = '1.0.0';

/** Contratos publicos de la API: los consume el frontend Angular. */
export const API_PREFIX = 'api/v1';
export const SWAGGER_PATH = 'api/docs';

const DEFAULT_PORT = 3000;
const DEFAULT_CORS_ORIGINS = ['http://localhost:4200'];
const DEFAULT_THROTTLE_TTL_MS = 60_000;
const DEFAULT_THROTTLE_LIMIT = 100;

function toInt(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  return Number.parseInt(value, 10);
}

function toList(value: string | undefined, fallback: string[]): string[] {
  if (value === undefined || value.trim() === '') return fallback;
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/**
 * Configuracion de la aplicacion, construida a partir de variables de entorno
 * ya validadas por `validateEnv`. Se inyecta con `@Inject(appConfig.KEY)`.
 */
const appConfig = registerAs('app', () => {
  const environment =
    (process.env.NODE_ENV as Environment | undefined) ??
    Environment.Development;

  return {
    name: APP_NAME,
    version: APP_VERSION,
    environment,
    port: toInt(process.env.PORT, DEFAULT_PORT),
    apiPrefix: API_PREFIX,
    corsOrigins: toList(process.env.CORS_ORIGINS, DEFAULT_CORS_ORIGINS),
    throttle: {
      ttlMs: toInt(process.env.THROTTLE_TTL_MS, DEFAULT_THROTTLE_TTL_MS),
      limit: toInt(process.env.THROTTLE_LIMIT, DEFAULT_THROTTLE_LIMIT),
    },
    swagger: {
      // Activa por defecto salvo en produccion; SWAGGER_ENABLED lo sobrescribe.
      enabled:
        process.env.SWAGGER_ENABLED !== undefined
          ? process.env.SWAGGER_ENABLED === 'true'
          : environment !== Environment.Production,
      path: SWAGGER_PATH,
    },
  };
});

export default appConfig;
export type AppConfig = ConfigType<typeof appConfig>;
