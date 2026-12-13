import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { AlertaService } from './alerta.service';
import { IntervencionService } from './intervencion.service';
import { NotificacionService } from './notificacion.service';
import { aParametros } from './parametros';
import { ReporteService } from './reporte.service';

const API = environment.apiUrl;

describe('Servicios de alertas, intervenciones y reportes', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('aParametros omite vacíos y recorta textos', () => {
    const p = aParametros({ q: '  ana ', carreraId: null, grupo: '', page: 2, estado: undefined });
    expect(p.keys()).toEqual(['q', 'page']);
    expect(p.get('q')).toBe('ana');
  });

  it('AlertaService usa /api/v1/alertas y propaga los errores (sin datos simulados)', () => {
    const servicio = TestBed.inject(AlertaService);
    let error: unknown;
    servicio.listar({ nivel: 'ALTO', page: 1 }).subscribe({ error: (e) => (error = e) });
    const req = http.expectOne((r) => r.url === `${API}/alertas`);
    expect(req.request.params.get('nivel')).toBe('ALTO');
    req.flush({ message: 'x' }, { status: 500, statusText: 'Error' });
    expect(error).toBeTruthy();

    servicio.cambiarEstado(4, 'CERRADA', '  resuelta ').subscribe();
    const patch = http.expectOne(`${API}/alertas/4/estado`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ estado: 'CERRADA', comentario: 'resuelta' });
    patch.flush({});

    servicio.cambiarEstado(4, 'ABIERTA', '   ').subscribe();
    expect(http.expectOne(`${API}/alertas/4/estado`).request.body).toEqual({ estado: 'ABIERTA' });
  });

  it('IntervencionService: alta, estado y seguimiento', () => {
    const servicio = TestBed.inject(IntervencionService);
    servicio.crear({ estudianteId: 1, tipoId: 2, fechaProgramada: '2026-03-20', responsableId: 3 }).subscribe();
    expect(http.expectOne(`${API}/intervenciones`).request.method).toBe('POST');
    servicio.cambiarEstado(8, { estado: 'CANCELADA' }).subscribe();
    expect(http.expectOne(`${API}/intervenciones/8/estado`).request.method).toBe('PATCH');
    servicio.agregarSeguimiento(8, 'nota').subscribe();
    expect(http.expectOne(`${API}/intervenciones/8/seguimientos`).request.body).toEqual({ descripcion: 'nota' });
  });

  it('ReporteService: dashboard, resumen y CSV como Blob', () => {
    const servicio = TestBed.inject(ReporteService);
    servicio.dashboard().subscribe();
    http.expectOne(`${API}/dashboard`).flush({});
    servicio.resumen({ carreraId: 2 }).subscribe();
    expect(http.expectOne((r) => r.url === `${API}/reportes`).request.params.get('carreraId')).toBe('2');
    servicio.exportarCsv({ grupo: '101' }).subscribe();
    const csv = http.expectOne((r) => r.url === `${API}/reportes/exportar`);
    expect(csv.request.responseType).toBe('blob');
  });

  it('NotificacionService muestra las alertas ABIERTAS reales y su total', () => {
    const servicio = TestBed.inject(NotificacionService);
    servicio.refrescar();
    const req = http.expectOne((r) => r.url === `${API}/alertas`);
    expect(req.request.params.get('estado')).toBe('ABIERTA');
    req.flush({ data: [{ id: 1 }], meta: { total: 7, page: 1, limit: 5, totalPages: 2 } });
    expect(servicio.total()).toBe(7);
    expect(servicio.hayPendientes()).toBeTrue();
  });
});
