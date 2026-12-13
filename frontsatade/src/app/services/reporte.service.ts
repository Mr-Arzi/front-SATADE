import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { Dashboard, FiltrosReporte, Reporte } from '../models';
import { aParametros } from './parametros';

/** Cliente de /dashboard y /reportes (datos agregados según el alcance del rol). */
@Injectable({ providedIn: 'root' })
export class ReporteService {
  private readonly http = inject(HttpClient);

  /** GET /dashboard: indicadores del panel de inicio. */
  dashboard(): Observable<Dashboard> {
    return this.http.get<Dashboard>(`${environment.apiUrl}/dashboard`);
  }

  /** GET /reportes: reporte agregado con filtros. */
  resumen(filtros: FiltrosReporte = {}): Observable<Reporte> {
    return this.http.get<Reporte>(`${environment.apiUrl}/reportes`, { params: aParametros(filtros) });
  }

  /** GET /reportes/exportar: CSV (Excel) como Blob. */
  exportarCsv(filtros: FiltrosReporte = {}): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/reportes/exportar`, {
      params: aParametros(filtros),
      responseType: 'blob',
    });
  }
}
