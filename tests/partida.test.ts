import { describe, expect, it } from 'vitest';
import { AJUSTES } from '../src/config/ajustes';
import { CARTAS, SORTE, type IdCarta } from '../src/config/cartas';
import { JogadorRobo } from '../src/sim/jogador-robo';
import { ARMAS, NIVEL_MAXIMO } from '../src/config/armas';
import { personagemPorId } from '../src/config/personagens';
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
    const parada = p.recarga;
    expect(parada).toBeCloseTo(p.arma.resfriamento, 1);
    for (let i = 0; i < parada * 120 + 2; i++) { p.estado.protegido = 1; p.avancar(ev, ef); }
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

describe('veículo', () => {
  const pronto = (seed = 2) => new Partida(seed, basico);

  it('chega cheia, voa até a bateria acabar e pousa vivo', () => {
    const p = new Partida(2, basico), ev: Evento[] = [], ef: Efeito[] = [];
    expect(p.decolar(ef)).toBe(true);
    expect(p.bateria).toBe(1);
    expect(p.decolar(ef)).toBe(false);
    p.pista.ceu = [];
    const inicio = p.estado.tempo;
    while (p.estado.voando) { p.estado.protegido = 1; p.avancar(ev, ef); }
    expect(p.estado.tempo - inicio).toBeCloseTo(15, 0);
    expect(p.bateria).toBeLessThan(0.05);
    for (let i = 0; i < 180; i++) p.avancar(ev, ef);
    expect(p.estado.vivo).toBe(true);
    expect(p.estado.y).toBe(p.estado.piso);
  });

  it('bater no céu derruba o veículo, mas não mata nem gasta escudo', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const p = pronto(seed), ev: Evento[] = [], ef: Efeito[] = [];
      p.estado.escudos = 1;
      p.decolar(ef);
      while (p.estado.voando) p.avancar(ev, ef);
      expect(p.estado.vivo).toBe(true);
      expect(p.estado.escudos).toBe(1);
      const fim = p.estado.tempo + 2.3;
      while (p.estado.tempo < fim) p.avancar(ev, ef);
      expect(p.estado.vivo, `seed ${seed}`).toBe(true);
    }
  });

  it('bateria melhor voa por mais tempo, com obstáculos até o fim', () => {
    const p = new Partida(3, { ...basico, nivelDaMoto: 5 }), ev: Evento[] = [], ef: Efeito[] = [];
    p.decolar(ef);
    const inicio = p.estado.tempo, de = p.estado.distancia;
    const ultimo = p.pista.ceu.at(-1)!.inicio;
    while (p.estado.voando) { p.estado.protegido = 1; p.avancar(ev, ef); }
    expect(p.estado.tempo - inicio).toBeCloseTo(30, 0);
    expect((ultimo - de) / (p.estado.distancia - de)).toBeGreaterThan(0.85);
  });

  it('o relógio da fase para durante o voo', () => {
    const p = pronto(), ev: Evento[] = [], ef: Efeito[] = [];
    p.decolar(ef);
    const antes = p.andamento;
    for (let i = 0; i < 600; i++) { p.estado.protegido = 1; p.avancar(ev, ef); }
    expect(p.andamento).toBeCloseTo(antes, 2);
  });

  it('o robô quase sempre voa a bateria inteira', () => {
    let voos = 0, quedas = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const p = pronto(seed), robo = new JogadorRobo(), ev: Evento[] = [], ef: Efeito[] = [];
      robo.motos = 1;
      while (p.estado.vivo && p.estado.tempo < 17) { robo.jogar(p, ev, ef); p.avancar(ev, ef); quedas += ef.filter((f) => f.tipo === 'caiu').length; ev.length = ef.length = 0; }
      voos += robo.voos;
    }
    expect(voos).toBe(25);
    expect(quedas).toBeLessThanOrEqual(1);
  }, 120_000);
});

describe('vantagens', () => {
  it('Luis carrega 50% mais balas em toda arma e nível', () => {
    const { vantagem } = personagemPorId('menino');
    for (const a of ARMAS) for (let n = 1; n <= NIVEL_MAXIMO; n++) {
      const eq = { ...basico, arma: a.id, nivelDaArma: n }, normal = new Partida(1, eq), luis = new Partida(1, { ...eq, vantagem });
      expect(luis.balas).toBe(luis.arma.pente);
      expect(luis.arma.pente / normal.arma.pente).toBeGreaterThan(1.3);
      expect(luis.arma.pente / normal.arma.pente).toBeLessThan(1.7);
      expect(luis.arma.dano).toBe(normal.arma.dano);
    }
  });

  it('Gabi bate duas vezes e segue; na terceira cai', () => {
    const p = new Partida(1, { ...basico, vantagem: personagemPorId('menina').vantagem }), ev: Evento[] = [], ef: Efeito[] = [];
    const batidas: number[] = [];
    while (p.estado.vivo && p.estado.tempo < 120) { p.avancar(ev, ef); if (ev.includes('renasceu')) batidas.push(p.estado.extras); ev.length = ef.length = 0; }
    expect(batidas).toEqual([1, 0]);
    expect(p.estado.vivo).toBe(false);
  });
});

describe('aviso do que fazer', () => {
  it('manda pular o rasteiro, abaixar no alto e ir para a faixa livre', () => {
    const p = new Partida(1, basico);
    const em = (tipo: 'baixo' | 'alto' | 'golpe', faixas: [boolean, boolean, boolean]) => {
      p.ataques = [{ tipo, dono: 1, inicio: 0, origem: { x: 0, y: 0, z: 20 }, nivel: null, de: 1, ate: 1.2, faixas, y0: 0, y1: 1, cancelado: false }];
      return p.ordem()?.fazer;
    };
    expect(em('baixo', [true, true, true])).toBe('pule');
    expect(em('alto', [true, true, true])).toBe('abaixe');
    expect(em('golpe', [false, true, true])).toBe('esquerda');
    expect(em('golpe', [true, true, false])).toBe('direita');
    expect(em('golpe', [true, false, true])).toBeUndefined();
  });
});
