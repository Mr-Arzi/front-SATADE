import appConfig, {
  API_PREFIX,
  APP_NAME,
  APP_VERSION,
} from './configuration.js';

describe('configuracion de la aplicacion', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of [
      'NODE_ENV',
      'PORT',
      'CORS_ORIGINS',
      'THROTTLE_TTL_MS',
      'THROTTLE_LIMIT',
      'SWAGGER_ENABLED',
    ]) {
      delete process.env[key];
    }
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('usa valores por defecto seguros para desarrollo', () => {
    expect(appConfig()).toEqual({
      name: APP_NAME,
      version: APP_VERSION,
      environment: 'development',
      port: 3000,
      apiPrefix: 'api/v1',
      corsOrigins: ['http://localhost:4200'],
      throttle: { ttlMs: 60_000, limit: 100 },
      swagger: { enabled: true, path: 'api/docs' },
    });
  });

  it('expone el prefijo global /api/v1', () => {
    expect(API_PREFIX).toBe('api/v1');
  });

  it('lee y convierte las variables de entorno', () => {
    process.env.NODE_ENV = 'test';
    process.env.PORT = '8080';
    process.env.CORS_ORIGINS =
      'http://localhost:4200, https://satade.example.edu';
    process.env.THROTTLE_TTL_MS = '1000';
    process.env.THROTTLE_LIMIT = '5';
    process.env.SWAGGER_ENABLED = 'false';

    const config = appConfig();
    expect(config.environment).toBe('test');
    expect(config.port).toBe(8080);
    expect(config.corsOrigins).toEqual([
      'http://localhost:4200',
      'https://satade.example.edu',
    ]);
    expect(config.throttle).toEqual({ ttlMs: 1000, limit: 5 });
    expect(config.swagger.enabled).toBe(false);
  });

  it('desactiva Swagger por defecto en produccion', () => {
    process.env.NODE_ENV = 'production';
    expect(appConfig().swagger.enabled).toBe(false);
  });
});
