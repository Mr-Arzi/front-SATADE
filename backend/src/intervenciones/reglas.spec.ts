import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  EstadoIntervencion as E,
  ResultadoIntervencion as R,
} from '../generated/prisma/client.js';
import {
  exigirUnResponsable,
  TRANSICIONES,
  validarCambioEstado,
} from './reglas.js';

const HOY = '2026-06-15';
const programada = { estado: E.PROGRAMADA, fechaRealizada: null, resultado: null };

describe('Reglas de estado de las intervenciones', () => {
  it('REALIZADA y CANCELADA son estados finales', () => {
    expect(TRANSICIONES.REALIZADA).toEqual([]);
    expect(TRANSICIONES.CANCELADA).toEqual([]);
  });

  it('PROGRAMADA -> EN_PROCESO deja nota y limpia fecha y resultado', () => {
    const r = validarCambioEstado(programada, { estado: E.EN_PROCESO, comentario: 'Inicia' }, HOY);
    expect(r).toEqual({
      estado: E.EN_PROCESO,
      fechaRealizada: null,
      resultado: null,
      nota: 'Cambio de estado: Programada → En proceso. Comentario: Inicia',
    });
  });

  it('REALIZADA exige fechaRealizada y acepta resultado', () => {
    expect(() => validarCambioEstado(programada, { estado: E.REALIZADA }, HOY)).toThrow(
      BadRequestException,
    );
    const r = validarCambioEstado(
      programada,
      { estado: E.REALIZADA, fechaRealizada: '2026-06-10', resultado: R.MEJORO },
      HOY,
    );
    expect(r.fechaRealizada).toBe('2026-06-10');
    expect(r.resultado).toBe(R.MEJORO);
    expect(r.nota).toContain('Resultado: Mejoró.');
  });

  it('rechaza fechaRealizada futura', () => {
    expect(() =>
      validarCambioEstado(programada, { estado: E.REALIZADA, fechaRealizada: '2026-06-16' }, HOY),
    ).toThrow(BadRequestException);
  });

  it('rechaza fecha o resultado sin estado REALIZADA', () => {
    expect(() =>
      validarCambioEstado(programada, { estado: E.CANCELADA, resultado: R.MEJORO }, HOY),
    ).toThrow(BadRequestException);
  });

  it('no permite salir de un estado final ni repetir uno no final', () => {
    const cancelada = { estado: E.CANCELADA, fechaRealizada: null, resultado: null };
    expect(() => validarCambioEstado(cancelada, { estado: E.PROGRAMADA }, HOY)).toThrow(
      ConflictException,
    );
    expect(() => validarCambioEstado(programada, { estado: E.PROGRAMADA }, HOY)).toThrow(
      ConflictException,
    );
    const enProceso = { estado: E.EN_PROCESO, fechaRealizada: null, resultado: null };
    expect(() => validarCambioEstado(enProceso, { estado: E.PROGRAMADA }, HOY)).toThrow(
      ConflictException,
    );
  });

  it('en una REALIZADA solo corrige el resultado o la fecha, nunca sin cambios', () => {
    const realizada = { estado: E.REALIZADA, fechaRealizada: '2026-06-01', resultado: R.NO_DETERMINADO };
    const r = validarCambioEstado(realizada, { estado: E.REALIZADA, resultado: R.MEJORO }, HOY);
    expect(r).toMatchObject({ fechaRealizada: '2026-06-01', resultado: R.MEJORO });
    expect(r.nota).toBe('Resultado: No determinado → Mejoró.');
    expect(() =>
      validarCambioEstado(realizada, { estado: E.REALIZADA, resultado: R.NO_DETERMINADO }, HOY),
    ).toThrow(ConflictException);
    expect(() => validarCambioEstado(realizada, { estado: E.CANCELADA }, HOY)).toThrow(
      ConflictException,
    );
  });

  it('exige exactamente un responsable', () => {
    expect(() => exigirUnResponsable(3, undefined)).not.toThrow();
    expect(() => exigirUnResponsable(undefined, 'Psicología')).not.toThrow();
    expect(() => exigirUnResponsable(undefined, undefined)).toThrow(BadRequestException);
    expect(() => exigirUnResponsable(3, 'Psicología')).toThrow(BadRequestException);
    expect(() => exigirUnResponsable(undefined, '   ')).toThrow(BadRequestException);
  });
});
