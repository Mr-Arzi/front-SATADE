import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { CatalogoService } from './catalogo.service';

const URL = `${environment.apiUrl}/catalogos`;

describe('CatalogoService (contrato con backend/src/catalogos)', () => {
  let service: CatalogoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CatalogoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GET /catalogos/carreras, /tutores, /tipos-intervencion y /responsables', () => {
    let carreras: unknown;
    service.carreras().subscribe((c) => (carreras = c));
    http.expectOne(`${URL}/carreras`).flush([{ id: 1, nombre: 'Medicina' }]);
    expect(carreras).toEqual([{ id: 1, nombre: 'Medicina' }]);

    service.tutores().subscribe();
    expect(http.expectOne(`${URL}/tutores`).request.method).toBe('GET');

    service.tiposIntervencion().subscribe();
    expect(http.expectOne(`${URL}/tipos-intervencion`).request.method).toBe('GET');

    service.responsables().subscribe();
    expect(http.expectOne(`${URL}/responsables`).request.method).toBe('GET');
  });

  it('GET /catalogos/grupos con y sin carreraId', () => {
    service.grupos().subscribe();
    const todos = http.expectOne((r) => r.url === `${URL}/grupos`);
    expect(todos.request.params.has('carreraId')).toBeFalse();
    todos.flush(['101']);

    service.grupos(2).subscribe();
    const porCarrera = http.expectOne((r) => r.url === `${URL}/grupos`);
    expect(porCarrera.request.params.get('carreraId')).toBe('2');
    porCarrera.flush([]);
  });
});
