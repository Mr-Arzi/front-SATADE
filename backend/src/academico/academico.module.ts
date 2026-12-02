import { Module } from '@nestjs/common';
import { AsistenciasController } from './asistencias/asistencias.controller.js';
import { AsistenciasService } from './asistencias/asistencias.service.js';
import { CalificacionesController } from './calificaciones/calificaciones.controller.js';
import { CalificacionesService } from './calificaciones/calificaciones.service.js';
import { HistorialAcademicoController } from './historial/historial.controller.js';
import { HistorialAcademicoService } from './historial/historial.service.js';
import { InscripcionesController } from './inscripciones/inscripciones.controller.js';
import { InscripcionesService } from './inscripciones/inscripciones.service.js';
import { PeriodosController } from './periodos/periodos.controller.js';
import { PeriodosService } from './periodos/periodos.service.js';

/**
 * Informacion academica: periodos, inscripciones, calificaciones, asistencias
 * e historial. Toda consulta aplica el alcance del rol en PostgreSQL.
 */
@Module({
  controllers: [
    PeriodosController,
    InscripcionesController,
    CalificacionesController,
    AsistenciasController,
    HistorialAcademicoController,
  ],
  providers: [
    PeriodosService,
    InscripcionesService,
    CalificacionesService,
    AsistenciasService,
    HistorialAcademicoService,
  ],
})
export class AcademicoModule {}
