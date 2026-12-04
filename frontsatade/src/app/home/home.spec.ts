import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../environments/environment';
import { Dashboard } from '../models';
import { alerta } from '../testing/datos';
import { atenderNotificaciones, cerrarSesionDePrueba, iniciarSesionDePrueba } from '../testing/sesion';
import { Home } from './home';

const API = environment.apiUrl;

const dashboard: Dashboard = {
  generadoEn: '2026-12-02T18:00:00.000Z',
  estudiantes: { activos: 4, porNivel: { ALTO: 2, MEDIO: 1, BAJO: 0, SIN_EVALUACION: 1 } },
  alertas: { porEstado: { ABIERTA: 3, EN_SEGUIMIENTO: 2, CERRADA: 0, DESCARTADA: 1 }, recientes: [alerta()] },
  intervenciones: { porEstado: { PROGRAMADA: 1, EN_PROCESO: 1, REALIZADA: 4, CANCELADA: 1 }, proximas: 1 },
  carrerasConMayorRiesgo: [{ carrera: { id: 1, nombre: 'Medicina' }, activos: 3, alto: 2, medio: 1 }],
};

describe('Home (panel con datos reales)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    iniciarSesionDePrueba('COORDINADOR');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: 'home', component: Home }])],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/home', Home);
  });

  afterEach(() => {
    atenderNotificaciones(http, API);
    http.verify();
    cerrarSesionDePrueba();
  });

  it('muestra conteos, alertas recientes y carreras de GET /dashboard (sin cifras fijas)', () => {
    http.expectOne(`${API}/dashboard`).flush(dashboard);
    harness.detectChanges();
    const texto = harness.routeNativeElement!.textContent!;
    expect(texto).toContain('4 en total');
    expect(texto).toContain('Ana López');
    expect(texto).toContain('Baja calificación');
    expect(texto).toContain('Alertas activas: 5');
    expect(texto).toContain('4 realizadas');
    expect(texto).toContain('Medicina');
    expect(texto).not.toContain('hace 2 horas');
    expect(texto).not.toContain('Ingenieria electrica');
    const barras = harness.routeNativeElement!.querySelectorAll('.chart-bar');
    expect(barras.length).toBe(4);
  });

  it('informa el error y permite reintentar', () => {
    http.expectOne(`${API}/dashboard`).flush({ message: 'x' }, { status: 500, statusText: 'Error' });
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('No se pudieron cargar los indicadores');
    (harness.routeNativeElement!.querySelector('.dashboard-error .link-button') as HTMLButtonElement).click();
    http.expectOne(`${API}/dashboard`).flush(dashboard);
  });
});
