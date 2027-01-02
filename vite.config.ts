import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Escreve o sw.js com a lista do que foi gerado: o jogo instalado abre sem internet e se atualiza sozinho. */
const semInternet = () => ({
  name: 'sem-internet',
  apply: 'build' as const,
  closeBundle() {
    const pasta = 'dist';
    const listar = (d: string): string[] => readdirSync(d).flatMap((n) => { const c = join(d, n); return statSync(c).isDirectory() ? listar(c) : [c]; });
    const arquivos = listar(pasta).filter((a) => !/sw\.js$|previa\.jpg$|licencas\.txt$/.test(a)).sort();
    const marca = createHash('sha256');
    arquivos.forEach((a) => marca.update(readFileSync(a)));
    const lista = ['./', ...arquivos.map((a) => './' + relative(pasta, a).replaceAll('\\', '/')).filter((a) => a !== './index.html')];
    writeFileSync(join(pasta, 'sw.js'), readFileSync('src/sw.js', 'utf8').replace('__VERSAO__', marca.digest('hex').slice(0, 12)).replace('__ARQUIVOS__', JSON.stringify(lista)));
  },
});

export default defineConfig(({ mode }) => ({
  base: './',
  // "unico": tudo num arquivo só, para mandar o protótipo por link.
  plugins: mode === 'unico' || mode === 'teste' ? [viteSingleFile()] : [semInternet()],
  build: { outDir: mode === 'unico' ? 'dist-unico' : mode === 'teste' ? 'dist-teste' : 'dist', chunkSizeWarningLimit: 900 },
  // O robô joga quilômetros em alguns testes, e as máquinas do GitHub variam de velocidade.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
}));
