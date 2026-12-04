import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { AuthService } from '../services/auth.service';
import { CatalogoService } from '../services/catalogo.service';
import { NotificacionService } from '../services/notificacion.service';
import { ReporteService } from '../services/reporte.service';
import { mensajeDeError } from '../services/api-error';
import { CarreraOpcion, Reporte } from '../models';
import { menuAbiertoAlIniciar } from '../menu-lateral';

interface PuntoLinea {
  x: number;
  y: number;
  valor: number;
  etiqueta: string;
}

@Component({
  selector: 'app-reportes',
  imports: [RouterLink, CommonModule, FormsModule],
  templateUrl: './reportes.html',
  styleUrl: './reportes.css',
})
export class Reportes implements OnInit {
  private readonly reporteService = inject(ReporteService);
  private readonly catalogoService = inject(CatalogoService);
  private readonly authService = inject(AuthService);
  readonly notificaciones = inject(NotificacionService);

  isMenuOpen = menuAbiertoAlIniciar();
  isUserMenuOpen = false;
  isNotificationsOpen = false;

  showAbout = false;

  carreras: CarreraOpcion[] = [];
  grupos: string[] = [];
  carreraId: number | null = null;
  grupo = '';

  reporte: Reporte | null = null;
  cargando = true;
  error = '';
  exportando = false;
  errorExportar = '';
  puntosLinea: PuntoLinea[] = [];

  /** Usuario de la sesión (encabezado). */
  get usuario() {
    return this.authService.usuario();
  }

  get rolUsuario() {
    return this.authService.rolEtiqueta();
  }

  ngOnInit(): void {
    this.notificaciones.refrescar();
    this.catalogoService.carreras().subscribe({
      next: (carreras) => (this.carreras = carreras),
      error: () => (this.carreras = []),
    });
    this.cargarGrupos();
    this.cargar();
  }

  cambiarCarrera(): void {
    this.grupo = '';
    this.cargarGrupos();
  }

  private cargarGrupos(): void {
    this.catalogoService.grupos(this.carreraId).subscribe({
      next: (grupos) => (this.grupos = grupos),
      error: () => (this.grupos = []),
    });
  }

  private get filtros() {
    return { carreraId: this.carreraId, grupo: this.grupo };
  }

  /** GET /reportes con los filtros seleccionados. */
  cargar(): void {
    this.cargando = true;
    this.error = '';
    this.reporteService.resumen(this.filtros).subscribe({
      next: (reporte) => {
        this.reporte = reporte;
        this.puntosLinea = this.calcularLinea(reporte);
        this.cargando = false;
      },
      error: (error) => {
        this.reporte = null;
        this.puntosLinea = [];
        this.cargando = false;
        this.error = mensajeDeError(error, 'No se pudo generar el reporte.');
      },
    });
  }

  get descripcionFiltros(): string {
    const partes: string[] = [];
    const carrera = this.carreras.find((c) => c.id === this.reporte?.filtros.carreraId);
    if (carrera) partes.push(`Carrera: ${carrera.nombre}`);
    if (this.reporte?.filtros.grupo) partes.push(`Grupo: ${this.reporte.filtros.grupo}`);
    return partes.join(' · ');
  }

  // ─────────────────────────── Gráficas ───────────────────────────

  porcentaje(valor: number): number {
    const total = this.reporte?.estudiantesActivos ?? 0;
    return total ? Math.round((valor / total) * 100) : 0;
  }

  /** Pastel con los mismos colores de la leyenda (gris = sin evaluación). */
  get fondoPastel(): string {
    const d = this.reporte?.distribucionRiesgo;
    const total = this.reporte?.estudiantesActivos ?? 0;
    if (!d || !total) {
      return '#e5e7eb';
    }
    const tramos: [string, number][] = [
      ['#22c55e', d.BAJO],
      ['#f59e0b', d.MEDIO],
      ['#ef4444', d.ALTO],
      ['#cbd5e1', d.SIN_EVALUACION],
    ];
    let acumulado = 0;
    const partes = tramos.map(([color, valor]) => {
      const inicio = acumulado;
      acumulado += (valor / total) * 100;
      return `${color} ${inicio}% ${acumulado}%`;
    });
    return `conic-gradient(${partes.join(', ')})`;
  }

  get resumenPastel(): string {
    const d = this.reporte?.distribucionRiesgo;
    return d
      ? `Bajo ${d.BAJO}, Medio ${d.MEDIO}, Alto ${d.ALTO}, Sin evaluación ${d.SIN_EVALUACION}`
      : '';
  }

  get polilinea(): string {
    return this.puntosLinea.map((p) => `${p.x},${p.y}`).join(' ');
  }

  get resumenLinea(): string {
    return this.puntosLinea.map((p) => `${p.etiqueta}: ${p.valor}`).join(', ');
  }

  private calcularLinea(reporte: Reporte): PuntoLinea[] {
    const periodos = reporte.alertasPorPeriodo;
    if (periodos.length === 0) {
      return [];
    }
    const maximo = Math.max(1, ...periodos.map((p) => p.total));
    const ancho = 300;
    const paso = periodos.length > 1 ? ancho / (periodos.length - 1) : 0;
    return periodos.map((p, i) => ({
      x: periodos.length > 1 ? 30 + i * paso : 180,
      // Eje vertical: 150 (cero) a 30 (máximo).
      y: 150 - (p.total / maximo) * 120,
      valor: p.total,
      etiqueta: p.periodo.clave,
    }));
  }

  // ─────────────────────────── Exportación ───────────────────────────

  /** Descarga el CSV (compatible con Excel) generado por el backend. */
  exportarExcel(): void {
    if (this.exportando) {
      return;
    }
    this.exportando = true;
    this.errorExportar = '';
    this.reporteService.exportarCsv(this.filtros).subscribe({
      next: (archivo) => {
        this.exportando = false;
        const url = URL.createObjectURL(archivo);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = `satade-reporte-${new Date().toISOString().slice(0, 10)}.csv`;
        enlace.click();
        URL.revokeObjectURL(url);
      },
      error: (error) => {
        this.exportando = false;
        this.errorExportar = mensajeDeError(error, 'No se pudo exportar el reporte.');
      },
    });
  }

  /** PDF mediante el diálogo de impresión del navegador ("Guardar como PDF"). */
  exportarPdf(): void {
    window.print();
  }

  // ─────────────────────────── Encabezado ───────────────────────────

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
}
