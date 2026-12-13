import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../environments/environment';
import { Reporte } from '../models';
import { atenderNotificaciones, cerrarSesionDePrueba, iniciarSesionDePrueba } from '../testing/sesion';
import { Reportes } from './reportes';

const API = environment.apiUrl;

const reporte: Reporte = {
  generadoEn: '2026-12-02T18:00:00.000Z',
  filtros: {},
  estudiantesActivos: 4,
  distribucionRiesgo: { ALTO: 2, MEDIO: 1, BAJO: 1, SIN_EVALUACION: 0 },
  alertasPorPeriodo: [
    { periodo: { id: 1, clave: '2025-2', nombre: 'Ago-Dic 2025' }, total: 1, automaticas: 1, manuales: 0 },
    { periodo: { id: 2, clave: '2026-1', nombre: 'Ene-Jun 2026' }, total: 5, automaticas: 3, manuales: 2 },
  ],
  bajasPorCarrera: [{ carrera: { id: 1, nombre: 'Medicina' }, total: 4, inactivos: 1, porcentaje: 25 }],
  factores: [{ clave: 'PROMEDIO_GENERAL', etiqueta: 'Promedio general por debajo del umbral', activados: 2, evaluados: 4, umbral: 7 }],
  fuentesAlertasManuales: [{ fuente: 'Entrevista de tutoría', total: 1 }],
  efectividad: [
    {
      tipo: { id: 1, nombre: 'Tutoría académica' },
      total: 3, realizadas: 2, estudiantesAtendidos: 2, mejoraron: 1, sinCambios: 1, empeoraron: 0,
      noDeterminado: 0, sinResultado: 0, pendientes: 1, canceladas: 0,
    },
  ],
};

describe('Reportes (datos reales y exportación)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let componente: Reportes;

  beforeEach(async () => {
    iniciarSesionDePrueba('ADMINISTRADOR');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: 'reportes', component: Reportes }])],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    componente = await harness.navigateByUrl('/reportes', Reportes);
    http.expectOne(`${API}/catalogos/carreras`).flush([{ id: 1, nombre: 'Medicina' }]);
    http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush(['101']);
  });

  afterEach(() => {
    atenderNotificaciones(http, API);
    http.verify();
    cerrarSesionDePrueba();
  });

  it('pinta distribución, periodos, bajas, factores y efectividad del backend', () => {
    http.expectOne((r) => r.url === `${API}/reportes`).flush(reporte);
    harness.detectChanges();
    const texto = harness.routeNativeElement!.textContent!;
    expect(texto).toContain('Alto 50%');
    expect(texto).toContain('Bajo 25%');
    expect(texto).toContain('2026-1');
    expect(texto).toContain('25% (1/4)');
    expect(texto).toContain('2 de 4 estudiantes');
    expect(texto).toContain('Detección manual: Entrevista de tutoría');
    expect(texto).toContain('Tutoría académica');
    // Ya no aparecen las cifras fijas del diseño original.
    expect(texto).not.toContain('Tutorías académicas');
    expect(texto).not.toContain('Ingeniería Química');
    expect(componente.puntosLinea.length).toBe(2);
  });

  it('filtra por carrera y exporta el CSV del backend', () => {
    http.expectOne((r) => r.url === `${API}/reportes`).flush(reporte);
    componente.carreraId = 1;
    componente.cambiarCarrera();
    http.expectOne((r) => r.url === `${API}/catalogos/grupos` && r.params.get('carreraId') === '1').flush([]);
    componente.cargar();
    expect(http.expectOne((r) => r.url === `${API}/reportes`).request.params.get('carreraId')).toBe('1');

    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');
    componente.exportarExcel();
    const csv = http.expectOne((r) => r.url === `${API}/reportes/exportar`);
    expect(csv.request.params.get('carreraId')).toBe('1');
    csv.flush(new Blob(['a,b'], { type: 'text/csv' }));
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
  });

  it('el botón PDF abre la impresión del navegador', () => {
    http.expectOne((r) => r.url === `${API}/reportes`).flush(reporte);
    spyOn(window, 'print');
    componente.exportarPdf();
    expect(window.print).toHaveBeenCalled();
  });
});
