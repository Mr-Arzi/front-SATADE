import {
  hashContrasena,
  necesitaRehash,
  validarPoliticaContrasena,
  verificarContrasena,
} from './contrasenas.js';

describe('contrasenas (Argon2id)', () => {
  const CONTRASENA = 'una-frase-de-paso-larga';
  let hash: string;

  beforeAll(async () => {
    hash = await hashContrasena(CONTRASENA);
  });

  it('genera hashes Argon2id con sal distinta y nunca guarda el texto', async () => {
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=4\$/);
    expect(hash).not.toContain(CONTRASENA);
    expect(await hashContrasena(CONTRASENA)).not.toBe(hash);
    expect(necesitaRehash(hash)).toBe(false);
  });

  it('verifica la contrasena correcta y rechaza la incorrecta', async () => {
    await expect(verificarContrasena(hash, CONTRASENA)).resolves.toBe(true);
    await expect(verificarContrasena(hash, 'otra-cosa')).resolves.toBe(false);
  });

  it('rechaza sin error las cuentas sin contrasena utilizable', async () => {
    await expect(
      verificarContrasena('!bloqueado-sin-contrasena', CONTRASENA),
    ).resolves.toBe(false);
    await expect(verificarContrasena(null, CONTRASENA)).resolves.toBe(false);
    await expect(verificarContrasena(undefined, '')).resolves.toBe(false);
  });

  it('aplica la politica de contrasenas', () => {
    const correo = 'laura.mendez@universidad.example';
    expect(validarPoliticaContrasena('corta', correo)).toEqual([
      'Debe tener al menos 12 caracteres.',
    ]);
    expect(validarPoliticaContrasena(' '.repeat(12), correo)).toContain(
      'No puede estar formada solo por espacios.',
    );
    expect(validarPoliticaContrasena('x'.repeat(129), correo)).toContain(
      'Debe tener como maximo 128 caracteres.',
    );
    expect(validarPoliticaContrasena('Laura.Mendez-2026!', correo)).toContain(
      'No puede contener el nombre de usuario del correo.',
    );
    expect(validarPoliticaContrasena(CONTRASENA, correo)).toEqual([]);
  });
});
