import { Test } from '@nestjs/testing';
import appConfig, { type AppConfig } from '../config/configuration.js';
import { HealthService } from './health.service.js';

describe('HealthService', () => {
  let service: HealthService;

  beforeEach(async () => {
    const config = {
      name: 'SATADE API',
      version: '1.0.0',
      environment: 'development',
    } as AppConfig;
    const moduleRef = await Test.createTestingModule({
      providers: [HealthService, { provide: appConfig.KEY, useValue: config }],
    }).compile();

    service = moduleRef.get(HealthService);
  });

  it('informa el estado del servicio a partir de la configuracion', () => {
    expect(service.check()).toEqual({
      status: 'ok',
      service: 'SATADE API',
      version: '1.0.0',
      environment: 'development',
    });
  });
});
