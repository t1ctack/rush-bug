import { defineConfig } from 'vitest/config';

/** Só no emulador do Firebase: npm run test:regras (precisa de Java 25). */
export default defineConfig({ test: { include: ['testes-regras/**/*.test.ts'], fileParallelism: false, testTimeout: 30_000 } });
