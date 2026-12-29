import { describe, expect, it } from 'vitest';
import { atravessar } from '../src/sim/robo';
import { Pista } from '../src/sim/pista';
import { agir, avancar, estadoInicial, type Evento } from '../src/sim/corrida';

const SEEDS = Number(process.env.SEEDS ?? 60);
const METROS = Number(process.env.METROS ?? 4000);

describe('pista', () => {
  it('o mesmo seed cria sempre a mesma pista', () => {
    const a = new Pista(77), b = new Pista(77), c = new Pista(78);
    a.garantirAte(3000);
    for (let d = 0; d <= 3000; d += 7) b.garantirAte(d);
    b.garantirAte(3000);
    c.garantirAte(3000);
    expect(a.obstaculos).toEqual(b.obstaculos);
    expect(a.obstaculos).not.toEqual(c.obstaculos);
  });

  it('ficar parado numa faixa nunca é seguro por muito tempo', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const pista = new Pista(seed);
      pista.garantirAte(900);
      const e = estadoInicial();
      const ev: Evento[] = [];
      while (e.vivo && e.distancia < 800) avancar(e, pista, ev);
      expect(e.vivo, `seed ${seed}`).toBe(false);
    }
  });

  it(`o robô atravessa ${METROS} m em ${SEEDS} pistas sem tropeçar`, () => {
    const falhas: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const r = atravessar(new Pista(seed), METROS);
      if (!r.passou) falhas.push(`seed ${seed} travou em ${r.ateOnde.toFixed(0)} m`);
    }
    expect(falhas).toEqual([]);
  }, 600_000);

  it('o caminho do robô, repetido do zero, chega ao mesmo lugar', () => {
    const pista = new Pista(5);
    const { acoes } = atravessar(pista, 1500);
    const e = estadoInicial();
    const ev: Evento[] = [];
    const fila = [...acoes];
    while (e.vivo && e.distancia < 1500) {
      while (fila[0] && fila[0].tempo <= e.tempo + 1e-9) agir(e, fila.shift()!.acao, pista, ev);
      avancar(e, pista, ev);
    }
    expect(e.vivo).toBe(true);
  });
});
