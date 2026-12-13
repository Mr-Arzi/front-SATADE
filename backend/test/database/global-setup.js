// Aplica las migraciones a la base de pruebas antes de ejecutar las suites.
import { spawnSync } from 'node:child_process';
import { testDatabaseUrl } from './test-database-url.js';

export default function globalSetup() {
  const url = testDatabaseUrl();
  const result = spawnSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: url },
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(`prisma migrate deploy fallo:\n${result.stdout}\n${result.stderr}`);
  }
}
