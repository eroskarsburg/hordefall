import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  test: {
    environment: 'node',
    // `npm run sim` roda a simulação de balanceamento (lenta) em vez dos testes unitários.
    include: mode === 'sim' ? ['tests/**/*.sim.ts'] : ['tests/**/*.test.ts'],
    testTimeout: mode === 'sim' ? 600000 : 30000,
  },
}));
