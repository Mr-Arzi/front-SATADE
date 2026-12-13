import { HttpParams } from '@angular/common/http';

/**
 * Convierte un objeto de filtros en HttpParams omitiendo los valores vacíos
 * (undefined, null y cadenas en blanco). Los textos se envían recortados.
 */
export function aParametros(filtros: object): HttpParams {
  let params = new HttpParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor === undefined || valor === null) continue;
    const texto = String(valor).trim();
    if (texto) params = params.set(clave, texto);
  }
  return params;
}
