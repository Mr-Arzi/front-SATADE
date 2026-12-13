import { Rol } from '../generated/prisma/client.js';
import { ErrorCuenta } from '../usuarios/cuentas.js';
import { formatearCredenciales, main } from './demo.js';

describe('CLI de cuentas de demostracion', () => {
  const original = process.env.SATADE_DEMO;
  afterEach(() => {
    process.env.SATADE_DEMO = original;
  });

  it('se niega a ejecutarse fuera de la instalacion de demostracion (SATADE_DEMO=1)', async () => {
    delete process.env.SATADE_DEMO;
    await expect(main([])).rejects.toBeInstanceOf(ErrorCuenta);
    process.env.SATADE_DEMO = '0';
    await expect(main(['--regenerar'])).rejects.toThrow(/SATADE_DEMO=1/);
  });

  it('rechaza opciones desconocidas', async () => {
    process.env.SATADE_DEMO = '1';
    await expect(main(['--borrar'])).rejects.toThrow(/Uso:/);
  });

  it('muestra solo las credenciales generadas, con el comando para regenerarlas', () => {
    const texto = formatearCredenciales(
      [
        {
          correo: 'coordinacion@universidad.example',
          nombre: 'C',
          rol: Rol.COORDINADOR,
          contrasena: 'Aa1-generada-coord-xyz12',
          estado: 'GENERADA',
        },
        {
          correo: 'admin@universidad.example',
          nombre: 'A',
          rol: Rol.ADMINISTRADOR,
          contrasena: null,
          estado: 'CONSERVADA',
        },
      ],
      'http://localhost:4200',
    );
    expect(texto).toContain('coordinacion@universidad.example');
    expect(texto).toContain('Aa1-generada-coord-xyz12');
    expect(texto).toContain('Coordinador (ve todo)');
    expect(texto).not.toContain('admin@universidad.example');
    expect(texto).toContain(
      'docker compose exec backend docker/regenerar-contrasenas.sh',
    );
  });
});
