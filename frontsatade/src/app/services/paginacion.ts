import { MetaPaginacion } from '../models';

/** Hasta tres números de página alrededor de la actual (mismo criterio que Estudiantes). */
export function paginasVisibles(meta: MetaPaginacion | null, pagina: number): number[] {
  const total = meta?.totalPages ?? 0;
  if (total === 0) {
    return [];
  }
  const inicio = Math.max(1, Math.min(pagina - 1, total - 2));
  const fin = Math.min(total, inicio + 2);
  const paginas: number[] = [];
  for (let p = inicio; p <= fin; p++) {
    paginas.push(p);
  }
  return paginas;
}

export function hayPaginasOcultas(meta: MetaPaginacion | null, pagina: number): boolean {
  const paginas = paginasVisibles(meta, pagina);
  return paginas.length > 0 && paginas[paginas.length - 1] < (meta?.totalPages ?? 0);
}

export function textoResultados(meta: MetaPaginacion | null, enPagina: number): string {
  if (!meta || meta.total === 0) {
    return 'Sin resultados';
  }
  const desde = (meta.page - 1) * meta.limit + 1;
  const hasta = desde + enPagina - 1;
  return `Mostrando ${desde} - ${hasta} de ${meta.total} resultados`;
}
