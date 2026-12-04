import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  ActualizarIntervencion,
  CambiarEstadoIntervencion,
  CrearIntervencion,
  FiltrosIntervenciones,
  IntervencionDetalle,
  IntervencionResumen,
  Pagina,
} from '../models';
import { aParametros } from './parametros';

/** Cliente de /intervenciones (backend/src/intervenciones/intervenciones.controller.ts). */
@Injectable({ providedIn: 'root' })
export class IntervencionService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/intervenciones`;

  listar(filtros: FiltrosIntervenciones = {}): Observable<Pagina<IntervencionResumen>> {
    return this.http.get<Pagina<IntervencionResumen>>(this.url, { params: aParametros(filtros) });
  }

  obtener(id: number): Observable<IntervencionDetalle> {
    return this.http.get<IntervencionDetalle>(`${this.url}/${id}`);
  }

  /** POST /intervenciones: la intervención nace PROGRAMADA. */
  crear(datos: CrearIntervencion): Observable<IntervencionDetalle> {
    return this.http.post<IntervencionDetalle>(this.url, datos);
  }

  /** PATCH /intervenciones/:id (solo PROGRAMADA o EN_PROCESO). */
  actualizar(id: number, datos: ActualizarIntervencion): Observable<IntervencionDetalle> {
    return this.http.patch<IntervencionDetalle>(`${this.url}/${id}`, datos);
  }

  /** PATCH /intervenciones/:id/estado. */
  cambiarEstado(id: number, datos: CambiarEstadoIntervencion): Observable<IntervencionDetalle> {
    return this.http.patch<IntervencionDetalle>(`${this.url}/${id}/estado`, datos);
  }

  /** POST /intervenciones/:id/seguimientos. */
  agregarSeguimiento(id: number, descripcion: string): Observable<IntervencionDetalle> {
    return this.http.post<IntervencionDetalle>(`${this.url}/${id}/seguimientos`, { descripcion });
  }
}
