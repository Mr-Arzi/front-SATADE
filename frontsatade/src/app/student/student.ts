import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router, RouterLink } from "@angular/router";
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';

import { EstudianteService } from '../services/estudiante.service';
import { CatalogoService } from '../services/catalogo.service';
import { AuthService } from '../services/auth.service';
import { NotificacionService } from '../services/notificacion.service';
import { mensajeDeError } from '../services/api-error';
import {
  CarreraOpcion,
  EstadoEstudiante,
  EstudianteResumen,
  FiltrosEstudiantes,
  MetaPaginacion,
  NivelRiesgo,
} from '../models';
import { menuAbiertoAlIniciar } from '../menu-lateral';
import { AVISO_MODO_DEMOSTRACION, ModoDemostracionService, nivelSimulado } from '../services/modo-demostracion';

/** Estudiantes por página (el backend admite hasta 100). */
const POR_PAGINA = 10;

/** Clases de .risk-dot definidas en student.css. */
const CLASE_RIESGO: Record<NivelRiesgo, string> = {
  BAJO: 'low',
  MEDIO: 'medium',
  ALTO: 'high',
};

const ETIQUETA_RIESGO: Record<NivelRiesgo, string> = {
  BAJO: 'Bajo',
  MEDIO: 'Medio',
  ALTO: 'Alto',
};

@Component({
  selector: 'app-student',
  imports: [RouterLink, CommonModule, FormsModule],
  templateUrl: './student.html',
  styleUrl: './student.css',
})
export class Student implements OnInit, OnDestroy {
  /** Alertas abiertas del encabezado (datos reales del backend). */
  readonly notificaciones = inject(NotificacionService);

  /** «Modo demostración»: colores simulados solo en esta vista (sin tocar datos). */
  readonly modoDemostracion = inject(ModoDemostracionService);
  readonly avisoDemostracion = AVISO_MODO_DEMOSTRACION;

  estudiantes: EstudianteResumen[] = [];
  meta: MetaPaginacion | null = null;
  cargando = true;
  errorCarga = '';
  errorAccion = '';
  /** Estudiante con una baja o reactivación en curso. */
  procesandoId: number | null = null;

  // Catálogos de los filtros
  carreras: CarreraOpcion[] = [];
  grupos: string[] = [];

  // Filtros (se envían como query string a GET /estudiantes)
  busqueda = '';
  filtroCarreraId: number | null = null;
  filtroGrupo: string | null = null;
  filtroEstado: EstadoEstudiante = 'activos';
  pagina = 1;

  private peticionListado?: Subscription;

  constructor(
    private readonly router: Router,
    private readonly estudianteService: EstudianteService,
    private readonly catalogoService: CatalogoService,
    private readonly authService: AuthService
  ) {}

  isMenuOpen = menuAbiertoAlIniciar();
  isUserMenuOpen = false;
  isNotificationsOpen = false;
  openActionMenu: number | null = null;

  showAbout = false;

  /** Usuario de la sesión (encabezado). */
  get usuario() {
    return this.authService.usuario();
  }

  get rolUsuario() {
    return this.authService.rolEtiqueta();
  }

  /**
   * Registrar, editar, dar de baja, reactivar y filtrar por estado: solo
   * ADMINISTRADOR y COORDINADOR (el backend responde 403 al TUTOR).
   */
  get puedeGestionar(): boolean {
    return this.authService.tieneRol('ADMINISTRADOR', 'COORDINADOR');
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

  toggleActionMenu(rowId: number) {
    this.openActionMenu = this.openActionMenu === rowId ? null : rowId;
  }

  closeActionMenu() {
    this.openActionMenu = null;
  }

  openAbout() {
    this.showAbout = true;
  }

  closeAbout() {
    this.showAbout = false;
  }

  ngOnInit(): void {
    this.notificaciones.refrescar();
    this.cargarCarreras();
    this.cargarGrupos();
    this.cargarEstudiantes();
  }

  ngOnDestroy(): void {
    this.peticionListado?.unsubscribe();
  }

  // ─────────────────────────────── Listado ───────────────────────────────

  cargarEstudiantes(): void {
    this.peticionListado?.unsubscribe();
    this.cargando = true;
    this.errorCarga = '';
    this.closeActionMenu();

    const filtros: FiltrosEstudiantes = {
      page: this.pagina,
      limit: POR_PAGINA,
      q: this.busqueda,
      carreraId: this.filtroCarreraId,
      grupo: this.filtroGrupo,
    };
    if (this.puedeGestionar) {
      filtros.estado = this.filtroEstado;
    }

    this.peticionListado = this.estudianteService.listar(filtros).subscribe({
      next: ({ data, meta }) => {
        // Página fuera de rango (p. ej. tras dar de baja al último de la página).
        if (data.length === 0 && meta.totalPages > 0 && this.pagina > meta.totalPages) {
          this.pagina = meta.totalPages;
          this.cargarEstudiantes();
          return;
        }
        this.estudiantes = data;
        this.meta = meta;
        this.cargando = false;
      },
      error: (err: unknown) => {
        this.estudiantes = [];
        this.meta = null;
        this.cargando = false;
        this.errorCarga = mensajeDeError(
          err,
          'No se pudieron cargar los estudiantes. Intenta nuevamente.'
        );
      },
    });
  }

  aplicarFiltros(): void {
    this.pagina = 1;
    this.cargarEstudiantes();
  }

  cambiarCarrera(): void {
    // Los grupos dependen de la carrera: se recargan y se limpia el grupo elegido.
    this.filtroGrupo = null;
    this.cargarGrupos();
    this.aplicarFiltros();
  }

  irAPagina(pagina: number): void {
    const total = this.meta?.totalPages ?? 1;
    if (pagina < 1 || pagina > total || pagina === this.pagina || this.cargando) {
      return;
    }
    this.pagina = pagina;
    this.cargarEstudiantes();
  }

  /** Hasta 3 páginas alrededor de la actual. */
  get paginasVisibles(): number[] {
    const total = this.meta?.totalPages ?? 0;
    if (total === 0) {
      return [];
    }
    const inicio = Math.max(1, Math.min(this.pagina - 1, total - 2));
    const fin = Math.min(total, inicio + 2);
    const paginas: number[] = [];
    for (let p = inicio; p <= fin; p++) {
      paginas.push(p);
    }
    return paginas;
  }

  get hayPaginasOcultas(): boolean {
    const paginas = this.paginasVisibles;
    return paginas.length > 0 && paginas[paginas.length - 1] < (this.meta?.totalPages ?? 0);
  }

  get textoResultados(): string {
    if (!this.meta || this.meta.total === 0) {
      return 'Sin resultados';
    }
    const desde = (this.meta.page - 1) * this.meta.limit + 1;
    const hasta = desde + this.estudiantes.length - 1;
    return `Mostrando ${desde} - ${hasta} de ${this.meta.total} resultados`;
  }

  /**
   * El nivel mostrado es simulado solo si el modo demostración está activo y el
   * estudiante no tiene evaluación real: una evaluación real nunca se oculta.
   */
  esRiesgoSimulado(estudiante: EstudianteResumen): boolean {
    return this.modoDemostracion.activo() && !estudiante.riesgoActual;
  }

  claseRiesgo(estudiante: EstudianteResumen): string {
    if (estudiante.riesgoActual) return CLASE_RIESGO[estudiante.riesgoActual.nivel];
    if (this.esRiesgoSimulado(estudiante)) return `${CLASE_RIESGO[nivelSimulado(estudiante.id)]} simulado`;
    // Sin evaluación registrada: gris neutro, nunca un nivel supuesto.
    return 'neutral';
  }

  etiquetaRiesgo(estudiante: EstudianteResumen): string {
    if (estudiante.riesgoActual) {
      return `Riesgo ${ETIQUETA_RIESGO[estudiante.riesgoActual.nivel].toLowerCase()}`;
    }
    if (this.esRiesgoSimulado(estudiante)) {
      return `Riesgo ${ETIQUETA_RIESGO[nivelSimulado(estudiante.id)].toLowerCase()} (simulado, demostración)`;
    }
    return 'Sin evaluación de riesgo';
  }

  // ────────────────────────────── Catálogos ──────────────────────────────

  private cargarCarreras(): void {
    this.catalogoService.carreras().subscribe({
      next: (carreras) => (this.carreras = carreras),
      error: (err: unknown) => {
        this.errorAccion = mensajeDeError(err, 'No se pudo cargar el catalogo de carreras.');
      },
    });
  }

  private cargarGrupos(): void {
    this.catalogoService.grupos(this.filtroCarreraId).subscribe({
      next: (grupos) => (this.grupos = grupos),
      error: (err: unknown) => {
        this.grupos = [];
        this.errorAccion = mensajeDeError(err, 'No se pudo cargar el catalogo de grupos.');
      },
    });
  }

  // ─────────────────────────────── Acciones ──────────────────────────────

  goToProfile(studentId: number) {
    this.router.navigate(['/perfil-estudiante', studentId]);
  }

  editarEstudiante(id: number) {
    this.closeActionMenu();
    this.router.navigate(['/registrar', id]);
  }

  /** DELETE /estudiantes/:id: baja lógica, reversible. */
  darDeBaja(estudiante: EstudianteResumen) {
    this.closeActionMenu();

    const confirmado = confirm(
      `¿Deseas dar de baja a ${estudiante.nombre}? Su asignacion de tutor se cerrara. ` +
        'Podras reactivarlo despues desde el filtro de inactivos.'
    );
    if (!confirmado) {
      return;
    }

    this.ejecutarAccion(estudiante.id, 'baja');
  }

  /** POST /estudiantes/:id/reactivar: el estudiante vuelve sin tutor. */
  reactivar(estudiante: EstudianteResumen) {
    this.closeActionMenu();

    const confirmado = confirm(
      `¿Deseas reactivar a ${estudiante.nombre}? Quedara sin tutor asignado hasta que se le asigne uno.`
    );
    if (!confirmado) {
      return;
    }

    this.ejecutarAccion(estudiante.id, 'reactivar');
  }

  private ejecutarAccion(id: number, accion: 'baja' | 'reactivar'): void {
    this.procesandoId = id;
    this.errorAccion = '';

    const peticion =
      accion === 'baja'
        ? this.estudianteService.darDeBaja(id)
        : this.estudianteService.reactivar(id);

    peticion.subscribe({
      next: () => {
        this.procesandoId = null;
        this.cargarEstudiantes();
      },
      error: (err: unknown) => {
        this.procesandoId = null;
        this.errorAccion = mensajeDeError(
          err,
          accion === 'baja'
            ? 'No se pudo dar de baja al estudiante. Intenta nuevamente.'
            : 'No se pudo reactivar al estudiante. Intenta nuevamente.'
        );
      },
    });
  }
}
