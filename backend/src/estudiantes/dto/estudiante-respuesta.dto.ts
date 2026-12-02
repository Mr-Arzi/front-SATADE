import { ApiProperty } from '@nestjs/swagger';
import { MetaPaginacionDto } from '../../common/dto/paginacion.dto.js';
import { NivelRiesgo } from '../../generated/prisma/client.js';

export class ReferenciaDto {
  @ApiProperty() id!: number;
  @ApiProperty() nombre!: string;
}

export class RiesgoActualDto {
  @ApiProperty({ enum: NivelRiesgo }) nivel!: NivelRiesgo;
  @ApiProperty() fechaEvaluacion!: Date;
}

export class EstudianteResumenDto {
  @ApiProperty() id!: number;
  @ApiProperty() matricula!: string;
  @ApiProperty() nombre!: string;
  @ApiProperty() grupo!: string;
  @ApiProperty() activo!: boolean;
  @ApiProperty({ type: ReferenciaDto }) carrera!: ReferenciaDto;
  @ApiProperty({ type: ReferenciaDto, nullable: true })
  tutor!: ReferenciaDto | null;
  @ApiProperty({
    type: RiesgoActualDto,
    nullable: true,
    description:
      'Nivel de la evaluación de riesgo más reciente; null si no tiene evaluaciones.',
  })
  riesgoActual!: RiesgoActualDto | null;
}

export class AsignacionTutorDto {
  @ApiProperty() id!: number;
  @ApiProperty({ type: ReferenciaDto }) tutor!: ReferenciaDto;
  @ApiProperty({ type: ReferenciaDto }) asignadoPor!: ReferenciaDto;
  @ApiProperty() fechaInicio!: Date;
  @ApiProperty({ nullable: true, type: Date }) fechaFin!: Date | null;
  @ApiProperty({ nullable: true, type: String }) motivo!: string | null;
}

export class EstudianteDetalleDto extends EstudianteResumenDto {
  @ApiProperty({ nullable: true, type: String }) correoInstitucional!:
    string | null;
  @ApiProperty({ nullable: true, type: String }) telefono!: string | null;
  @ApiProperty({ nullable: true, type: String, example: '2005-04-18' })
  fechaNacimiento!: string | null;
  @ApiProperty({ nullable: true, type: Number }) semestreActual!: number | null;
  @ApiProperty({ nullable: true, type: String }) fotoUrl!: string | null;
  @ApiProperty() creadoEn!: Date;
  @ApiProperty() actualizadoEn!: Date;
  @ApiProperty({
    type: [AsignacionTutorDto],
    description: 'Historial de tutores, del más reciente al más antiguo.',
  })
  asignaciones!: AsignacionTutorDto[];
}

export class PaginaEstudiantesDto {
  @ApiProperty({ type: [EstudianteResumenDto] }) data!: EstudianteResumenDto[];
  @ApiProperty({ type: MetaPaginacionDto }) meta!: MetaPaginacionDto;
}
