import { BadRequestException, ConflictException } from '@nestjs/common';
import type { UsuarioAutenticado } from '../../auth/interfaces/usuario-autenticado.interface.js';
import type { PrismaService } from '../../database/prisma.service.js';
import {
  EstadoInscripcion,
  EstadoPeriodo,
  Rol,
} from '../../generated/prisma/client.js';
import { aFecha, MENSAJES } from '../comun.js';
import { PeriodosService, TRANSICIONES_PERIODO } from './periodos.service.js';

const coord = {
  id: 2,
  nombre: 'Coord',
  correo: 'c@x.example',
  rol: Rol.COORDINADOR,
} as UsuarioAutenticado;

interface Periodo {
  id: number;
  clave: string;
  nombre: string;
  fechaInicio: Date;
  fechaFin: Date;
  estado: EstadoPeriodo;
  creadoEn: Date;
}

function entorno() {
  const periodos: Periodo[] = [
    {
      id: 1,
      clave: '2027-1',
      nombre: 'Enero - Junio 2027',
      fechaInicio: aFecha('2027-01-11'),
      fechaFin: aFecha('2027-06-18'),
      estado: EstadoPeriodo.PLANIFICADO,
      creadoEn: new Date(0),
    },
    {
      id: 2,
      clave: '2026-2',
      nombre: 'Agosto - Diciembre 2026',
      fechaInicio: aFecha('2026-08-10'),
      fechaFin: aFecha('2026-12-11'),
      estado: EstadoPeriodo.FINALIZADO,
      creadoEn: new Date(0),
    },
  ];
  const escrituras: Array<{ op: string; args: unknown }> = [];
  const estado = { inscritas: [] as { id: number }[], asistenciasFuera: 0 };
  const registrar = (op: string) => async (args: unknown) => {
    escrituras.push({ op, args });
    return { id: 99 };
  };

  const tx = {
    periodoAcademico: {
      findFirst: async ({ where }: { where: { clave: { equals: string } } }) =>
        periodos.find(
          (p) => p.clave.toLowerCase() === where.clave.equals.toLowerCase(),
        ) ?? null,
      findUnique: async ({ where }: { where: { id: number } }) => {
        const p = periodos.find((x) => x.id === where.id);
        return p ? { ...p, _count: { inscripciones: 3 }, historial: [] } : null;
      },
      create: async ({ data }: { data: Omit<Periodo, 'id' | 'creadoEn'> }) => {
        escrituras.push({ op: 'periodo.create', args: data });
        const p = {
          ...data,
          estado: data.estado,
          id: 10,
          creadoEn: new Date(),
        } as Periodo;
        periodos.push(p);
        return p;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: number };
        data: Partial<Periodo>;
      }) => {
        escrituras.push({ op: 'periodo.update', args: data });
        Object.assign(
          periodos.find((p) => p.id === where.id)!,
          Object.fromEntries(
            Object.entries(data).filter(([, v]) => v !== undefined),
          ),
        );
      },
    },
    historialEstadoPeriodo: { create: registrar('historialPeriodo.create') },
    inscripcion: {
      count: async () => 1,
      findMany: async () => estado.inscritas,
      updateMany: registrar('inscripcion.updateMany'),
    },
    historialEstadoInscripcion: {
      createMany: registrar('historialInscripcion.createMany'),
    },
    asistencia: { count: async () => estado.asistenciasFuera },
    $queryRaw: async (_sql: TemplateStringsArray, id: number) =>
      periodos.filter((p) => p.id === id).map((p) => ({ ...p })),
  };
  const prisma = {
    ...tx,
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  } as unknown as PrismaService;
  return { service: new PeriodosService(prisma), periodos, escrituras, estado };
}

describe('PeriodosService', () => {
  let e: ReturnType<typeof entorno>;
  beforeEach(() => {
    e = entorno();
  });

  describe('creacion', () => {
    it('crea un periodo PLANIFICADO por defecto y registra el estado inicial en el historial', async () => {
      const creado = await e.service.crear(coord, {
        clave: '2027-2',
        nombre: 'Agosto - Diciembre 2027',
        fechaInicio: '2027-08-09',
        fechaFin: '2027-12-10',
      });
      expect(creado).toMatchObject({
        clave: '2027-2',
        estado: 'PLANIFICADO',
        fechaInicio: '2027-08-09',
        fechaFin: '2027-12-10',
      });
      expect(e.escrituras.map((x) => x.op)).toEqual([
        'periodo.create',
        'historialPeriodo.create',
      ]);
      expect(e.escrituras[1]!.args).toMatchObject({
        data: { estadoNuevo: 'PLANIFICADO', cambiadoPorId: coord.id },
      });
    });

    it.each([
      ['inicio posterior al fin', '2027-12-10', '2027-08-09'],
      ['inicio igual al fin', '2027-08-09', '2027-08-09'],
    ])(
      'rechaza fechas incoherentes: %s',
      async (_caso, fechaInicio, fechaFin) => {
        await expect(
          e.service.crear(coord, {
            clave: 'X',
            nombre: 'Periodo X',
            fechaInicio,
            fechaFin,
          }),
        ).rejects.toThrow(MENSAJES.fechasPeriodo);
        expect(e.escrituras).toEqual([]);
      },
    );

    it('rechaza claves duplicadas sin distinguir mayusculas', async () => {
      const intento = e.service.crear(coord, {
        clave: '2027-1',
        nombre: 'Otro',
        fechaInicio: '2027-01-01',
        fechaFin: '2027-02-01',
      });
      await expect(intento).rejects.toBeInstanceOf(ConflictException);
      await expect(intento).rejects.toThrow(MENSAJES.claveDuplicada);
    });
  });

  describe('cambio de estado', () => {
    it('define transiciones solo hacia adelante y estados finales definitivos', () => {
      expect(TRANSICIONES_PERIODO).toEqual({
        PLANIFICADO: ['EN_CURSO', 'CANCELADO'],
        EN_CURSO: ['FINALIZADO', 'CANCELADO'],
        FINALIZADO: [],
        CANCELADO: [],
      });
    });

    it('al iniciar el periodo, las inscripciones INSCRITA pasan a CURSANDO con historial', async () => {
      e.estado.inscritas = [{ id: 5 }, { id: 6 }];
      await e.service.cambiarEstado(coord, 1, {
        estado: EstadoPeriodo.EN_CURSO,
        motivo: 'Inicio de clases',
      });
      expect(e.escrituras).toEqual([
        { op: 'periodo.update', args: { estado: 'EN_CURSO' } },
        {
          op: 'historialPeriodo.create',
          args: {
            data: expect.objectContaining({
              estadoAnterior: 'PLANIFICADO',
              estadoNuevo: 'EN_CURSO',
              motivo: 'Inicio de clases',
            }),
          },
        },
        {
          op: 'inscripcion.updateMany',
          args: {
            where: { id: { in: [5, 6] } },
            data: { estado: EstadoInscripcion.CURSANDO },
          },
        },
        {
          op: 'historialInscripcion.createMany',
          args: {
            data: [
              expect.objectContaining({
                inscripcionId: 5,
                estadoAnterior: 'INSCRITA',
                estadoNuevo: 'CURSANDO',
              }),
              expect.objectContaining({ inscripcionId: 6 }),
            ],
          },
        },
      ]);
    });

    it.each([
      [1, EstadoPeriodo.FINALIZADO, 'Transición no permitida'],
      [2, EstadoPeriodo.EN_CURSO, 'Transición no permitida'],
      [2, EstadoPeriodo.FINALIZADO, 'ya está FINALIZADO'],
    ])(
      'rechaza la transicion del periodo %i a %s',
      async (id, estado, mensaje) => {
        await expect(
          e.service.cambiarEstado(coord, id, { estado }),
        ).rejects.toThrow(mensaje);
        expect(e.escrituras).toEqual([]);
      },
    );

    it('cancelar exige motivo', async () => {
      await expect(
        e.service.cambiarEstado(coord, 1, { estado: EstadoPeriodo.CANCELADO }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        e.service.cambiarEstado(coord, 1, {
          estado: EstadoPeriodo.CANCELADO,
          motivo: 'Cambio de calendario',
        }),
      ).resolves.toMatchObject({ estado: 'CANCELADO' });
    });
  });

  describe('edicion', () => {
    it('no edita periodos cerrados', async () => {
      await expect(
        e.service.actualizar(2, { nombre: 'Nuevo nombre' }),
      ).rejects.toThrow('FINALIZADO');
    });

    it('valida las fechas combinadas con las actuales y las asistencias ya registradas', async () => {
      await expect(
        e.service.actualizar(1, { fechaInicio: '2027-07-01' }),
      ).rejects.toThrow(MENSAJES.fechasPeriodo);
      e.estado.asistenciasFuera = 2;
      await expect(
        e.service.actualizar(1, { fechaFin: '2027-05-01' }),
      ).rejects.toThrow('2 asistencia(s)');
      e.estado.asistenciasFuera = 0;
      await expect(
        e.service.actualizar(1, { fechaFin: '2027-05-01' }),
      ).resolves.toMatchObject({ fechaFin: '2027-05-01' });
    });

    it('rechaza una edicion vacia', async () => {
      await expect(e.service.actualizar(1, {})).rejects.toThrow(
        MENSAJES.sinCambios,
      );
    });
  });
});
