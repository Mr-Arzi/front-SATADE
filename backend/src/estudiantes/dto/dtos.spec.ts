import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ActualizarEstudianteDto } from './actualizar-estudiante.dto.js';
import { AsignarTutorDto } from './asignar-tutor.dto.js';
import { CrearEstudianteDto } from './crear-estudiante.dto.js';
import { ListarEstudiantesQueryDto } from './listar-estudiantes.query.js';

/** Igual que el ValidationPipe global: transform + whitelist + forbidNonWhitelisted. */
async function validar<T extends object>(clase: new () => T, datos: object) {
  const instancia = plainToInstance(clase, datos);
  const errores = await validate(instancia, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { instancia, campos: errores.map((e) => e.property) };
}

const valido = {
  matricula: ' s26-0001 ',
  nombre: '  Ana Ruiz ',
  carreraId: 1,
  grupo: ' 3a ',
};

describe('DTO de estudiantes', () => {
  describe('CrearEstudianteDto', () => {
    it('normaliza matricula, nombre y grupo', async () => {
      const { instancia, campos } = await validar(CrearEstudianteDto, valido);
      expect(campos).toEqual([]);
      expect(instancia).toMatchObject({
        matricula: 'S26-0001',
        nombre: 'Ana Ruiz',
        grupo: '3A',
      });
    });

    it.each([
      ['matricula vacia', { matricula: '' }, 'matricula'],
      ['matricula con simbolos', { matricula: 'S26;DROP' }, 'matricula'],
      ['nombre corto', { nombre: 'Al' }, 'nombre'],
      [
        'carrera como nombre en lugar de id',
        { carreraId: 'Medicina' },
        'carreraId',
      ],
      ['grupo invalido', { grupo: '' }, 'grupo'],
      [
        'tutor como nombre en lugar de id',
        { tutorId: 'Rosa Martinez' },
        'tutorId',
      ],
      [
        'correo invalido',
        { correoInstitucional: 'no-es-correo' },
        'correoInstitucional',
      ],
      [
        'fecha con otro formato',
        { fechaNacimiento: '18/04/2005' },
        'fechaNacimiento',
      ],
      [
        'fecha inexistente',
        { fechaNacimiento: '2005-02-30' },
        'fechaNacimiento',
      ],
      ['semestre fuera de rango', { semestreActual: 21 }, 'semestreActual'],
      [
        'foto sin protocolo http(s)',
        { fotoUrl: 'javascript:alert(1)' },
        'fotoUrl',
      ],
      ['campo no declarado (calculado)', { promedio: 9.5 }, 'promedio'],
      ['campo no declarado (estado)', { activo: false }, 'activo'],
    ])('rechaza %s', async (_caso, cambios, campo) => {
      const { campos } = await validar(CrearEstudianteDto, {
        ...valido,
        ...cambios,
      });
      expect(campos).toContain(campo);
    });

    it('rechaza que falten los campos obligatorios', async () => {
      const { campos } = await validar(CrearEstudianteDto, {});
      expect(campos.sort()).toEqual([
        'carreraId',
        'grupo',
        'matricula',
        'nombre',
      ]);
    });
  });

  describe('ActualizarEstudianteDto', () => {
    it('permite omitir campos y borrar los de contacto con null', async () => {
      const { campos } = await validar(ActualizarEstudianteDto, {
        telefono: null,
        fotoUrl: null,
      });
      expect(campos).toEqual([]);
    });

    it('no permite vaciar campos obligatorios ni editar tutor o estado', async () => {
      const { campos } = await validar(ActualizarEstudianteDto, {
        matricula: null,
        nombre: null,
        carreraId: null,
        grupo: null,
        tutorId: 3,
        activo: false,
      });
      expect(campos.sort()).toEqual([
        'activo',
        'carreraId',
        'grupo',
        'matricula',
        'nombre',
        'tutorId',
      ]);
    });
  });

  describe('AsignarTutorDto', () => {
    it('exige tutorId (numero o null)', async () => {
      expect((await validar(AsignarTutorDto, { tutorId: 3 })).campos).toEqual(
        [],
      );
      expect(
        (await validar(AsignarTutorDto, { tutorId: null })).campos,
      ).toEqual([]);
      expect((await validar(AsignarTutorDto, {})).campos).toEqual(['tutorId']);
      expect(
        (await validar(AsignarTutorDto, { tutorId: 'Laura' })).campos,
      ).toEqual(['tutorId']);
    });
  });

  describe('ListarEstudiantesQueryDto (filtros y paginacion)', () => {
    it('aplica valores por defecto y convierte los numeros de la query string', async () => {
      const { instancia, campos } = await validar(ListarEstudiantesQueryDto, {
        carreraId: '2',
        grupo: ' 101 ',
      });
      expect(campos).toEqual([]);
      expect(instancia).toMatchObject({
        page: 1,
        limit: 10,
        carreraId: 2,
        grupo: '101',
      });
    });

    it.each([
      [{ page: '0' }, 'page'],
      [{ page: 'abc' }, 'page'],
      [{ limit: '101' }, 'limit'],
      [{ limit: '0' }, 'limit'],
      [{ estado: 'borrados' }, 'estado'],
      [{ carreraId: '-1' }, 'carreraId'],
      [{ tutorId: 'x' }, 'tutorId'],
      [{ q: 'x'.repeat(101) }, 'q'],
      [{ orden: 'nombre' }, 'orden'],
    ])('rechaza %j', async (query, campo) => {
      const { campos } = await validar(ListarEstudiantesQueryDto, query);
      expect(campos).toContain(campo);
    });
  });
});
