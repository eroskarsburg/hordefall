import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  test: {
    environment: 'node',
    // `npm run sim` roda a simulação de balanceamento (lenta) em vez dos testes unitários.
    // `npm run parity` exporta o conteúdo e os valores de referência para a versão Godot.
    include: mode === 'sim' ? ['tests/**/*.sim.ts'] : mode === 'parity' ? ['tests/**/*.parity.ts'] : ['tests/**/*.test.ts'],
    testTimeout: mode === 'sim' || mode === 'parity' ? 600000 : 30000,
  },
}));
