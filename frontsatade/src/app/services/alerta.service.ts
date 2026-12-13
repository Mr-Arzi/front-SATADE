import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  AlertaDetalle,
  AlertaResumen,
  CrearAlerta,
  EstadoAlerta,
  FiltrosAlertas,
  Pagina,
} from '../models';
import { aParametros } from './parametros';

/**
 * Cliente de /alertas (backend/src/alertas/alertas.controller.ts). Sin datos
 * simulados: los errores HTTP llegan al componente (ver api-error.ts).
 */
@Injectable({ providedIn: 'root' })
export class AlertaService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/alertas`;

  /** GET /alertas: lista paginada (más recientes primero). */
  listar(filtros: FiltrosAlertas = {}): Observable<Pagina<AlertaResumen>> {
    return this.http.get<Pagina<AlertaResumen>>(this.url, { params: aParametros(filtros) });
  }

  /** GET /alertas/:id: detalle con historial, evaluación e intervenciones. */
  obtener(id: number): Observable<AlertaDetalle> {
    return this.http.get<AlertaDetalle>(`${this.url}/${id}`);
  }

  /** POST /alertas: registra una alerta MANUAL. */
  crear(datos: CrearAlerta): Observable<AlertaDetalle> {
    return this.http.post<AlertaDetalle>(this.url, datos);
  }

  /** PATCH /alertas/:id/estado: cambia el estado (queda en el historial). */
  cambiarEstado(id: number, estado: EstadoAlerta, comentario?: string): Observable<AlertaDetalle> {
    const cuerpo = comentario?.trim() ? { estado, comentario: comentario.trim() } : { estado };
    return this.http.patch<AlertaDetalle>(`${this.url}/${id}/estado`, cuerpo);
  }
}
