import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../environments/environment';
import { cerrarSesionDePrueba } from '../testing/sesion';
import { Loggin } from './loggin';

const API = environment.apiUrl;

@Component({ template: 'inicio' })
class Inicio {}

describe('Loggin', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let componente: Loggin;

  beforeEach(async () => {
    cerrarSesionDePrueba();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: Loggin },
          { path: 'home', component: Inicio },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    componente = await harness.navigateByUrl('/login', Loggin);
  });

  afterEach(() => {
    http.verify();
    cerrarSesionDePrueba();
  });

  it('inicia sesión siempre contra POST /auth/login (no existe login simulado)', async () => {
    componente.correo = 'usuario@universidad.example';
    componente.contrasena = 'contrasena-de-prueba';
    componente.iniciarSesion();
    const req = http.expectOne(`${API}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ correo: 'usuario@universidad.example', contrasena: 'contrasena-de-prueba' });
    req.flush({ message: 'Credenciales inválidas' }, { status: 401, statusText: 'Unauthorized' });
    harness.detectChanges();
    expect(localStorage.getItem('satade_token')).toBeNull();
    expect(componente.error).toBeTruthy();
  });

  it('guarda la sesión con la respuesta real del backend', async () => {
    componente.correo = 'laura@universidad.example';
    componente.contrasena = 'una-frase-larga';
    componente.iniciarSesion();
    http.expectOne(`${API}/auth/login`).flush({
      accessToken: 'jwt',
      tokenType: 'Bearer',
      expiresIn: 3600,
      usuario: { id: 3, nombre: 'Laura', correo: 'laura@universidad.example', rol: 'TUTOR', iniciales: 'L' },
    });
    await harness.fixture.whenStable();
    expect(localStorage.getItem('satade_token')).toBe('jwt');
  });

  it('«¿Olvidaste tu contraseña?» explica cómo recuperar el acceso (ya no es un enlace muerto)', () => {
    const boton = harness.routeNativeElement!.querySelector('.forgot-password') as HTMLButtonElement;
    expect(boton.tagName).toBe('BUTTON');
    boton.click();
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('Solicita al administrador');
  });

  it('el ojo muestra y oculta la contraseña sin enviar el formulario', () => {
    const raiz = harness.routeNativeElement!;
    const campo = raiz.querySelector('input[name="contrasena"]') as HTMLInputElement;
    const ojo = raiz.querySelector('.password-icon') as HTMLButtonElement;
    expect(ojo.tagName).toBe('BUTTON');
    expect(ojo.type).toBe('button');
    expect(campo.type).toBe('password');
    expect(ojo.getAttribute('aria-label')).toBe('Mostrar contraseña');

    ojo.click();
    harness.detectChanges();
    expect(campo.type).toBe('text');
    expect(ojo.getAttribute('aria-label')).toBe('Ocultar contraseña');
    expect(ojo.getAttribute('aria-pressed')).toBe('true');

    ojo.click();
    harness.detectChanges();
    expect(campo.type).toBe('password');
    http.expectNone(`${API}/auth/login`);
  });
});
