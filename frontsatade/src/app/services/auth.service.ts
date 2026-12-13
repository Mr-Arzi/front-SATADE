import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

import { environment } from '../../environments/environment';
import { LoginResponse, Rol, UsuarioSesion } from '../models';

const TOKEN_KEY = 'satade_token';
const USER_KEY = 'satade_usuario';
/** Momento (epoch ms) en que vence el token, calculado con `expiresIn` del login. */
const EXPIRES_KEY = 'satade_expira';

/** Texto que muestra el encabezado para cada rol del backend. */
export const ETIQUETAS_ROL: Record<Rol, string> = {
  ADMINISTRADOR: 'Administrador',
  COORDINADOR: 'Coordinador',
  TUTOR: 'Tutor',
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly usuarioActual = signal<UsuarioSesion | null>(this.leerUsuario());

  /** Usuario de la sesión actual (null sin sesión). */
  readonly usuario = this.usuarioActual.asReadonly();

  /** Rol en texto legible para el encabezado ("Administrador", "Tutor"...). */
  readonly rolEtiqueta = computed(() => {
    const usuario = this.usuarioActual();
    return usuario ? (ETIQUETAS_ROL[usuario.rol] ?? usuario.rol) : '';
  });

  /** POST /auth/login. Guarda la sesión si las credenciales son válidas. */
  login(correo: string, contrasena: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${environment.apiUrl}/auth/login`, { correo, contrasena })
      .pipe(tap((response) => this.guardarSesion(response)));
  }

  /**
   * GET /auth/profile. Actualiza los datos del usuario (nombre o rol pueden
   * haber cambiado desde el login). Un 401 lo gestiona el interceptor.
   */
  sincronizarPerfil(): Observable<UsuarioSesion | null> {
    return this.http.get<UsuarioSesion>(`${environment.apiUrl}/auth/profile`).pipe(
      tap((usuario) => {
        localStorage.setItem(USER_KEY, JSON.stringify(usuario));
        this.usuarioActual.set(usuario);
      })
    );
  }

  /**
   * Cierra la sesión local y vuelve al login. `sesionExpirada` indica a la
   * pantalla de login que muestre el aviso correspondiente.
   */
  logout(opciones?: { sesionExpirada?: boolean }): void {
    this.limpiarSesion();
    this.router.navigate(
      ['/login'],
      opciones?.sesionExpirada ? { queryParams: { sesion: 'expirada' } } : undefined
    );
  }

  getUsuario(): UsuarioSesion | null {
    return this.usuarioActual();
  }

  /** Token vigente, o null si no hay sesión o ya venció. */
  getToken(): string | null {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      return null;
    }

    const expira = Number(localStorage.getItem(EXPIRES_KEY));
    if (!expira || Date.now() >= expira) {
      this.limpiarSesion();
      return null;
    }

    return token;
  }

  isAuthenticated(): boolean {
    return this.getToken() !== null && this.usuarioActual() !== null;
  }

  /** true si el usuario autenticado tiene alguno de los roles indicados. */
  tieneRol(...roles: Rol[]): boolean {
    const usuario = this.usuarioActual();
    return !!usuario && roles.includes(usuario.rol);
  }

  private guardarSesion(response: LoginResponse): void {
    localStorage.setItem(TOKEN_KEY, response.accessToken);
    localStorage.setItem(EXPIRES_KEY, String(Date.now() + response.expiresIn * 1000));
    localStorage.setItem(USER_KEY, JSON.stringify(response.usuario));
    this.usuarioActual.set(response.usuario);
  }

  private limpiarSesion(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EXPIRES_KEY);
    localStorage.removeItem(USER_KEY);
    this.usuarioActual.set(null);
  }

  private leerUsuario(): UsuarioSesion | null {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as UsuarioSesion;
    } catch {
      return null;
    }
  }
}
