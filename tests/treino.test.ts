import { describe, expect, it } from 'vitest';
import { AJUSTES } from '../src/config/ajustes';
import { agir, DT, type Acao, type Evento } from '../src/sim/corrida';
import { Partida, type Efeito } from '../src/sim/partida';
import { LICOES, Treino } from '../src/sim/treino';
import { Aleatorio } from '../src/sim/aleatorio';
import { progressoInicial } from '../src/dados/progresso';

const novo = () => new Partida(7, { arma: 'pistola', nivelDaArma: 1, nivelDasCartas: progressoInicial().cartas, treino: true });

/** Faz o que o jogo faz a cada quadro. `pessoa` decide o gesto. */
function jogar(pessoa: (t: Treino, tempo: number) => Acao | 'atirar' | 'moto' | null, limite = 240) {
  const p = novo(), t = new Treino(p), ev: Evento[] = [], ef: Efeito[] = [];
  let relogio = 0, erros = 0, congelou = 0;
  for (; relogio < limite && !t.acabou; relogio += DT) {
    const g = pessoa(t, relogio);
    if (g === 'atirar') { const a = p.alvos()[0]; if (a) p.atirar(a.id, { x: a.x, y: a.y, z: a.z }, ef); }
    else if (g === 'moto') { if (t.licao === 'moto') p.montar(ef); }
    else if (g && t.aceita(g)) { agir(p.estado, g, p.pista, ev); t.soltar(); }
    if (t.congelado) { congelou += DT; ev.length = 0; continue; }
    p.avancar(ev, ef); t.passo(ev, DT);
    if (ev.includes('renasceu') || ev.includes('tropecou')) erros++;
    expect(p.estado.vivo).toBe(true);
    ev.length = ef.length = 0;
  }
  return { t, p, relogio, erros, congelou };
}

describe('tutorial', () => {
  it('quem só obedece ao aviso termina sem bater, em menos de um minuto e meio', () => {
    let ultimo = 0;
    const r = jogar((t, agora) => {
      const livre = t.licao !== 'pular' && t.licao !== 'abaixar' && t.licao !== 'desviar';
      if (!(livre || t.congelado) || agora - ultimo < 0.7) return null;
      const g = t.pede.find((x) => !t.feitos.has(x));
      if (!g) return null;
      ultimo = agora;
      return g;
    });
    expect(r.t.acabou).toBe(true);
    expect(r.erros).toBe(0);
    expect(r.relogio).toBeLessThan(90);
  });

  it('quem demora encontra a cena parada, esperando', () => {
    const r = jogar(() => null, 60);
    expect(r.t.licao).toBe('lados');
    let mexeu = 0;
    const s = jogar((t) => (t.licao === 'lados' ? (mexeu++ % 200 === 0 ? (mexeu % 400 < 200 ? 'esquerda' : 'direita') : null) : null), 60);
    expect(s.t.licao).toBe('pular');
    expect(s.t.congelado).toBe(true);
    expect(s.congelou).toBeGreaterThan(20);
    expect(s.p.estado.vivo).toBe(true);
  });

  it('apertando qualquer coisa, sempre dá para chegar ao fim', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const r = new Aleatorio(seed), g = ['esquerda', 'direita', 'pular', 'abaixar', 'atirar', 'moto'] as const;
      const fim = jogar(() => (r.proximo() < 0.02 ? r.escolher(g) : null), 900);
      expect(fim.t.indice, `parou em ${fim.t.licao}`).toBe(LICOES.length);
    }
  });

  it('na lição da moto ninguém bate, pulando cedo, tarde ou apertando de tudo', () => {
    const r = new Aleatorio(3), gestos = ['esquerda', 'direita', 'pular', 'abaixar'] as const;
    for (let vez = 0; vez < 200; vez++) {
      const p = novo(), t = new Treino(p), ev: Evento[] = [], ef: Efeito[] = [], chama = r.proximo() * 5;
      t.indice = LICOES.indexOf('moto');
      for (let s = 0; s < 40 && t.licao === 'moto'; s += DT) {
        if (s >= chama && !p.estado.moto) p.montar(ef);
        if (r.proximo() < 0.01) { const g = r.escolher(gestos); if (t.aceita(g)) { agir(p.estado, g, p.pista, ev); t.soltar(); } }
        if (!t.congelado) { p.avancar(ev, ef); t.passo(ev, DT); }
        expect(ev.some((e) => e === 'moto-quebrou' || e === 'tropecou' || e === 'renasceu')).toBe(false);
        ev.length = ef.length = 0;
      }
      expect(t.licao).toBe('jetpack');
    }
  });

  it('não tem fase, ataque nem obstáculo sorteado', () => {
    const p = novo(), ev: Evento[] = [], ef: Efeito[] = [];
    for (let k = 0; k < 60 / DT; k++) p.avancar(ev, ef);
    expect(p.fase).toBe('obstaculos');
    expect([p.pista.obstaculos.length, p.inimigos.length, p.ataques.length]).toEqual([0, 0, 0]);
    expect(AJUSTES.fases.obstaculos).toBeLessThan(60);
  });
});
