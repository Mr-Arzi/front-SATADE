import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { AVISO_SIMULACION, ESCENARIOS_RIESGO, SimulacionRiesgo } from './simulacion-riesgo';

describe('SimulacionRiesgo (simulación demostrativa)', () => {
  let fixture: ComponentFixture<SimulacionRiesgo>;
  let componente: SimulacionRiesgo;
  let raiz: HTMLElement;
  let http: HttpTestingController;

  beforeEach(() => {
    // Se registra un backend HTTP de prueba para comprobar que no se usa.
    TestBed.configureTestingModule({
      imports: [SimulacionRiesgo],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SimulacionRiesgo);
    componente = fixture.componentInstance;
    raiz = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const tarjeta = (nivel: string) =>
    raiz.querySelector(`.nivel-card[data-nivel="${nivel}"]`) as HTMLButtonElement;
  const resultado = () => raiz.querySelector('.simulacion-resultado') as HTMLElement;

  it('se titula «Simulación de riesgo académico» y se identifica como demostrativa y orientativa', () => {
    expect(raiz.querySelector('.simulacion-title')!.textContent).toContain('Simulación de riesgo académico');
    const insignia = raiz.querySelector('.simulacion-badge')!.textContent!.toLowerCase();
    expect(insignia).toContain('demostrativa');
    expect(insignia).toContain('orientativa');
  });

  it('muestra el aviso obligatorio', () => {
    expect(AVISO_SIMULACION).toBe(
      'Esta simulación es únicamente demostrativa. No representa una evaluación real del estudiante ni genera una alerta automática.'
    );
    expect(raiz.querySelector('.simulacion-aviso')!.textContent).toContain(AVISO_SIMULACION);
  });

  it('muestra los tres niveles con indicador de color, nombre, explicación y recomendación', () => {
    const tarjetas = raiz.querySelectorAll('.nivel-card');
    expect(tarjetas.length).toBe(3);

    const esperado = [
      { nivel: 'BAJO', clase: 'low', nombre: 'Riesgo bajo', color: 'Verde' },
      { nivel: 'MEDIO', clase: 'medium', nombre: 'Riesgo medio', color: 'Amarillo' },
      { nivel: 'ALTO', clase: 'high', nombre: 'Riesgo alto', color: 'Rojo' },
    ];
    for (const e of esperado) {
      const t = tarjeta(e.nivel);
      const escenario = ESCENARIOS_RIESGO.find((x) => x.nivel === e.nivel)!;
      expect(t.querySelector('.risk-dot')!.classList).toContain(e.clase);
      expect(t.querySelector('.nivel-nombre')!.textContent!.trim()).toBe(e.nombre);
      expect(t.querySelector('.nivel-color')!.textContent!.trim()).toBe(e.color);
      expect(t.querySelector('.nivel-explicacion')!.textContent).toContain(escenario.explicacion);
      expect(t.querySelector('.nivel-recomendacion')!.textContent).toContain(escenario.recomendacion);
    }
  });

  it('no preselecciona ningún escenario (no sugiere una evaluación del estudiante)', () => {
    expect(componente.seleccionado).toBeNull();
    expect(raiz.querySelectorAll('.nivel-card.seleccionado').length).toBe(0);
    expect(resultado().textContent).toContain('Seleccione un escenario');
  });

  it('permite cambiar entre escenarios y la recomendación cambia con cada uno', () => {
    const vistas = new Set<string>();
    for (const escenario of ESCENARIOS_RIESGO) {
      tarjeta(escenario.nivel).click();
      fixture.detectChanges();

      expect(componente.seleccionado).toBe(escenario.nivel);
      expect(tarjeta(escenario.nivel).getAttribute('aria-pressed')).toBe('true');
      expect(raiz.querySelectorAll('.nivel-card.seleccionado').length).toBe(1);

      const texto = resultado().querySelector('.resultado-recomendacion')!.textContent!.trim();
      expect(texto).toBe(escenario.recomendacion);
      expect(resultado().querySelector('.risk-pill')!.textContent).toContain(escenario.color.toLowerCase());
      vistas.add(texto);
    }
    expect(vistas.size).toBe(3);

    // Volver a un escenario anterior restaura su recomendación.
    tarjeta('BAJO').click();
    fixture.detectChanges();
    expect(resultado().querySelector('.resultado-recomendacion')!.textContent!.trim()).toBe(
      ESCENARIOS_RIESGO[0].recomendacion
    );
  });

  it('no hace ninguna petición HTTP al mostrarse ni al cambiar de escenario', () => {
    for (const nivel of ['ALTO', 'MEDIO', 'BAJO']) {
      tarjeta(nivel).click();
      fixture.detectChanges();
    }
    expect(http.match(() => true).length).withContext('peticiones HTTP').toBe(0);
  });

  it('los botones de escenario no envían formularios (type="button")', () => {
    raiz.querySelectorAll('.nivel-card').forEach((b) => expect((b as HTMLButtonElement).type).toBe('button'));
  });
});
