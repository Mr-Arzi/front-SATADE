import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { TipoCalificacion } from '../../generated/prisma/client.js';
import { EsFecha, Recortar } from '../validaciones.js';

const NUMERO = {
  maxDecimalPlaces: 2,
  allowNaN: false,
  allowInfinity: false,
} as const;
const SiSeEnvia = (campo: string) =>
  ValidateIf((dto: Record<string, unknown>) => dto[campo] !== undefined);

export class CrearCalificacionDto {
  @ApiProperty({ enum: TipoCalificacion, example: TipoCalificacion.PARCIAL })
  @IsIn(Object.values(TipoCalificacion), {
    message: `tipo debe ser uno de: ${Object.values(TipoCalificacion).join(', ')}`,
  })
  tipo!: TipoCalificacion;

  @ApiPropertyOptional({
    example: 2,
    default: 1,
    description:
      'Distingue evaluaciones del mismo tipo (Parcial 1, Parcial 2...). No se asume un número fijo.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  numero?: number;

  @ApiPropertyOptional({
    example: 'Parcial 2',
    description:
      'Por defecto se deriva del tipo y el número. Único por inscripción.',
  })
  @IsOptional()
  @Recortar()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  nombre?: string;

  @ApiProperty({
    example: 8.5,
    description: 'Calificación obtenida: 0 ≤ valor ≤ valorMaximo.',
  })
  @IsNumber(NUMERO, {
    message: 'valor debe ser un número con hasta 2 decimales',
  })
  @Min(0)
  @Max(9999.99)
  valor!: number;

  @ApiPropertyOptional({
    example: 10,
    default: 10,
    description: 'Escala de esta evaluación.',
  })
  @IsOptional()
  @IsNumber(NUMERO, {
    message: 'valorMaximo debe ser un número con hasta 2 decimales',
  })
  @Min(0.01)
  @Max(9999.99)
  valorMaximo?: number;

  @ApiPropertyOptional({
    example: 30,
    description:
      'Porcentaje (0 < p ≤ 100). Opcional; no se exige que las ponderaciones sumen 100.',
  })
  @IsOptional()
  @IsNumber(NUMERO, {
    message: 'ponderacion debe ser un número con hasta 2 decimales',
  })
  @Min(0.01)
  @Max(100)
  ponderacion?: number;

  @ApiPropertyOptional({
    example: '2027-03-15',
    description: 'Dentro del periodo y no futura.',
  })
  @IsOptional()
  @EsFecha('fechaEvaluacion')
  fechaEvaluacion?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(500)
  observaciones?: string;
}

/** Edicion controlada: tipo y numero identifican la evaluacion y no cambian. */
export class ActualizarCalificacionDto {
  @ApiPropertyOptional({ example: 'Parcial 2 (reposición)' })
  @SiSeEnvia('nombre')
  @Recortar()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  nombre?: string;

  @ApiPropertyOptional({ example: 9 })
  @SiSeEnvia('valor')
  @IsNumber(NUMERO, {
    message: 'valor debe ser un número con hasta 2 decimales',
  })
  @Min(0)
  @Max(9999.99)
  valor?: number;

  @ApiPropertyOptional({ example: 10 })
  @SiSeEnvia('valorMaximo')
  @IsNumber(NUMERO, {
    message: 'valorMaximo debe ser un número con hasta 2 decimales',
  })
  @Min(0.01)
  @Max(9999.99)
  valorMaximo?: number;

  @ApiPropertyOptional({
    nullable: true,
    example: 30,
    description: 'null la elimina',
  })
  @IsOptional()
  @IsNumber(NUMERO, {
    message: 'ponderacion debe ser un número con hasta 2 decimales',
  })
  @Min(0.01)
  @Max(100)
  ponderacion?: number | null;

  @ApiPropertyOptional({ nullable: true, example: '2027-03-15' })
  @IsOptional()
  @EsFecha('fechaEvaluacion')
  fechaEvaluacion?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 500 })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(500)
  observaciones?: string | null;

  @ApiProperty({
    example: 'Error de captura',
    description: 'Obligatorio: queda en el historial.',
  })
  @Recortar()
  @IsString()
  @MinLength(3, { message: 'motivo es obligatorio (mínimo 3 caracteres)' })
  @MaxLength(500)
  motivo!: string;
}

class RefDto {
  @ApiProperty() id!: number;
  @ApiProperty() nombre!: string;
}

export class CambioCalificacionDto {
  @ApiProperty({ example: { valor: { antes: 7, despues: 8.5 } } })
  cambios!: Record<string, { antes: unknown; despues: unknown }>;
  @ApiProperty() motivo!: string;
  @ApiProperty() correccionAdministrativa!: boolean;
  @ApiProperty({ type: RefDto }) cambiadoPor!: RefDto;
  @ApiProperty() fecha!: Date;
}

export class CalificacionDto {
  @ApiProperty() id!: number;
  @ApiProperty() inscripcionId!: number;
  @ApiProperty({ enum: TipoCalificacion }) tipo!: TipoCalificacion;
  @ApiProperty() numero!: number;
  @ApiProperty() nombre!: string;
  @ApiProperty({ example: 8.5 }) valor!: number;
  @ApiProperty({ example: 10 }) valorMaximo!: number;
  @ApiProperty({ nullable: true, type: Number }) ponderacion!: number | null;
  @ApiProperty({ nullable: true, type: String, example: '2027-03-15' })
  fechaEvaluacion!: string | null;
  @ApiProperty({ nullable: true, type: String }) observaciones!: string | null;
  @ApiProperty({ type: RefDto }) registradoPor!: RefDto;
  @ApiProperty() creadoEn!: Date;
  @ApiProperty() actualizadoEn!: Date;
  @ApiProperty({
    description: 'Número de ediciones registradas en el historial',
  })
  ediciones!: number;
}

export class CalificacionDetalleDto extends CalificacionDto {
  @ApiProperty({ type: [CambioCalificacionDto] })
  historial!: CambioCalificacionDto[];
}
