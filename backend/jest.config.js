// Pruebas unitarias (src/**/*.spec.ts).
// NestJS 12 se distribuye solo como ESM, por eso Jest se ejecuta en modo ESM
// (ver el script "test" en package.json: --experimental-vm-modules).
import { createDefaultEsmPreset } from 'ts-jest';

/** @type {import('jest').Config} */
export default {
  ...createDefaultEsmPreset({ tsconfig: '<rootDir>/../tsconfig.json' }),
  rootDir: 'src',
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/../test/jest.setup-esm.js', '<rootDir>/../test/jest.setup-env.js'],
  testRegex: '.*\\.spec\\.ts$',
  // Los imports relativos usan la extension .js (requisito de ESM en Node);
  // Jest debe resolverlos al archivo .ts original.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  collectCoverageFrom: ['**/*.ts', '!main.ts', '!**/*.spec.ts'],
  coverageDirectory: '../coverage',
};
