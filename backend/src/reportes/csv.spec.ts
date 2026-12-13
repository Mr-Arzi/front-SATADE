import { celdaCsv, documentoCsv } from './csv.js';
import { contarNiveles, porClave } from './riesgo.js';

describe('CSV de reportes', () => {
  it('escapa comillas, comas y saltos de línea', () => {
    expect(celdaCsv('Ana, "la" López')).toBe('"Ana, ""la"" López"');
    expect(celdaCsv('a\nb')).toBe('"a\nb"');
    expect(celdaCsv(null)).toBe('');
    expect(celdaCsv(0)).toBe('0');
  });

  it('neutraliza fórmulas (inyección CSV) en textos, no en números', () => {
    expect(celdaCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(celdaCsv('+1')).toBe("'+1");
    expect(celdaCsv('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(celdaCsv(-3)).toBe('-3');
  });

  it('genera BOM UTF-8 y CRLF', () => {
    const csv = documentoCsv(['Matrícula', 'Nombre'], [['S1', 'Ana']]);
    expect(csv.startsWith('﻿Matrícula,Nombre\r\n')).toBe(true);
    expect(csv.endsWith('S1,Ana\r\n')).toBe(true);
  });
});

describe('Conteos de riesgo', () => {
  it('cuenta los estudiantes sin evaluación aparte', () => {
    expect(contarNiveles(['ALTO', 'ALTO', 'BAJO', null])).toEqual({
      ALTO: 2,
      MEDIO: 0,
      BAJO: 1,
      SIN_EVALUACION: 1,
    });
  });

  it('completa con ceros las claves sin grupo', () => {
    expect(porClave(['A', 'B'] as const, [{ clave: 'B', total: 3 }])).toEqual({ A: 0, B: 3 });
  });
});
