import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../environments/environment';
import { EstudianteDetalle } from '../models';
import { atenderNotificaciones, cerrarSesionDePrueba, iniciarSesionDePrueba } from '../testing/sesion';
import { Registrarestudiante } from './registrarestudiante';

const API = environment.apiUrl;

@Component({ template: '' })
class Vacio {}

const detalle = (parcial: Partial<EstudianteDetalle> = {}): EstudianteDetalle => ({
  id: 7,
  matricula: 'S7',
  nombre: 'Ana López',
  grupo: '101',
  activo: true,
  carrera: { id: 1, nombre: 'Medicina' },
  tutor: { id: 3, nombre: 'Laura Méndez' },
  riesgoActual: null,
  correoInstitucional: null,
  telefono: null,
  fechaNacimiento: null,
  semestreActual: null,
  fotoUrl: null,
  creadoEn: '2026-01-01T00:00:00Z',
  actualizadoEn: '2026-01-01T00:00:00Z',
  asignaciones: [],
  ...parcial,
});

describe('Registrarestudiante (registro y edición)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  async function abrir(url: string): Promise<Registrarestudiante> {
    iniciarSesionDePrueba('COORDINADOR');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'registrar', component: Registrarestudiante },
          { path: 'registrar/:id', component: Registrarestudiante },
          { path: 'estudiantes', component: Vacio },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    const componente = await harness.navigateByUrl(url, Registrarestudiante);
    http.expectOne(`${API}/catalogos/carreras`).flush([{ id: 1, nombre: 'Medicina' }, { id: 2, nombre: 'Software' }]);
    http.expectOne(`${API}/catalogos/tutores`).flush([
      { id: 3, nombre: 'Laura Méndez', correo: 'l@x' },
      { id: 4, nombre: 'Héctor Navarro', correo: 'h@x' },
    ]);
    http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush(['101', '102']);
    return componente;
  }

  afterEach(() => {
    atenderNotificaciones(http, API);
    http.verify();
    cerrarSesionDePrueba();
  });

  it('registra enviando carreraId y tutorId (nunca nombres)', async () => {
    const componente = await abrir('/registrar');
    componente.registroForm.setValue({
      nombre: ' Daniela Fuentes ',
      matricula: 's26-01',
      carreraId: 2,
      grupo: 'nuevo 3',
      tutorId: 4,
    });
    // Cambiar la carrera recarga las sugerencias de grupo de esa carrera.
    http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush([]);

    componente.guardar();
    const req = http.expectOne(`${API}/estudiantes`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      matricula: 's26-01',
      nombre: 'Daniela Fuentes',
      carreraId: 2,
      grupo: 'nuevo 3',
      tutorId: 4,
    });
    req.flush(detalle());
  });

  it('sin tutor no envía tutorId', async () => {
    const componente = await abrir('/registrar');
    componente.registroForm.patchValue({
      nombre: 'Daniela Fuentes',
      matricula: 'S1',
      grupo: '101',
    });
    componente.registroForm.patchValue({ carreraId: 1 });
    http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush([]);

    componente.guardar();
    const req = http.expectOne(`${API}/estudiantes`);
    expect(req.request.body.tutorId).toBeUndefined();
    req.flush(detalle());
  });

  it('en edición envía solo los campos modificados por PATCH y el tutor por PUT', async () => {
    const componente = await abrir('/registrar/7');
    http.expectOne(`${API}/estudiantes/7`).flush(detalle());
    // patchValue de la carrera actual recarga las sugerencias.
    http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush([]);

    componente.registroForm.patchValue({ grupo: '102', tutorId: 4 });
    componente.guardar();

    const patch = http.expectOne(`${API}/estudiantes/7`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ grupo: '102' });
    patch.flush(detalle({ grupo: '102' }));

    const put = http.expectOne(`${API}/estudiantes/7/tutor`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ tutorId: 4 });
    put.flush(detalle({ grupo: '102', tutor: { id: 4, nombre: 'Héctor Navarro' } }));
  });

  it('si solo cambia el tutor no envía PATCH (el backend rechaza un PATCH vacío)', async () => {
    const componente = await abrir('/registrar/7');
    http.expectOne(`${API}/estudiantes/7`).flush(detalle());
    http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush([]);

    componente.registroForm.patchValue({ tutorId: null });
    componente.guardar();

    const put = http.expectOne(`${API}/estudiantes/7/tutor`);
    expect(put.request.body).toEqual({ tutorId: null });
    put.flush(detalle({ tutor: null }));
  });

  it('muestra el mensaje del backend ante un 409', async () => {
    const componente = await abrir('/registrar/7');
    http.expectOne(`${API}/estudiantes/7`).flush(detalle());
    http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush([]);

    componente.registroForm.patchValue({ matricula: 'S8' });
    componente.guardar();
    http
      .expectOne(`${API}/estudiantes/7`)
      .flush(
        { statusCode: 409, message: 'Ya existe un estudiante con esa matrícula' },
        { status: 409, statusText: 'Conflict' }
      );

    expect(componente.errorGuardado).toBe('Ya existe un estudiante con esa matrícula');
    expect(componente.guardando).toBeFalse();
  });

  describe('simulación de riesgo académico', () => {
    const simulacion = () => harness.routeNativeElement!.querySelector('app-simulacion-riesgo');

    it('aparece al registrar un estudiante nuevo', async () => {
      await abrir('/registrar');
      harness.detectChanges();
      expect(simulacion()).not.toBeNull();
      expect(simulacion()!.querySelectorAll('.nivel-card').length).toBe(3);
    });

    it('no aparece al editar un estudiante existente', async () => {
      await abrir('/registrar/7');
      http.expectOne(`${API}/estudiantes/7`).flush(detalle());
      http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush([]);
      harness.detectChanges();
      expect(simulacion()).toBeNull();
    });

    it('cambiar de escenario no envía el formulario, no modifica sus datos ni hace peticiones', async () => {
      const componente = await abrir('/registrar');
      harness.detectChanges();
      const antes = componente.registroForm.getRawValue();

      for (const nivel of ['ALTO', 'MEDIO', 'BAJO']) {
        (simulacion()!.querySelector(`.nivel-card[data-nivel="${nivel}"]`) as HTMLButtonElement).click();
        harness.detectChanges();
      }

      expect(componente.registroForm.getRawValue()).toEqual(antes);
      expect(componente.registroForm.touched).toBeFalse();
      expect(componente.guardando).toBeFalse();
      // Fuera de la consulta habitual de notificaciones (GET), ninguna petición:
      // ni POST /estudiantes, ni alertas, ni intervenciones, ni evaluaciones.
      atenderNotificaciones(http, API);
      http.expectNone(() => true);
    });

    it('el registro sigue funcionando igual y no envía ningún nivel de riesgo', async () => {
      const componente = await abrir('/registrar');
      harness.detectChanges();
      (simulacion()!.querySelector('.nivel-card[data-nivel="ALTO"]') as HTMLButtonElement).click();
      harness.detectChanges();

      componente.registroForm.patchValue({ nombre: 'Demo Simulación', matricula: 'DEMO-SIM', grupo: '101' });
      componente.registroForm.patchValue({ carreraId: 1 });
      http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush([]);

      componente.guardar();
      const req = http.expectOne(`${API}/estudiantes`);
      expect(req.request.method).toBe('POST');
      // Exactamente los mismos campos que antes de existir la simulación.
      expect(req.request.body).toEqual({
        matricula: 'DEMO-SIM',
        nombre: 'Demo Simulación',
        carreraId: 1,
        grupo: '101',
      });
      req.flush(detalle({ matricula: 'DEMO-SIM', nombre: 'Demo Simulación' }));

      // Solo esa petición: nada a /alertas, /intervenciones ni evaluaciones de riesgo
      // (aparte de la consulta GET de notificaciones del encabezado).
      atenderNotificaciones(http, API);
      http.expectNone(() => true);
      expect(componente.exitoGuardado).toBeTrue();
    });
  });

  it('bloquea la edición de un estudiante dado de baja', async () => {
    const componente = await abrir('/registrar/7');
    http.expectOne(`${API}/estudiantes/7`).flush(detalle({ activo: false, tutor: null }));
    http.expectOne((r) => r.url === `${API}/catalogos/grupos`).flush([]);

    expect(componente.edicionBloqueada).toBeTrue();
    componente.guardar();
    http.expectNone(`${API}/estudiantes/7`);
  });
});
