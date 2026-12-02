import { ApiProperty } from '@nestjs/swagger';
import { Environment } from '../../config/env.validation.js';

export class HealthResponseDto {
  @ApiProperty({ example: 'ok', enum: ['ok'] })
  status!: 'ok';

  @ApiProperty({ example: 'SATADE API' })
  service!: string;

  @ApiProperty({ example: '1.0.0' })
  version!: string;

  @ApiProperty({ example: Environment.Development, enum: Environment })
  environment!: Environment;
}
