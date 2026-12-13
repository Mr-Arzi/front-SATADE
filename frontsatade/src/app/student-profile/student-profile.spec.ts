import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../environments/environment';
import { EstudianteDetalle } from '../models';
import { atenderNotificaciones, cerrarSesionDePrueba, iniciarSesionDePrueba, paginaVacia } from '../testing/sesion';
import { StudentProfile } from './student-profile';

const API = environment.apiUrl;

const detalle: EstudianteDetalle = {
  id: 7,
  matricula: 'S7',
  nombre: 'Ana López',
  grupo: '101',
  activo: true,
  carrera: { id: 1, nombre: 'Medicina' },
  tutor: null,
  riesgoActual: null,
  correoInstitucional: null,
  telefono: null,
  fechaNacimiento: null,
  semestreActual: 3,
  fotoUrl: null,
  creadoEn: '2026-01-01T00:00:00Z',
  actualizadoEn: '2026-01-01T00:00:00Z',
  asignaciones: [
    {
      id: 1,
      tutor: { id: 3, nombre: 'Laura Méndez' },
      asignadoPor: { id: 2, nombre: 'Carmen Ibarra' },
      fechaInicio: '2026-01-10T00:00:00Z',
      fechaFin: '2026-03-01T00:00:00Z',
      motivo: null,
    },
  ],
};

describe('StudentProfile', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    iniciarSesionDePrueba('TUTOR');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'perfil-estudiante/:id', component: StudentProfile }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/perfil-estudiante/7', StudentProfile);
  });

  afterEach(() => {
    atenderNotificaciones(http, API);
    // Tarjeta de seguimiento: alertas e intervenciones del estudiante.
    http.match((r) => r.url === `${API}/alertas` || r.url === `${API}/intervenciones`).forEach((r) => r.flush(paginaVacia()));
    http.verify();
    cerrarSesionDePrueba();
  });

  it('muestra carrera y tutor reales, contempla riesgoActual null y datos ausentes', () => {
    http.expectOne(`${API}/estudiantes/7`).flush(detalle);
    http.expectOne(`${API}/estudiantes/7/historial-academico`).flush({
      estudiante: {},
      periodos: [
        {
          periodo: { id: 1, clave: '2026-1', nombre: 'Enero-Junio 2026', estado: 'EN_CURSO', fechaInicio: '', fechaFin: '' },
          materias: [
            {
              inscripcionId: 1,
              estado: 'CURSANDO',
              fechaInscripcion: '',
              fechaBaja: null,
              materia: { id: 1, clave: 'MED-101', nombre: 'Anatomía I' },
              calificaciones: [],
              asistencias: { sesionesRegistradas: 0, PRESENTE: 0, AUSENTE: 0, RETARDO: 0, JUSTIFICADA: 0 },
            },
          ],
        },
      ],
    });
    harness.detectChanges();

    const texto = harness.routeNativeElement?.textContent ?? '';
    expect(texto).toContain('Medicina');
    expect(texto).toContain('Sin tutor asignado');
    expect(texto).toContain('Sin evaluacion');
    expect(texto).toContain('Teléfono: —');
    expect(texto).toContain('Semestre: 3°');
    expect(texto).toContain('Enero-Junio 2026');
    expect(texto).toContain('Anatomía I');
    expect(texto).toContain('Laura Méndez');
    // Los datos fijos anteriores ya no aparecen.
    expect(texto).not.toContain('Bioquímica 1');
    expect(texto).not.toContain('Tamara.Torres@uv.mx');
    expect(texto).not.toContain('272-123-77-00');
  });

  it('si falla el historial, muestra el perfil y un mensaje en las tarjetas académicas', () => {
    http.expectOne(`${API}/estudiantes/7`).flush(detalle);
    http
      .expectOne(`${API}/estudiantes/7/historial-academico`)
      .flush({ message: 'x' }, { status: 500, statusText: 'Error' });
    harness.detectChanges();

    const texto = harness.routeNativeElement?.textContent ?? '';
    expect(texto).toContain('Ana López');
    expect(texto).toContain('No se pudo cargar el historial academico.');
  });

  it('muestra el mensaje del backend si el estudiante no existe o no está asignado al tutor', () => {
    http
      .expectOne(`${API}/estudiantes/7`)
      .flush({ message: 'Estudiante no encontrado' }, { status: 404, statusText: 'Not Found' });
    http.expectOne(`${API}/estudiantes/7/historial-academico`).flush(
      { message: 'Estudiante no encontrado' },
      { status: 404, statusText: 'Not Found' }
    );
    harness.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Estudiante no encontrado');
  });
});
