import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, debounceTime, distinctUntilChanged, switchMap, of, catchError } from 'rxjs';

import { AlertaService } from '../services/alerta.service';
import { AuthService } from '../services/auth.service';
import { CatalogoService } from '../services/catalogo.service';
import { EstudianteService } from '../services/estudiante.service';
import { IntervencionService } from '../services/intervencion.service';
import { NotificacionService } from '../services/notificacion.service';
import { mensajeDeError } from '../services/api-error';
import {
  CLASE_NIVEL,
  ESTADOS_ALERTA,
  ETIQUETA_ESTADO_ALERTA,
  ETIQUETA_ESTADO_INTERVENCION,
  ETIQUETA_NIVEL,
  ETIQUETA_ORIGEN,
  ETIQUETA_RESULTADO,
  NIVELES,
  hoyLocal,
} from '../services/etiquetas';
import { hayPaginasOcultas, paginasVisibles, textoResultados } from '../services/paginacion';
import {
  AlertaDetalle,
  AlertaResumen,
  CarreraOpcion,
  EstadoAlerta,
  EstudianteResumen,
  MetaPaginacion,
  NivelRiesgo,
  OrigenAlerta,
  Referencia,
  ResponsableOpcion,
} from '../models';
import { menuAbiertoAlIniciar } from '../menu-lateral';

const POR_PAGINA = 10;

@Component({
  selector: 'app-alerts',
  imports: [RouterLink, CommonModule, FormsModule],
  templateUrl: './alerts.html',
  styleUrl: './alerts.css',
})
export class Alerts implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly alertaService = inject(AlertaService);
  private readonly intervencionService = inject(IntervencionService);
  private readonly estudianteService = inject(EstudianteService);
  private readonly catalogoService = inject(CatalogoService);
  private readonly authService = inject(AuthService);
  readonly notificaciones = inject(NotificacionService);

  // Etiquetas para la plantilla.
  readonly etiquetaNivel = ETIQUETA_NIVEL;
  readonly claseNivel = CLASE_NIVEL;
  readonly etiquetaEstado = ETIQUETA_ESTADO_ALERTA;
  readonly etiquetaOrigen = ETIQUETA_ORIGEN;
  readonly etiquetaEstadoIntervencion = ETIQUETA_ESTADO_INTERVENCION;
  readonly etiquetaResultado = ETIQUETA_RESULTADO;
  readonly estados = ESTADOS_ALERTA;
  readonly niveles = NIVELES;

  isMenuOpen = menuAbiertoAlIniciar();
  isUserMenuOpen = false;
  isNotificationsOpen = false;
  showAbout = false;

  // ── Listado ──
  alertas: AlertaResumen[] = [];
  meta: MetaPaginacion | null = null;
  pagina = 1;
  cargando = true;
  errorCarga = '';
  mensaje = '';
  busqueda = '';
  carreraId: number | null = null;
  grupo = '';
  nivel: NivelRiesgo | null = null;
  estado: EstadoAlerta | null = null;
  origen: OrigenAlerta | null = null;
  estudianteId: number | null = null;
  carreras: CarreraOpcion[] = [];
  grupos: string[] = [];

  // ── Detalle ──
  detalle: AlertaDetalle | null = null;
  showDetalle = false;
  cargandoDetalle = false;
  errorDetalle = '';
  nuevoEstado: EstadoAlerta | '' = '';
  comentarioEstado = '';
  guardandoEstado = false;
  errorEstado = '';

  // ── Alta de alerta manual ──
  showCrear = false;
  busquedaEstudiante = '';
  opcionesEstudiantes: EstudianteResumen[] = [];
  buscandoEstudiantes = false;
  errorBusqueda = '';
  nuevaAlerta = this.alertaVacia();
  guardandoAlerta = false;
  errorAlerta = '';
  private readonly busquedaEstudiante$ = new Subject<string>();
  private suscripcionBusqueda?: Subscription;
  private suscripcionRuta?: Subscription;

  // ── Asignar intervención ──
  showIntervention = false;
  alertaIntervencion: AlertaResumen | null = null;
  tipos: Referencia[] = [];
  responsables: ResponsableOpcion[] = [];
  errorCatalogosIntervencion = '';
  tipoId: number | null = null;
  fechaIntervencion = hoyLocal();
  modoResponsable: 'usuario' | 'externo' = 'usuario';
  responsableId: number | null = null;
  responsableExterno = '';
  notasIntervencion = '';
  guardandoIntervencion = false;
  errorIntervencion = '';

  get usuario() {
    return this.authService.usuario();
  }

  get rolUsuario() {
    return this.authService.rolEtiqueta();
  }

  get paginasVisibles(): number[] {
    return paginasVisibles(this.meta, this.pagina);
  }

  get hayPaginasOcultas(): boolean {
    return hayPaginasOcultas(this.meta, this.pagina);
  }

  get textoResultados(): string {
    return textoResultados(this.meta, this.alertas.length);
  }

  ngOnInit(): void {
    this.notificaciones.refrescar();
    const params = this.route.snapshot.queryParamMap;
    const estudianteId = Number(params.get('estudianteId'));
    this.estudianteId = Number.isInteger(estudianteId) && estudianteId > 0 ? estudianteId : null;

    this.catalogoService.carreras().subscribe({
      next: (carreras) => (this.carreras = carreras),
      error: () => (this.carreras = []),
    });
    this.cargarGrupos();
    this.cargar();

    // ?alerta=ID abre el detalle (lo usan las notificaciones del encabezado,
    // también cuando ya se está en esta pantalla).
    this.suscripcionRuta = this.route.queryParamMap.subscribe((mapa) => {
      const alertaId = Number(mapa.get('alerta'));
      if (Number.isInteger(alertaId) && alertaId > 0 && this.detalle?.id !== alertaId) {
        this.verDetalle(alertaId);
      }
    });

    this.suscripcionBusqueda = this.busquedaEstudiante$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((texto) => {
          this.buscandoEstudiantes = true;
          this.errorBusqueda = '';
          return this.estudianteService.listar({ q: texto, limit: 20 }).pipe(
            catchError((error) => {
              this.errorBusqueda = mensajeDeError(error, 'No se pudo buscar estudiantes.');
              return of(null);
            })
          );
        })
      )
      .subscribe((pagina) => {
        this.buscandoEstudiantes = false;
        this.opcionesEstudiantes = pagina?.data ?? [];
      });
  }

  ngOnDestroy(): void {
    this.suscripcionBusqueda?.unsubscribe();
    this.suscripcionRuta?.unsubscribe();
  }

  /** compareWith del select de estudiantes (los objetos cambian entre búsquedas). */
  mismoEstudiante(a: EstudianteResumen | null, b: EstudianteResumen | null): boolean {
    return a?.id === b?.id;
  }

  // ─────────────────────────────── Listado ───────────────────────────────

  cargar(): void {
    this.cargando = true;
    this.errorCarga = '';
    this.alertaService
      .listar({
        page: this.pagina,
        limit: POR_PAGINA,
        q: this.busqueda,
        carreraId: this.carreraId,
        grupo: this.grupo,
        nivel: this.nivel,
        estado: this.estado,
        origen: this.origen,
        estudianteId: this.estudianteId,
      })
      .subscribe({
        next: (pagina) => {
          this.alertas = pagina.data;
          this.meta = pagina.meta;
          this.cargando = false;
          // Si la página quedó fuera de rango (p. ej. tras filtrar), vuelve a la última.
          if (pagina.data.length === 0 && pagina.meta.totalPages > 0 && this.pagina > pagina.meta.totalPages) {
            this.irAPagina(pagina.meta.totalPages);
          }
        },
        error: (error) => {
          this.alertas = [];
          this.meta = null;
          this.cargando = false;
          this.errorCarga = mensajeDeError(error, 'No se pudieron cargar las alertas.');
        },
      });
  }

  aplicarFiltros(): void {
    this.pagina = 1;
    this.mensaje = '';
    this.cargar();
  }

  cambiarCarrera(): void {
    this.grupo = '';
    this.cargarGrupos();
    this.aplicarFiltros();
  }

  /** Las píldoras de la leyenda filtran por nivel (un segundo clic quita el filtro). */
  filtrarNivel(nivel: NivelRiesgo): void {
    this.nivel = this.nivel === nivel ? null : nivel;
    this.aplicarFiltros();
  }

  quitarFiltroEstudiante(): void {
    this.estudianteId = null;
    this.router.navigate([], { queryParams: {} });
    this.aplicarFiltros();
  }

  irAPagina(pagina: number): void {
    const total = this.meta?.totalPages ?? 1;
    if (pagina < 1 || pagina > total || pagina === this.pagina) {
      return;
    }
    this.pagina = pagina;
    this.cargar();
  }

  private cargarGrupos(): void {
    this.catalogoService.grupos(this.carreraId).subscribe({
      next: (grupos) => (this.grupos = grupos),
      error: () => (this.grupos = []),
    });
  }

  goToHistory(alerta: AlertaResumen): void {
    this.router.navigate(['/registro-intervenciones'], {
      queryParams: { estudianteId: alerta.estudiante.id },
    });
  }

  // ─────────────────────────────── Detalle ───────────────────────────────

  verDetalle(id: number): void {
    this.showDetalle = true;
    this.cargandoDetalle = true;
    this.errorDetalle = '';
    this.errorEstado = '';
    this.detalle = null;
    this.alertaService.obtener(id).subscribe({
      next: (detalle) => this.mostrarDetalle(detalle),
      error: (error) => {
        this.cargandoDetalle = false;
        this.errorDetalle = mensajeDeError(error, 'No se pudo cargar la alerta.');
      },
    });
  }

  private mostrarDetalle(detalle: AlertaDetalle): void {
    this.detalle = detalle;
    this.cargandoDetalle = false;
    this.nuevoEstado = '';
    this.comentarioEstado = '';
  }

  cerrarDetalle(): void {
    this.showDetalle = false;
    this.detalle = null;
    if (this.route.snapshot.queryParamMap.has('alerta')) {
      this.router.navigate([], {
        queryParams: { alerta: null },
        queryParamsHandling: 'merge',
      });
    }
  }

  /** Estados a los que puede pasar la alerta (cualquiera distinto del actual). */
  get estadosDisponibles(): EstadoAlerta[] {
    return this.estados.filter((e) => e !== this.detalle?.estado);
  }

  guardarEstado(): void {
    if (!this.detalle || !this.nuevoEstado || this.guardandoEstado) {
      this.errorEstado = this.nuevoEstado ? '' : 'Selecciona el nuevo estado.';
      return;
    }
    this.guardandoEstado = true;
    this.errorEstado = '';
    this.alertaService
      .cambiarEstado(this.detalle.id, this.nuevoEstado, this.comentarioEstado)
      .subscribe({
        next: (detalle) => {
          this.guardandoEstado = false;
          this.mostrarDetalle(detalle);
          this.mensaje = `La alerta de ${detalle.estudiante.nombre} quedó ${this.etiquetaEstado[detalle.estado].toLowerCase()}.`;
          this.cargar();
          this.notificaciones.refrescar();
        },
        error: (error) => {
          this.guardandoEstado = false;
          this.errorEstado = mensajeDeError(error, 'No se pudo cambiar el estado.');
        },
      });
  }

  // ──────────────────────────── Alta manual ─────────────────────────────

  private alertaVacia() {
    return {
      estudiante: null as EstudianteResumen | null,
      motivo: '',
      nivel: '' as NivelRiesgo | '',
      fuenteDeteccion: '',
    };
  }

  abrirCrear(): void {
    this.nuevaAlerta = this.alertaVacia();
    this.busquedaEstudiante = '';
    this.opcionesEstudiantes = [];
    this.errorAlerta = '';
    this.errorBusqueda = '';
    this.showCrear = true;
    this.buscarEstudiante('');
  }

  cerrarCrear(): void {
    this.showCrear = false;
    this.guardandoAlerta = false;
  }

  buscarEstudiante(texto: string): void {
    this.busquedaEstudiante$.next(texto.trim());
  }

  seleccionarEstudiante(estudiante: EstudianteResumen): void {
    this.nuevaAlerta.estudiante = estudiante;
  }

  guardarAlerta(): void {
    if (this.guardandoAlerta) {
      return;
    }
    const { estudiante, motivo, nivel, fuenteDeteccion } = this.nuevaAlerta;
    if (!estudiante || !nivel || motivo.trim().length < 3 || fuenteDeteccion.trim().length < 3) {
      this.errorAlerta =
        'Selecciona al estudiante y el nivel, y escribe el motivo y la fuente de detección (mínimo 3 caracteres).';
      return;
    }
    this.guardandoAlerta = true;
    this.errorAlerta = '';
    this.alertaService
      .crear({
        estudianteId: estudiante.id,
        motivo: motivo.trim(),
        nivel,
        fuenteDeteccion: fuenteDeteccion.trim(),
      })
      .subscribe({
        next: (alerta) => {
          this.cerrarCrear();
          this.mensaje = `Alerta registrada para ${alerta.estudiante.nombre}.`;
          this.pagina = 1;
          this.cargar();
          this.notificaciones.refrescar();
        },
        error: (error) => {
          this.guardandoAlerta = false;
          this.errorAlerta = mensajeDeError(error, 'No se pudo registrar la alerta.');
        },
      });
  }

  // ───────────────────────── Asignar intervención ─────────────────────────

  abrirIntervencion(alerta: AlertaResumen): void {
    this.alertaIntervencion = alerta;
    this.tipoId = null;
    this.fechaIntervencion = hoyLocal();
    this.modoResponsable = 'usuario';
    this.responsableId = null;
    this.responsableExterno = '';
    this.notasIntervencion = '';
    this.errorIntervencion = '';
    this.errorCatalogosIntervencion = '';
    this.showIntervention = true;

    this.catalogoService.tiposIntervencion().subscribe({
      next: (tipos) => (this.tipos = tipos),
      error: (error) =>
        (this.errorCatalogosIntervencion = mensajeDeError(error, 'No se pudieron cargar los tipos de intervención.')),
    });
    this.catalogoService.responsables().subscribe({
      next: (responsables) => {
        this.responsables = responsables;
        // Por omisión, el usuario de la sesión es el responsable.
        const propio = responsables.find((r) => r.id === this.usuario?.id);
        this.responsableId = propio?.id ?? null;
      },
      error: (error) =>
        (this.errorCatalogosIntervencion = mensajeDeError(error, 'No se pudieron cargar los responsables.')),
    });
  }

  cerrarIntervencion(): void {
    this.showIntervention = false;
    this.alertaIntervencion = null;
    this.guardandoIntervencion = false;
  }

  guardarIntervencion(): void {
    const alerta = this.alertaIntervencion;
    if (!alerta || this.guardandoIntervencion) {
      return;
    }
    const externo = this.responsableExterno.trim();
    const responsableValido =
      this.modoResponsable === 'usuario' ? !!this.responsableId : externo.length >= 3;
    if (!this.tipoId || !this.fechaIntervencion || !responsableValido) {
      this.errorIntervencion = 'Completa el tipo, la fecha y el responsable para guardar la intervención.';
      return;
    }
    this.guardandoIntervencion = true;
    this.errorIntervencion = '';
    this.intervencionService
      .crear({
        estudianteId: alerta.estudiante.id,
        alertaId: alerta.id,
        tipoId: this.tipoId,
        fechaProgramada: this.fechaIntervencion,
        ...(this.modoResponsable === 'usuario'
          ? { responsableId: this.responsableId! }
          : { responsableExterno: externo }),
        ...(this.notasIntervencion.trim() ? { descripcion: this.notasIntervencion.trim() } : {}),
      })
      .subscribe({
        next: (intervencion) => {
          this.cerrarIntervencion();
          this.mensaje = `Intervención "${intervencion.tipo.nombre}" programada para ${intervencion.estudiante.nombre} el ${intervencion.fechaProgramada}.`;
          this.cargar();
          if (this.detalle?.id === alerta.id) {
            this.verDetalle(alerta.id);
          }
        },
        error: (error) => {
          this.guardandoIntervencion = false;
          this.errorIntervencion = mensajeDeError(error, 'No se pudo guardar la intervención.');
        },
      });
  }

  // ─────────────────────────────── Encabezado ───────────────────────────────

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
