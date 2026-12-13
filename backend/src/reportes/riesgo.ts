import type { NivelRiesgo, Prisma } from '../generated/prisma/client.js';

/** Conteo por nivel de la evaluación de riesgo más reciente de cada estudiante. */
export interface ConteoNiveles {
  ALTO: number;
  MEDIO: number;
  BAJO: number;
  /** Estudiantes que todavía no tienen ninguna evaluación de riesgo. */
  SIN_EVALUACION: number;
}

export const conteoVacio = (): ConteoNiveles => ({
  ALTO: 0,
  MEDIO: 0,
  BAJO: 0,
  SIN_EVALUACION: 0,
});

export function contarNiveles(
  niveles: Array<NivelRiesgo | null>,
): ConteoNiveles {
  const conteo = conteoVacio();
  for (const nivel of niveles) conteo[nivel ?? 'SIN_EVALUACION']++;
  return conteo;
}

/** Evaluación más reciente (misma regla que `riesgoActual` del módulo de estudiantes). */
export const ULTIMA_EVALUACION = {
  orderBy: [{ fechaEvaluacion: 'desc' }, { id: 'desc' }],
  take: 1,
} satisfies Prisma.EvaluacionRiesgoFindManyArgs as {
  orderBy: Prisma.EvaluacionRiesgoOrderByWithRelationInput[];
  take: 1;
};

/** Etiquetas de los indicadores conocidos de las evaluaciones de riesgo. */
export const ETIQUETA_INDICADOR: Record<string, string> = {
  PROMEDIO_GENERAL: 'Promedio general por debajo del umbral',
  PORCENTAJE_ASISTENCIA: 'Asistencia por debajo del umbral',
};

/** Conteo de un enum a partir de un groupBy de Prisma. */
export function porClave<K extends string>(
  claves: readonly K[],
  grupos: Array<{ clave: K; total: number }>,
): Record<K, number> {
  const resultado = Object.fromEntries(claves.map((c) => [c, 0])) as Record<
    K,
    number
  >;
  for (const g of grupos) resultado[g.clave] = g.total;
  return resultado;
}
