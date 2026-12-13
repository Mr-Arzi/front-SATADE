import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { CarreraOpcion, Referencia, ResponsableOpcion, TutorOpcion } from '../models';

/** Cliente de /catalogos (backend/src/catalogos/catalogos.controller.ts). */
@Injectable({ providedIn: 'root' })
export class CatalogoService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/catalogos`;

  /** Carreras activas. */
  carreras(): Observable<CarreraOpcion[]> {
    return this.http.get<CarreraOpcion[]>(`${this.url}/carreras`);
  }

  /**
   * Grupos usados por estudiantes activos (el TUTOR solo ve los de sus
   * estudiantes). No es un catálogo cerrado: el grupo es texto libre.
   */
  grupos(carreraId?: number | null): Observable<string[]> {
    const params = carreraId ? new HttpParams().set('carreraId', carreraId) : undefined;
    return this.http.get<string[]>(`${this.url}/grupos`, { params });
  }

  /** Tutores activos asignables (solo ADMINISTRADOR y COORDINADOR). */
  tutores(): Observable<TutorOpcion[]> {
    return this.http.get<TutorOpcion[]>(`${this.url}/tutores`);
  }

  /** Tipos de intervención activos. */
  tiposIntervencion(): Observable<Referencia[]> {
    return this.http.get<Referencia[]>(`${this.url}/tipos-intervencion`);
  }

  /** Usuarios activos que pueden ser responsables de una intervención. */
  responsables(): Observable<ResponsableOpcion[]> {
    return this.http.get<ResponsableOpcion[]>(`${this.url}/responsables`);
  }
}
