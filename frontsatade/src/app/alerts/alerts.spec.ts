import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../environments/environment';
import { alerta, pagina } from '../testing/datos';
import { atenderNotificaciones, cerrarSesionDePrueba, iniciarSesionDePrueba } from '../testing/sesion';
import { Alerts } from './alerts';

const API = environment.apiUrl;
const esListado = (r: { url: string; params: { get(k: string): string | null } }) =>
  r.url === `${API}/alertas` && r.params.get('limit') === '10';

describe('Alerts (alertas tempranas reales)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let componente: Alerts;

  beforeEach(async () => {
    iniciarSesionDePrueba('TUTOR');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: 'alertas', component: Alerts }])],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    componente = await harness.navigateByUrl('/alertas', Alerts);
    atenderNotificaciones(http, API);
    http.expectOne(`${API}/catalogos/carreras`).flush([{ id: 1, nombre: 'Medicina' }]);
    http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush(['101']);
  });

  afterEach(() => {
    atenderNotificaciones(http, API);
    // Búsqueda de estudiantes del alta (con debounce) si quedó pendiente.
    http.match((r) => r.url === `${API}/estudiantes`).forEach((r) => r.flush(pagina([])));
    http.verify();
    cerrarSesionDePrueba();
  });

  it('lista las alertas del backend con estado, origen y nivel', () => {
    const req = http.expectOne(esListado);
    expect(req.request.params.get('page')).toBe('1');
    req.flush(pagina([alerta(), alerta({ id: 2, nivel: 'MEDIO', origen: 'MANUAL', estado: 'EN_SEGUIMIENTO' })], 12));
    harness.detectChanges();
    const texto = harness.routeNativeElement!.textContent!;
    expect(texto).toContain('Ana López');
    expect(texto).toContain('En seguimiento');
    expect(texto).toContain('Manual');
    expect(texto).toContain('Mostrando 1 - 2 de 12 resultados');
    expect(harness.routeNativeElement!.querySelectorAll('.risk-dot.high').length).toBe(1);
    expect(texto).not.toContain('Luis Rivera');
  });

  it('las píldoras de nivel filtran y los errores HTTP se muestran (sin datos simulados)', () => {
    http.expectOne(esListado).flush(pagina([]));
    componente.filtrarNivel('ALTO');
    const req = http.expectOne(esListado);
    expect(req.request.params.get('nivel')).toBe('ALTO');
    req.flush({ message: 'Error' }, { status: 500, statusText: 'Error' });
    harness.detectChanges();
    expect(componente.alertas).toEqual([]);
    expect(harness.routeNativeElement!.textContent).toContain('No se pudieron cargar las alertas.');
  });

  it('registra una alerta manual con el estudiante elegido', () => {
    http.expectOne(esListado).flush(pagina([]));
    componente.abrirCrear();
    componente.nuevaAlerta = {
      estudiante: { id: 7, matricula: 'S7', nombre: 'Ana López', grupo: '101', activo: true, carrera: { id: 1, nombre: 'Medicina' }, tutor: null, riesgoActual: null },
      motivo: ' Refiere dificultades económicas ',
      nivel: 'MEDIO',
      fuenteDeteccion: 'Entrevista de tutoría',
    };
    componente.guardarAlerta();
    const req = http.expectOne((r) => r.url === `${API}/alertas` && r.method === 'POST');
    expect(req.request.body).toEqual({
      estudianteId: 7,
      motivo: 'Refiere dificultades económicas',
      nivel: 'MEDIO',
      fuenteDeteccion: 'Entrevista de tutoría',
    });
    req.flush({ ...alerta({ origen: 'MANUAL' }), historial: [], evaluacion: null, intervenciones: [] });
    http.expectOne(esListado).flush(pagina([]));
    expect(componente.mensaje).toContain('Alerta registrada');
  });

  it('cambia el estado desde el detalle y muestra el historial', () => {
    http.expectOne(esListado).flush(pagina([alerta()]));
    componente.verDetalle(1);
    const detalle = {
      ...alerta(),
      historial: [{ id: 1, estadoAnterior: null, estadoNuevo: 'ABIERTA', cambiadoPor: null, comentario: 'Alerta generada', fecha: '2026-03-16T12:05:00Z' }],
      evaluacion: null,
      intervenciones: [],
    };
    http.expectOne(`${API}/alertas/1`).flush(detalle);
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('Sistema');
    componente.nuevoEstado = 'EN_SEGUIMIENTO';
    componente.comentarioEstado = 'Se programa tutoría';
    componente.guardarEstado();
    const req = http.expectOne(`${API}/alertas/1/estado`);
    expect(req.request.body).toEqual({ estado: 'EN_SEGUIMIENTO', comentario: 'Se programa tutoría' });
    req.flush({ ...detalle, estado: 'EN_SEGUIMIENTO' });
    http.expectOne(esListado).flush(pagina([]));
  });

  it('asigna una intervención ligada a la alerta con tipo y responsable del catálogo', () => {
    http.expectOne(esListado).flush(pagina([alerta()]));
    componente.abrirIntervencion(alerta());
    http.expectOne(`${API}/catalogos/tipos-intervencion`).flush([{ id: 1, nombre: 'Tutoría académica' }]);
    http.expectOne(`${API}/catalogos/responsables`).flush([{ id: 9, nombre: 'Usuario Prueba', rol: 'TUTOR' }]);
    // El usuario de la sesión queda como responsable por omisión.
    expect(componente.responsableId).toBe(9);
    componente.tipoId = 1;
    componente.fechaIntervencion = '2026-12-10';
    componente.guardarIntervencion();
    const req = http.expectOne((r) => r.url === `${API}/intervenciones` && r.method === 'POST');
    expect(req.request.body).toEqual({
      estudianteId: 7,
      alertaId: 1,
      tipoId: 1,
      fechaProgramada: '2026-12-10',
      responsableId: 9,
    });
    req.flush({ id: 5, tipo: { id: 1, nombre: 'Tutoría académica' }, estudiante: { nombre: 'Ana López' }, fechaProgramada: '2026-12-10' });
    http.expectOne(esListado).flush(pagina([]));
    expect(componente.mensaje).toContain('programada');
  });
});
