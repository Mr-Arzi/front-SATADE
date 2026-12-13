// Obtiene y valida la URL de la base de pruebas. Compartido por global-setup
// (JavaScript) y por las pruebas (TypeScript).
//
// El archivo .env se LEE pero no se CARGA en process.env: globalSetup se
// ejecuta en el mismo proceso que las pruebas (--runInBand), y cargarlo
// filtraba valores de desarrollo (p. ej. AUTH_LOGIN_LIMIT=5) por delante de
// los valores de prueba de jest.setup-env.js, con 429 en el login de las
// suites. Las variables definidas en el entorno tienen prioridad sobre .env.
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

function leerVariable(nombre, archivo) {
  return process.env[nombre] ?? archivo[nombre];
}

export function testDatabaseUrl() {
  const archivo = existsSync('.env')
    ? parseEnv(readFileSync('.env', 'utf8'))
    : {};
  const value = leerVariable('TEST_DATABASE_URL', archivo);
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
  if (value === leerVariable('DATABASE_URL', archivo)) {
    throw new Error('TEST_DATABASE_URL no puede ser igual a DATABASE_URL.');
  }
  return value;
}
