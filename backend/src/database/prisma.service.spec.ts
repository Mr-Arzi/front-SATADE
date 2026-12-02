import { Test } from '@nestjs/testing';
import databaseConfig from '../config/database.config.js';
import { DatabaseModule } from './database.module.js';
import { PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  it('se registra en DatabaseModule como un PrismaClient', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule],
    })
      .overrideProvider(databaseConfig.KEY)
      .useValue({ url: 'postgresql://u:p@localhost:5432/satade_test' })
      .compile();

    const prisma = moduleRef.get(PrismaService);
    // Expone los modelos del esquema y las transacciones de Prisma.
    expect(typeof prisma.estudiante.findMany).toBe('function');
    expect(typeof prisma.alerta.create).toBe('function');
    expect(typeof prisma.$transaction).toBe('function');

    // La conexion es diferida: cerrar el modulo no debe intentar conectarse.
    await expect(moduleRef.close()).resolves.toBeUndefined();
  });
});
