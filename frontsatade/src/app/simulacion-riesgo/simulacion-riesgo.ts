import { Component } from '@angular/core';
import { LowerCasePipe, NgClass, NgFor, NgIf } from '@angular/common';

import { NivelRiesgo } from '../models';
import { CLASE_NIVEL, ETIQUETA_NIVEL } from '../services/etiquetas';

/** Escenario demostrativo de un nivel de riesgo (textos fijos, sin cálculo). */
export interface EscenarioRiesgo {
  nivel: NivelRiesgo;
  color: string;
  explicacion: string;
  recomendacion: string;
}

/**
 * Escenarios DEMOSTRATIVOS. La institución todavía no aprobó criterios ni
 * fórmulas para calcular el riesgo (las reglas del seed son de ejemplo), así
 * que aquí no se calcula nada: solo se ilustra cómo se presentaría cada nivel
 * y qué seguimiento se sugeriría con las funciones que ya existen (alertas
 * manuales e intervenciones del catálogo).
 */
export const ESCENARIOS_RIESGO: readonly EscenarioRiesgo[] = [
  {
    nivel: 'BAJO',
    color: 'Verde',
    explicacion:
      'Escenario en el que el estudiante no muestra señales de alerta en su desempeño, asistencia o situación personal.',
    recomendacion:
      'Seguimiento ordinario: el tutor revisa su avance en las sesiones habituales de tutoría. No se sugiere una intervención adicional.',
  },
  {
    nivel: 'MEDIO',
    color: 'Amarillo',
    explicacion:
      'Escenario con señales tempranas que conviene vigilar, por ejemplo calificaciones o asistencia a la baja en alguna materia.',
    recomendacion:
      'Seguimiento cercano: programar una tutoría académica, revisar su asistencia y sus entregas en las próximas semanas y registrar una alerta manual si la situación se confirma.',
  },
  {
    nivel: 'ALTO',
    color: 'Rojo',
    explicacion:
      'Escenario con varias señales a la vez o con una situación que pone en riesgo la continuidad de sus estudios.',
    recomendacion:
      'Atención prioritaria: registrar una alerta, contactar al estudiante cuanto antes y canalizarlo según el caso (tutoría académica, psicología, apoyo económico o trabajo social), dando seguimiento a cada intervención.',
  },
];

export const AVISO_SIMULACION =
  'Esta simulación es únicamente demostrativa. No representa una evaluación real del estudiante ni genera una alerta automática.';

/**
 * «Simulación de riesgo académico»: componente puramente visual. No inyecta
 * servicios ni hace peticiones HTTP, de modo que no puede crear evaluaciones,
 * alertas ni intervenciones, ni cambiar el riesgo real de ningún estudiante.
 */
@Component({
  selector: 'app-simulacion-riesgo',
  imports: [NgFor, NgIf, NgClass, LowerCasePipe],
  templateUrl: './simulacion-riesgo.html',
  styleUrl: './simulacion-riesgo.css',
})
export class SimulacionRiesgo {
  readonly escenarios = ESCENARIOS_RIESGO;
  readonly aviso = AVISO_SIMULACION;
  readonly etiquetaNivel = ETIQUETA_NIVEL;
  readonly claseNivel = CLASE_NIVEL;

  /** Ninguno al inicio: elegir uno no implica una evaluación del estudiante. */
  seleccionado: NivelRiesgo | null = null;

  get escenarioActual(): EscenarioRiesgo | null {
    return this.escenarios.find((e) => e.nivel === this.seleccionado) ?? null;
  }

  seleccionar(nivel: NivelRiesgo): void {
    this.seleccionado = nivel;
  }
}
