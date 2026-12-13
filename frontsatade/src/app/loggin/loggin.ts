import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from "@angular/router";
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';

import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-loggin',
  imports: [CommonModule, FormsModule],
  templateUrl: './loggin.html',
  styleUrl: './loggin.css',
})
export class Loggin implements OnInit {
  correo = '';
  contrasena = '';
  cargando = false;
  error = '';
  /** Muestra cómo recuperar el acceso (el restablecimiento lo hace un administrador). */
  mostrarAyudaContrasena = false;
  /** Alterna la contraseña entre oculta y visible (botón del ojo). */
  mostrarContrasena = false;

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.get('sesion') === 'expirada') {
      this.error = 'Tu sesion expiro. Inicia sesion nuevamente.';
    }
  }

  iniciarSesion() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.error = '';

    this.authService.login(this.correo.trim(), this.contrasena).subscribe({
      next: () => {
        this.cargando = false;
        this.router.navigateByUrl(this.rutaDestino());
      },
      error: (err: unknown) => {
        this.cargando = false;
        this.error = this.mensajeError(err);
      },
    });
  }

  /** Vuelve a la ruta protegida que se intentó abrir (solo rutas internas). */
  private rutaDestino(): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    return returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//')
      ? returnUrl
      : '/home';
  }

  private mensajeError(err: unknown): string {
    if (!(err instanceof HttpErrorResponse)) {
      return 'No se pudo iniciar sesion. Verifica tus datos.';
    }

    switch (err.status) {
      case 0:
        return 'No se pudo conectar con el servidor. Intenta mas tarde.';
      case 400:
        return 'Escribe un correo valido y tu contrasena.';
      case 401:
        return 'Correo o contrasena incorrectos.';
      case 429:
        return 'Demasiados intentos. Espera un minuto e intenta de nuevo.';
      default:
        return 'No se pudo iniciar sesion. Intenta mas tarde.';
    }
  }
}
