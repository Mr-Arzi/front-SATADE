import databaseConfig from './database.config.js';

describe('databaseConfig', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      DATABASE_URL: 'postgresql://u:p@localhost:5432/satade',
      TEST_DATABASE_URL: 'postgresql://u:p@localhost:5432/satade_test',
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('usa DATABASE_URL en desarrollo', () => {
    process.env.NODE_ENV = 'development';
    expect(databaseConfig().url).toBe(process.env.DATABASE_URL);
  });

  it('usa solo TEST_DATABASE_URL en pruebas', () => {
    process.env.NODE_ENV = 'test';
    expect(databaseConfig().url).toBe(process.env.TEST_DATABASE_URL);

    delete process.env.TEST_DATABASE_URL;
    expect(databaseConfig().url).toBeUndefined();
  });
});
