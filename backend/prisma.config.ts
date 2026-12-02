// Configuracion de Prisma 7 (reemplaza a la `url` del datasource y al bloque
// "prisma" de package.json de versiones anteriores).
//
// Prisma 7 no carga `.env` automaticamente. Se usa el cargador nativo de Node
// (process.loadEnvFile), que no sobrescribe variables ya definidas: por eso
// `DATABASE_URL=... npx prisma migrate deploy` apunta a otra base sin editar .env.
import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Opcional aqui para que `prisma generate` funcione sin base de datos;
    // los comandos que se conectan fallan con un mensaje claro si falta.
    url: process.env.DATABASE_URL,
  },
});
