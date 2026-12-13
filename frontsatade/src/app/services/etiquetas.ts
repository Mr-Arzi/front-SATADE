import {
  EstadoAlerta,
  EstadoIntervencion,
  NivelRiesgo,
  OrigenAlerta,
  ResultadoIntervencion,
} from '../models';

/** Textos visibles de los valores del backend. */
export const ETIQUETA_NIVEL: Record<NivelRiesgo, string> = {
  BAJO: 'Bajo',
  MEDIO: 'Medio',
  ALTO: 'Alto',
};

/** Clases CSS existentes (risk-dot / risk-pill): low, medium, high. */
export const CLASE_NIVEL: Record<NivelRiesgo, string> = {
  BAJO: 'low',
  MEDIO: 'medium',
  ALTO: 'high',
};

export const ETIQUETA_ESTADO_ALERTA: Record<EstadoAlerta, string> = {
  ABIERTA: 'Abierta',
  EN_SEGUIMIENTO: 'En seguimiento',
  CERRADA: 'Cerrada',
  DESCARTADA: 'Descartada',
};

export const ETIQUETA_ORIGEN: Record<OrigenAlerta, string> = {
  AUTOMATICA: 'Automática',
  MANUAL: 'Manual',
};

export const ETIQUETA_ESTADO_INTERVENCION: Record<EstadoIntervencion, string> = {
  PROGRAMADA: 'Programada',
  EN_PROCESO: 'En proceso',
  REALIZADA: 'Realizada',
  CANCELADA: 'Cancelada',
};

export const ETIQUETA_RESULTADO: Record<ResultadoIntervencion, string> = {
  MEJORO: 'Mejoró',
  SIN_CAMBIOS: 'Sin cambios',
  EMPEORO: 'Empeoró',
  NO_DETERMINADO: 'No determinado',
};


/**
 * Transiciones de estado de intervención que acepta el backend
 * (backend/src/intervenciones/reglas.ts).
 */
export const TRANSICIONES_INTERVENCION: Record<EstadoIntervencion, EstadoIntervencion[]> = {
  PROGRAMADA: ['EN_PROCESO', 'REALIZADA', 'CANCELADA'],
  EN_PROCESO: ['REALIZADA', 'CANCELADA'],
  REALIZADA: [],
  CANCELADA: [],
};

export const ESTADOS_ALERTA: EstadoAlerta[] = ['ABIERTA', 'EN_SEGUIMIENTO', 'CERRADA', 'DESCARTADA'];
export const NIVELES: NivelRiesgo[] = ['BAJO', 'MEDIO', 'ALTO'];
export const RESULTADOS: ResultadoIntervencion[] = ['MEJORO', 'SIN_CAMBIOS', 'EMPEORO', 'NO_DETERMINADO'];

/** 'AAAA-MM-DD' local de hoy (para los input date). */
export function hoyLocal(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}
