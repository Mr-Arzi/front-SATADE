import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from "@angular/router";
import { CommonModule } from '@angular/common';

import { AuthService } from '../services/auth.service';
import { NotificacionService } from '../services/notificacion.service';
import { ReporteService } from '../services/reporte.service';
import { mensajeDeError } from '../services/api-error';
import { Dashboard } from '../models';
import { menuAbiertoAlIniciar } from '../menu-lateral';

interface Barra {
  etiqueta: string;
  valor: number;
  clase: string;
  altura: number;
}

@Component({
  selector: 'app-home',
  imports: [RouterLink, CommonModule],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home implements OnInit {
  private readonly reporteService = inject(ReporteService);
  private readonly authService = inject(AuthService);
  readonly notificaciones = inject(NotificacionService);

  stats: Dashboard | null = null;
  cargando = true;
  error = '';
  barras: Barra[] = this.calcularBarras(null);
  isMenuOpen = menuAbiertoAlIniciar();
  isUserMenuOpen = false;
  isNotificationsOpen = false;

  showAbout = false;

  /** Usuario de la sesión (encabezado). */
  get usuario() {
    return this.authService.usuario();
  }

  get rolUsuario() {
    return this.authService.rolEtiqueta();
  }

  toggleMenu() {
    this.isMenuOpen = !this.isMenuOpen;
  }

  toggleUserMenu() {
    this.isUserMenuOpen = !this.isUserMenuOpen;
    if (this.isUserMenuOpen) {
      this.isNotificationsOpen = false;
    }
  }

  closeUserMenu() {
    this.isUserMenuOpen = false;
  }

  cerrarSesion() {
    this.closeUserMenu();
    this.authService.logout();
  }

  toggleNotifications() {
    this.isNotificationsOpen = !this.isNotificationsOpen;
    if (this.isNotificationsOpen) {
      this.notificaciones.refrescar();
      this.isUserMenuOpen = false;
    }
  }

  closeNotifications() {
    this.isNotificationsOpen = false;
  }

  openAbout() {
    this.showAbout = true;
  }

  closeAbout() {
    this.showAbout = false;
  }

  ngOnInit(): void {
    this.notificaciones.refrescar();
    this.cargar();
  }

  /** GET /dashboard: datos reales del alcance del usuario. */
  cargar(): void {
    this.cargando = true;
    this.error = '';
    this.reporteService.dashboard().subscribe({
      next: (data) => {
        this.stats = data;
        this.barras = this.calcularBarras(data);
        this.cargando = false;
      },
      error: (error) => {
        this.cargando = false;
        this.error = mensajeDeError(error, 'No se pudieron cargar los indicadores del panel.');
      },
    });
  }

  get resumenGrafico(): string {
    return this.barras.map((b) => `${b.etiqueta}: ${b.valor}`).join(', ');
  }

  private calcularBarras(data: Dashboard | null): Barra[] {
    const n = data?.estudiantes.porNivel;
    const barras = [
      { etiqueta: 'Alto', valor: n?.ALTO ?? 0, clase: 'high' },
      { etiqueta: 'Medio', valor: n?.MEDIO ?? 0, clase: 'medium' },
      { etiqueta: 'Bajo', valor: n?.BAJO ?? 0, clase: 'low' },
      { etiqueta: 'Sin evaluación', valor: n?.SIN_EVALUACION ?? 0, clase: '' },
    ];
    const maximo = Math.max(1, ...barras.map((b) => b.valor));
    // 85 % como máximo para dejar sitio a la cifra sobre la barra.
    return barras.map((b) => ({ ...b, altura: (b.valor / maximo) * 85 }));
  }
}
