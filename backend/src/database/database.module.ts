import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import databaseConfig from '../config/database.config.js';
import { PrismaService } from './prisma.service.js';

/** Modulo compartido de persistencia: expone PrismaService a toda la API. */
@Global()
@Module({
  imports: [ConfigModule.forFeature(databaseConfig)],
  providers: [PrismaService],
  exports: [PrismaService],
})
export class DatabaseModule {}
