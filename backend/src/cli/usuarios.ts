// CLI de administracion de cuentas de SATADE.
//
//   npm run usuarios:contrasena -- <correo>
//   npm run usuarios:crear -- --nombre "Nombre Apellido" --correo <correo> --rol ADMINISTRADOR
//
// En produccion (tras `npm run build`):
//   node dist/cli/usuarios.js contrasena <correo>
//
// Seguridad:
// - La contrasena se pide por la terminal, oculta y dos veces. Nunca se acepta
//   como argumento, variable de entorno ni por una tuberia (quedaria en el
//   historial, en la lista de procesos o en archivos).
// - Solo se guarda el hash Argon2id; nada se imprime ni se registra.
// - Establecer una contrasena invalida los tokens emitidos antes.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { CONTRASENA_MIN } from '../auth/contrasenas.js';
import { PrismaClient, Rol } from '../generated/prisma/client.js';
import {
  crearUsuario,
  ErrorCuenta,
  establecerContrasena,
} from '../usuarios/cuentas.js';

const AYUDA = `Uso:
  usuarios contrasena <correo>
      Establece o restablece la contraseña de una cuenta existente.
  usuarios crear --nombre "<nombre>" --correo <correo> --rol <ADMINISTRADOR|COORDINADOR|TUTOR>
      Crea una cuenta nueva (p. ej. el primer administrador).

La contraseña se solicita de forma interactiva (mínimo ${CONTRASENA_MIN} caracteres).`;

/** Lee una linea de la terminal sin mostrarla. */
function leerOculto(pregunta: string): Promise<string> {
  const { stdin, stdout } = process;
  return new Promise((resolve, reject) => {
    let valor = '';
    stdout.write(pregunta);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const terminar = (error?: Error) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off('data', alEscribir);
      stdout.write('\n');
      if (error) reject(error);
      else resolve(valor);
    };
    const alEscribir = (texto: string) => {
      for (const caracter of texto) {
        if (caracter === '\r' || caracter === '\n') return terminar();
        if (caracter === '\u0003' || caracter === '\u0004') {
          return terminar(new ErrorCuenta('Operación cancelada.'));
        }
        if (caracter === '\u007f' || caracter === '\b')
          valor = valor.slice(0, -1);
        else valor += caracter;
      }
    };
    stdin.on('data', alEscribir);
  });
}

async function pedirContrasenaNueva(): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new ErrorCuenta(
      'Este comando debe ejecutarse en una terminal interactiva: la contraseña no se acepta por tubería ni argumentos.',
    );
  }
  const primera = await leerOculto('Nueva contraseña: ');
  const segunda = await leerOculto('Repita la contraseña: ');
  if (primera !== segunda)
    throw new ErrorCuenta('Las contraseñas no coinciden.');
  return primera;
}

function crearPrisma(): PrismaClient {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const url = process.env.DATABASE_URL;
  if (!url)
    throw new ErrorCuenta('DATABASE_URL no está definida (ver .env.example).');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

export async function main(argv: string[]): Promise<number> {
  const [comando, ...resto] = argv;

  if (comando === 'contrasena') {
    const { positionals } = parseArgs({
      args: resto,
      allowPositionals: true,
      options: {},
    });
    const correo = positionals[0];
    if (!correo || positionals.length !== 1) throw new ErrorCuenta(AYUDA);
    const contrasena = await pedirContrasenaNueva();
    const prisma = crearPrisma();
    try {
      const usuario = await establecerContrasena(prisma, correo, contrasena);
      console.log(
        `Contraseña establecida para ${usuario.correo} (id ${usuario.id}).`,
      );
      if (!usuario.activo)
        console.log(
          'Aviso: la cuenta está desactivada y no podrá iniciar sesión.',
        );
    } finally {
      await prisma.$disconnect();
    }
    return 0;
  }

  if (comando === 'crear') {
    const { values } = parseArgs({
      args: resto,
      options: {
        nombre: { type: 'string' },
        correo: { type: 'string' },
        rol: { type: 'string' },
      },
    });
    const rol = values.rol as Rol | undefined;
    if (
      !values.nombre ||
      !values.correo ||
      !rol ||
      !Object.values(Rol).includes(rol)
    ) {
      throw new ErrorCuenta(AYUDA);
    }
    const contrasena = await pedirContrasenaNueva();
    const prisma = crearPrisma();
    try {
      const usuario = await crearUsuario(
        prisma,
        { nombre: values.nombre, correo: values.correo, rol },
        contrasena,
      );
      console.log(
        `Usuario creado: ${usuario.correo} (id ${usuario.id}, rol ${usuario.rol}).`,
      );
    } finally {
      await prisma.$disconnect();
    }
    return 0;
  }

  console.log(AYUDA);
  return comando === undefined || comando === 'ayuda' ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then(
    (codigo) => process.exit(codigo),
    (error: unknown) => {
      // Solo el mensaje: nunca datos de la peticion ni la contrasena.
      console.error(
        error instanceof ErrorCuenta
          ? error.message
          : 'Error inesperado al administrar la cuenta.',
      );
      if (!(error instanceof ErrorCuenta)) console.error(error);
      process.exit(1);
    },
  );
}
