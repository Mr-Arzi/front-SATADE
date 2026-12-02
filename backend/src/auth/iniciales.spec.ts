import { calcularIniciales } from './iniciales.js';

describe('calcularIniciales', () => {
  it.each([
    ['Carmen Ibarra Solís', 'CI'],
    ['laura méndez', 'LM'],
    ['  Héctor   Navarro ', 'HN'],
    ['Sofía', 'S'],
    ['Álvaro Úrsula', 'ÁÚ'],
  ])('%j -> %s', (nombre, iniciales) => {
    expect(calcularIniciales(nombre)).toBe(iniciales);
  });
});
