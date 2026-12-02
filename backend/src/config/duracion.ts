const UNIDADES: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86_400 };

/**
 * Convierte una duracion como "8h", "30m", "90s", "1d" o "3600" (segundos)
 * a segundos. Devuelve `null` si el formato no es valido.
 */
export function duracionEnSegundos(valor: string): number | null {
  const coincidencia = /^(\d+)([smhd]?)$/.exec(valor.trim());
  if (!coincidencia) return null;
  const [, cantidad, unidad] = coincidencia;
  return Number(cantidad) * (UNIDADES[unidad || 's'] ?? 1);
}
