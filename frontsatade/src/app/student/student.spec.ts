import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { environment } from '../../environments/environment';
import { EstudianteResumen, Rol } from '../models';
import { atenderNotificaciones, cerrarSesionDePrueba, iniciarSesionDePrueba } from '../testing/sesion';
import { Student } from './student';

const API = environment.apiUrl;

const estudiante = (parcial: Partial<EstudianteResumen>): EstudianteResumen => ({
  id: 1,
  matricula: 'S1',
  nombre: 'Ana López',
  grupo: '101',
  activo: true,
  carrera: { id: 1, nombre: 'Medicina' },
  tutor: null,
  riesgoActual: null,
  ...parcial,
});

describe('Student (listado)', () => {
  let fixture: ComponentFixture<Student>;
  let http: HttpTestingController;

  function crear(rol: Rol) {
    iniciarSesionDePrueba(rol);
    TestBed.configureTestingModule({
      imports: [Student],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Student);
    fixture.detectChanges();
    http.expectOne(`${API}/catalogos/carreras`).flush([{ id: 1, nombre: 'Medicina' }]);
    http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush(['101']);
  }

  afterEach(() => {
    atenderNotificaciones(http, API);
    http.verify();
    cerrarSesionDePrueba();
  });

  it('muestra los datos reales, "—" en promedio y asistencia, y el riesgo con las clases del CSS', () => {
    crear('COORDINADOR');
    const req = http.expectOne((r) => r.url === `${API}/estudiantes`);
    expect(req.request.params.get('estado')).toBe('activos');
    expect(req.request.params.get('page')).toBe('1');
    req.flush({
      data: [
        estudiante({ id: 1, riesgoActual: { nivel: 'ALTO', fechaEvaluacion: '2026-01-01' } }),
        estudiante({ id: 2, nombre: 'Luis Pérez', activo: false }),
      ],
      meta: { total: 12, page: 1, limit: 10, totalPages: 2 },
    });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const filas = el.querySelectorAll('tbody tr');
    expect(filas.length).toBe(2);
    const celdas = filas[0].querySelectorAll('td');
    expect(celdas[1].textContent?.trim()).toBe('—');
    expect(celdas[2].textContent?.trim()).toBe('—');
    expect(filas[0].querySelector('.risk-dot')?.classList).toContain('high');
    expect(filas[1].querySelector('.risk-dot')).toBeNull();
    expect(filas[1].textContent).toContain('(Inactivo)');
    expect(el.querySelector('.table-results')?.textContent).toContain('Mostrando 1 - 2 de 12');
    expect(el.querySelector('.btn-add-student')).not.toBeNull();
    expect(el.querySelector('#filterEstado')).not.toBeNull();
  });

  it('para un TUTOR no envía `estado` ni muestra acciones de gestión', () => {
    crear('TUTOR');
    const req = http.expectOne((r) => r.url === `${API}/estudiantes`);
    expect(req.request.params.has('estado')).toBeFalse();
    req.flush({ data: [estudiante({})], meta: { total: 1, page: 1, limit: 10, totalPages: 1 } });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.btn-add-student')).toBeNull();
    expect(el.querySelector('#filterEstado')).toBeNull();
    expect(el.querySelector('.action-trigger')).toBeNull();
  });

  it('muestra un error comprensible y ningún dato si la API falla', () => {
    crear('ADMINISTRADOR');
    http
      .expectOne((r) => r.url === `${API}/estudiantes`)
      .flush({ message: 'x' }, { status: 0, statusText: 'Unknown Error' });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('tbody')).toBeNull();
    expect(el.textContent).toContain('No se pudo conectar con el servidor');
  });

  it('reactiva con POST /estudiantes/:id/reactivar y recarga la página', () => {
    crear('ADMINISTRADOR');
    http
      .expectOne((r) => r.url === `${API}/estudiantes`)
      .flush({
        data: [estudiante({ id: 5, activo: false })],
        meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
      });
    spyOn(window, 'confirm').and.returnValue(true);

    fixture.componentInstance.reactivar(estudiante({ id: 5, activo: false }));
    const req = http.expectOne(`${API}/estudiantes/5/reactivar`);
    expect(req.request.method).toBe('POST');
    req.flush({});

    http
      .expectOne((r) => r.url === `${API}/estudiantes`)
      .flush({ data: [], meta: { total: 0, page: 1, limit: 10, totalPages: 0 } });
  });
});
