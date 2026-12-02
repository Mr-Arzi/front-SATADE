import { validateEnv } from './env.validation.js';

describe('validateEnv', () => {
  const DB = 'postgresql://satade:clave@localhost:5432/satade';
  const SECRETO = 'x'.repeat(48);
  const MINIMA = { DATABASE_URL: DB, JWT_SECRET: SECRETO };

  it('acepta la configuracion minima (DATABASE_URL y JWT_SECRET)', () => {
    expect(validateEnv(MINIMA)).toEqual(MINIMA);
  });

  it('exige DATABASE_URL fuera de las pruebas', () => {
    expect(() => validateEnv({})).toThrow('DATABASE_URL es obligatoria');
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(
      'DATABASE_URL es obligatoria',
    );
  });

  it('no exige base de datos con NODE_ENV=test', () => {
    const env = { NODE_ENV: 'test', JWT_SECRET: SECRETO };
    expect(validateEnv(env)).toEqual(env);
  });

  it('no incluye la URL (ni su contrasena) en los mensajes de error', () => {
    const url = 'mysql://satade:secreta@localhost/satade';
    expect(() => validateEnv({ ...MINIMA, DATABASE_URL: url })).toThrow(
      /DATABASE_URL debe ser una URL postgresql/,
    );
    expect(() => validateEnv({ ...MINIMA, DATABASE_URL: url })).not.toThrow(
      /secreta/,
    );
  });

  it('acepta una configuracion completa y valida sin modificarla', () => {
    const env = {
      NODE_ENV: 'production',
      DATABASE_URL: DB,
      TEST_DATABASE_URL: 'postgresql://satade:clave@localhost:5432/satade_test',
      PORT: '3000',
      CORS_ORIGINS: 'http://localhost:4200,https://satade.example.edu',
      THROTTLE_TTL_MS: '60000',
      THROTTLE_LIMIT: '100',
      SWAGGER_ENABLED: 'false',
      JWT_SECRET: SECRETO,
      JWT_EXPIRES_IN: '8h',
      AUTH_LOGIN_LIMIT: '5',
      AUTH_LOGIN_TTL_MS: '60000',
    };
    expect(validateEnv(env)).toBe(env);
  });

  it.each([
    [{ NODE_ENV: 'staging' }, 'NODE_ENV'],
    [{ PORT: 'abc' }, 'PORT'],
    [{ PORT: '70000' }, 'PORT'],
    [{ THROTTLE_LIMIT: '0' }, 'THROTTLE_LIMIT'],
    [{ SWAGGER_ENABLED: 'si' }, 'SWAGGER_ENABLED'],
    [{ CORS_ORIGINS: '*' }, 'CORS_ORIGINS'],
    [{ CORS_ORIGINS: 'http://localhost:4200/' }, 'CORS_ORIGINS'],
    [{ CORS_ORIGINS: 'localhost:4200' }, 'CORS_ORIGINS'],
    [{ DATABASE_URL: 'no-es-url' }, 'DATABASE_URL'],
    [{ DATABASE_URL: 'postgresql://localhost:5432' }, 'DATABASE_URL'],
    [
      { TEST_DATABASE_URL: 'http://localhost/satade_test' },
      'TEST_DATABASE_URL',
    ],
    [{ JWT_SECRET: 'corto' }, 'JWT_SECRET debe tener al menos 32'],
    [
      { JWT_SECRET: 'CAMBIE_ESTE_SECRETO_POR_UNO_GENERADO_CON_OPENSSL' },
      'valor de ejemplo',
    ],
    [{ JWT_EXPIRES_IN: '8 horas' }, 'JWT_EXPIRES_IN debe tener el formato'],
    [{ JWT_EXPIRES_IN: '30s' }, 'entre 1 minuto y 24 horas'],
    [{ JWT_EXPIRES_IN: '2d' }, 'entre 1 minuto y 24 horas'],
    [{ AUTH_LOGIN_LIMIT: '0' }, 'AUTH_LOGIN_LIMIT'],
  ])('rechaza %j', (env, variable) => {
    expect(() => validateEnv({ ...MINIMA, ...env })).toThrow(variable);
  });

  it('exige JWT_SECRET en todos los entornos, sin revelar su valor', () => {
    for (const NODE_ENV of ['development', 'test', 'production']) {
      expect(() => validateEnv({ NODE_ENV, DATABASE_URL: DB })).toThrow(
        'JWT_SECRET es obligatoria',
      );
    }
    expect(() =>
      validateEnv({ ...MINIMA, JWT_SECRET: 'secreto-corto-visible' }),
    ).not.toThrow(/secreto-corto-visible/);
  });
});
