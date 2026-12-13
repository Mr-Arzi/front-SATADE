import 'reflect-metadata';
import { plainToInstance, Type } from 'class-transformer';
import { duracionEnSegundos } from './duracion.js';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export enum Environment {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

/**
 * Variables de entorno admitidas por la API. Todas son opcionales porque
 * `configuration.ts` define valores por defecto seguros para desarrollo.
 */
class EnvironmentVariables {
  @IsOptional()
  @IsEnum(Environment)
  NODE_ENV?: Environment;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT?: number;

  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  THROTTLE_TTL_MS?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  THROTTLE_LIMIT?: number;

  @IsOptional()
  @IsIn(['true', 'false'])
  SWAGGER_ENABLED?: string;

  @IsOptional()
  @IsString()
  DATABASE_URL?: string;

  @IsOptional()
  @IsString()
  TEST_DATABASE_URL?: string;

  @IsOptional()
  @IsString()
  JWT_SECRET?: string;

  @IsOptional()
  @IsString()
  JWT_EXPIRES_IN?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  AUTH_LOGIN_LIMIT?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  AUTH_LOGIN_TTL_MS?: number;
}

const JWT_SECRET_MIN_LENGTH = 32;
const JWT_EXPIRES_MIN_SECONDS = 60;
const JWT_EXPIRES_MAX_SECONDS = 24 * 3600;

/** Nunca incluye el valor del secreto en los mensajes. */
function validateJwt(
  secret: string | undefined,
  expiresIn: string | undefined,
): string[] {
  const problems: string[] = [];
  if (secret === undefined || secret.trim() === '') {
    problems.push(
      'JWT_SECRET es obligatoria (genere una con: openssl rand -base64 48)',
    );
  } else if (secret.length < JWT_SECRET_MIN_LENGTH) {
    problems.push(
      `JWT_SECRET debe tener al menos ${JWT_SECRET_MIN_LENGTH} caracteres`,
    );
  } else if (/CAMBIE/i.test(secret)) {
    problems.push(
      'JWT_SECRET conserva el valor de ejemplo de .env.example; genere uno propio',
    );
  }

  if (expiresIn !== undefined && expiresIn.trim() !== '') {
    const seconds = duracionEnSegundos(expiresIn);
    if (seconds === null) {
      problems.push(
        'JWT_EXPIRES_IN debe tener el formato 90s, 30m, 8h, 1d o un numero de segundos',
      );
    } else if (
      seconds < JWT_EXPIRES_MIN_SECONDS ||
      seconds > JWT_EXPIRES_MAX_SECONDS
    ) {
      problems.push(
        'JWT_EXPIRES_IN debe estar entre 1 minuto y 24 horas (no hay refresh tokens)',
      );
    }
  }
  return problems;
}

const POSTGRES_PROTOCOLS = ['postgresql:', 'postgres:'];

function validateDatabaseUrl(
  name: 'DATABASE_URL' | 'TEST_DATABASE_URL',
  value: string | undefined,
  required: boolean,
): string[] {
  if (value === undefined || value.trim() === '') {
    return required ? [`${name} es obligatoria`] : [];
  }
  try {
    const url = new URL(value);
    if (!POSTGRES_PROTOCOLS.includes(url.protocol) || url.pathname.length < 2) {
      return [
        `${name} debe ser una URL postgresql://usuario:clave@host:puerto/base`,
      ];
    }
  } catch {
    // No se incluye el valor en el mensaje: puede contener la contrasena.
    return [`${name} no es una URL valida`];
  }
  return [];
}

function validateCorsOrigins(value: string | undefined): string[] {
  if (value === undefined) return [];
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => {
      if (origin === '*') return true;
      try {
        const url = new URL(origin);
        return (
          !['http:', 'https:'].includes(url.protocol) || url.origin !== origin
        );
      } catch {
        return true;
      }
    })
    .map((origin) => `CORS_ORIGINS contiene un origen no valido: "${origin}"`);
}

/**
 * Valida las variables de entorno al iniciar. Si alguna es incorrecta, la
 * aplicacion no arranca y se informa de todos los problemas a la vez.
 * Devuelve la configuracion original sin alterarla; la conversion de tipos
 * se realiza en `configuration.ts`.
 */
export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const env = plainToInstance(EnvironmentVariables, config);
  const problems = validateSync(env, { skipMissingProperties: false }).flatMap(
    (error) => Object.values(error.constraints ?? {}),
  );
  problems.push(...validateCorsOrigins(env.CORS_ORIGINS));

  // Fuera de las pruebas la API necesita su base de datos. En pruebas se usa
  // exclusivamente TEST_DATABASE_URL (nunca la base de desarrollo); es opcional
  // porque las pruebas unitarias y e2e no consultan la base.
  const isTest = env.NODE_ENV === Environment.Test;
  problems.push(
    ...validateDatabaseUrl('DATABASE_URL', env.DATABASE_URL, !isTest),
    ...validateDatabaseUrl('TEST_DATABASE_URL', env.TEST_DATABASE_URL, false),
    ...validateJwt(env.JWT_SECRET, env.JWT_EXPIRES_IN),
  );

  if (problems.length > 0) {
    throw new Error(
      `Configuracion de entorno no valida:\n - ${problems.join('\n - ')}`,
    );
  }
  return config;
}
