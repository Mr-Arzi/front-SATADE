// Cuentas de demostracion de SATADE (instalacion con Docker).
//
//   node dist/cli/demo.js              habilita las cuentas que aun no tienen
//                                      contrasena (lo ejecuta el contenedor al
//                                      arrancar; si ya la tienen, no cambia nada)
//   node dist/cli/demo.js --regenerar  genera contrasenas nuevas para las tres
//
// Con Docker (carga la conexion desde los secretos del volumen):
//   docker compose exec backend docker/regenerar-contrasenas.sh
//
// Seguridad:
// - Solo funciona con SATADE_DEMO=1 (lo define docker-compose.yml): imprime
//   contrasenas y no debe usarse en una instalacion real.
// - Las contrasenas son aleatorias, distintas en cada instalacion, y se
//   muestran una sola vez; en la base solo queda su hash Argon2id.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import {
  type CuentaDemo,
  ErrorCuenta,
  habilitarCuentasDemo,
} from '../usuarios/cuentas.js';

const ETIQUETAS: Record<string, string> = {
  COORDINADOR: 'Coordinador (ve todo)',
  ADMINISTRADOR: 'Administrador',
  TUTOR: 'Tutor (solo sus estudiantes)',
};

const COMANDO_REGENERAR =
  'docker compose exec backend docker/regenerar-contrasenas.sh';

/** Texto del recuadro con las credenciales generadas. */
export function formatearCredenciales(
  cuentas: CuentaDemo[],
  url: string,
): string {
  const generadas = cuentas.filter((c) => c.estado === 'GENERADA');
  const filas = generadas.map((c) => [
    ETIQUETAS[c.rol] ?? c.rol,
    c.correo,
    c.contrasena ?? '',
  ]);
  const anchos = [0, 1, 2].map((i) =>
    Math.max(
      ...filas.map((f) => f[i]!.length),
      ['Rol', 'Correo', 'Contraseña'][i]!.length,
    ),
  );
  const linea = (celdas: string[]) =>
    `  ${celdas.map((c, i) => c.padEnd(anchos[i]!)).join('   ')}`;
  const ancho = anchos.reduce((a, b) => a + b, 0) + 8;
  const borde = '═'.repeat(ancho);
  return [
    '',
    borde,
    '  SATADE · CUENTAS DE DEMOSTRACIÓN',
    `  Entre en ${url} con:`,
    '',
    linea(['Rol', 'Correo', 'Contraseña']),
    linea(anchos.map((a) => '─'.repeat(a))),
    ...filas.map(linea),
    '',
    '  Anótelas: no se guardan en ningún archivo y no se vuelven a mostrar.',
    '  Si las pierde, genere otras con:',
    `    ${COMANDO_REGENERAR}`,
    borde,
    '',
  ].join('\n');
}

function crearPrisma(): PrismaClient {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const url = process.env.DATABASE_URL;
  if (!url) throw new ErrorCuenta('DATABASE_URL no está definida.');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

export async function main(argv: string[]): Promise<number> {
  if (process.env.SATADE_DEMO !== '1') {
    throw new ErrorCuenta(
      'Este comando solo funciona en la instalación de demostración (SATADE_DEMO=1): imprime contraseñas en pantalla. Para una instalación real use npm run usuarios:contrasena.',
    );
  }
  const opciones = argv.filter((a) => a !== '');
  if (opciones.some((a) => a !== '--regenerar')) {
    throw new ErrorCuenta('Uso: node dist/cli/demo.js [--regenerar]');
  }
  const regenerar = opciones.includes('--regenerar');
  const url = process.env.SATADE_URL_APLICACION ?? 'http://localhost:4200';

  const prisma = crearPrisma();
  try {
    const cuentas = await habilitarCuentasDemo(prisma, { regenerar });
    for (const c of cuentas.filter(
      (x) => x.estado === 'NO_EXISTE' || x.estado === 'INACTIVA',
    )) {
      console.warn(
        `Aviso: la cuenta ${c.correo} ${c.estado === 'NO_EXISTE' ? 'no existe (¿se ejecutó el seed?)' : 'está desactivada'}.`,
      );
    }
    if (cuentas.some((c) => c.estado === 'GENERADA')) {
      console.log(formatearCredenciales(cuentas, url));
    } else {
      console.log(
        `Las cuentas de demostración ya tienen contraseña. Para generar otras: ${COMANDO_REGENERAR}`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then(
    (codigo) => process.exit(codigo),
    (error: unknown) => {
      console.error(
        error instanceof ErrorCuenta
          ? error.message
          : 'Error inesperado al preparar las cuentas de demostración.',
      );
      if (!(error instanceof ErrorCuenta)) console.error(error);
      process.exit(1);
    },
  );
}
