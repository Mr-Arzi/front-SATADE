import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface.js';
import type { PrismaService } from '../database/prisma.service.js';
import { Rol } from '../generated/prisma/client.js';
import { ListarEstudiantesQueryDto } from './dto/listar-estudiantes.query.js';
import { EstudiantesService, MENSAJES } from './estudiantes.service.js';

const admin: UsuarioAutenticado = {
  id: 1,
  nombre: 'Admin',
  correo: 'a@x.example',
  rol: Rol.ADMINISTRADOR,
};
const coordinador: UsuarioAutenticado = {
  id: 2,
  nombre: 'Coord',
  correo: 'c@x.example',
  rol: Rol.COORDINADOR,
};
const tutor: UsuarioAutenticado = {
  id: 3,
  nombre: 'Tutora',
  correo: 't@x.example',
  rol: Rol.TUTOR,
};

interface FilaEstudiante {
  id: number;
  matricula: string;
  nombre: string;
  carreraId: number;
  grupo: string;
  tutorId: number | null;
  activo: boolean;
  correoInstitucional: string | null;
}

/**
 * Doble en memoria de Prisma con lo justo para el servicio. Registra las
 * escrituras para comprobar que cada operacion hace lo que debe.
 */
function crearEntorno() {
  const carreras = new Map([
    [10, { activo: true, nombre: 'Ingeniería de software' }],
    [11, { activo: false, nombre: 'Carrera cerrada' }],
    [12, { activo: true, nombre: 'Medicina' }],
  ]);
  const usuarios = new Map([
    [3, { rol: Rol.TUTOR, activo: true, nombre: 'Tutora' }],
    [4, { rol: Rol.TUTOR, activo: false, nombre: 'Tutor inactivo' }],
    [2, { rol: Rol.COORDINADOR, activo: true, nombre: 'Coord' }],
    [5, { rol: Rol.TUTOR, activo: true, nombre: 'Otro tutor' }],
  ]);
  const estudiantes: FilaEstudiante[] = [
    {
      id: 100,
      matricula: 'S1',
      nombre: 'Ana',
      carreraId: 10,
      grupo: '101',
      tutorId: 3,
      activo: true,
      correoInstitucional: 'ana@u.example',
    },
    {
      id: 101,
      matricula: 'S2',
      nombre: 'Beto',
      carreraId: 10,
      grupo: '101',
      tutorId: null,
      activo: false,
      correoInstitucional: null,
    },
  ];
  const escrituras: Array<{ op: string; args: unknown }> = [];
  let inscripcionesIncompatibles = 0;
  let consultasListado: unknown[] = [];

  const detalle = (e: FilaEstudiante) => ({
    ...e,
    carrera: { id: e.carreraId, nombre: carreras.get(e.carreraId)!.nombre },
    tutor: e.tutorId
      ? { id: e.tutorId, nombre: usuarios.get(e.tutorId)!.nombre }
      : null,
    evaluaciones: [],
    telefono: null,
    fechaNacimiento: null,
    semestreActual: null,
    fotoUrl: null,
    creadoEn: new Date(0),
    actualizadoEn: new Date(0),
    asignaciones: [],
  });

  // Evalua el filtro de alcance que construye el servicio.
  const cumple = (e: FilaEstudiante, where: Record<string, unknown>): boolean =>
    Object.entries(where).every(([k, v]) => {
      if (k === 'AND')
        return (v as Record<string, unknown>[]).every((w) => cumple(e, w));
      if (k === 'NOT') return !cumple(e, v as Record<string, unknown>);
      return e[k as keyof FilaEstudiante] === v;
    });

  const tx = {
    carrera: {
      findUnique: async ({ where }: { where: { id: number } }) =>
        carreras.get(where.id) ?? null,
    },
    usuario: {
      findUnique: async ({ where }: { where: { id: number } }) =>
        usuarios.get(where.id) ?? null,
    },
    estudiante: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        const e = estudiantes.find((fila) => cumple(fila, where));
        return e ? detalle(e) : null;
      },
      create: async ({ data }: { data: Omit<FilaEstudiante, 'id'> }) => {
        escrituras.push({ op: 'estudiante.create', args: data });
        const fila = { ...data, id: 200 } as FilaEstudiante;
        estudiantes.push(fila);
        return { id: fila.id };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: number };
        data: Partial<FilaEstudiante>;
      }) => {
        escrituras.push({ op: 'estudiante.update', args: data });
        const fila = estudiantes.find((e) => e.id === where.id)!;
        for (const [k, v] of Object.entries(data))
          if (v !== undefined) Object.assign(fila, { [k]: v });
      },
      count: async (args: unknown) => {
        consultasListado.push({ op: 'count', args });
        return 25;
      },
      findMany: async (args: unknown) => {
        consultasListado.push({ op: 'findMany', args });
        return [];
      },
    },
    asignacionTutor: {
      create: async ({ data }: { data: unknown }) =>
        escrituras.push({ op: 'asignacion.create', args: data }),
      updateMany: async ({ where }: { where: unknown }) =>
        escrituras.push({ op: 'asignacion.cerrar', args: where }),
    },
    inscripcion: { count: async () => inscripcionesIncompatibles },
    $queryRaw: async (_sql: TemplateStringsArray, id: number) => {
      const e = estudiantes.find((fila) => fila.id === id);
      return e
        ? [{ activo: e.activo, tutorId: e.tutorId, carreraId: e.carreraId }]
        : [];
    },
  };
  const prisma = {
    ...tx,
    $transaction: async (arg: unknown) =>
      typeof arg === 'function'
        ? (arg as (t: typeof tx) => Promise<unknown>)(tx)
        : Promise.all(arg as Promise<unknown>[]),
  } as unknown as PrismaService;

  return {
    service: new EstudiantesService(prisma),
    estudiantes,
    escrituras,
    consultas: () => consultasListado,
    reiniciarConsultas: () => (consultasListado = []),
    setInscripcionesIncompatibles: (n: number) =>
      (inscripcionesIncompatibles = n),
  };
}

const nuevo = {
  matricula: 'S9',
  nombre: 'Carla Núñez',
  carreraId: 10,
  grupo: '101',
};

describe('EstudiantesService', () => {
  let entorno: ReturnType<typeof crearEntorno>;

  beforeEach(() => {
    entorno = crearEntorno();
  });

  describe('alcance', () => {
    it('TUTOR: solo sus estudiantes activos; ADMINISTRADOR y COORDINADOR: todos', () => {
      expect(EstudiantesService.alcance(tutor)).toEqual({
        tutorId: 3,
        activo: true,
      });
      expect(EstudiantesService.alcance(admin)).toEqual({});
      expect(EstudiantesService.alcance(coordinador)).toEqual({});
      expect(
        EstudiantesService.alcance({ ...tutor, rol: 'OTRO' as Rol }),
      ).toEqual({ id: -1 });
    });
  });

  describe('registro', () => {
    it('registra un estudiante valido y su asignacion de tutor en el historial', async () => {
      const creado = await entorno.service.crear(coordinador, {
        ...nuevo,
        tutorId: 3,
      });

      expect(creado).toMatchObject({
        id: 200,
        matricula: 'S9',
        tutor: { id: 3 },
        riesgoActual: null,
      });
      expect(entorno.escrituras).toEqual([
        {
          op: 'estudiante.create',
          args: expect.objectContaining({
            matricula: 'S9',
            carreraId: 10,
            tutorId: 3,
          }),
        },
        {
          op: 'asignacion.create',
          args: {
            estudianteId: 200,
            tutorId: 3,
            asignadoPorId: coordinador.id,
            motivo: 'Asignación inicial',
          },
        },
      ]);
    });

    it('registra sin tutor sin crear asignacion', async () => {
      await entorno.service.crear(admin, nuevo);
      expect(entorno.escrituras.map((e) => e.op)).toEqual([
        'estudiante.create',
      ]);
    });

    it.each([
      [
        'matricula duplicada',
        { matricula: 'S1' },
        ConflictException,
        MENSAJES.matriculaDuplicada,
      ],
      [
        'correo institucional duplicado',
        { correoInstitucional: 'ana@u.example' },
        ConflictException,
        MENSAJES.correoDuplicado,
      ],
      [
        'carrera inexistente',
        { carreraId: 999 },
        BadRequestException,
        MENSAJES.carreraInexistente,
      ],
      [
        'carrera inactiva',
        { carreraId: 11 },
        BadRequestException,
        MENSAJES.carreraInactiva,
      ],
      [
        'tutor inexistente',
        { tutorId: 999 },
        BadRequestException,
        MENSAJES.tutorInexistente,
      ],
      [
        'tutor inactivo',
        { tutorId: 4 },
        BadRequestException,
        MENSAJES.tutorInactivo,
      ],
      [
        'usuario sin rol TUTOR',
        { tutorId: 2 },
        BadRequestException,
        MENSAJES.tutorSinRol,
      ],
      [
        'fecha de nacimiento futura',
        { fechaNacimiento: '2999-01-01' },
        BadRequestException,
        MENSAJES.fechaFutura,
      ],
    ])('rechaza: %s', async (_caso, cambios, tipo, mensaje) => {
      const intento = entorno.service.crear(admin, { ...nuevo, ...cambios });
      await expect(intento).rejects.toBeInstanceOf(tipo);
      await expect(intento).rejects.toThrow(mensaje);
      expect(entorno.escrituras).toEqual([]);
    });
  });

  describe('edicion', () => {
    it('edita los campos enviados', async () => {
      const editado = await entorno.service.actualizar(admin, 100, {
        nombre: 'Ana María',
        grupo: '102',
        telefono: null,
      });
      expect(editado).toMatchObject({ nombre: 'Ana María', grupo: '102' });
      expect(entorno.escrituras).toEqual([
        {
          op: 'estudiante.update',
          args: expect.objectContaining({
            nombre: 'Ana María',
            grupo: '102',
            telefono: null,
            matricula: undefined,
          }),
        },
      ]);
    });

    it('acepta conservar su propia matricula pero no la de otro estudiante', async () => {
      await expect(
        entorno.service.actualizar(admin, 100, { matricula: 'S1' }),
      ).resolves.toBeDefined();
      await expect(
        entorno.service.actualizar(admin, 100, { matricula: 'S2' }),
      ).rejects.toThrow(MENSAJES.matriculaDuplicada);
    });

    it('rechaza cambiar de carrera si tiene inscripciones de su carrera actual', async () => {
      entorno.setInscripcionesIncompatibles(2);
      const intento = entorno.service.actualizar(admin, 100, { carreraId: 12 });
      await expect(intento).rejects.toBeInstanceOf(ConflictException);
      await expect(intento).rejects.toThrow(/2 inscripción\(es\)/);
    });

    it('permite cambiar de carrera sin inscripciones, si la nueva esta activa', async () => {
      await expect(
        entorno.service.actualizar(admin, 100, { carreraId: 11 }),
      ).rejects.toThrow(MENSAJES.carreraInactiva);
      await expect(
        entorno.service.actualizar(admin, 100, { carreraId: 12 }),
      ).resolves.toMatchObject({ carrera: { id: 12 } });
    });

    it('rechaza editar un estudiante dado de baja, inexistente o sin cambios', async () => {
      await expect(
        entorno.service.actualizar(admin, 101, { nombre: 'Otro' }),
      ).rejects.toThrow(MENSAJES.dadoDeBaja);
      await expect(
        entorno.service.actualizar(admin, 999, { nombre: 'Otro' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(entorno.service.actualizar(admin, 100, {})).rejects.toThrow(
        MENSAJES.sinCambios,
      );
    });
  });

  describe('baja logica y reactivacion', () => {
    it('la baja cierra la asignacion vigente y marca inactivo sin borrar nada', async () => {
      const baja = await entorno.service.darDeBaja(admin, 100);
      expect(baja).toMatchObject({ activo: false, tutor: null });
      expect(entorno.escrituras).toEqual([
        {
          op: 'asignacion.cerrar',
          args: { estudianteId: 100, fechaFin: null },
        },
        { op: 'estudiante.update', args: { activo: false, tutorId: null } },
      ]);
    });

    it('rechaza dar de baja dos veces y reactivar a un estudiante activo', async () => {
      await expect(entorno.service.darDeBaja(admin, 101)).rejects.toThrow(
        MENSAJES.yaDadoDeBaja,
      );
      await expect(entorno.service.reactivar(admin, 100)).rejects.toThrow(
        MENSAJES.yaActivo,
      );
    });

    it('reactiva sin tutor', async () => {
      await expect(
        entorno.service.reactivar(coordinador, 101),
      ).resolves.toMatchObject({ activo: true, tutor: null });
    });

    it('un estudiante inactivo es visible para ADMINISTRADOR y COORDINADOR, pero no para el TUTOR', async () => {
      await expect(entorno.service.obtener(admin, 101)).resolves.toMatchObject({
        activo: false,
      });
      await expect(
        entorno.service.obtener(coordinador, 101),
      ).resolves.toMatchObject({ activo: false });
      entorno.estudiantes[1]!.tutorId = 3; // aunque hubiera quedado vinculado
      await expect(entorno.service.obtener(tutor, 101)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(entorno.service.obtener(tutor, 100)).resolves.toMatchObject({
        id: 100,
      });
    });
  });

  describe('asignacion de tutor', () => {
    it('cambia de tutor cerrando la asignacion vigente y registrando la nueva', async () => {
      await entorno.service.asignarTutor(coordinador, 100, {
        tutorId: 5,
        motivo: 'Cambio de horario',
      });
      expect(entorno.escrituras).toEqual([
        {
          op: 'asignacion.cerrar',
          args: { estudianteId: 100, fechaFin: null },
        },
        {
          op: 'asignacion.create',
          args: {
            estudianteId: 100,
            tutorId: 5,
            asignadoPorId: coordinador.id,
            motivo: 'Cambio de horario',
          },
        },
        { op: 'estudiante.update', args: { tutorId: 5 } },
      ]);
    });

    it('quita el tutor con tutorId null (sin abrir otra asignacion)', async () => {
      await entorno.service.asignarTutor(admin, 100, { tutorId: null });
      expect(entorno.escrituras.map((e) => e.op)).toEqual([
        'asignacion.cerrar',
        'estudiante.update',
      ]);
    });

    it('no registra nada si el tutor no cambia', async () => {
      await entorno.service.asignarTutor(admin, 100, { tutorId: 3 });
      expect(entorno.escrituras).toEqual([]);
    });

    it('valida al tutor y el estado del estudiante', async () => {
      await expect(
        entorno.service.asignarTutor(admin, 100, { tutorId: 4 }),
      ).rejects.toThrow(MENSAJES.tutorInactivo);
      await expect(
        entorno.service.asignarTutor(admin, 100, { tutorId: 2 }),
      ).rejects.toThrow(MENSAJES.tutorSinRol);
      await expect(
        entorno.service.asignarTutor(admin, 101, { tutorId: 3 }),
      ).rejects.toThrow(MENSAJES.dadoDeBaja);
      expect(entorno.escrituras).toEqual([]);
    });
  });

  describe('listado: filtros y paginacion', () => {
    const query = (valores: Partial<ListarEstudiantesQueryDto> = {}) =>
      Object.assign(new ListarEstudiantesQueryDto(), valores);

    it('aplica alcance, filtros y paginacion en la consulta', async () => {
      const pagina = await entorno.service.listar(
        admin,
        query({
          page: 3,
          limit: 10,
          q: 'ana',
          carreraId: 10,
          grupo: '101',
          tutorId: 3,
        }),
      );
      expect(pagina.meta).toEqual({
        total: 25,
        page: 3,
        limit: 10,
        totalPages: 3,
      });

      const [, busqueda] = entorno.consultas() as Array<{
        args: { where: unknown; skip: number; take: number };
      }>;
      expect(busqueda!.args).toMatchObject({ skip: 20, take: 10 });
      expect(busqueda!.args.where).toEqual({
        AND: [
          {},
          { activo: true },
          { carreraId: 10 },
          { grupo: '101' },
          { tutorId: 3 },
          {
            OR: [
              { nombre: { contains: 'ana', mode: 'insensitive' } },
              { matricula: { contains: 'ana', mode: 'insensitive' } },
            ],
          },
        ],
      });
    });

    it('estado: activos por defecto; inactivos y todos para roles administrativos', async () => {
      await entorno.service.listar(coordinador, query({ estado: 'inactivos' }));
      await entorno.service.listar(coordinador, query({ estado: 'todos' }));
      const wheres = (
        entorno.consultas() as Array<{
          op: string;
          args: { where: { AND: unknown[] } };
        }>
      )
        .filter((c) => c.op === 'count')
        .map((c) => c.args.where.AND);
      expect(wheres).toEqual([[{}, { activo: false }], [{}]]);
    });

    it('el TUTOR siempre consulta dentro de su alcance y no puede usar tutorId ni estado', async () => {
      await entorno.service.listar(tutor, query({ carreraId: 10 }));
      const [conteo] = entorno.consultas() as Array<{
        args: { where: { AND: unknown[] } };
      }>;
      expect(conteo!.args.where.AND[0]).toEqual({ tutorId: 3, activo: true });

      for (const filtro of [
        { tutorId: 5 },
        { tutorId: 3 },
        { estado: 'todos' as const },
        { estado: 'activos' as const },
      ]) {
        await expect(
          entorno.service.listar(tutor, query(filtro)),
        ).rejects.toBeInstanceOf(ForbiddenException);
      }
    });
  });

  describe('errores de integridad de la base de datos (concurrencia)', () => {
    const conError = (error: unknown) => {
      const prisma = {
        $transaction: async () => Promise.reject(error),
      } as unknown as PrismaService;
      return new EstudiantesService(prisma);
    };

    it('traduce la violacion de unicidad a 409 sin exponer el mensaje de PostgreSQL', async () => {
      const error = {
        code: 'P2002',
        meta: {
          driverAdapterError: {
            cause: {
              constraint: { index: 'estudiantes_matricula_key' },
              originalMessage: 'duplicate key ... (S9)',
            },
          },
        },
      };
      const intento = conError(error).crear(admin, nuevo);
      await expect(intento).rejects.toBeInstanceOf(ConflictException);
      await expect(intento).rejects.toThrow(MENSAJES.matriculaDuplicada);
    });

    it('traduce las violaciones de reglas (CHECK/trigger) a 409 generico', async () => {
      const error = {
        code: 'P2039',
        meta: {
          driverAdapterError: {
            cause: {
              originalCode: '23514',
              originalMessage: 'Failing row contains (datos personales)',
            },
          },
        },
      };
      const intento = conError(error).darDeBaja(admin, 100);
      await expect(intento).rejects.toBeInstanceOf(ConflictException);
      await expect(intento).rejects.not.toThrow(/datos personales/);
    });

    it('propaga cualquier otro error (500)', async () => {
      const error = new Error('conexion perdida');
      await expect(conError(error).reactivar(admin, 101)).rejects.toBe(error);
    });
  });
});
