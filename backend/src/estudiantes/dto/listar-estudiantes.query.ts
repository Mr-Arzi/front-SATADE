import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginacionQueryDto } from '../../common/dto/paginacion.dto.js';
import { PATRON_GRUPO } from './crear-estudiante.dto.js';
import { Recortar, RecortarMayusculas } from './transformaciones.js';

export const ESTADOS_ESTUDIANTE = ['activos', 'inactivos', 'todos'] as const;
export type EstadoEstudiante = (typeof ESTADOS_ESTUDIANTE)[number];

/**
 * Filtros del listado. `tutorId` y `estado` solo los pueden usar
 * ADMINISTRADOR y COORDINADOR; un TUTOR que los envie recibe 403.
 */
export class ListarEstudiantesQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({
    description: 'Busca en nombre o matrícula (sin distinguir mayúsculas).',
    example: 'fuentes',
  })
  @IsOptional()
  @Recortar()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'carreraId debe ser un número entero' })
  @Min(1)
  carreraId?: number;

  @ApiPropertyOptional({ example: '101' })
  @IsOptional()
  @RecortarMayusculas()
  @Matches(PATRON_GRUPO, { message: 'grupo no es válido' })
  grupo?: string;

  @ApiPropertyOptional({
    example: 3,
    description: 'Solo ADMINISTRADOR y COORDINADOR.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'tutorId debe ser un número entero' })
  @Min(1)
  tutorId?: number;

  @ApiPropertyOptional({
    enum: ESTADOS_ESTUDIANTE,
    default: 'activos',
    description: 'Solo ADMINISTRADOR y COORDINADOR.',
  })
  @IsOptional()
  @IsIn(ESTADOS_ESTUDIANTE, {
    message: `estado debe ser uno de: ${ESTADOS_ESTUDIANTE.join(', ')}`,
  })
  estado?: EstadoEstudiante;
}
