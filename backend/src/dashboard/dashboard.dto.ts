import { ApiProperty } from '@nestjs/swagger';
import { AlertaResumenDto } from '../alertas/dto/alertas.dto.js';
import { ReferenciaDto } from '../estudiantes/dto/estudiante-respuesta.dto.js';

export class ConteoNivelesDto {
  @ApiProperty() ALTO!: number;
  @ApiProperty() MEDIO!: number;
  @ApiProperty() BAJO!: number;
  @ApiProperty({ description: 'Sin ninguna evaluación de riesgo registrada.' })
  SIN_EVALUACION!: number;
}

export class ConteoEstadosAlertaDto {
  @ApiProperty() ABIERTA!: number;
  @ApiProperty() EN_SEGUIMIENTO!: number;
  @ApiProperty() CERRADA!: number;
  @ApiProperty() DESCARTADA!: number;
}

export class ConteoEstadosIntervencionDto {
  @ApiProperty() PROGRAMADA!: number;
  @ApiProperty() EN_PROCESO!: number;
  @ApiProperty() REALIZADA!: number;
  @ApiProperty() CANCELADA!: number;
}

export class EstudiantesDashboardDto {
  @ApiProperty() activos!: number;
  @ApiProperty({ type: ConteoNivelesDto }) porNivel!: ConteoNivelesDto;
}

export class AlertasDashboardDto {
  @ApiProperty({ type: ConteoEstadosAlertaDto }) porEstado!: ConteoEstadosAlertaDto;
  @ApiProperty({ type: [AlertaResumenDto], description: 'Las 5 alertas activas (ABIERTA o EN_SEGUIMIENTO) más recientes.' })
  recientes!: AlertaResumenDto[];
}

export class IntervencionesDashboardDto {
  @ApiProperty({ type: ConteoEstadosIntervencionDto }) porEstado!: ConteoEstadosIntervencionDto;
  @ApiProperty({ description: 'PROGRAMADAS con fecha de hoy en adelante.' })
  proximas!: number;
}

export class CarreraRiesgoDto {
  @ApiProperty({ type: ReferenciaDto }) carrera!: ReferenciaDto;
  @ApiProperty() activos!: number;
  @ApiProperty() alto!: number;
  @ApiProperty() medio!: number;
}

export class DashboardDto {
  @ApiProperty() generadoEn!: Date;
  @ApiProperty({ type: EstudiantesDashboardDto }) estudiantes!: EstudiantesDashboardDto;
  @ApiProperty({ type: AlertasDashboardDto }) alertas!: AlertasDashboardDto;
  @ApiProperty({ type: IntervencionesDashboardDto }) intervenciones!: IntervencionesDashboardDto;
  @ApiProperty({
    type: [CarreraRiesgoDto],
    description: 'Hasta 5 carreras con más estudiantes activos en riesgo ALTO (y después MEDIO), según su evaluación más reciente.',
  })
  carrerasConMayorRiesgo!: CarreraRiesgoDto[];
}
