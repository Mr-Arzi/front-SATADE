/**
 * Iniciales para el avatar del frontend: primera letra de las dos primeras
 * palabras del nombre ("Carmen Ibarra Solís" -> "CI"; "Laura" -> "L").
 */
export function calcularIniciales(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .filter((palabra) => palabra.length > 0)
    .slice(0, 2)
    .map((palabra) => palabra[0]!.toLocaleUpperCase('es'))
    .join('');
}
