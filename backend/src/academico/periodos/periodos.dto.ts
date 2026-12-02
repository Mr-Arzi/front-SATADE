import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { EstadoPeriodo } from '../../generated/prisma/client.js';
import { EsFecha, Recortar } from '../validaciones.js';

const PATRON_CLAVE = /^[A-Za-z0-9][A-Za-z0-9 _./-]{0,19}$/;
const SiSeEnvia = (campo: string) =>
  ValidateIf((dto: Record<string, unknown>) => dto[campo] !== undefined);

/** Cada institucion define su nomenclatura: `clave` corta ("2026-1") y `nombre` descriptivo. */
export class CrearPeriodoDto {
  @ApiProperty({
    example: '2027-1',
    description: 'Única. Letras, dígitos, espacios y . _ / - (≤ 20).',
  })
  @Recortar()
  @IsString()
  @Matches(PATRON_CLAVE, {
    message:
      'clave solo admite letras, dígitos, espacios y . _ / - (máximo 20)',
  })
  clave!: string;

  @ApiProperty({ example: 'Enero - Junio 2027' })
  @Recortar()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  nombre!: string;

  @ApiProperty({ example: '2027-01-11' })
  @EsFecha('fechaInicio')
  fechaInicio!: string;

  @ApiProperty({ example: '2027-06-18' })
  @EsFecha('fechaFin')
  fechaFin!: string;

  @ApiPropertyOptional({
    enum: [EstadoPeriodo.PLANIFICADO, EstadoPeriodo.EN_CURSO],
    default: EstadoPeriodo.PLANIFICADO,
  })
  @IsOptional()
  @IsIn([EstadoPeriodo.PLANIFICADO, EstadoPeriodo.EN_CURSO], {
    message: 'Un periodo nuevo debe estar PLANIFICADO o EN_CURSO',
  })
  estado?: EstadoPeriodo;
}

export class ActualizarPeriodoDto {
  @ApiPropertyOptional({ example: '2027-1' })
  @SiSeEnvia('clave')
  @Recortar()
  @IsString()
  @Matches(PATRON_CLAVE, {
    message:
      'clave solo admite letras, dígitos, espacios y . _ / - (máximo 20)',
  })
  clave?: string;

  @ApiPropertyOptional({ example: 'Enero - Junio 2027' })
  @SiSeEnvia('nombre')
  @Recortar()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  nombre?: string;

  @ApiPropertyOptional({ example: '2027-01-11' })
  @SiSeEnvia('fechaInicio')
  @EsFecha('fechaInicio')
  fechaInicio?: string;

  @ApiPropertyOptional({ example: '2027-06-18' })
  @SiSeEnvia('fechaFin')
  @EsFecha('fechaFin')
  fechaFin?: string;
}

export class CambiarEstadoPeriodoDto {
  @ApiProperty({
    enum: EstadoPeriodo,
    description:
      'PLANIFICADO → EN_CURSO → FINALIZADO; PLANIFICADO o EN_CURSO → CANCELADO.',
  })
  @IsIn(Object.values(EstadoPeriodo), {
    message: `estado debe ser uno de: ${Object.values(EstadoPeriodo).join(', ')}`,
  })
  estado!: EstadoPeriodo;

  @ApiPropertyOptional({
    example: 'Inicio de clases',
    maxLength: 500,
    description: 'Obligatorio para CANCELADO.',
  })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}

export class ListarPeriodosQueryDto {
  @ApiPropertyOptional({ enum: EstadoPeriodo })
  @IsOptional()
  @IsIn(Object.values(EstadoPeriodo), {
    message: `estado debe ser uno de: ${Object.values(EstadoPeriodo).join(', ')}`,
  })
  estado?: EstadoPeriodo;
}

class ReferenciaUsuarioDto {
  @ApiProperty() id!: number;
  @ApiProperty() nombre!: string;
}

export class CambioEstadoPeriodoDto {
  @ApiProperty({ enum: EstadoPeriodo, nullable: true })
  estadoAnterior!: EstadoPeriodo | null;
  @ApiProperty({ enum: EstadoPeriodo }) estadoNuevo!: EstadoPeriodo;
  @ApiProperty({ type: ReferenciaUsuarioDto })
  cambiadoPor!: ReferenciaUsuarioDto;
  @ApiProperty({ nullable: true, type: String }) motivo!: string | null;
  @ApiProperty() fecha!: Date;
}

export class PeriodoDto {
  @ApiProperty() id!: number;
  @ApiProperty({ example: '2027-1' }) clave!: string;
  @ApiProperty({ example: 'Enero - Junio 2027' }) nombre!: string;
  @ApiProperty({ example: '2027-01-11' }) fechaInicio!: string;
  @ApiProperty({ example: '2027-06-18' }) fechaFin!: string;
  @ApiProperty({ enum: EstadoPeriodo }) estado!: EstadoPeriodo;
  @ApiProperty() creadoEn!: Date;
  @ApiProperty({ description: 'Inscripciones totales del periodo' })
  inscripciones!: number;
}

export class PeriodoDetalleDto extends PeriodoDto {
  @ApiProperty({
    description: 'Inscripciones INSCRITA o CURSANDO (sin cerrar)',
  })
  inscripcionesAbiertas!: number;
  @ApiProperty({ type: [CambioEstadoPeriodoDto] })
  historial!: CambioEstadoPeriodoDto[];
}
