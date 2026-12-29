import { describe, expect, it } from 'vitest';
import { AJUSTES } from '../src/config/ajustes';
import { CARTAS, SORTE, type IdCarta } from '../src/config/cartas';
import { JogadorRobo } from '../src/sim/jogador-robo';
import { Partida, type Efeito, type Equipamento } from '../src/sim/partida';
import type { Evento } from '../src/sim/corrida';

const niveis = (n = 1) => Object.fromEntries(CARTAS.map((c) => [c.id, n])) as Record<IdCarta, number>;
const basico: Equipamento = { arma: 'pistola', nivelDaArma: 1, nivelDasCartas: niveis() };
const PARTIDAS = Number(process.env.PARTIDAS ?? 12);

function jogar(seed: number, voltas: number, robo = new JogadorRobo(), equipamento = basico) {
  const p = new Partida(seed, equipamento);
  const ev: Evento[] = [], ef: Efeito[] = [];
  const fases: string[] = [];
  const moedasPorVolta: number[] = [];
  let volta = 0;
  let chegadaDoBoss = 0;
  while (p.estado.vivo && p.volta < voltas) {
    robo.jogar(p, ev, ef);
    p.avancar(ev, ef);
    if (p.volta !== volta) { moedasPorVolta.push(p.moedas); volta = p.volta; }
    for (const e of ef) if (e.tipo === 'fase') { fases.push(e.fase); if (e.fase === 'boss' && !chegadaDoBoss) chegadaDoBoss = p.estado.tempo; }
    ev.length = ef.length = 0;
  }
  return { p, robo, fases, moedasPorVolta, chegadaDoBoss };
}

describe('ciclo', () => {
  it('repete obstáculos, horda e boss, e o primeiro boss chega perto de 1 minuto', () => {
    const r = jogar(3, 2);
    expect(r.fases.slice(0, 6)).toEqual(['obstaculos', 'horda', 'boss', 'obstaculos', 'horda', 'boss']);
    expect(r.chegadaDoBoss).toBeGreaterThan(50);
    expect(r.chegadaDoBoss).toBeLessThan(65);
  });

  it(`o robô sobrevive a 4 voltas em ${PARTIDAS} partidas, sem escudo nem coração`, () => {
    const mortes: string[] = [];
    for (let seed = 1; seed <= PARTIDAS; seed++) {
      const { p } = jogar(seed, 4);
      const usou = p.mao.some((c) => c.id === 'escudo' || c.id === 'coracao-extra');
      if (!p.estado.vivo) mortes.push(`partida ${seed}: ${p.estado.causa} na volta ${p.volta + 1}, fase ${p.fase}, ${p.estado.tempo.toFixed(1)} s${usou ? ' (com proteção)' : ''}`);
    }
    expect(mortes).toEqual([]);
  }, 900_000);
});

describe('tiro', () => {
  it('gasta o pente e recarrega sozinho', () => {
    const p = new Partida(1, basico), ev: Evento[] = [], ef: Efeito[] = [];
    let saiu = 0;
    for (let i = 0; i < 400 && p.recarga === 0; i++) { if (p.atirar(null, { x: 0, y: 0, z: 1 }, ef)) saiu++; p.avancar(ev, ef); }
    expect(saiu).toBe(p.arma.pente);
    expect(p.atirar(null, { x: 0, y: 0, z: 1 }, ef)).toBe(false);
    for (let i = 0; i < 160; i++) p.avancar(ev, ef);
    expect(p.balas).toBe(p.arma.pente);
  });
});

describe('cartas', () => {
  it('matar o boss aumenta em 75% a chance de carta melhor', () => {
    const contar = (morto: boolean) => {
      let boas = 0, total = 0;
      for (let seed = 1; seed <= 4000; seed++) {
        const p = new Partida(seed, basico);
        p.bossMorto = morto;
        (p as unknown as { sortearCartas(): void }).sortearCartas();
        expect(new Set(p.oferta.map((c) => c.id)).size).toBe(3);
        for (const c of p.oferta) { total++; if (c.raridade !== 'comum') boas++; }
      }
      return boas / total;
    };
    const base = contar(false), matou = contar(true);
    expect(base).toBeCloseTo(SORTE.rara + SORTE.lendaria, 1);
    expect(matou / base).toBeGreaterThan(1.65);
    expect(matou / base).toBeLessThan(1.85);
  });
});

describe('reviver', () => {
  it('custa 1, 2, 4... e devolve o jogador protegido', () => {
    const p = new Partida(9, basico), ev: Evento[] = [], ef: Efeito[] = [];
    const precos: number[] = [];
    for (let k = 0; k < 3; k++) {
      while (p.estado.vivo) p.avancar(ev, ef);
      precos.push(p.precoParaReviver);
      p.reviver();
      expect(p.estado.vivo).toBe(true);
      const ate = p.estado.tempo + AJUSTES.protecao.renascer;
      while (p.estado.tempo < ate) p.avancar(ev, ef);
      expect(p.estado.vivo).toBe(true);
    }
    expect(precos).toEqual([1, 2, 4]);
  });
});
