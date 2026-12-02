import { duracionEnSegundos } from './duracion.js';

describe('duracionEnSegundos', () => {
  it.each([
    ['90s', 90],
    ['30m', 1800],
    ['8h', 28_800],
    ['1d', 86_400],
    ['3600', 3600],
  ])('%s -> %i segundos', (valor, segundos) => {
    expect(duracionEnSegundos(valor)).toBe(segundos);
  });

  it.each(['', '8 horas', '1w', '-5m', '1.5h'])('rechaza %j', (valor) => {
    expect(duracionEnSegundos(valor)).toBeNull();
  });
});
