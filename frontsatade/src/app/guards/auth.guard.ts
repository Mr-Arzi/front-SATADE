import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { Rol } from '../models';
import { AuthService } from '../services/auth.service';

/**
 * Exige una sesión vigente. Si la ruta declara `data: { roles: [...] }`,
 * exige además uno de esos roles (los mismos que aplica @Roles() en el
 * backend); sin el rol, redirige al inicio. El backend sigue siendo quien
 * autoriza: este guard solo evita mostrar pantallas que responderían 403.
 */
export const authGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.isAuthenticated()) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }

  const roles = route.data['roles'] as Rol[] | undefined;
  if (roles?.length && !authService.tieneRol(...roles)) {
    return router.createUrlTree(['/home']);
  }

  return true;
};

/** Pantalla de login: si ya hay sesión vigente, va directo al inicio. */
export const invitadoGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService.isAuthenticated() ? router.createUrlTree(['/home']) : true;
};
