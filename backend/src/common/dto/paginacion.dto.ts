import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const LIMITE_POR_DEFECTO = 10;
export const LIMITE_MAXIMO = 100;

/** Parametros de paginacion comunes (`?page=1&limit=10`). */
export class PaginacionQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page debe ser un número entero' })
  @Min(1)
  @Max(100_000)
  page: number = 1;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: LIMITE_MAXIMO,
    default: LIMITE_POR_DEFECTO,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit debe ser un número entero' })
  @Min(1)
  @Max(LIMITE_MAXIMO)
  limit: number = LIMITE_POR_DEFECTO;
}

export class MetaPaginacionDto {
  @ApiProperty({ example: 42 }) total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 10 }) limit!: number;
  @ApiProperty({ example: 5 }) totalPages!: number;
}

export function metaPaginacion(
  total: number,
  page: number,
  limit: number,
): MetaPaginacionDto {
  return { total, page, limit, totalPages: Math.ceil(total / limit) };
}
