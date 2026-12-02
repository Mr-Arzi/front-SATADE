// Pruebas de integracion con PostgreSQL (test/database/**/*.db-spec.ts).
// Requieren TEST_DATABASE_URL apuntando a una base desechable cuyo nombre
// termine en "_test". Se ejecutan en serie (--runInBand) porque comparten base.
import { createDefaultEsmPreset } from 'ts-jest';

/** @type {import('jest').Config} */
export default {
  ...createDefaultEsmPreset({ tsconfig: '<rootDir>/../tsconfig.json' }),
  rootDir: '.',
  testEnvironment: 'node',
  testRegex: '.db-spec.ts$',
  setupFiles: ['<rootDir>/jest.setup-esm.js', '<rootDir>/jest.setup-env.js'],
  globalSetup: '<rootDir>/database/global-setup.js',
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  testTimeout: 30_000,
};
