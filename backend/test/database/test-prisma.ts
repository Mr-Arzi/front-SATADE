import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { testDatabaseUrl } from './test-database-url.js';

export function createTestPrisma(): PrismaClient {
  const url = testDatabaseUrl();
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

/** Vacia todas las tablas del esquema (excepto el registro de migraciones). */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  const [{ db }] = await prisma.$queryRaw<
    { db: string }[]
  >`SELECT current_database() AS db`;
  if (!db.endsWith('_test')) throw new Error(`Base inesperada: ${db}`);

  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables
    .map(({ tablename }) => `"public"."${tablename}"`)
    .join(', ');
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`,
  );
}
