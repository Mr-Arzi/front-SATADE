import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from "@angular/router";

import { EstudianteService } from '../services/estudiante.service';
import { AuthService } from '../services/auth.service';
import { NotificacionService } from '../services/notificacion.service';
import { AlertaService } from '../services/alerta.service';
import { IntervencionService } from '../services/intervencion.service';
import { ETIQUETA_ESTADO_ALERTA, ETIQUETA_ESTADO_INTERVENCION } from '../services/etiquetas';
import { mensajeDeError } from '../services/api-error';
import {
  AlertaResumen,
  IntervencionResumen,
  EstadoInscripcion,
  EstadoPeriodo,
  EstudianteDetalle,
  HistorialAcademico,
  NivelRiesgo,
} from '../models';
import { menuAbiertoAlIniciar } from '../menu-lateral';

const ETIQUETA_RIESGO: Record<NivelRiesgo, string> = {
  BAJO: 'Bajo',
  MEDIO: 'Medio',
  ALTO: 'Alto',
};

const ETIQUETA_PERIODO: Record<EstadoPeriodo, string> = {
  PLANIFICADO: 'Planificado',
  EN_CURSO: 'En curso',
  FINALIZADO: 'Finalizado',
  CANCELADO: 'Cancelado',
};

const ETIQUETA_INSCRIPCION: Record<EstadoInscripcion, string> = {
  INSCRITA: 'Inscrita',
  CURSANDO: 'Cursando',
  APROBADA: 'Aprobada',
  REPROBADA: 'Reprobada',
  BAJA: 'Baja',
};

@Component({
  selector: 'app-student-profile',
  imports: [RouterLink, CommonModule],
  templateUrl: './student-profile.html',
  styleUrl: './student-profile.css',
})
export class StudentProfile implements OnInit {
  /** Alertas abiertas del encabezado (datos reales del backend). */
  readonly notificaciones = inject(NotificacionService);
  private readonly alertaService = inject(AlertaService);
  private readonly intervencionService = inject(IntervencionService);

  readonly etiquetaEstadoAlerta = ETIQUETA_ESTADO_ALERTA;
  readonly etiquetaEstadoIntervencion = ETIQUETA_ESTADO_INTERVENCION;

  /** Seguimiento real del estudiante (sustituye a la recomendación fija anterior). */
  alertasActivas: AlertaResumen[] = [];
  totalAlertasActivas = 0;
  intervenciones: IntervencionResumen[] = [];
  totalIntervenciones = 0;
  cargandoSeguimiento = true;
  errorSeguimiento = '';

  estudiante: EstudianteDetalle | null = null;
  cargando = true;
  errorCarga = '';

  historial: HistorialAcademico | null = null;
  cargandoHistorial = true;
  errorHistorial = '';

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

  constructor(
    private readonly route: ActivatedRoute,
    private readonly estudianteService: EstudianteService,
    private readonly authService: AuthService
  ) {}

  ngOnInit(): void {
    this.notificaciones.refrescar();
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.cargando = false;
      this.cargandoHistorial = false;
      return;
    }

    this.estudianteService.obtener(id).subscribe({
      next: (data) => {
        this.estudiante = data;
        this.cargando = false;
      },
      error: (err: unknown) => {
        this.cargando = false;
        this.errorCarga = mensajeDeError(err, 'No se pudo cargar el perfil del estudiante.');
      },
    });

    this.cargarSeguimiento(id);

    // Independiente del perfil: si falla, el resto del perfil se sigue mostrando.
    this.estudianteService.historialAcademico(id).subscribe({
      next: (data) => {
        this.historial = data;
        this.cargandoHistorial = false;
      },
      error: (err: unknown) => {
        this.cargandoHistorial = false;
        this.errorHistorial = mensajeDeError(err, 'No se pudo cargar el historial academico.');
      },
    });
  }

  /** Alertas abiertas o en seguimiento e intervenciones recientes del estudiante. */
  private cargarSeguimiento(id: number): void {
    let pendientes = 2;
    const terminar = () => {
      pendientes--;
      if (pendientes === 0) {
        this.cargandoSeguimiento = false;
      }
    };
    const fallo = (err: unknown) => {
      this.errorSeguimiento = mensajeDeError(err, 'No se pudo cargar el seguimiento.');
      terminar();
    };
    this.alertaService.listar({ estudianteId: id, limit: 100 }).subscribe({
      next: (pagina) => {
        const activas = pagina.data.filter((a) => a.estado === 'ABIERTA' || a.estado === 'EN_SEGUIMIENTO');
        this.alertasActivas = activas.slice(0, 3);
        this.totalAlertasActivas = activas.length;
        terminar();
      },
      error: fallo,
    });
    this.intervencionService.listar({ estudianteId: id, limit: 3 }).subscribe({
      next: (pagina) => {
        this.intervenciones = pagina.data;
        this.totalIntervenciones = pagina.meta.total;
        terminar();
      },
      error: fallo,
    });
  }

  /** Edad calculada desde fechaNacimiento ('AAAA-MM-DD'); null si no se registró. */
  get edad(): number | null {
    const fecha = this.estudiante?.fechaNacimiento;
    if (!fecha) {
      return null;
    }
    const [anio, mes, dia] = fecha.split('-').map(Number);
    const hoy = new Date();
    let edad = hoy.getFullYear() - anio;
    if (hoy.getMonth() + 1 < mes || (hoy.getMonth() + 1 === mes && hoy.getDate() < dia)) {
      edad--;
    }
    return edad;
  }

  get riesgo(): string {
    const nivel = this.estudiante?.riesgoActual?.nivel;
    return nivel ? ETIQUETA_RIESGO[nivel] : 'Sin evaluacion';
  }

  /** Periodo más reciente del historial (el backend los ordena del más reciente al más antiguo). */
  get periodoReciente() {
    return this.historial?.periodos[0] ?? null;
  }

  etiquetaPeriodo(estado: EstadoPeriodo): string {
    return ETIQUETA_PERIODO[estado] ?? estado;
  }

  etiquetaInscripcion(estado: EstadoInscripcion): string {
    return ETIQUETA_INSCRIPCION[estado] ?? estado;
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

}
