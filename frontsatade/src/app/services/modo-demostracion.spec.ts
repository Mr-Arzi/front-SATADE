import { TestBed } from '@angular/core/testing';

import { CLAVE_MODO_DEMOSTRACION, ModoDemostracionService, nivelSimulado } from './modo-demostracion';

describe('ModoDemostracionService', () => {
  beforeEach(() => sessionStorage.removeItem(CLAVE_MODO_DEMOSTRACION));
  afterEach(() => sessionStorage.removeItem(CLAVE_MODO_DEMOSTRACION));

  it('empieza desactivado y se activa y desactiva', () => {
    const modo = TestBed.inject(ModoDemostracionService);
    expect(modo.activo()).toBeFalse();
    modo.alternar();
    expect(modo.activo()).toBeTrue();
    expect(sessionStorage.getItem(CLAVE_MODO_DEMOSTRACION)).toBe('1');
    modo.alternar();
    expect(modo.activo()).toBeFalse();
    expect(sessionStorage.getItem(CLAVE_MODO_DEMOSTRACION)).toBeNull();
  });

  it('solo guarda una marca en sessionStorage (nada en localStorage)', () => {
    const antes = JSON.stringify({ ...localStorage });
    TestBed.inject(ModoDemostracionService).establecer(true);
    expect(JSON.stringify({ ...localStorage })).toBe(antes);
  });

  it('asigna niveles estables y variados', () => {
    expect(nivelSimulado(7)).toBe(nivelSimulado(7));
    // Cualquier grupo de 3 ids consecutivos muestra los tres niveles.
    for (let inicio = 1; inicio <= 20; inicio++) {
      const grupo = new Set([inicio, inicio + 1, inicio + 2].map(nivelSimulado));
      expect(grupo.size).toBe(3);
    }
    const niveles = Array.from({ length: 30 }, (_, i) => nivelSimulado(i + 1));
    for (const n of ['BAJO', 'MEDIO', 'ALTO']) {
      expect(niveles.filter((x) => x === n).length).toBe(10);
    }
  });
});
