import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import type { UsuarioAutenticado } from '../../auth/interfaces/usuario-autenticado.interface.js';
import type { PrismaService } from '../../database/prisma.service.js';
import {
  EstadoInscripcion,
  EstadoPeriodo,
  Rol,
} from '../../generated/prisma/client.js';
import { aFecha, MENSAJES } from '../comun.js';
import {
  InscripcionesService,
  MENSAJES_INSCRIPCION,
  TRANSICIONES_INSCRIPCION,
} from './inscripciones.service.js';

const admin = { id: 1, rol: Rol.ADMINISTRADOR } as UsuarioAutenticado;
const coord = { id: 2, rol: Rol.COORDINADOR } as UsuarioAutenticado;

function entorno() {
  const estudiantes: Record<number, { activo: boolean; carreraId: number }> = {
    1: { activo: true, carreraId: 10 },
    2: { activo: false, carreraId: 10 },
  };
  const materias: Record<number, { activo: boolean; carreraId: number }> = {
    100: { activo: true, carreraId: 10 },
    101: { activo: true, carreraId: 20 },
    102: { activo: false, carreraId: 10 },
    103: { activo: true, carreraId: 10 },
  };
  const periodos: Record<number, EstadoPeriodo> = {
    7: EstadoPeriodo.EN_CURSO,
    8: EstadoPeriodo.PLANIFICADO,
    9: EstadoPeriodo.FINALIZADO,
  };
  const existentes = new Set(['1-100-7']);
  const contexto = {
    estado: EstadoInscripcion.CURSANDO as EstadoInscripcion,
    periodoEstado: EstadoPeriodo.EN_CURSO as EstadoPeriodo,
  };
  const escrituras: Array<{ op: string; args: unknown }> = [];

  const tx = {
    $queryRaw: async (sql: TemplateStringsArray, id: number) => {
      const texto = sql.join('?');
      if (texto.includes('"estudiantes"'))
        return estudiantes[id] ? [estudiantes[id]] : [];
      return periodos[id] ? [{ estado: periodos[id] }] : [];
    },
    $queryRawUnsafe: async () => [
      {
        id: 50,
        estado: contexto.estado,
        estudianteId: 1,
        estudianteActivo: true,
        periodoId: 7,
        periodoEstado: contexto.periodoEstado,
        fechaInicio: aFecha('2027-01-01'),
        fechaFin: aFecha('2027-06-30'),
      },
    ],
    materia: {
      findUnique: async ({ where }: { where: { id: number } }) =>
        materias[where.id] ?? null,
    },
    inscripcion: {
      findUnique: async ({
        where,
      }: {
        where: {
          estudianteId_materiaId_periodoId: {
            estudianteId: number;
            materiaId: number;
            periodoId: number;
          };
        };
      }) => {
        const k = where.estudianteId_materiaId_periodoId;
        return existentes.has(`${k.estudianteId}-${k.materiaId}-${k.periodoId}`)
          ? { id: 1 }
          : null;
      },
      create: async ({ data }: { data: unknown }) => {
        escrituras.push({ op: 'inscripcion.create', args: data });
        return { id: 60 };
      },
      update: async ({ data }: { data: unknown }) =>
        escrituras.push({ op: 'inscripcion.update', args: data }),
      findFirst: async () => ({
        id: 60,
        estado: 'CURSANDO',
        creadoEn: new Date(0),
        fechaBaja: null,
        estudiante: { id: 1, matricula: 'S1', nombre: 'Ana' },
        materia: { id: 100, clave: 'M1', nombre: 'Mat' },
        periodo: { id: 7, clave: 'P', nombre: 'P', estado: 'EN_CURSO' },
        _count: { calificaciones: 0, asistencias: 0 },
        historial: [],
      }),
    },
    historialEstadoInscripcion: {
      create: async ({ data }: { data: unknown }) =>
        escrituras.push({ op: 'historial.create', args: data }),
    },
  };
  const prisma = {
    ...tx,
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  } as unknown as PrismaService;
  return { service: new InscripcionesService(prisma), escrituras, contexto };
}

describe('InscripcionesService', () => {
  let e: ReturnType<typeof entorno>;
  beforeEach(() => {
    e = entorno();
  });

  describe('inscripcion', () => {
    it('inscripcion valida en periodo PLANIFICADO: queda INSCRITA con historial', async () => {
      await e.service.crear(coord, {
        estudianteId: 1,
        materiaId: 100,
        periodoId: 8,
      });
      expect(e.escrituras).toEqual([
        {
          op: 'inscripcion.create',
          args: {
            estudianteId: 1,
            materiaId: 100,
            periodoId: 8,
            estado: 'INSCRITA',
          },
        },
        {
          op: 'historial.create',
          args: {
            inscripcionId: 60,
            estadoNuevo: 'INSCRITA',
            cambiadoPorId: coord.id,
          },
        },
      ]);
    });

    it('inscripcion valida en periodo EN_CURSO: queda CURSANDO', async () => {
      await e.service.crear(admin, {
        estudianteId: 1,
        materiaId: 103,
        periodoId: 7,
      });
      expect(e.escrituras[0]).toEqual({
        op: 'inscripcion.create',
        args: {
          estudianteId: 1,
          materiaId: 103,
          periodoId: 7,
          estado: 'CURSANDO',
        },
      });
    });

    it.each([
      [
        'inscripcion duplicada',
        { estudianteId: 1, materiaId: 100, periodoId: 7 },
        ConflictException,
        MENSAJES.inscripcionDuplicada,
      ],
      [
        'materia de otra carrera',
        { estudianteId: 1, materiaId: 101, periodoId: 7 },
        BadRequestException,
        MENSAJES_INSCRIPCION.materiaOtraCarrera,
      ],
      [
        'estudiante inactivo',
        { estudianteId: 2, materiaId: 100, periodoId: 7 },
        ConflictException,
        MENSAJES_INSCRIPCION.estudianteInactivo,
      ],
      [
        'estudiante inexistente',
        { estudianteId: 9, materiaId: 100, periodoId: 7 },
        BadRequestException,
        MENSAJES_INSCRIPCION.estudianteInexistente,
      ],
      [
        'materia inactiva',
        { estudianteId: 1, materiaId: 102, periodoId: 7 },
        BadRequestException,
        MENSAJES_INSCRIPCION.materiaInactiva,
      ],
      [
        'materia inexistente',
        { estudianteId: 1, materiaId: 999, periodoId: 7 },
        BadRequestException,
        MENSAJES_INSCRIPCION.materiaInexistente,
      ],
      [
        'periodo finalizado',
        { estudianteId: 1, materiaId: 100, periodoId: 9 },
        ConflictException,
        MENSAJES_INSCRIPCION.periodoCerrado,
      ],
      [
        'periodo inexistente',
        { estudianteId: 1, materiaId: 100, periodoId: 99 },
        BadRequestException,
        MENSAJES_INSCRIPCION.periodoInexistente,
      ],
    ])('rechaza: %s', async (_caso, dto, tipo, mensaje) => {
      const intento = e.service.crear(coord, dto);
      await expect(intento).rejects.toBeInstanceOf(tipo);
      await expect(intento).rejects.toThrow(mensaje);
      expect(e.escrituras).toEqual([]);
    });
  });

  describe('cambio de estado', () => {
    it('define las transiciones normales sin regreso desde estados finales', () => {
      expect(TRANSICIONES_INSCRIPCION).toEqual({
        INSCRITA: ['CURSANDO', 'BAJA'],
        CURSANDO: ['APROBADA', 'REPROBADA', 'BAJA'],
        APROBADA: [],
        REPROBADA: [],
        BAJA: [],
      });
    });

    it('CURSANDO -> APROBADA es una transicion normal (COORDINADOR)', async () => {
      await e.service.cambiarEstado(coord, 50, {
        estado: EstadoInscripcion.APROBADA,
      });
      expect(e.escrituras).toEqual([
        {
          op: 'inscripcion.update',
          args: { estado: 'APROBADA', fechaBaja: null },
        },
        {
          op: 'historial.create',
          args: expect.objectContaining({
            estadoAnterior: 'CURSANDO',
            estadoNuevo: 'APROBADA',
            correccionAdministrativa: false,
          }),
        },
      ]);
    });

    it('la BAJA exige motivo y registra la fecha de baja', async () => {
      await expect(
        e.service.cambiarEstado(coord, 50, { estado: EstadoInscripcion.BAJA }),
      ).rejects.toThrow(MENSAJES.motivoObligatorio);
      await e.service.cambiarEstado(coord, 50, {
        estado: EstadoInscripcion.BAJA,
        motivo: 'Solicitud del estudiante',
      });
      expect(e.escrituras[0]).toEqual({
        op: 'inscripcion.update',
        args: { estado: 'BAJA', fechaBaja: expect.any(Date) },
      });
    });

    it('fuera de las transiciones normales o con el periodo cerrado es correccion: solo ADMINISTRADOR y con motivo', async () => {
      e.contexto.estado = EstadoInscripcion.APROBADA;
      await expect(
        e.service.cambiarEstado(coord, 50, {
          estado: EstadoInscripcion.REPROBADA,
          motivo: 'Error',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        e.service.cambiarEstado(admin, 50, {
          estado: EstadoInscripcion.REPROBADA,
        }),
      ).rejects.toThrow(MENSAJES.motivoObligatorio);
      await e.service.cambiarEstado(admin, 50, {
        estado: EstadoInscripcion.REPROBADA,
        motivo: 'Error de captura del acta',
      });
      expect(e.escrituras[1]).toEqual({
        op: 'historial.create',
        args: expect.objectContaining({
          correccionAdministrativa: true,
          motivo: 'Error de captura del acta',
        }),
      });

      e.escrituras.length = 0;
      e.contexto.estado = EstadoInscripcion.CURSANDO;
      e.contexto.periodoEstado = EstadoPeriodo.FINALIZADO;
      await expect(
        e.service.cambiarEstado(coord, 50, {
          estado: EstadoInscripcion.APROBADA,
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await e.service.cambiarEstado(admin, 50, {
        estado: EstadoInscripcion.APROBADA,
        motivo: 'Cierre de acta tardío',
      });
      expect(e.escrituras[1]).toEqual({
        op: 'historial.create',
        args: expect.objectContaining({ correccionAdministrativa: true }),
      });
    });

    it('rechaza el mismo estado, INSCRITA fuera de periodo PLANIFICADO y CURSANDO en periodo PLANIFICADO', async () => {
      await expect(
        e.service.cambiarEstado(admin, 50, {
          estado: EstadoInscripcion.CURSANDO,
        }),
      ).rejects.toThrow('ya está CURSANDO');
      await expect(
        e.service.cambiarEstado(admin, 50, {
          estado: EstadoInscripcion.INSCRITA,
          motivo: 'x',
        }),
      ).rejects.toThrow(MENSAJES_INSCRIPCION.inscritaSoloPlanificado);
      e.contexto.estado = EstadoInscripcion.INSCRITA;
      e.contexto.periodoEstado = EstadoPeriodo.PLANIFICADO;
      await expect(
        e.service.cambiarEstado(admin, 50, {
          estado: EstadoInscripcion.CURSANDO,
        }),
      ).rejects.toThrow(MENSAJES_INSCRIPCION.cursandoRequiereEnCurso);
      expect(e.escrituras).toEqual([]);
    });
  });
});
