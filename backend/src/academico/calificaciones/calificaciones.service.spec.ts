import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import type { UsuarioAutenticado } from '../../auth/interfaces/usuario-autenticado.interface.js';
import type { PrismaService } from '../../database/prisma.service.js';
import {
  EstadoAsistencia,
  EstadoInscripcion,
  EstadoPeriodo,
  Prisma,
  Rol,
  TipoCalificacion,
} from '../../generated/prisma/client.js';
import {
  AsistenciasService,
  MENSAJES_ASISTENCIA,
} from '../asistencias/asistencias.service.js';
import { aFecha, MENSAJES } from '../comun.js';
import {
  CalificacionesService,
  MENSAJES_CALIFICACION,
  nombrePorDefecto,
} from './calificaciones.service.js';

const admin = { id: 1, rol: Rol.ADMINISTRADOR } as UsuarioAutenticado;
const coord = { id: 2, rol: Rol.COORDINADOR } as UsuarioAutenticado;
const ayer = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const manana = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const haceUnAnio = new Date(Date.now() - 365 * 86_400_000)
  .toISOString()
  .slice(0, 10);

/** Doble de Prisma compartido por calificaciones y asistencias. */
function entorno() {
  const ctx = {
    estado: EstadoInscripcion.CURSANDO as EstadoInscripcion,
    periodoEstado: EstadoPeriodo.EN_CURSO as EstadoPeriodo,
    estudianteActivo: true,
    // El periodo abarca de hace 60 dias a dentro de 60 dias.
    fechaInicio: new Date(Date.now() - 60 * 86_400_000),
    fechaFin: new Date(Date.now() + 60 * 86_400_000),
  };
  const calificacion = {
    id: 70,
    inscripcionId: 50,
    tipo: TipoCalificacion.PARCIAL,
    numero: 1,
    nombre: 'Parcial 1',
    valor: new Prisma.Decimal(7),
    valorMaximo: new Prisma.Decimal(10),
    ponderacion: null as Prisma.Decimal | null,
    fechaEvaluacion: null as Date | null,
    observaciones: null as string | null,
  };
  const asistencia = {
    id: 80,
    inscripcionId: 50,
    estado: EstadoAsistencia.AUSENTE,
    horaInicio: null as Date | null,
    observaciones: null as string | null,
  };
  const existentes = {
    calificacion: null as null | { tipo: TipoCalificacion; numero: number },
    asistencia: false,
  };
  const escrituras: Array<{ op: string; args: unknown }> = [];

  const respuestaCalificacion = {
    ...calificacion,
    creadoEn: new Date(0),
    actualizadoEn: new Date(0),
    registradoPor: { id: 2, nombre: 'C' },
    _count: { historial: 0 },
    historial: [],
  };
  const tx = {
    $queryRawUnsafe: async () => [
      { id: 50, estudianteId: 1, periodoId: 7, ...ctx },
    ],
    $queryRaw: async () => [{ inscripcionId: 50 }],
    calificacion: {
      findFirst: async ({ where }: { where: { id?: number } }) =>
        where.id ? respuestaCalificacion : existentes.calificacion,
      findUniqueOrThrow: async () => calificacion,
      create: async ({ data }: { data: unknown }) => {
        escrituras.push({ op: 'calificacion.create', args: data });
        return { id: 71 };
      },
      update: async ({ data }: { data: unknown }) =>
        escrituras.push({ op: 'calificacion.update', args: data }),
    },
    historialCalificacion: {
      create: async ({ data }: { data: unknown }) =>
        escrituras.push({ op: 'historialCalificacion.create', args: data }),
    },
    asistencia: {
      findUnique: async () => (existentes.asistencia ? { id: 1 } : null),
      findUniqueOrThrow: async () => asistencia,
      findFirst: async () => ({
        ...asistencia,
        fecha: aFecha(ayer),
        numeroSesion: 1,
        creadoEn: new Date(0),
        actualizadoEn: new Date(0),
        registradoPor: { id: 2, nombre: 'C' },
        _count: { historial: 0 },
        historial: [],
      }),
      create: async ({ data }: { data: unknown }) => {
        escrituras.push({ op: 'asistencia.create', args: data });
        return { id: 81 };
      },
      update: async ({ data }: { data: unknown }) =>
        escrituras.push({ op: 'asistencia.update', args: data }),
    },
    historialAsistencia: {
      create: async ({ data }: { data: unknown }) =>
        escrituras.push({ op: 'historialAsistencia.create', args: data }),
    },
  };
  const prisma = {
    ...tx,
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  } as unknown as PrismaService;
  return {
    calificaciones: new CalificacionesService(prisma),
    asistencias: new AsistenciasService(prisma),
    ctx,
    existentes,
    escrituras,
  };
}

describe('CalificacionesService', () => {
  let e: ReturnType<typeof entorno>;
  beforeEach(() => {
    e = entorno();
  });

  it('deriva el nombre de la evaluacion sin asumir un numero fijo de parciales', () => {
    expect(nombrePorDefecto(TipoCalificacion.PARCIAL, 4)).toBe('Parcial 4');
    expect(nombrePorDefecto(TipoCalificacion.FINAL, 1)).toBe('Final');
    expect(nombrePorDefecto(TipoCalificacion.PROYECTO, 1)).toBe('Proyecto 1');
  });

  it('registra una calificacion valida con su escala, ponderacion y autor', async () => {
    await e.calificaciones.crear(coord, 50, {
      tipo: TipoCalificacion.PROYECTO,
      valor: 85,
      valorMaximo: 100,
      ponderacion: 40,
      fechaEvaluacion: ayer,
    });
    expect(e.escrituras).toEqual([
      {
        op: 'calificacion.create',
        args: expect.objectContaining({
          tipo: 'PROYECTO',
          numero: 1,
          nombre: 'Proyecto 1',
          valor: 85,
          valorMaximo: 100,
          ponderacion: 40,
          registradoPorId: coord.id,
        }),
      },
    ]);
  });

  it.each([
    [
      'superior a la maxima (escala por defecto 10)',
      { valor: 10.5 },
      BadRequestException,
      MENSAJES_CALIFICACION.superaMaximo,
    ],
    [
      'superior a una maxima propia',
      { valor: 101, valorMaximo: 100 },
      BadRequestException,
      MENSAJES_CALIFICACION.superaMaximo,
    ],
    [
      'fecha de evaluacion futura',
      { valor: 8, fechaEvaluacion: manana },
      BadRequestException,
      MENSAJES_CALIFICACION.fechaFueraDePeriodo,
    ],
    [
      'fecha de evaluacion fuera del periodo',
      { valor: 8, fechaEvaluacion: haceUnAnio },
      BadRequestException,
      MENSAJES_CALIFICACION.fechaFueraDePeriodo,
    ],
  ])('rechaza: %s', async (_caso, cambios, tipo, mensaje) => {
    const intento = e.calificaciones.crear(coord, 50, {
      tipo: TipoCalificacion.PARCIAL,
      ...cambios,
    });
    await expect(intento).rejects.toBeInstanceOf(tipo);
    await expect(intento).rejects.toThrow(mensaje);
    expect(e.escrituras).toEqual([]);
  });

  it('no sobrescribe: una evaluacion repetida responde 409', async () => {
    e.existentes.calificacion = { tipo: TipoCalificacion.PARCIAL, numero: 1 };
    await expect(
      e.calificaciones.crear(coord, 50, {
        tipo: TipoCalificacion.PARCIAL,
        valor: 9,
      }),
    ).rejects.toThrow(MENSAJES.evaluacionDuplicada);
    expect(e.escrituras).toEqual([]);
  });

  it.each([
    ['inscripcion en BAJA', { estado: EstadoInscripcion.BAJA }],
    ['inscripcion APROBADA', { estado: EstadoInscripcion.APROBADA }],
    ['periodo FINALIZADO', { periodoEstado: EstadoPeriodo.FINALIZADO }],
    ['periodo CANCELADO', { periodoEstado: EstadoPeriodo.CANCELADO }],
    ['estudiante dado de baja', { estudianteActivo: false }],
  ])(
    'no registra calificaciones nuevas con %s, ni siquiera el ADMINISTRADOR',
    async (_caso, cambios) => {
      Object.assign(e.ctx, cambios);
      const intento = e.calificaciones.crear(admin, 50, {
        tipo: TipoCalificacion.PARCIAL,
        numero: 2,
        valor: 8,
      });
      await expect(intento).rejects.toBeInstanceOf(ConflictException);
      await expect(intento).rejects.toThrow(MENSAJES.registroNoVigente);
    },
  );

  describe('edicion', () => {
    it('edita con motivo y guarda en el historial los valores anteriores y nuevos', async () => {
      await e.calificaciones.actualizar(coord, 70, {
        valor: 8.5,
        observaciones: 'Revisión',
        motivo: 'Error de captura',
      });
      expect(e.escrituras).toEqual([
        {
          op: 'calificacion.update',
          args: expect.objectContaining({
            valor: 8.5,
            observaciones: 'Revisión',
          }),
        },
        {
          op: 'historialCalificacion.create',
          args: {
            calificacionId: 70,
            cambios: {
              valor: { antes: 7, despues: 8.5 },
              observaciones: { antes: null, despues: 'Revisión' },
            },
            motivo: 'Error de captura',
            cambiadoPorId: coord.id,
            correccionAdministrativa: false,
          },
        },
      ]);
    });

    it('valida la escala con los valores combinados y rechaza una edicion sin cambios', async () => {
      await expect(
        e.calificaciones.actualizar(coord, 70, {
          valorMaximo: 5,
          motivo: 'Cambio de escala',
        }),
      ).rejects.toThrow(MENSAJES_CALIFICACION.superaMaximo);
      await expect(
        e.calificaciones.actualizar(coord, 70, { valor: 7, motivo: 'Nada' }),
      ).rejects.toThrow(MENSAJES.sinCambios);
      expect(e.escrituras).toEqual([]);
    });

    it('con la inscripcion cerrada solo el ADMINISTRADOR corrige, marcado como correccion', async () => {
      e.ctx.periodoEstado = EstadoPeriodo.FINALIZADO;
      await expect(
        e.calificaciones.actualizar(coord, 70, {
          valor: 9,
          motivo: 'Revisión',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await e.calificaciones.actualizar(admin, 70, {
        valor: 9,
        motivo: 'Revisión de examen',
      });
      expect(e.escrituras[1]).toEqual({
        op: 'historialCalificacion.create',
        args: expect.objectContaining({ correccionAdministrativa: true }),
      });
    });
  });
});

describe('AsistenciasService', () => {
  let e: ReturnType<typeof entorno>;
  beforeEach(() => {
    e = entorno();
  });

  it('registra la asistencia de una sesion tal cual (un RETARDO no se convierte en AUSENTE)', async () => {
    await e.asistencias.crear(coord, 50, {
      fecha: ayer,
      numeroSesion: 2,
      horaInicio: '10:00',
      estado: EstadoAsistencia.RETARDO,
    });
    expect(e.escrituras).toEqual([
      {
        op: 'asistencia.create',
        args: expect.objectContaining({
          fecha: aFecha(ayer),
          numeroSesion: 2,
          estado: 'RETARDO',
          registradoPorId: coord.id,
        }),
      },
    ]);
  });

  it('rechaza una sesion duplicada (409)', async () => {
    e.existentes.asistencia = true;
    await expect(
      e.asistencias.crear(coord, 50, {
        fecha: ayer,
        estado: EstadoAsistencia.PRESENTE,
      }),
    ).rejects.toThrow(MENSAJES.asistenciaDuplicada);
  });

  it('rechaza fechas fuera del periodo y futuras', async () => {
    await expect(
      e.asistencias.crear(coord, 50, {
        fecha: haceUnAnio,
        estado: EstadoAsistencia.PRESENTE,
      }),
    ).rejects.toThrow(MENSAJES_ASISTENCIA.fueraDePeriodo);
    await expect(
      e.asistencias.crear(coord, 50, {
        fecha: manana,
        estado: EstadoAsistencia.PRESENTE,
      }),
    ).rejects.toThrow(MENSAJES_ASISTENCIA.futura);
    expect(e.escrituras).toEqual([]);
  });

  it('no registra en inscripciones no vigentes', async () => {
    e.ctx.estado = EstadoInscripcion.BAJA;
    await expect(
      e.asistencias.crear(admin, 50, {
        fecha: ayer,
        estado: EstadoAsistencia.PRESENTE,
      }),
    ).rejects.toThrow(MENSAJES.registroNoVigente);
  });

  it('corrige con motivo y registra quien hizo la correccion', async () => {
    await e.asistencias.corregir(coord, 80, {
      estado: EstadoAsistencia.JUSTIFICADA,
      motivo: 'Justificante médico',
    });
    expect(e.escrituras).toEqual([
      {
        op: 'asistencia.update',
        args: expect.objectContaining({ estado: 'JUSTIFICADA' }),
      },
      {
        op: 'historialAsistencia.create',
        args: {
          asistenciaId: 80,
          cambios: { estado: { antes: 'AUSENTE', despues: 'JUSTIFICADA' } },
          motivo: 'Justificante médico',
          cambiadoPorId: coord.id,
          correccionAdministrativa: false,
        },
      },
    ]);
  });

  it('con el periodo cerrado, el COORDINADOR no corrige y el ADMINISTRADOR si', async () => {
    e.ctx.periodoEstado = EstadoPeriodo.CANCELADO;
    await expect(
      e.asistencias.corregir(coord, 80, {
        estado: EstadoAsistencia.PRESENTE,
        motivo: 'x' + 'yz',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await e.asistencias.corregir(admin, 80, {
      estado: EstadoAsistencia.PRESENTE,
      motivo: 'Lista corregida',
    });
    expect(e.escrituras[1]).toEqual({
      op: 'historialAsistencia.create',
      args: expect.objectContaining({ correccionAdministrativa: true }),
    });
  });
});
