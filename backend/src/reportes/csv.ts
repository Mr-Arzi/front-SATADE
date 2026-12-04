/**
 * Serializacion CSV (RFC 4180) para exportar reportes a Excel.
 *
 * Proteccion contra inyeccion de formulas: un valor que empieza por
 * = + - @ tabulador o retorno de carro se antepone con un apostrofo, para que
 * la hoja de calculo lo trate como texto y no lo ejecute.
 */
const INICIO_PELIGROSO = /^[=+\-@\t\r]/;

export function celdaCsv(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) return '';
  let texto = String(valor);
  if (typeof valor === 'string' && INICIO_PELIGROSO.test(texto)) {
    texto = `'${texto}`;
  }
  return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Documento CSV con BOM UTF-8 (Excel reconoce los acentos) y fin de linea CRLF. */
export function documentoCsv(
  encabezados: string[],
  filas: Array<Array<string | number | null | undefined>>,
): string {
  const lineas = [encabezados, ...filas].map((fila) =>
    fila.map(celdaCsv).join(','),
  );
  return `﻿${lineas.join('\r\n')}\r\n`;
}
