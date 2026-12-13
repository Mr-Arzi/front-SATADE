import { BadRequestException } from '@nestjs/common';
import { ParseIdPipe } from './parse-id.pipe.js';

describe('ParseIdPipe', () => {
  const pipe = new ParseIdPipe();

  it.each([
    ['1', 1],
    ['42', 42],
    ['2147483647', 2_147_483_647],
  ])('acepta %s', (valor, esperado) => {
    expect(pipe.transform(valor)).toBe(esperado);
  });

  it.each([
    '0',
    '-1',
    '01',
    '1e3',
    '1.5',
    '0x10',
    ' 1',
    'abc',
    '',
    '2147483648',
    '99999999999',
  ])('rechaza %j', (valor) => {
    expect(() => pipe.transform(valor)).toThrow(BadRequestException);
  });
});
