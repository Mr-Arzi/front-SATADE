import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { EstudianteService } from './estudiante.service';

const URL = `${environment.apiUrl}/estudiantes`;

describe('EstudianteService (contrato con backend/src/estudiantes)', () => {
  let service: EstudianteService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(EstudianteService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GET /estudiantes envía paginación y filtros como query string', () => {
    service
      .listar({
        page: 2,
        limit: 10,
        q: ' fuentes ',
        carreraId: 3,
        grupo: '101',
        estado: 'inactivos',
      })
      .subscribe();

    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('10');
    expect(req.request.params.get('q')).toBe('fuentes');
    expect(req.request.params.get('carreraId')).toBe('3');
    expect(req.request.params.get('grupo')).toBe('101');
    expect(req.request.params.get('estado')).toBe('inactivos');
    req.flush({ data: [], meta: { total: 0, page: 2, limit: 10, totalPages: 0 } });
  });

  it('GET /estudiantes omite filtros vacíos y no envía estado si no se indica (403 para TUTOR)', () => {
    service.listar({ page: 1, q: '  ', carreraId: null, grupo: null }).subscribe();

    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.params.keys()).toEqual(['page']);
    req.flush({ data: [], meta: { total: 0, page: 1, limit: 10, totalPages: 0 } });
  });

  it('POST /estudiantes envía identificadores de carrera y tutor', () => {
    const datos = { matricula: 'S1', nombre: 'Ana López', carreraId: 1, grupo: '101', tutorId: 4 };
    service.crear(datos).subscribe();

    const req = http.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(datos);
    req.flush({});
  });

  it('PATCH /estudiantes/:id para la edición parcial', () => {
    service.actualizar(7, { grupo: '102' }).subscribe();

    const req = http.expectOne(`${URL}/7`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ grupo: '102' });
    req.flush({});
  });

  it('PUT /estudiantes/:id/tutor (null quita el tutor)', () => {
    service.asignarTutor(7, { tutorId: null }).subscribe();

    const req = http.expectOne(`${URL}/7/tutor`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ tutorId: null });
    req.flush({});
  });

  it('DELETE /estudiantes/:id para la baja lógica y POST :id/reactivar', () => {
    service.darDeBaja(7).subscribe();
    const baja = http.expectOne(`${URL}/7`);
    expect(baja.request.method).toBe('DELETE');
    baja.flush({});

    service.reactivar(7).subscribe();
    const reactivar = http.expectOne(`${URL}/7/reactivar`);
    expect(reactivar.request.method).toBe('POST');
    reactivar.flush({});
  });

  it('GET /estudiantes/:id/historial-academico', () => {
    service.historialAcademico(7).subscribe();
    const req = http.expectOne(`${URL}/7/historial-academico`);
    expect(req.request.method).toBe('GET');
    req.flush({ estudiante: {}, periodos: [] });
  });

  it('propaga los errores HTTP en lugar de devolver datos simulados', () => {
    let recibido: unknown;
    let estado = 0;
    service.listar().subscribe({
      next: (valor) => (recibido = valor),
      error: (err) => (estado = err.status),
    });

    http
      .expectOne((r) => r.url === URL)
      .flush({ message: 'Error interno del servidor' }, { status: 500, statusText: 'Error' });

    expect(recibido).toBeUndefined();
    expect(estado).toBe(500);
  });
});
