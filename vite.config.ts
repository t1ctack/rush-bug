import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  base: './',
  // "unico": tudo num arquivo só, para mandar o protótipo por link.
  plugins: mode === 'unico' || mode === 'teste' ? [viteSingleFile()] : [],
  build: { outDir: mode === 'unico' ? 'dist-unico' : mode === 'teste' ? 'dist-teste' : 'dist', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'] },
}));
