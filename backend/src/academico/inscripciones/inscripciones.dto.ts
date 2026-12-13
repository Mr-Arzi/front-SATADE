import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  EstadoInscripcion,
  EstadoPeriodo,
} from '../../generated/prisma/client.js';
import { Recortar } from '../validaciones.js';

export class CrearInscripcionDto {
  @ApiProperty({ example: 1 }) @IsInt() @Min(1) estudianteId!: number;
  @ApiProperty({
    example: 3,
    description: 'Materia activa de la carrera del estudiante.',
  })
  @IsInt()
  @Min(1)
  materiaId!: number;
  @ApiProperty({
    example: 2,
    description:
      'Periodo PLANIFICADO (queda INSCRITA) o EN_CURSO (queda CURSANDO).',
  })
  @IsInt()
  @Min(1)
  periodoId!: number;
}

export class CambiarEstadoInscripcionDto {
  @ApiProperty({
    enum: EstadoInscripcion,
    description:
      'Transiciones normales: INSCRITA → CURSANDO | BAJA; CURSANDO → APROBADA | REPROBADA | BAJA. Cualquier otro cambio, o en periodos cerrados, es una corrección (solo ADMINISTRADOR).',
  })
  @IsIn(Object.values(EstadoInscripcion), {
    message: `estado debe ser uno de: ${Object.values(EstadoInscripcion).join(', ')}`,
  })
  estado!: EstadoInscripcion;

  @ApiPropertyOptional({
    maxLength: 500,
    description: 'Obligatorio para BAJA y para las correcciones.',
  })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}

export class ListarInscripcionesQueryDto {
  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  periodoId?: number;

  @ApiPropertyOptional({ enum: EstadoInscripcion })
  @IsOptional()
  @IsIn(Object.values(EstadoInscripcion), {
    message: `estado debe ser uno de: ${Object.values(EstadoInscripcion).join(', ')}`,
  })
  estado?: EstadoInscripcion;
}

class RefDto {
  @ApiProperty() id!: number;
  @ApiProperty() nombre!: string;
}
class MateriaRefDto extends RefDto {
  @ApiProperty() clave!: string;
}
class PeriodoRefDto extends MateriaRefDto {
  @ApiProperty({ enum: EstadoPeriodo }) estado!: EstadoPeriodo;
}
class EstudianteRefDto extends RefDto {
  @ApiProperty() matricula!: string;
}

export class CambioEstadoInscripcionDto {
  @ApiProperty({ enum: EstadoInscripcion, nullable: true })
  estadoAnterior!: EstadoInscripcion | null;
  @ApiProperty({ enum: EstadoInscripcion }) estadoNuevo!: EstadoInscripcion;
  @ApiProperty({ type: RefDto }) cambiadoPor!: RefDto;
  @ApiProperty({ nullable: true, type: String }) motivo!: string | null;
  @ApiProperty() correccionAdministrativa!: boolean;
  @ApiProperty() fecha!: Date;
}

export class InscripcionDto {
  @ApiProperty() id!: number;
  @ApiProperty({ enum: EstadoInscripcion }) estado!: EstadoInscripcion;
  @ApiProperty({ type: EstudianteRefDto }) estudiante!: EstudianteRefDto;
  @ApiProperty({ type: MateriaRefDto }) materia!: MateriaRefDto;
  @ApiProperty({ type: PeriodoRefDto }) periodo!: PeriodoRefDto;
  @ApiProperty({ description: 'Fecha de inscripción (registro)' })
  fechaInscripcion!: Date;
  @ApiProperty({ nullable: true, type: Date }) fechaBaja!: Date | null;
  @ApiProperty({ description: 'Calificaciones registradas' })
  calificaciones!: number;
  @ApiProperty({ description: 'Sesiones de asistencia registradas' })
  asistencias!: number;
}

export class InscripcionDetalleDto extends InscripcionDto {
  @ApiProperty({ type: [CambioEstadoInscripcionDto] })
  historial!: CambioEstadoInscripcionDto[];
}
