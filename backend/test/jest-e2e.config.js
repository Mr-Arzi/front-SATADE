// Pruebas de extremo a extremo (test/**/*.e2e-spec.ts).
import { createDefaultEsmPreset } from 'ts-jest';

/** @type {import('jest').Config} */
export default {
  ...createDefaultEsmPreset({ tsconfig: '<rootDir>/../tsconfig.json' }),
  rootDir: '.',
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/jest.setup-esm.js', '<rootDir>/jest.setup-env.js'],
  testRegex: '.e2e-spec.ts$',
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
};
