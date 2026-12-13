import { registerAs, type ConfigType } from '@nestjs/config';
import { duracionEnSegundos } from './duracion.js';

export const JWT_ISSUER = 'satade-api';
export const JWT_AUDIENCE = 'satade-web';
export const JWT_ALGORITHM = 'HS256';

const DEFAULT_EXPIRES_IN = '8h';
const DEFAULT_LOGIN_LIMIT = 5;
const DEFAULT_LOGIN_TTL_MS = 60_000;

/**
 * Configuracion de autenticacion, construida a partir de variables ya
 * validadas por `validateEnv`. El secreto nunca se registra en logs.
 */
const authConfig = registerAs('auth', () => {
  const expiresIn = process.env.JWT_EXPIRES_IN?.trim() || DEFAULT_EXPIRES_IN;
  return {
    jwtSecret: process.env.JWT_SECRET ?? '',
    /** Vigencia del access token, en segundos. */
    jwtExpiresInSeconds: duracionEnSegundos(expiresIn) ?? 8 * 3600,
    loginLimit: Number(process.env.AUTH_LOGIN_LIMIT ?? DEFAULT_LOGIN_LIMIT),
    loginTtlMs: Number(process.env.AUTH_LOGIN_TTL_MS ?? DEFAULT_LOGIN_TTL_MS),
  };
});

export default authConfig;
export type AuthConfig = ConfigType<typeof authConfig>;
