import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';

import { AlertaService } from '../services/alerta.service';
import { AuthService } from '../services/auth.service';
import { CatalogoService } from '../services/catalogo.service';
import { EstudianteService } from '../services/estudiante.service';
import { IntervencionService } from '../services/intervencion.service';
import { NotificacionService } from '../services/notificacion.service';
import { mensajeDeError } from '../services/api-error';
import {
  ETIQUETA_ESTADO_ALERTA,
  ETIQUETA_ESTADO_INTERVENCION,
  ETIQUETA_RESULTADO,
  RESULTADOS,
  TRANSICIONES_INTERVENCION,
  hoyLocal,
} from '../services/etiquetas';
import { hayPaginasOcultas, paginasVisibles, textoResultados } from '../services/paginacion';
import {
  ActualizarIntervencion,
  AlertaResumen,
  EstadoIntervencion,
  EstudianteDetalle,
  EstudianteResumen,
  IntervencionDetalle,
  IntervencionResumen,
  MetaPaginacion,
  Referencia,
  ResponsableOpcion,
  ResultadoIntervencion,
} from '../models';
import { menuAbiertoAlIniciar } from '../menu-lateral';

const POR_PAGINA = 10;
const ESTADOS: EstadoIntervencion[] = ['PROGRAMADA', 'EN_PROCESO', 'REALIZADA', 'CANCELADA'];

/** Datos del formulario de alta y edición. */
interface FormularioIntervencion {
  tipoId: number | null;
  fechaProgramada: string;
  modoResponsable: 'usuario' | 'externo';
  responsableId: number | null;
  responsableExterno: string;
  alertaId: number | null;
  descripcion: string;
}

@Component({
  selector: 'app-registro-intervenciones',
  imports: [RouterLink, CommonModule, FormsModule],
  templateUrl: './registro-intervenciones.html',
  styleUrl: './registro-intervenciones.css',
})
export class RegistroIntervenciones implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly intervencionService = inject(IntervencionService);
  private readonly alertaService = inject(AlertaService);
  private readonly estudianteService = inject(EstudianteService);
  private readonly catalogoService = inject(CatalogoService);
  private readonly authService = inject(AuthService);
  readonly notificaciones = inject(NotificacionService);

  readonly etiquetaEstado = ETIQUETA_ESTADO_INTERVENCION;
  readonly etiquetaResultado = ETIQUETA_RESULTADO;
  readonly etiquetaEstadoAlerta = ETIQUETA_ESTADO_ALERTA;
  readonly estados = ESTADOS;
  readonly resultados = RESULTADOS;

  isMenuOpen = menuAbiertoAlIniciar();
  isUserMenuOpen = false;
  isNotificationsOpen = false;
  showAbout = false;

  // ── Listado ──
  intervenciones: IntervencionResumen[] = [];
  meta: MetaPaginacion | null = null;
  pagina = 1;
  cargando = true;
  errorCarga = '';
  mensaje = '';
  estudianteId: number | null = null;
  estudiante: EstudianteDetalle | null = null;
  errorEstudiante = '';
  busqueda = '';
  filtroEstado: EstadoIntervencion | null = null;
  filtroTipo: number | null = null;
  filtroResultado: ResultadoIntervencion | null = null;

  // ── Catálogos ──
  tipos: Referencia[] = [];
  responsables: ResponsableOpcion[] = [];
  errorCatalogos = '';

  // ── Alta ──
  showCrear = false;
  estudianteNueva: EstudianteResumen | null = null;
  busquedaEstudiante = '';
  opcionesEstudiantes: EstudianteResumen[] = [];
  buscandoEstudiantes = false;
  alertasEstudiante: AlertaResumen[] = [];
  form: FormularioIntervencion = this.formularioVacio();
  guardando = false;
  errorGuardado = '';
  private readonly busquedaEstudiante$ = new Subject<string>();

  // ── Detalle ──
  showDetalle = false;
  detalle: IntervencionDetalle | null = null;
  cargandoDetalle = false;
  errorDetalle = '';
  nuevoEstado: EstadoIntervencion | '' = '';
  fechaRealizada = hoyLocal();
  resultado: ResultadoIntervencion | '' = '';
  comentarioEstado = '';
  guardandoEstado = false;
  errorEstado = '';
  nuevoSeguimiento = '';
  guardandoSeguimiento = false;
  errorSeguimiento = '';
  editando = false;
  edicion: FormularioIntervencion = this.formularioVacio();
  guardandoEdicion = false;
  errorEdicion = '';

  private readonly suscripciones = new Subscription();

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
    return textoResultados(this.meta, this.intervenciones.length);
  }

  ngOnInit(): void {
    this.notificaciones.refrescar();
    this.cargarCatalogos();

    // ?estudianteId=N limita el historial a un estudiante (viene de Alertas o del perfil).
    this.suscripciones.add(
      this.route.queryParamMap.subscribe((mapa) => {
        const id = Number(mapa.get('estudianteId'));
        this.estudianteId = Number.isInteger(id) && id > 0 ? id : null;
        this.estudiante = null;
        this.errorEstudiante = '';
        if (this.estudianteId) {
          this.estudianteService.obtener(this.estudianteId).subscribe({
            next: (estudiante) => (this.estudiante = estudiante),
            error: (error) =>
              (this.errorEstudiante = mensajeDeError(error, 'No se pudo cargar el estudiante.')),
          });
        }
        this.pagina = 1;
        this.cargar();
      })
    );

    this.suscripciones.add(
      this.busquedaEstudiante$
        .pipe(
          debounceTime(300),
          distinctUntilChanged(),
          switchMap((texto) => {
            this.buscandoEstudiantes = true;
            return this.estudianteService
              .listar({ q: texto, limit: 20 })
              .pipe(catchError(() => of(null)));
          })
        )
        .subscribe((pagina) => {
          this.buscandoEstudiantes = false;
          this.opcionesEstudiantes = pagina?.data ?? [];
        })
    );
  }

  ngOnDestroy(): void {
    this.suscripciones.unsubscribe();
  }

  private cargarCatalogos(): void {
    this.catalogoService.tiposIntervencion().subscribe({
      next: (tipos) => (this.tipos = tipos),
      error: (error) => (this.errorCatalogos = mensajeDeError(error, 'No se pudieron cargar los tipos de intervención.')),
    });
    this.catalogoService.responsables().subscribe({
      next: (responsables) => (this.responsables = responsables),
      error: (error) => (this.errorCatalogos = mensajeDeError(error, 'No se pudieron cargar los responsables.')),
    });
  }

  // ─────────────────────────────── Listado ───────────────────────────────

  cargar(): void {
    this.cargando = true;
    this.errorCarga = '';
    this.intervencionService
      .listar({
        page: this.pagina,
        limit: POR_PAGINA,
        estudianteId: this.estudianteId,
        q: this.estudianteId ? undefined : this.busqueda,
        estado: this.filtroEstado,
        tipoId: this.filtroTipo,
        resultado: this.filtroResultado,
      })
      .subscribe({
        next: (pagina) => {
          this.intervenciones = pagina.data;
          this.meta = pagina.meta;
          this.cargando = false;
          if (pagina.data.length === 0 && pagina.meta.totalPages > 0 && this.pagina > pagina.meta.totalPages) {
            this.irAPagina(pagina.meta.totalPages);
          }
        },
        error: (error) => {
          this.intervenciones = [];
          this.meta = null;
          this.cargando = false;
          this.errorCarga = mensajeDeError(error, 'No se pudieron cargar las intervenciones.');
        },
      });
  }

  aplicarFiltros(): void {
    this.pagina = 1;
    this.mensaje = '';
    this.cargar();
  }

  verTodas(): void {
    this.router.navigate(['/registro-intervenciones']);
  }

  irAPagina(pagina: number): void {
    const total = this.meta?.totalPages ?? 1;
    if (pagina < 1 || pagina > total || pagina === this.pagina) {
      return;
    }
    this.pagina = pagina;
    this.cargar();
  }

  responsableDe(i: IntervencionResumen): string {
    return i.responsable?.nombre ?? i.responsableExterno ?? '—';
  }

  // ─────────────────────────────── Alta ───────────────────────────────

  private formularioVacio(): FormularioIntervencion {
    return {
      tipoId: null,
      fechaProgramada: hoyLocal(),
      modoResponsable: 'usuario',
      responsableId: null,
      responsableExterno: '',
      alertaId: null,
      descripcion: '',
    };
  }

  /** El registro exige un estudiante activo. */
  get puedeRegistrar(): boolean {
    return !this.estudianteId || !!this.estudiante?.activo;
  }

  abrirCrear(): void {
    this.form = this.formularioVacio();
    this.form.responsableId = this.responsables.find((r) => r.id === this.usuario?.id)?.id ?? null;
    this.errorGuardado = '';
    this.alertasEstudiante = [];
    this.estudianteNueva = null;
    this.busquedaEstudiante = '';
    this.opcionesEstudiantes = [];
    this.showCrear = true;
    if (this.estudiante) {
      this.seleccionarEstudiante(this.estudiante);
    } else {
      this.buscarEstudiante('');
    }
  }

  cerrarCrear(): void {
    this.showCrear = false;
    this.guardando = false;
  }

  buscarEstudiante(texto: string): void {
    this.busquedaEstudiante$.next(texto.trim());
  }

  mismoEstudiante(a: EstudianteResumen | null, b: EstudianteResumen | null): boolean {
    return a?.id === b?.id;
  }

  seleccionarEstudiante(estudiante: EstudianteResumen | null): void {
    this.estudianteNueva = estudiante;
    this.form.alertaId = null;
    this.alertasEstudiante = [];
    if (!estudiante) {
      return;
    }
    this.alertaService.listar({ estudianteId: estudiante.id, limit: 100 }).subscribe({
      next: (pagina) => (this.alertasEstudiante = pagina.data),
      error: () => (this.alertasEstudiante = []),
    });
  }

  private responsableValido(f: FormularioIntervencion): boolean {
    return f.modoResponsable === 'usuario' ? !!f.responsableId : f.responsableExterno.trim().length >= 3;
  }

  guardar(): void {
    if (this.guardando) {
      return;
    }
    const f = this.form;
    if (!this.estudianteNueva || !f.tipoId || !f.fechaProgramada || !this.responsableValido(f)) {
      this.errorGuardado = 'Selecciona estudiante, tipo, fecha y responsable para guardar la intervención.';
      return;
    }
    this.guardando = true;
    this.errorGuardado = '';
    this.intervencionService
      .crear({
        estudianteId: this.estudianteNueva.id,
        tipoId: f.tipoId,
        fechaProgramada: f.fechaProgramada,
        ...(f.alertaId ? { alertaId: f.alertaId } : {}),
        ...(f.modoResponsable === 'usuario'
          ? { responsableId: f.responsableId! }
          : { responsableExterno: f.responsableExterno.trim() }),
        ...(f.descripcion.trim() ? { descripcion: f.descripcion.trim() } : {}),
      })
      .subscribe({
        next: (intervencion) => {
          this.cerrarCrear();
          this.mensaje = `Intervención "${intervencion.tipo.nombre}" programada para ${intervencion.estudiante.nombre}.`;
          this.pagina = 1;
          this.cargar();
        },
        error: (error) => {
          this.guardando = false;
          this.errorGuardado = mensajeDeError(error, 'No se pudo guardar la intervención.');
        },
      });
  }

  // ─────────────────────────────── Detalle ───────────────────────────────

  verDetalle(id: number): void {
    this.showDetalle = true;
    this.cargandoDetalle = true;
    this.errorDetalle = '';
    this.detalle = null;
    this.intervencionService.obtener(id).subscribe({
      next: (detalle) => this.mostrarDetalle(detalle),
      error: (error) => {
        this.cargandoDetalle = false;
        this.errorDetalle = mensajeDeError(error, 'No se pudo cargar la intervención.');
      },
    });
  }

  private mostrarDetalle(detalle: IntervencionDetalle): void {
    this.detalle = detalle;
    this.cargandoDetalle = false;
    this.nuevoEstado = '';
    this.fechaRealizada = detalle.fechaRealizada ?? hoyLocal();
    this.resultado = detalle.resultado ?? '';
    this.comentarioEstado = '';
    this.errorEstado = '';
    this.nuevoSeguimiento = '';
    this.errorSeguimiento = '';
    this.editando = false;
    this.errorEdicion = '';
  }

  cerrarDetalle(): void {
    this.showDetalle = false;
    this.detalle = null;
  }

  /** Estados a los que se puede pasar (REALIZADA admite corregir fecha y resultado). */
  get estadosDisponibles(): EstadoIntervencion[] {
    if (!this.detalle) {
      return [];
    }
    return this.detalle.estado === 'REALIZADA'
      ? ['REALIZADA']
      : TRANSICIONES_INTERVENCION[this.detalle.estado];
  }

  get esFinal(): boolean {
    return !!this.detalle && TRANSICIONES_INTERVENCION[this.detalle.estado].length === 0;
  }

  get hoy(): string {
    return hoyLocal();
  }

  guardarEstado(): void {
    const detalle = this.detalle;
    if (!detalle || !this.nuevoEstado || this.guardandoEstado) {
      this.errorEstado = this.nuevoEstado ? '' : 'Selecciona el nuevo estado.';
      return;
    }
    const realizada = this.nuevoEstado === 'REALIZADA';
    if (realizada && !this.fechaRealizada) {
      this.errorEstado = 'Indica la fecha en que se realizó.';
      return;
    }
    this.guardandoEstado = true;
    this.errorEstado = '';
    this.intervencionService
      .cambiarEstado(detalle.id, {
        estado: this.nuevoEstado,
        ...(realizada ? { fechaRealizada: this.fechaRealizada } : {}),
        ...(realizada && this.resultado ? { resultado: this.resultado } : {}),
        ...(this.comentarioEstado.trim() ? { comentario: this.comentarioEstado.trim() } : {}),
      })
      .subscribe({
        next: (actualizada) => {
          this.guardandoEstado = false;
          this.mostrarDetalle(actualizada);
          this.mensaje = `Intervención de ${actualizada.estudiante.nombre}: ${this.etiquetaEstado[actualizada.estado].toLowerCase()}.`;
          this.cargar();
        },
        error: (error) => {
          this.guardandoEstado = false;
          this.errorEstado = mensajeDeError(error, 'No se pudo cambiar el estado.');
        },
      });
  }

  agregarSeguimiento(): void {
    const detalle = this.detalle;
    const texto = this.nuevoSeguimiento.trim();
    if (!detalle || this.guardandoSeguimiento) {
      return;
    }
    if (texto.length < 3) {
      this.errorSeguimiento = 'Escribe la nota de seguimiento (mínimo 3 caracteres).';
      return;
    }
    this.guardandoSeguimiento = true;
    this.errorSeguimiento = '';
    this.intervencionService.agregarSeguimiento(detalle.id, texto).subscribe({
      next: (actualizada) => {
        this.guardandoSeguimiento = false;
        this.mostrarDetalle(actualizada);
        this.cargar();
      },
      error: (error) => {
        this.guardandoSeguimiento = false;
        this.errorSeguimiento = mensajeDeError(error, 'No se pudo registrar el seguimiento.');
      },
    });
  }

  iniciarEdicion(): void {
    const d = this.detalle;
    if (!d) {
      return;
    }
    this.edicion = {
      tipoId: d.tipo.id,
      fechaProgramada: d.fechaProgramada,
      modoResponsable: d.responsable ? 'usuario' : 'externo',
      responsableId: d.responsable?.id ?? null,
      responsableExterno: d.responsableExterno ?? '',
      alertaId: d.alerta?.id ?? null,
      descripcion: d.descripcion ?? '',
    };
    this.errorEdicion = '';
    this.editando = true;
  }

  guardarEdicion(): void {
    const d = this.detalle;
    const e = this.edicion;
    if (!d || this.guardandoEdicion) {
      return;
    }
    if (!e.tipoId || !e.fechaProgramada || !this.responsableValido(e)) {
      this.errorEdicion = 'Completa tipo, fecha y responsable.';
      return;
    }
    const cambios: ActualizarIntervencion = {};
    if (e.tipoId !== d.tipo.id) cambios.tipoId = e.tipoId;
    if (e.fechaProgramada !== d.fechaProgramada) cambios.fechaProgramada = e.fechaProgramada;
    if (e.modoResponsable === 'usuario' && e.responsableId !== d.responsable?.id) {
      cambios.responsableId = e.responsableId!;
    }
    if (e.modoResponsable === 'externo' && e.responsableExterno.trim() !== (d.responsableExterno ?? '')) {
      cambios.responsableExterno = e.responsableExterno.trim();
    }
    if (e.descripcion.trim() !== (d.descripcion ?? '')) {
      cambios.descripcion = e.descripcion.trim() || null;
    }
    if (Object.keys(cambios).length === 0) {
      this.errorEdicion = 'No realizaste cambios.';
      return;
    }
    this.guardandoEdicion = true;
    this.errorEdicion = '';
    this.intervencionService.actualizar(d.id, cambios).subscribe({
      next: (actualizada) => {
        this.guardandoEdicion = false;
        this.mostrarDetalle(actualizada);
        this.mensaje = 'Intervención actualizada.';
        this.cargar();
      },
      error: (error) => {
        this.guardandoEdicion = false;
        this.errorEdicion = mensajeDeError(error, 'No se pudo actualizar la intervención.');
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
