import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { NgFor, TitleCasePipe, NgIf } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, Subscription, concatMap, of, tap } from 'rxjs';

import { EstudianteService } from '../services/estudiante.service';
import { CatalogoService } from '../services/catalogo.service';
import { AuthService } from '../services/auth.service';
import { NotificacionService } from '../services/notificacion.service';
import { mensajeDeError } from '../services/api-error';
import {
  ActualizarEstudiante,
  CarreraOpcion,
  CrearEstudiante,
  EstudianteDetalle,
  TutorOpcion,
} from '../models';
import { menuAbiertoAlIniciar } from '../menu-lateral';
import { SimulacionRiesgo } from '../simulacion-riesgo/simulacion-riesgo';

// Mismos formatos que valida el backend (crear-estudiante.dto.ts). El backend
// recorta espacios y guarda matrícula y grupo en mayúsculas.
const PATRON_MATRICULA = /^\s*[A-Za-z0-9-]{1,20}\s*$/;
const PATRON_GRUPO = /^\s*[A-Za-z0-9][A-Za-z0-9 -]{0,19}\s*$/;

interface ValoresFormulario {
  nombre: string;
  matricula: string;
  carreraId: number | null;
  grupo: string;
  tutorId: number | null;
}

@Component({
  selector: 'app-registrarestudiante',
  imports: [RouterLink, NgIf, NgFor, TitleCasePipe, ReactiveFormsModule, SimulacionRiesgo],
  templateUrl: './registrarestudiante.html',
  styleUrl: './registrarestudiante.css',
})
export class Registrarestudiante implements OnInit, OnDestroy {
  /** Alertas abiertas del encabezado (datos reales del backend). */
  readonly notificaciones = inject(NotificacionService);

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

  registroForm: FormGroup;
  guardando = false;
  cargandoEstudiante = false;
  errorGuardado = '';
  errorCatalogos = '';
  exitoGuardado = false;
  /** El estudiante está dado de baja: el backend no permite editarlo (409). */
  edicionBloqueada = false;

  modoEdicion = false;
  estudianteId: number | null = null;

  // Catálogos (GET /catalogos/*)
  carreras: CarreraOpcion[] = [];
  tutores: TutorOpcion[] = [];
  /** Sugerencias de grupo: grupos ya usados. Se puede escribir uno nuevo. */
  gruposSugeridos: string[] = [];

  /** Datos cargados en modo edición, para enviar solo lo que cambió. */
  private original: EstudianteDetalle | null = null;
  private cambiosCarrera?: Subscription;

  constructor(
    private readonly fb: FormBuilder,
    private readonly estudianteService: EstudianteService,
    private readonly catalogoService: CatalogoService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly authService: AuthService
  ) {
    this.registroForm = this.fb.group({
      nombre: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
      matricula: ['', [Validators.required, Validators.pattern(PATRON_MATRICULA)]],
      carreraId: [null as number | null, Validators.required],
      grupo: ['', [Validators.required, Validators.pattern(PATRON_GRUPO)]],
      // Opcional: el backend admite estudiantes sin tutor.
      tutorId: [null as number | null],
    });
  }

  ngOnInit(): void {
    this.notificaciones.refrescar();
    this.cargarCatalogos();

    // Las sugerencias de grupo dependen de la carrera elegida.
    this.cambiosCarrera = this.registroForm
      .get('carreraId')
      ?.valueChanges.subscribe((carreraId: number | null) => this.cargarGrupos(carreraId));

    const param = this.route.snapshot.paramMap.get('id');
    if (!param) {
      return;
    }

    this.modoEdicion = true;
    this.estudianteId = Number(param);
    this.cargandoEstudiante = true;

    this.estudianteService.obtener(this.estudianteId).subscribe({
      next: (estudiante) => {
        this.original = estudiante;
        this.incluirOpcionesActuales(estudiante);
        this.registroForm.patchValue({
          nombre: estudiante.nombre,
          matricula: estudiante.matricula,
          carreraId: estudiante.carrera.id,
          grupo: estudiante.grupo,
          tutorId: estudiante.tutor?.id ?? null,
        });

        if (!estudiante.activo) {
          this.edicionBloqueada = true;
          this.errorGuardado =
            'Este estudiante esta dado de baja. Reactivalo desde el listado antes de editarlo.';
        }
        this.cargandoEstudiante = false;
      },
      error: (err: unknown) => {
        this.errorGuardado = mensajeDeError(err, 'No se pudo cargar el estudiante a editar.');
        this.edicionBloqueada = true;
        this.cargandoEstudiante = false;
      },
    });
  }

  ngOnDestroy(): void {
    this.cambiosCarrera?.unsubscribe();
  }

  campoInvalido(campo: string): boolean {
    const control = this.registroForm.get(campo);
    return !!control && control.invalid && (control.dirty || control.touched);
  }

  guardar(): void {
    if (this.guardando || this.cargandoEstudiante || this.edicionBloqueada) {
      return;
    }

    if (this.registroForm.invalid) {
      this.registroForm.markAllAsTouched();
      return;
    }

    this.errorGuardado = '';
    this.exitoGuardado = false;

    const valores = this.registroForm.getRawValue() as ValoresFormulario;

    if (this.modoEdicion && this.estudianteId && this.original) {
      this.guardarEdicion(this.estudianteId, this.original, valores);
    } else {
      this.guardarRegistro(valores);
    }
  }

  cancelar(): void {
    this.router.navigate(['/estudiantes']);
  }

  // ─────────────────────────────── Guardado ───────────────────────────────

  /** POST /estudiantes con identificadores de carrera y tutor. */
  private guardarRegistro(valores: ValoresFormulario): void {
    const datos: CrearEstudiante = {
      matricula: valores.matricula.trim(),
      nombre: valores.nombre.trim(),
      carreraId: valores.carreraId as number,
      grupo: valores.grupo.trim(),
    };
    if (valores.tutorId !== null) {
      datos.tutorId = valores.tutorId;
    }

    this.guardando = true;
    this.estudianteService.crear(datos).subscribe({
      next: () => this.terminarConExito(),
      error: (err: unknown) => {
        this.guardando = false;
        this.errorGuardado = mensajeDeError(
          err,
          'No se pudo registrar el estudiante. Intenta nuevamente.'
        );
      },
    });
  }

  /**
   * PATCH /estudiantes/:id solo con los campos modificados y, si cambió el
   * tutor, PUT /estudiantes/:id/tutor (el PATCH no acepta tutor).
   */
  private guardarEdicion(
    id: number,
    original: EstudianteDetalle,
    valores: ValoresFormulario
  ): void {
    const cambios = this.calcularCambios(original, valores);
    const hayCambios = Object.keys(cambios).length > 0;
    const tutorCambio = valores.tutorId !== (original.tutor?.id ?? null);

    if (!hayCambios && !tutorCambio) {
      this.errorGuardado = 'No realizaste cambios.';
      return;
    }

    let datosGuardados = false;
    const actualizar$: Observable<unknown> = hayCambios
      ? this.estudianteService.actualizar(id, cambios).pipe(tap(() => (datosGuardados = true)))
      : of(null);

    this.guardando = true;
    actualizar$
      .pipe(
        concatMap(() =>
          tutorCambio
            ? this.estudianteService.asignarTutor(id, { tutorId: valores.tutorId })
            : of(null)
        )
      )
      .subscribe({
        next: () => this.terminarConExito(),
        error: (err: unknown) => {
          this.guardando = false;
          if (datosGuardados && tutorCambio) {
            this.errorGuardado =
              'Los datos del estudiante se guardaron, pero no se pudo cambiar el tutor: ' +
              mensajeDeError(err, 'intenta nuevamente.');
            return;
          }
          this.errorGuardado = mensajeDeError(
            err,
            'No se pudo actualizar el estudiante. Intenta nuevamente.'
          );
        },
      });
  }

  private calcularCambios(
    original: EstudianteDetalle,
    valores: ValoresFormulario
  ): ActualizarEstudiante {
    const cambios: ActualizarEstudiante = {};
    const nombre = valores.nombre.trim();
    const matricula = valores.matricula.trim();
    const grupo = valores.grupo.trim();

    if (nombre !== original.nombre) cambios.nombre = nombre;
    if (matricula.toUpperCase() !== original.matricula) cambios.matricula = matricula;
    if (valores.carreraId !== null && valores.carreraId !== original.carrera.id) {
      cambios.carreraId = valores.carreraId;
    }
    if (grupo.toUpperCase() !== original.grupo) cambios.grupo = grupo;
    return cambios;
  }

  private terminarConExito(): void {
    this.guardando = false;
    this.exitoGuardado = true;
    setTimeout(() => this.router.navigate(['/estudiantes']), 900);
  }

  // ────────────────────────────── Catálogos ──────────────────────────────

  private cargarCatalogos(): void {
    this.catalogoService.carreras().subscribe({
      next: (carreras) => {
        this.carreras = carreras;
        if (this.original) this.incluirOpcionesActuales(this.original);
      },
      error: (err: unknown) => {
        this.errorCatalogos = mensajeDeError(err, 'No se pudo cargar el catalogo de carreras.');
      },
    });

    this.catalogoService.tutores().subscribe({
      next: (tutores) => {
        this.tutores = tutores;
        if (this.original) this.incluirOpcionesActuales(this.original);
      },
      error: (err: unknown) => {
        this.errorCatalogos = mensajeDeError(err, 'No se pudo cargar el catalogo de tutores.');
      },
    });

    this.cargarGrupos(null);
  }

  private cargarGrupos(carreraId: number | null): void {
    this.catalogoService.grupos(carreraId).subscribe({
      next: (grupos) => (this.gruposSugeridos = grupos),
      // Las sugerencias son opcionales: sin ellas se puede escribir el grupo.
      error: () => (this.gruposSugeridos = []),
    });
  }

  /**
   * Los catálogos solo traen carreras y tutores activos. Si el estudiante
   * tiene una carrera o un tutor que ya no está activo, se agrega como opción
   * para que el formulario muestre su valor actual sin cambiarlo.
   */
  private incluirOpcionesActuales(estudiante: EstudianteDetalle): void {
    if (this.carreras.length && !this.carreras.some((c) => c.id === estudiante.carrera.id)) {
      this.carreras = [...this.carreras, estudiante.carrera];
    }
    const tutor = estudiante.tutor;
    if (tutor && this.tutores.length && !this.tutores.some((t) => t.id === tutor.id)) {
      this.tutores = [...this.tutores, { ...tutor, correo: '' }];
    }
  }

  // ─────────────────────────── Menú y encabezado ───────────────────────────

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
