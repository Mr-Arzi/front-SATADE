import { registerAs, type ConfigType } from '@nestjs/config';
import { Environment } from './env.validation.js';

/**
 * Conexion a PostgreSQL. En NODE_ENV=test se usa TEST_DATABASE_URL y nunca
 * DATABASE_URL, para que ninguna prueba toque la base de desarrollo.
 */
const databaseConfig = registerAs('database', () => ({
  url:
    process.env.NODE_ENV === Environment.Test
      ? process.env.TEST_DATABASE_URL
      : process.env.DATABASE_URL,
}));

export default databaseConfig;
export type DatabaseConfig = ConfigType<typeof databaseConfig>;
