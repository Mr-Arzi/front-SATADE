// Obtiene y valida la URL de la base de pruebas. Compartido por global-setup
// (JavaScript) y por las pruebas (TypeScript).
import { existsSync } from 'node:fs';

export function testDatabaseUrl() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const value = process.env.TEST_DATABASE_URL;
  if (!value) {
    throw new Error(
      'TEST_DATABASE_URL no esta definida. Ejecute scripts/db-setup-local.sh o defina la variable (ver .env.example).',
    );
  }
  const database = new URL(value).pathname.slice(1);
  // Las pruebas vacian todas las tablas: nunca contra una base que no sea de pruebas.
  if (!database.endsWith('_test')) {
    throw new Error(
      `TEST_DATABASE_URL apunta a la base "${database}"; por seguridad su nombre debe terminar en "_test".`,
    );
  }
  if (value === process.env.DATABASE_URL) {
    throw new Error('TEST_DATABASE_URL no puede ser igual a DATABASE_URL.');
  }
  return value;
}
