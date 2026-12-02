import { ForbiddenException } from '@nestjs/common';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import {
  EstadoInscripcion,
  EstadoPeriodo,
  Rol,
} from '../generated/prisma/client.js';
import {
  aFecha,
  aHora,
  type ContextoInscripcion,
  diferencias,
  esVigente,
  exigirPermisoDeEdicion,
  textoFecha,
  textoHora,
} from './comun.js';

const admin = { id: 1, rol: Rol.ADMINISTRADOR } as UsuarioAutenticado;
const coord = { id: 2, rol: Rol.COORDINADOR } as UsuarioAutenticado;
const ctx = (
  cambios: Partial<ContextoInscripcion> = {},
): ContextoInscripcion => ({
  id: 1,
  estado: EstadoInscripcion.CURSANDO,
  estudianteId: 1,
  estudianteActivo: true,
  periodoId: 1,
  periodoEstado: EstadoPeriodo.EN_CURSO,
  fechaInicio: aFecha('2027-01-10'),
  fechaFin: aFecha('2027-06-20'),
  ...cambios,
});

describe('reglas academicas comunes', () => {
  it('una inscripcion es vigente solo si esta CURSANDO, el periodo EN_CURSO y el estudiante activo', () => {
    expect(esVigente(ctx())).toBe(true);
    expect(esVigente(ctx({ estado: EstadoInscripcion.INSCRITA }))).toBe(false);
    expect(esVigente(ctx({ estado: EstadoInscripcion.BAJA }))).toBe(false);
    expect(esVigente(ctx({ periodoEstado: EstadoPeriodo.FINALIZADO }))).toBe(
      false,
    );
    expect(esVigente(ctx({ periodoEstado: EstadoPeriodo.CANCELADO }))).toBe(
      false,
    );
    expect(esVigente(ctx({ estudianteActivo: false }))).toBe(false);
  });

  it('editar en una inscripcion vigente es normal; fuera de ella es correccion solo del ADMINISTRADOR', () => {
    expect(exigirPermisoDeEdicion(coord, ctx())).toBe(false);
    expect(exigirPermisoDeEdicion(admin, ctx())).toBe(false);
    const cerrada = ctx({ periodoEstado: EstadoPeriodo.FINALIZADO });
    expect(exigirPermisoDeEdicion(admin, cerrada)).toBe(true);
    expect(() => exigirPermisoDeEdicion(coord, cerrada)).toThrow(
      ForbiddenException,
    );
  });

  it('calcula solo las diferencias reales (antes/despues)', () => {
    expect(
      diferencias(
        { valor: 7, nombre: 'Parcial 1', observaciones: null },
        { valor: 8.5, nombre: 'Parcial 1', observaciones: undefined },
      ),
    ).toEqual({ valor: { antes: 7, despues: 8.5 } });
    expect(diferencias({ ponderacion: 30 }, { ponderacion: null })).toEqual({
      ponderacion: { antes: 30, despues: null },
    });
    expect(diferencias({ valor: 7 }, { valor: 7 })).toEqual({});
  });

  it('convierte fechas y horas sin desfase de zona horaria', () => {
    expect(textoFecha(aFecha('2027-03-15'))).toBe('2027-03-15');
    expect(textoHora(aHora('08:30'))).toBe('08:30');
    expect(textoFecha(null)).toBeNull();
  });
});
