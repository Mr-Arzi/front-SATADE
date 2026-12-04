import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  ActualizarEstudiante,
  AsignarTutor,
  CrearEstudiante,
  EstudianteDetalle,
  FiltrosEstudiantes,
  HistorialAcademico,
  PaginaEstudiantes,
} from '../models';

/**
 * Cliente de /estudiantes (backend/src/estudiantes/estudiantes.controller.ts).
 * No sustituye errores por datos simulados: los errores HTTP llegan al
 * componente, que muestra un mensaje (ver api-error.ts).
 */
@Injectable({ providedIn: 'root' })
export class EstudianteService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/estudiantes`;

  /** GET /estudiantes: lista paginada con filtros. */
  listar(filtros: FiltrosEstudiantes = {}): Observable<PaginaEstudiantes> {
    let params = new HttpParams();
    if (filtros.page) params = params.set('page', filtros.page);
    if (filtros.limit) params = params.set('limit', filtros.limit);
    if (filtros.q?.trim()) params = params.set('q', filtros.q.trim());
    if (filtros.carreraId) params = params.set('carreraId', filtros.carreraId);
    if (filtros.grupo) params = params.set('grupo', filtros.grupo);
    if (filtros.tutorId) params = params.set('tutorId', filtros.tutorId);
    // `estado` solo se envía si se indica: un TUTOR que lo envíe recibe 403.
    if (filtros.estado) params = params.set('estado', filtros.estado);

    return this.http.get<PaginaEstudiantes>(this.url, { params });
  }

  /** GET /estudiantes/:id: perfil con historial de tutores. */
  obtener(id: number): Observable<EstudianteDetalle> {
    return this.http.get<EstudianteDetalle>(`${this.url}/${id}`);
  }

  /** POST /estudiantes (ADMINISTRADOR, COORDINADOR). */
  crear(datos: CrearEstudiante): Observable<EstudianteDetalle> {
    return this.http.post<EstudianteDetalle>(this.url, datos);
  }

  /** PATCH /estudiantes/:id: edición parcial (no cambia tutor ni estado). */
  actualizar(id: number, datos: ActualizarEstudiante): Observable<EstudianteDetalle> {
    return this.http.patch<EstudianteDetalle>(`${this.url}/${id}`, datos);
  }

  /** PUT /estudiantes/:id/tutor: asigna, cambia o quita el tutor (queda en el historial). */
  asignarTutor(id: number, datos: AsignarTutor): Observable<EstudianteDetalle> {
    return this.http.put<EstudianteDetalle>(`${this.url}/${id}/tutor`, datos);
  }

  /** DELETE /estudiantes/:id: baja lógica (reversible con reactivar). */
  darDeBaja(id: number): Observable<EstudianteDetalle> {
    return this.http.delete<EstudianteDetalle>(`${this.url}/${id}`);
  }

  /** POST /estudiantes/:id/reactivar: vuelve a activo, sin tutor. */
  reactivar(id: number): Observable<EstudianteDetalle> {
    return this.http.post<EstudianteDetalle>(`${this.url}/${id}/reactivar`, {});
  }

  /** GET /estudiantes/:id/historial-academico. */
  historialAcademico(id: number): Observable<HistorialAcademico> {
    return this.http.get<HistorialAcademico>(`${this.url}/${id}/historial-academico`);
  }
}
