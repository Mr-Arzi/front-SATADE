import { Test } from '@nestjs/testing';
import appConfig, { type AppConfig } from '../config/configuration.js';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const config = {
      name: 'SATADE API',
      version: '1.0.0',
      environment: 'test',
    } as AppConfig;
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService, { provide: appConfig.KEY, useValue: config }],
    }).compile();

    controller = moduleRef.get(HealthController);
  });

  it('devuelve la respuesta del servicio de salud', () => {
    expect(controller.check()).toEqual({
      status: 'ok',
      service: 'SATADE API',
      version: '1.0.0',
      environment: 'test',
    });
  });
});
