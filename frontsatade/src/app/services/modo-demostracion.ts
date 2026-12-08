import { Injectable, signal } from '@angular/core';

import { NivelRiesgo } from '../models';

/** Clave en sessionStorage: el modo dura lo que la pestaña y nunca llega al backend. */
export const CLAVE_MODO_DEMOSTRACION = 'satade_modo_demostracion';

export const AVISO_MODO_DEMOSTRACION =
  'Modo demostración: los niveles de riesgo son datos simulados y no representan evaluaciones reales';

const NIVELES: readonly NivelRiesgo[] = ['BAJO', 'MEDIO', 'ALTO'];

/**
 * Nivel SIMULADO para un estudiante, solo para presentaciones. Es estable
 * (mismo id → mismo nivel) y equilibrado: ids consecutivos rotan entre bajo,
 * medio y alto, así que incluso pocos estudiantes muestran los tres colores
 * (un hash daba grupos muy desiguales con pocos ids). No usa ningún dato
 * académico: no es una evaluación.
 */
export function nivelSimulado(estudianteId: number): NivelRiesgo {
  const indice = ((estudianteId % NIVELES.length) + NIVELES.length) % NIVELES.length;
  return NIVELES[indice];
}

/**
 * «Modo demostración» de los indicadores de riesgo. Existe solo en el
 * navegador: no hace peticiones HTTP ni modifica datos, evaluaciones o
 * reglas. Desactivado por omisión.
 */
@Injectable({ providedIn: 'root' })
export class ModoDemostracionService {
  private readonly estado = signal(this.leer());
  readonly activo = this.estado.asReadonly();

  alternar(): void {
    this.establecer(!this.estado());
  }

  establecer(activo: boolean): void {
    this.estado.set(activo);
    try {
      if (activo) sessionStorage.setItem(CLAVE_MODO_DEMOSTRACION, '1');
      else sessionStorage.removeItem(CLAVE_MODO_DEMOSTRACION);
    } catch {
      // Sin sessionStorage el modo funciona igual, solo no se conserva al navegar.
    }
  }

  private leer(): boolean {
    try {
      return sessionStorage.getItem(CLAVE_MODO_DEMOSTRACION) === '1';
    } catch {
      return false;
    }
  }
}
