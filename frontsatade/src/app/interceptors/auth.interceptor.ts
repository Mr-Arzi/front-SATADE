import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from '../services/auth.service';

const LOGIN_URL = `${environment.apiUrl}/auth/login`;

/**
 * - Adjunta `Authorization: Bearer <token>` solo a las peticiones dirigidas a
 *   la API de SATADE (nunca a otros orígenes) y nunca al login.
 * - Ante un 401 de la API (token ausente, vencido, revocado o usuario
 *   inactivo) cierra la sesión y vuelve al login. Un 401 del propio login
 *   significa credenciales inválidas y lo gestiona la pantalla de login.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  const authService = inject(AuthService);
  const esLogin = req.url === LOGIN_URL;
  const token = esLogin ? null : authService.getToken();
  const peticion = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(peticion).pipe(
    catchError((error: unknown) => {
      if (!esLogin && error instanceof HttpErrorResponse && error.status === 401) {
        authService.logout({ sesionExpirada: true });
      }
      return throwError(() => error);
    })
  );
};
