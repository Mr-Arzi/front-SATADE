import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Min } from 'class-validator';
import { ConteoNivelesDto } from '../dashboard/dashboard.dto.js';
import { PATRON_GRUPO } from '../estudiantes/dto/crear-estudiante.dto.js';
import { ReferenciaDto } from '../estudiantes/dto/estudiante-respuesta.dto.js';
import { RecortarMayusculas } from '../estudiantes/dto/transformaciones.js';

export class FiltrosReporteDto {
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
}

export class PeriodoRefDto {
  @ApiProperty() id!: number;
  @ApiProperty() clave!: string;
  @ApiProperty() nombre!: string;
}

export class AlertasPeriodoDto {
  @ApiProperty({ type: PeriodoRefDto }) periodo!: PeriodoRefDto;
  @ApiProperty() total!: number;
  @ApiProperty() automaticas!: number;
  @ApiProperty() manuales!: number;
}

export class BajasCarreraDto {
  @ApiProperty({ type: ReferenciaDto }) carrera!: ReferenciaDto;
  @ApiProperty() total!: number;
  @ApiProperty({ description: 'Estudiantes dados de baja (inactivos).' })
  inactivos!: number;
  @ApiProperty({ description: 'inactivos / total × 100, con un decimal.' })
  porcentaje!: number;
}

export class FactorDto {
  @ApiProperty() clave!: string;
  @ApiProperty() etiqueta!: string;
  @ApiProperty({ description: 'Estudiantes activos con el indicador activado.' })
  activados!: number;
  @ApiProperty({ description: 'Estudiantes activos cuya evaluación incluye el indicador.' })
  evaluados!: number;
  @ApiProperty({ nullable: true, type: Number }) umbral!: number | null;
}

export class FuenteManualDto {
  @ApiProperty() fuente!: string;
  @ApiProperty() total!: number;
}

export class EfectividadDto {
  @ApiProperty({ type: ReferenciaDto }) tipo!: ReferenciaDto;
  @ApiProperty() total!: number;
  @ApiProperty() realizadas!: number;
  @ApiProperty({ description: 'Estudiantes distintos con al menos una intervención REALIZADA.' })
  estudiantesAtendidos!: number;
  @ApiProperty() mejoraron!: number;
  @ApiProperty() sinCambios!: number;
  @ApiProperty() empeoraron!: number;
  @ApiProperty() noDeterminado!: number;
  @ApiProperty({ description: 'REALIZADAS sin resultado registrado.' })
  sinResultado!: number;
  @ApiProperty({ description: 'PROGRAMADAS o EN_PROCESO.' }) pendientes!: number;
  @ApiProperty() canceladas!: number;
}

export class ReporteDto {
  @ApiProperty() generadoEn!: Date;
  @ApiProperty({ type: FiltrosReporteDto }) filtros!: FiltrosReporteDto;
  @ApiProperty({ description: 'Estudiantes activos en el alcance y filtros.' })
  estudiantesActivos!: number;
  @ApiProperty({ type: ConteoNivelesDto }) distribucionRiesgo!: ConteoNivelesDto;
  @ApiProperty({ type: [AlertasPeriodoDto], description: 'Últimos 6 periodos académicos.' })
  alertasPorPeriodo!: AlertasPeriodoDto[];
  @ApiProperty({ type: [BajasCarreraDto] }) bajasPorCarrera!: BajasCarreraDto[];
  @ApiProperty({ type: [FactorDto] }) factores!: FactorDto[];
  @ApiProperty({ type: [FuenteManualDto] }) fuentesAlertasManuales!: FuenteManualDto[];
  @ApiProperty({ type: [EfectividadDto] }) efectividad!: EfectividadDto[];
}
