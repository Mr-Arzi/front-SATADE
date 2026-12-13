import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CorregirAsistenciaDto,
  CrearAsistenciaDto,
} from './asistencias/asistencias.dto.js';
import {
  ActualizarCalificacionDto,
  CrearCalificacionDto,
} from './calificaciones/calificaciones.dto.js';
import {
  CambiarEstadoInscripcionDto,
  CrearInscripcionDto,
} from './inscripciones/inscripciones.dto.js';
import {
  CambiarEstadoPeriodoDto,
  CrearPeriodoDto,
} from './periodos/periodos.dto.js';

async function campos<T extends object>(clase: new () => T, datos: object) {
  const errores = await validate(plainToInstance(clase, datos), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errores.map((e) => e.property);
}

describe('DTO academicos', () => {
  it('periodos: formato de clave y fechas, estado inicial limitado', async () => {
    expect(
      await campos(CrearPeriodoDto, {
        clave: 'Agosto-Diciembre 27',
        nombre: 'Agosto - Diciembre 2027',
        fechaInicio: '2027-08-09',
        fechaFin: '2027-12-10',
      }),
    ).toEqual([]);
    expect(
      await campos(CrearPeriodoDto, {
        clave: '',
        nombre: 'P',
        fechaInicio: '09/08/2027',
        fechaFin: '2027-02-30',
      }),
    ).toEqual(['clave', 'nombre', 'fechaInicio', 'fechaFin']);
    expect(
      await campos(CrearPeriodoDto, {
        clave: 'P1',
        nombre: 'Periodo',
        fechaInicio: '2027-01-01',
        fechaFin: '2027-02-01',
        estado: 'FINALIZADO',
      }),
    ).toEqual(['estado']);
    expect(
      await campos(CambiarEstadoPeriodoDto, { estado: 'CERRADO' }),
    ).toEqual(['estado']);
  });

  it('inscripciones: identificadores enteros, nunca nombres; estados validos', async () => {
    expect(
      await campos(CrearInscripcionDto, {
        estudianteId: 1,
        materiaId: 2,
        periodoId: 3,
      }),
    ).toEqual([]);
    expect(
      await campos(CrearInscripcionDto, {
        estudianteId: 'Ana',
        materiaId: 'Cálculo',
        periodoId: '2027-1',
      }),
    ).toEqual(['estudianteId', 'materiaId', 'periodoId']);
    expect(
      await campos(CambiarEstadoInscripcionDto, { estado: 'CANCELADA' }),
    ).toEqual(['estado']);
  });

  it('calificaciones: valores no negativos con hasta 2 decimales, ponderacion 0-100, tipos validos', async () => {
    expect(
      await campos(CrearCalificacionDto, {
        tipo: 'PRACTICA',
        numero: 3,
        valor: 9.25,
        valorMaximo: 10,
        ponderacion: 15,
      }),
    ).toEqual([]);
    expect(
      await campos(CrearCalificacionDto, {
        tipo: 'QUIZ',
        valor: -1,
        valorMaximo: 0,
        ponderacion: 120,
        numero: 0,
      }),
    ).toEqual(['tipo', 'numero', 'valor', 'valorMaximo', 'ponderacion']);
    expect(
      await campos(CrearCalificacionDto, { tipo: 'PARCIAL', valor: 8.123 }),
    ).toEqual(['valor']);
    expect(await campos(ActualizarCalificacionDto, { valor: 9 })).toEqual([
      'motivo',
    ]);
    expect(
      await campos(ActualizarCalificacionDto, {
        valor: 9,
        motivo: 'Revisión',
        tipo: 'FINAL',
        registradoPorId: 3,
      }),
    ).toEqual(['tipo', 'registradoPorId']);
  });

  it('asistencias: estados validos, sesion y hora; correccion con motivo y sin cambiar fecha', async () => {
    expect(
      await campos(CrearAsistenciaDto, {
        fecha: '2027-03-15',
        numeroSesion: 2,
        horaInicio: '07:30',
        estado: 'RETARDO',
      }),
    ).toEqual([]);
    expect(
      await campos(CrearAsistenciaDto, {
        fecha: '2027-3-15',
        numeroSesion: 0,
        horaInicio: '25:00',
        estado: 'FALTA',
      }),
    ).toEqual(['fecha', 'numeroSesion', 'horaInicio', 'estado']);
    expect(
      await campos(CorregirAsistenciaDto, { estado: 'JUSTIFICADA' }),
    ).toEqual(['motivo']);
    expect(
      await campos(CorregirAsistenciaDto, {
        estado: 'PRESENTE',
        motivo: 'Lista',
        fecha: '2027-03-16',
      }),
    ).toEqual(['fecha']);
  });
});
