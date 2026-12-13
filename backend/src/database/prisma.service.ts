import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import databaseConfig, {
  type DatabaseConfig,
} from '../config/database.config.js';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * Cliente de Prisma 7 para NestJS, con el adaptador oficial de PostgreSQL
 * (node-postgres). Prisma 7 exige un driver adapter; no existe conexion
 * implicita por `url` en el esquema.
 *
 * La conexion se abre de forma diferida en la primera consulta, de modo que
 * la API (p. ej. /health) arranca aunque la base no este disponible. Las
 * operaciones que modifican varios registros relacionados deben usar
 * `this.$transaction(async (tx) => { ... })`.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(databaseConfig.KEY) config: DatabaseConfig) {
    super({ adapter: new PrismaPg({ connectionString: config.url }) });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
