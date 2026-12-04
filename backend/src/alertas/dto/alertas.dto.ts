import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Recortar } from '../../academico/validaciones.js';
import {
  MetaPaginacionDto,
  PaginacionQueryDto,
} from '../../common/dto/paginacion.dto.js';
import { PATRON_GRUPO } from '../../estudiantes/dto/crear-estudiante.dto.js';
import { RecortarMayusculas } from '../../estudiantes/dto/transformaciones.js';
import {
  ReferenciaDto,
} from '../../estudiantes/dto/estudiante-respuesta.dto.js';
import {
  EstadoAlerta,
  EstadoIntervencion,
  NivelRiesgo,
  OrigenAlerta,
  ResultadoIntervencion,
} from '../../generated/prisma/client.js';

// ─────────────────────────────── Entrada ───────────────────────────────

export class ListarAlertasQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ description: 'Busca en nombre o matrícula del estudiante.' })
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

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'estudianteId debe ser un número entero' })
  @Min(1)
  estudianteId?: number;

  @ApiPropertyOptional({ enum: NivelRiesgo })
  @IsOptional()
  @IsEnum(NivelRiesgo, { message: 'nivel no es válido' })
  nivel?: NivelRiesgo;

  @ApiPropertyOptional({ enum: EstadoAlerta })
  @IsOptional()
  @IsEnum(EstadoAlerta, { message: 'estado no es válido' })
  estado?: EstadoAlerta;

  @ApiPropertyOptional({ enum: OrigenAlerta })
  @IsOptional()
  @IsEnum(OrigenAlerta, { message: 'origen no es válido' })
  origen?: OrigenAlerta;
}

/**
 * Alerta MANUAL. Las alertas AUTOMATICAS solo las crea el motor de riesgo
 * (pendiente), nunca esta API.
 */
export class CrearAlertaDto {
  @ApiProperty({ example: 1 })
  @IsInt({ message: 'estudianteId debe ser un número entero' })
  @Min(1)
  estudianteId!: number;

  @ApiProperty({ example: 'Refiere dificultades económicas', maxLength: 500 })
  @Recortar()
  @IsString()
  @MinLength(3, { message: 'motivo debe tener al menos 3 caracteres' })
  @MaxLength(500)
  motivo!: string;

  @ApiProperty({ enum: NivelRiesgo })
  @IsEnum(NivelRiesgo, { message: 'nivel no es válido' })
  nivel!: NivelRiesgo;

  @ApiProperty({ example: 'Entrevista de tutoría', maxLength: 150 })
  @Recortar()
  @IsString()
  @MinLength(3, { message: 'fuenteDeteccion debe tener al menos 3 caracteres' })
  @MaxLength(150)
  fuenteDeteccion!: string;

  @ApiPropertyOptional({
    example: 4,
    description: 'Evaluación de riesgo del mismo estudiante que se cita (opcional).',
  })
  @IsOptional()
  @IsInt({ message: 'evaluacionId debe ser un número entero' })
  @Min(1)
  evaluacionId?: number;
}

export class CambiarEstadoAlertaDto {
  @ApiProperty({ enum: EstadoAlerta })
  @IsEnum(EstadoAlerta, { message: 'estado no es válido' })
  estado!: EstadoAlerta;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Recortar()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  comentario?: string;
}

// ─────────────────────────────── Salida ────────────────────────────────

export class EstudianteRefDto {
  @ApiProperty() id!: number;
  @ApiProperty() matricula!: string;
  @ApiProperty() nombre!: string;
  @ApiProperty() grupo!: string;
  @ApiProperty() activo!: boolean;
  @ApiProperty({ type: ReferenciaDto }) carrera!: ReferenciaDto;
}

export class AlertaResumenDto {
  @ApiProperty() id!: number;
  @ApiProperty({ enum: OrigenAlerta }) origen!: OrigenAlerta;
  @ApiProperty({ enum: EstadoAlerta }) estado!: EstadoAlerta;
  @ApiProperty({ enum: NivelRiesgo }) nivel!: NivelRiesgo;
  @ApiProperty() motivo!: string;
  @ApiProperty({ nullable: true, type: String }) fuenteDeteccion!: string | null;
  @ApiProperty() fechaGeneracion!: Date;
  @ApiProperty() actualizadoEn!: Date;
  @ApiProperty({ nullable: true, type: Number }) evaluacionId!: number | null;
  @ApiProperty({ type: EstudianteRefDto }) estudiante!: EstudianteRefDto;
  @ApiProperty({
    type: ReferenciaDto,
    nullable: true,
    description: 'Quién registró la alerta manual; null en las automáticas.',
  })
  registradoPor!: ReferenciaDto | null;
  @ApiProperty() totalIntervenciones!: number;
}

export class CambioEstadoAlertaDto {
  @ApiProperty() id!: number;
  @ApiProperty({ enum: EstadoAlerta, nullable: true })
  estadoAnterior!: EstadoAlerta | null;
  @ApiProperty({ enum: EstadoAlerta }) estadoNuevo!: EstadoAlerta;
  @ApiProperty({
    type: ReferenciaDto,
    nullable: true,
    description: 'null = cambio hecho por el sistema.',
  })
  cambiadoPor!: ReferenciaDto | null;
  @ApiProperty({ nullable: true, type: String }) comentario!: string | null;
  @ApiProperty() fecha!: Date;
}

export class IndicadorDto {
  @ApiProperty() clave!: string;
  @ApiProperty() valor!: number;
  @ApiProperty({ nullable: true, type: Number }) umbral!: number | null;
  @ApiProperty() activado!: boolean;
  @ApiProperty({ nullable: true, type: String }) descripcion!: string | null;
}

export class EvaluacionAlertaDto {
  @ApiProperty() id!: number;
  @ApiProperty({ enum: NivelRiesgo }) nivel!: NivelRiesgo;
  @ApiProperty() fechaEvaluacion!: Date;
  @ApiProperty() versionReglas!: string;
  @ApiProperty({ type: [IndicadorDto] }) indicadores!: IndicadorDto[];
}

export class IntervencionDeAlertaDto {
  @ApiProperty() id!: number;
  @ApiProperty({ type: ReferenciaDto }) tipo!: ReferenciaDto;
  @ApiProperty({ enum: EstadoIntervencion }) estado!: EstadoIntervencion;
  @ApiProperty({ example: '2026-03-20' }) fechaProgramada!: string;
  @ApiProperty({ enum: ResultadoIntervencion, nullable: true })
  resultado!: ResultadoIntervencion | null;
}

export class AlertaDetalleDto extends AlertaResumenDto {
  @ApiProperty({ type: [CambioEstadoAlertaDto] })
  historial!: CambioEstadoAlertaDto[];
  @ApiProperty({ type: EvaluacionAlertaDto, nullable: true })
  evaluacion!: EvaluacionAlertaDto | null;
  @ApiProperty({ type: [IntervencionDeAlertaDto] })
  intervenciones!: IntervencionDeAlertaDto[];
}

export class PaginaAlertasDto {
  @ApiProperty({ type: [AlertaResumenDto] }) data!: AlertaResumenDto[];
  @ApiProperty({ type: MetaPaginacionDto }) meta!: MetaPaginacionDto;
}
