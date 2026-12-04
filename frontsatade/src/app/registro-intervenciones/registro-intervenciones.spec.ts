import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../environments/environment';
import { intervencion, pagina } from '../testing/datos';
import { atenderNotificaciones, cerrarSesionDePrueba, iniciarSesionDePrueba } from '../testing/sesion';
import { RegistroIntervenciones } from './registro-intervenciones';

const API = environment.apiUrl;
const esListado = (r: { url: string; method: string }) => r.url === `${API}/intervenciones` && r.method === 'GET';

describe('RegistroIntervenciones (historial real)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let componente: RegistroIntervenciones;

  async function abrir(url: string) {
    iniciarSesionDePrueba('COORDINADOR');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'registro-intervenciones', component: RegistroIntervenciones }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    componente = await harness.navigateByUrl(url, RegistroIntervenciones);
    http.expectOne(`${API}/catalogos/tipos-intervencion`).flush([{ id: 1, nombre: 'Tutoría académica' }]);
    http.expectOne(`${API}/catalogos/responsables`).flush([{ id: 3, nombre: 'Laura Méndez', rol: 'TUTOR' }]);
  }

  afterEach(() => {
    atenderNotificaciones(http, API);
    http.match((r) => r.url === `${API}/estudiantes`).forEach((r) => r.flush(pagina([])));
    http.verify();
    cerrarSesionDePrueba();
  });

  it('con ?estudianteId muestra al estudiante y solo sus intervenciones', async () => {
    await abrir('/registro-intervenciones?estudianteId=7');
    http.expectOne(`${API}/estudiantes/7`).flush({
      id: 7, matricula: 'S7', nombre: 'Ana López', grupo: '101', activo: true,
      carrera: { id: 1, nombre: 'Medicina' }, tutor: null, riesgoActual: null, asignaciones: [],
    });
    const req = http.expectOne(esListado);
    expect(req.request.params.get('estudianteId')).toBe('7');
    req.flush(pagina([intervencion({ estado: 'REALIZADA', resultado: 'MEJORO', fechaRealizada: '2026-03-20' })]));
    harness.detectChanges();
    const texto = harness.routeNativeElement!.textContent!;
    expect(texto).toContain('Ana López');
    expect(texto).toContain('Tutoría académica');
    expect(texto).toContain('Laura Méndez');
    expect(texto).toContain('Realizada');
    expect(texto).toContain('Mejoró');
    expect(texto).toContain('20/03/2026');
    expect(texto).not.toContain('Ana Perez Ferrer');
  });

  it('marca como REALIZADA con fecha y resultado, y agrega seguimiento', async () => {
    await abrir('/registro-intervenciones');
    http.expectOne(esListado).flush(pagina([intervencion()]));
    componente.verDetalle(10);
    const detalle = { ...intervencion(), seguimientos: [] };
    http.expectOne(`${API}/intervenciones/10`).flush(detalle);
    expect(componente.estadosDisponibles).toEqual(['EN_PROCESO', 'REALIZADA', 'CANCELADA']);

    componente.nuevoEstado = 'REALIZADA';
    componente.fechaRealizada = '2026-03-21';
    componente.resultado = 'MEJORO';
    componente.guardarEstado();
    const req = http.expectOne(`${API}/intervenciones/10/estado`);
    expect(req.request.body).toEqual({ estado: 'REALIZADA', fechaRealizada: '2026-03-21', resultado: 'MEJORO' });
    req.flush({ ...detalle, estado: 'REALIZADA', resultado: 'MEJORO', fechaRealizada: '2026-03-21' });
    http.expectOne(esListado).flush(pagina([]));
    // Una REALIZADA solo admite corregir fecha o resultado.
    expect(componente.estadosDisponibles).toEqual(['REALIZADA']);
    expect(componente.esFinal).toBeTrue();

    componente.nuevoSeguimiento = 'Cumplió las metas.';
    componente.agregarSeguimiento();
    const seg = http.expectOne(`${API}/intervenciones/10/seguimientos`);
    expect(seg.request.body).toEqual({ descripcion: 'Cumplió las metas.' });
    seg.flush({ ...detalle, estado: 'REALIZADA' });
    http.expectOne(esListado).flush(pagina([]));
  });

  it('edita enviando solo los cambios', async () => {
    await abrir('/registro-intervenciones');
    http.expectOne(esListado).flush(pagina([]));
    componente.verDetalle(10);
    http.expectOne(`${API}/intervenciones/10`).flush({ ...intervencion(), seguimientos: [] });
    componente.iniciarEdicion();
    componente.edicion.fechaProgramada = '2026-03-25';
    componente.edicion.modoResponsable = 'externo';
    componente.edicion.responsableExterno = 'Departamento de Psicología';
    componente.guardarEdicion();
    const req = http.expectOne((r) => r.url === `${API}/intervenciones/10` && r.method === 'PATCH');
    expect(req.request.body).toEqual({ fechaProgramada: '2026-03-25', responsableExterno: 'Departamento de Psicología' });
    req.flush({ ...intervencion(), seguimientos: [] });
    http.expectOne(esListado).flush(pagina([]));
  });
});
