import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDefined,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Recortar } from './transformaciones.js';

export class AsignarTutorDto {
  @ApiProperty({
    example: 4,
    nullable: true,
    description:
      'Usuario activo con rol TUTOR, o null para dejar al estudiante sin tutor.',
  })
  @IsDefined({
    message: 'tutorId es obligatorio (use null para quitar el tutor)',
  })
  @ValidateIf((dto: AsignarTutorDto) => dto.tutorId !== null)
  @IsInt({ message: 'tutorId debe ser un número entero o null' })
  @Min(1)
  tutorId!: number | null;

  @ApiPropertyOptional({
    example: 'Cambio de horario del tutor anterior',
    maxLength: 500,
  })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}
