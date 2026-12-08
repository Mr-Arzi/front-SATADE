import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { environment } from '../../environments/environment';
import { EstudianteResumen, Rol } from '../models';
import { atenderNotificaciones, cerrarSesionDePrueba, iniciarSesionDePrueba } from '../testing/sesion';
import { CLAVE_MODO_DEMOSTRACION, nivelSimulado } from '../services/modo-demostracion';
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
    sessionStorage.removeItem(CLAVE_MODO_DEMOSTRACION);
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
    const conRiesgo = filas[0].querySelector('.risk-dot')!;
    expect(conRiesgo.classList).toContain('high');
    expect(conRiesgo.getAttribute('title')).toBe('Riesgo alto');
    // Sin evaluación: círculo gris neutro con su texto, sin ningún nivel asignado.
    const sinRiesgo = filas[1].querySelector('.risk-dot')!;
    expect(sinRiesgo).not.toBeNull();
    expect(sinRiesgo.classList).toContain('neutral');
    for (const nivel of ['low', 'medium', 'high']) {
      expect(sinRiesgo.classList).not.toContain(nivel);
    }
    expect(sinRiesgo.getAttribute('title')).toBe('Sin evaluación de riesgo');
    expect(sinRiesgo.getAttribute('aria-label')).toBe('Sin evaluación de riesgo');
    expect(celdas[3].textContent?.trim()).toBe('');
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

  describe('modo demostración', () => {
    const CLASE: Record<string, string> = { BAJO: 'low', MEDIO: 'medium', ALTO: 'high' };
    const lista = () => [
      estudiante({ id: 1, nombre: 'Real Alto', riesgoActual: { nivel: 'ALTO', fechaEvaluacion: '2026-01-01' } }),
      estudiante({ id: 2, nombre: 'Sin evaluación A' }),
      estudiante({ id: 3, nombre: 'Sin evaluación B' }),
    ];

    function abrirLista(rol: Rol = 'COORDINADOR') {
      crear(rol);
      const datos = lista();
      http.expectOne((r) => r.url === `${API}/estudiantes`).flush({
        data: datos,
        meta: { total: 3, page: 1, limit: 10, totalPages: 1 },
      });
      fixture.detectChanges();
      return datos;
    }

    const el = () => fixture.nativeElement as HTMLElement;
    const interruptor = () => el().querySelector('.demo-switch') as HTMLButtonElement;
    const puntos = () => Array.from(el().querySelectorAll('tbody tr .risk-dot'));
    const pulsar = () => {
      interruptor().click();
      fixture.detectChanges();
    };

    it('está desactivado por omisión: gris sin evaluación y sin aviso', () => {
      abrirLista();
      expect(interruptor().getAttribute('role')).toBe('switch');
      expect(interruptor().getAttribute('aria-checked')).toBe('false');
      expect(el().querySelector('.demo-aviso')).toBeNull();
      expect(puntos()[1].classList).toContain('neutral');
      expect(puntos()[2].classList).toContain('neutral');
      expect(el().querySelectorAll('.risk-dot.simulado').length).toBe(0);
    });

    it('al activarlo muestra el aviso y colores simulados solo en estudiantes sin evaluación', () => {
      abrirLista();
      pulsar();

      expect(interruptor().getAttribute('aria-checked')).toBe('true');
      expect(el().querySelector('.demo-aviso')!.textContent).toContain(
        'Modo demostración: los niveles de riesgo son datos simulados y no representan evaluaciones reales'
      );

      // La evaluación real se conserva tal cual (ni simulada ni oculta).
      expect(puntos()[0].classList).toContain('high');
      expect(puntos()[0].classList).not.toContain('simulado');
      expect(puntos()[0].getAttribute('title')).toBe('Riesgo alto');

      for (const [i, id] of [[1, 2], [2, 3]]) {
        const p = puntos()[i];
        expect(p.classList).toContain('simulado');
        expect(p.classList).not.toContain('neutral');
        expect(p.classList).toContain(CLASE[nivelSimulado(id)]);
        expect(p.getAttribute('title')).toContain('(simulado, demostración)');
      }
    });

    it('al desactivarlo vuelve de inmediato a los datos reales, sin recargar', () => {
      abrirLista();
      pulsar();
      pulsar();
      expect(interruptor().getAttribute('aria-checked')).toBe('false');
      expect(el().querySelector('.demo-aviso')).toBeNull();
      expect(puntos()[0].classList).toContain('high');
      expect(puntos()[1].classList).toContain('neutral');
      expect(puntos()[1].getAttribute('title')).toBe('Sin evaluación de riesgo');
      expect(el().querySelectorAll('.risk-dot.simulado').length).toBe(0);
      // Ninguna petición nueva: ni recarga ni escritura.
      atenderNotificaciones(http, API);
      expect(http.match(() => true).length).toBe(0);
    });

    it('no modifica los datos recibidos ni hace peticiones; promedio y asistencia siguen en «—»', () => {
      const datos = abrirLista();
      const copia = JSON.parse(JSON.stringify(datos));
      pulsar();
      expect(datos).toEqual(copia);
      const celdas = el().querySelectorAll('tbody tr')[1].querySelectorAll('td');
      expect(celdas[1].textContent?.trim()).toBe('—');
      expect(celdas[2].textContent?.trim()).toBe('—');
      atenderNotificaciones(http, API);
      expect(http.match(() => true).length).toBe(0);
    });

    it('también está disponible para el tutor (es solo visual)', () => {
      abrirLista('TUTOR');
      expect(interruptor()).not.toBeNull();
    });
  });
});
