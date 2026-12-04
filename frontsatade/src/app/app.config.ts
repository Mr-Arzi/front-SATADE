import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './interceptors/auth.interceptor';
import { AuthService } from './services/auth.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    // Con una sesión guardada, refresca el perfil (GET /auth/profile) sin
    // bloquear el arranque. Si el token ya no es válido, el interceptor
    // cierra la sesión; un error de red conserva la sesión local.
    provideAppInitializer(() => {
      const authService = inject(AuthService);
      if (authService.isAuthenticated()) {
        authService.sincronizarPerfil().subscribe({ error: () => undefined });
      }
    }),
  ],
};
