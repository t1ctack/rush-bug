import { describe, expect, it } from 'vitest';
import { avaliarAparelho } from '../src/config/graficos';
import { LOTE, LOTES_POR_QUADRA } from '../src/render/cidade';
import { MAPAS, Roteiro } from '../src/render/roteiro';
import { Aleatorio } from '../src/sim/aleatorio';

const roteiro = (seed: number) => { const a = new Aleatorio(seed); return new Roteiro(() => a.proximo()); };

describe('mapas', () => {
  it('começa em qualquer um dos mapas', () => {
    const primeiros = new Set(Array.from({ length: 40 }, (_, i) => roteiro(i + 1).mapaNoLote(3)));
    expect(primeiros.size).toBe(MAPAS.length);
  });

  it('muda durante a corrida, sempre num cruzamento, e cada mapa dura de 5 a 10 quadras', () => {
    for (let s = 1; s <= 30; s++) {
      const r = roteiro(s), d = r.divisas(0, 12000);
      expect(d.length).toBeGreaterThan(12);
      d.forEach((x, i) => {
        const lote = Math.round(x / LOTE);
        expect(lote % LOTES_POR_QUADRA).toBe(0);
        expect(r.mapaNoLote(lote)).not.toBe(r.mapaNoLote(lote - 1));
        const quadras = (lote - (i ? Math.round(d[i - 1]! / LOTE) : 0)) / LOTES_POR_QUADRA;
        expect(quadras).toBeGreaterThanOrEqual(5);
        expect(quadras).toBeLessThanOrEqual(10);
      });
    }
  });

  it('a luz passa de um mapa para o outro sem salto', () => {
    const r = roteiro(5), [d] = r.divisas(0, 3000);
    let antes = 0;
    for (let x = d! - 40; x < d! + 9; x++) { const { quanto } = r.luzEm(x); expect(quanto - antes).toBeLessThan(0.06); antes = quanto; }
    expect(antes).toBeGreaterThan(0.98);
    expect(r.luzEm(d! + 12)).toEqual({ de: r.mapaNoLote(Math.round(d! / LOTE)), para: r.mapaNoLote(Math.round(d! / LOTE)), quanto: 0 });
  });

  it('recomeçar longe do início ainda garante um mapa inteiro pela frente', () => {
    const r = roteiro(9);
    r.reiniciar(54321);
    expect(r.divisas(54321, 54321 + 300)).toEqual([]);
    expect(r.divisas(54321, 54321 + 900)).toHaveLength(1);
  });
});

describe('gráfico automático', () => {
  const base = { memoria: 8, nucleos: 8, celular: false };
  it('palpita pelo aparelho', () => {
    expect(avaliarAparelho({ ...base, placa: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)' })).toBe('alto');
    expect(avaliarAparelho({ ...base, placa: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)' })).toBe('medio');
    expect(avaliarAparelho({ ...base, placa: 'ANGLE (Intel, Intel(R) HD Graphics 520)' })).toBe('baixo');
    expect(avaliarAparelho({ ...base, placa: 'Google SwiftShader' })).toBe('baixo');
    expect(avaliarAparelho({ ...base, celular: true, placa: 'Adreno (TM) 740' })).toBe('alto');
    expect(avaliarAparelho({ ...base, celular: true, placa: 'Adreno (TM) 619' })).toBe('medio');
    expect(avaliarAparelho({ ...base, celular: true, placa: 'Mali-G52' })).toBe('baixo');
    expect(avaliarAparelho({ ...base, celular: true, placa: 'Apple GPU' })).toBe('alto');
    expect(avaliarAparelho({ ...base, celular: true, memoria: 2, placa: 'Adreno (TM) 740' })).toBe('baixo');
    expect(avaliarAparelho({ ...base, placa: '' })).toBe('medio');
  });
});
