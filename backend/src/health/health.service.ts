import { Inject, Injectable } from '@nestjs/common';
import appConfig, { type AppConfig } from '../config/configuration.js';
import type { HealthResponseDto } from './dto/health-response.dto.js';

@Injectable()
export class HealthService {
  constructor(@Inject(appConfig.KEY) private readonly config: AppConfig) {}

  check(): HealthResponseDto {
    return {
      status: 'ok',
      service: this.config.name,
      version: this.config.version,
      environment: this.config.environment,
    };
  }
}
