import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';
import {
  EstadoAsistencia,
  EstadoInscripcion,
  EstadoPeriodo,
  TipoCalificacion,
} from '../../generated/prisma/client.js';

export class ResumenQueryDto {
  @ApiPropertyOptional({
    example: 2,
    description: 'Limita el resumen a un periodo',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  periodoId?: number;
}

class RefDto {
  @ApiProperty() id!: number;
  @ApiProperty() nombre!: string;
}
class EstudianteRefDto extends RefDto {
  @ApiProperty() matricula!: string;
  @ApiProperty({ type: RefDto }) carrera!: RefDto;
}
class MateriaRefDto extends RefDto {
  @ApiProperty() clave!: string;
}
class PeriodoRefDto extends MateriaRefDto {
  @ApiProperty({ enum: EstadoPeriodo }) estado!: EstadoPeriodo;
  @ApiProperty({ example: '2027-01-11' }) fechaInicio!: string;
  @ApiProperty({ example: '2027-06-18' }) fechaFin!: string;
}

export class ConteoAsistenciasDto {
  @ApiProperty() sesionesRegistradas!: number;
  @ApiProperty() PRESENTE!: number;
  @ApiProperty() AUSENTE!: number;
  @ApiProperty() RETARDO!: number;
  @ApiProperty() JUSTIFICADA!: number;
}

export class CalificacionHistorialDto {
  @ApiProperty() id!: number;
  @ApiProperty({ enum: TipoCalificacion }) tipo!: TipoCalificacion;
  @ApiProperty() numero!: number;
  @ApiProperty() nombre!: string;
  @ApiProperty() valor!: number;
  @ApiProperty() valorMaximo!: number;
  @ApiProperty({ nullable: true, type: Number }) ponderacion!: number | null;
  @ApiProperty({ nullable: true, type: String }) fechaEvaluacion!:
    string | null;
}

/** Indicadores que requieren una formula institucional aun no aprobada. */
export class IndicadoresPendientesDto {
  @ApiProperty({ nullable: true, type: Number, example: null }) promedio!: null;
  @ApiProperty({ nullable: true, type: Number, example: null })
  porcentajeAsistencia!: null;
  @ApiProperty({ nullable: true, type: Number, example: null })
  evaluacionesPendientes!: null;
  @ApiProperty({
    example: 'Pendientes de definición institucional; no se calculan.',
  })
  nota!: string;
}

export class MateriaHistorialDto {
  @ApiProperty() inscripcionId!: number;
  @ApiProperty({ enum: EstadoInscripcion }) estado!: EstadoInscripcion;
  @ApiProperty() fechaInscripcion!: Date;
  @ApiProperty({ nullable: true, type: Date }) fechaBaja!: Date | null;
  @ApiProperty({ type: MateriaRefDto }) materia!: MateriaRefDto;
  @ApiProperty({ type: [CalificacionHistorialDto] })
  calificaciones!: CalificacionHistorialDto[];
  @ApiProperty({ type: ConteoAsistenciasDto })
  asistencias!: ConteoAsistenciasDto;
}

export class PeriodoHistorialDto {
  @ApiProperty({ type: PeriodoRefDto }) periodo!: PeriodoRefDto;
  @ApiProperty({ type: [MateriaHistorialDto] })
  materias!: MateriaHistorialDto[];
}

export class HistorialAcademicoDto {
  @ApiProperty({ type: EstudianteRefDto }) estudiante!: EstudianteRefDto;
  @ApiProperty({
    type: [PeriodoHistorialDto],
    description: 'Del periodo más reciente al más antiguo',
  })
  periodos!: PeriodoHistorialDto[];
}

export class MateriaResumenDto {
  @ApiProperty() inscripcionId!: number;
  @ApiProperty({ type: MateriaRefDto }) materia!: MateriaRefDto;
  @ApiProperty({ enum: EstadoInscripcion }) estado!: EstadoInscripcion;
  @ApiProperty() evaluacionesRegistradas!: number;
  @ApiProperty({
    nullable: true,
    type: Number,
    description:
      'Suma de las ponderaciones capturadas (dato, no fórmula); null si ninguna tiene ponderación',
  })
  ponderacionRegistrada!: number | null;
  @ApiProperty({ type: ConteoAsistenciasDto })
  asistencias!: ConteoAsistenciasDto;
  @ApiProperty({ type: IndicadoresPendientesDto })
  indicadores!: IndicadoresPendientesDto;
}

export class PeriodoResumenDto {
  @ApiProperty({ type: PeriodoRefDto }) periodo!: PeriodoRefDto;
  @ApiProperty({
    example: { INSCRITA: 0, CURSANDO: 2, APROBADA: 1, REPROBADA: 0, BAJA: 0 },
  })
  inscripcionesPorEstado!: Record<EstadoInscripcion, number>;
  @ApiProperty({ type: [MateriaResumenDto] }) materias!: MateriaResumenDto[];
}

export class ResumenAcademicoDto {
  @ApiProperty({ type: EstudianteRefDto }) estudiante!: EstudianteRefDto;
  @ApiProperty({ type: [PeriodoResumenDto] }) periodos!: PeriodoResumenDto[];
  @ApiProperty({ type: IndicadoresPendientesDto })
  indicadores!: IndicadoresPendientesDto;
}

export { EstadoAsistencia };
