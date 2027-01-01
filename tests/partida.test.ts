import { describe, expect, it } from 'vitest';
import { AJUSTES } from '../src/config/ajustes';
import { CARTAS, SORTE, type IdCarta } from '../src/config/cartas';
import { JogadorRobo } from '../src/sim/jogador-robo';
import { ARMAS, NIVEL_MAXIMO } from '../src/config/armas';
import { dificuldade } from '../src/config/inimigos';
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
  let chegadaDoBoss = 0, noCeu = 0;
  while (p.estado.vivo && p.volta < voltas) {
    robo.jogar(p, ev, ef);
    p.avancar(ev, ef);
    if (p.estado.voando) noCeu += 1 / 120;
    if (p.volta !== volta) { moedasPorVolta.push(p.moedas); volta = p.volta; }
    for (const e of ef) if (e.tipo === 'fase') { fases.push(e.fase); if (e.fase === 'boss' && !chegadaDoBoss) chegadaDoBoss = p.estado.tempo - noCeu; }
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

describe('moto', () => {
  const ate = (p: Partida, parar: (ev: Evento[], ef: Efeito[]) => boolean, limite = 60) => {
    const ev: Evento[] = [], ef: Efeito[] = [];
    for (const fim = p.estado.tempo + limite; p.estado.tempo < fim;) { ev.length = ef.length = 0; p.avancar(ev, ef); if (parar(ev, ef)) return true; }
    return false;
  };

  it('paga a batida no lugar da pessoa e deixa alguns segundos sem levar dano', () => {
    const p = new Partida(9, basico), ef: Efeito[] = [];
    p.estado.escudos = 1;
    expect(p.montar(ef)).toBe(true);
    expect(p.montar(ef)).toBe(false);
    expect(ate(p, (ev) => ev.includes('moto-quebrou'))).toBe(true);
    expect([p.estado.vivo, p.estado.escudos, p.estado.moto]).toEqual([true, 1, false]);
    expect(p.estado.protegido).toBeGreaterThan(2.9);
    ate(p, () => false, 2.8);
    expect([p.estado.vivo, p.estado.escudos]).toEqual([true, 1]);
  });

  it('dura a bateria inteira se ninguém bater, e a melhoria aumenta o tempo', () => {
    for (const [nivel, segundos] of [[1, 15], [5, 30]] as const) {
      const p = new Partida(3, { ...basico, nivelDaMoto: nivel }), robo = new JogadorRobo(), ev: Evento[] = [], ef: Efeito[] = [];
      robo.motos = 1;
      let acabou = 0;
      while (!acabou && p.estado.vivo && p.estado.tempo < 90) {
        ev.length = ef.length = 0; robo.jogar(p, ev, ef); p.avancar(ev, ef);
        // No céu ela não gasta: desconta o voo.
        if (ef.some((f) => f.tipo === 'bateria-acabou')) acabou = p.estado.tempo;
        if (p.estado.voando) p.descer();
      }
      expect(acabou).toBeGreaterThan(segundos - 0.5);
      expect(acabou).toBeLessThan(segundos + 2);
      expect(p.estado.protegido).toBeGreaterThan(2.9);
    }
  });

  it('funciona no boss, e a moeda da pista vale o dobro em cima dela', () => {
    const p = new Partida(1, basico), ef: Efeito[] = [];
    p.fase = 'boss';
    expect(p.podeMontar).toBe(true);
    p.fase = 'cartas';
    expect(p.podeMontar).toBe(false);
    p.fase = 'obstaculos';
    p.montar(ef);
    p.pista.moedas.length = 0;
    p.pista.porMoeda(3, 0, 0.75);
    ate(p, () => false, 0.5);
    expect(p.moedas).toBe(2);
  });
});

describe('jetpack', () => {
  const voar = (seed: number, nivel = 1) => {
    const p = new Partida(seed, { ...basico, nivelDosItens: { jetpack: nivel } }), ev: Evento[] = [], ef: Efeito[] = [];
    while (p.estado.distancia < 400) { p.estado.protegido = 1; p.avancar(ev, ef); p.pista.tirarItens(); }
    const de = p.estado.distancia, fase = p.andamento, moedas = p.moedas;
    p.decolar(ef); ef.length = 0;
    while (p.estado.voando) {
      p.avancar(ev, ef);
      expect([p.estado.vivo, p.ataques.length]).toEqual([true, 0]);
    }
    return { p, ev, ef, metros: p.estado.distancia - de, parou: Math.abs(p.andamento - fase) < 0.02, moedas: p.moedas - moedas, perto: p.pista.moedas.filter((m) => m.y > AJUSTES.voo.altitude).length };
  };

  it('voa de 500 a 1.500 metros conforme o nível, sem ataques e com a fase parada', () => {
    [500, 700, 900, 1200, 1500].forEach((m, i) => {
      const v = voar(4, i + 1);
      expect(v.metros).toBeGreaterThanOrEqual(m); expect(v.metros).toBeLessThan(m + 1);
      expect(v.parou).toBe(true);
      expect(v.perto / m).toBeGreaterThan(0.15); expect(v.perto / m).toBeLessThan(0.25);
    });
  });

  it('o pouso é sempre seguro', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { p, ev, ef } = voar(seed), fim = p.estado.tempo + 2.3;
      while (p.estado.tempo < fim) p.avancar(ev, ef);
      expect([p.estado.vivo, p.estado.noChao], `seed ${seed}`).toEqual([true, true]);
    }
  });

  it('aparece na primeira volta, numa faixa livre', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const p = new Partida(seed, basico), ev: Evento[] = [], ef: Efeito[] = [];
      let achou = false;
      while (p.estado.tempo < 30 && !achou) {
        p.estado.protegido = 1; p.avancar(ev, ef);
        for (const i of p.pista.itens) { achou = true; expect(p.pista.obstaculos.some((o) => o.faixa === i.faixa && o.inicio < i.s + 1 && o.fim > i.s - 1)).toBe(false); }
      }
      expect(achou, `seed ${seed}`).toBe(true);
    }
  });
});

describe('armas', () => {
  const comInimigos = (arma: 'pistola' | 'rajada' | 'canhao', quantos: number) => {
    const p = new Partida(1, { ...basico, arma }), ev: Evento[] = [], ef: Efeito[] = [];
    p.chamarInimigos(quantos);
    for (let i = 0; i < 120; i++) { p.estado.protegido = 1; p.avancar(ev, ef); }
    return { p, ev, ef };
  };
  /** Dano por segundo mantendo o gatilho apertado, com as pausas. */
  const porSegundo = (id: string) => { const a = ARMAS.find((x) => x.id === id)!; return (a.dano * a.pente) / (a.pente * a.intervalo + a.resfriamento); };

  it('a pistola cancela o golpe e trava o inimigo; as outras não', () => {
    for (const arma of ['pistola', 'rajada'] as const) {
      const { p, ev, ef } = comInimigos(arma, 1), i = p.inimigos[0]!;
      i.vida = i.vidaMaxima = 50;
      const a = { tipo: 'tiro' as const, dono: i.id, inicio: p.estado.tempo, origem: i, de: p.estado.tempo + 1, ate: p.estado.tempo + 1.1, faixas: [true, false, false] as const, y0: 0, y1: 1, cancelado: false };
      i.ataque = a; p.ataques.push(a);
      p.atirar(i.id, { x: 0, y: 0, z: 1 }, ef);
      for (let k = 0; k < 60; k++) { p.estado.protegido = 1; p.avancar(ev, ef); }
      expect(i.vida).toBeLessThan(50);
      expect(a.cancelado).toBe(arma === 'pistola');
      expect(i.tonto > p.estado.tempo).toBe(arma === 'pistola');
    }
  });

  it('cada arma ganha em uma situação: rajada no boss, canhão em grupo, pistola recarrega mais rápido', () => {
    const boss = (id: string) => porSegundo(id) * ARMAS.find((x) => x.id === id)!.contraBoss;
    expect(boss('rajada')).toBeGreaterThan(boss('pistola') * 1.3);
    expect(boss('pistola')).toBeGreaterThan(boss('canhao') * 1.3);
    expect(Math.min(...ARMAS.map((a) => a.resfriamento))).toBe(ARMAS.find((a) => a.id === 'pistola')!.resfriamento);
    const { p, ev, ef } = comInimigos('canhao', 1), i = p.inimigos[0]!;
    p.inimigos.push({ ...i, id: 90, x: i.x + 1.5 }, { ...i, id: 91, x: i.x - 1.5 });
    p.atirar(i.id, { x: 0, y: 0, z: 1 }, ef);
    for (let k = 0; k < 60; k++) { p.estado.protegido = 1; p.avancar(ev, ef); }
    expect(p.mortes).toBe(3);
  });
});

describe('longe', () => {
  it('a dificuldade nunca para de subir, e o aviso dos golpes nunca some', () => {
    for (let v = 1; v < 40; v++) {
      const a = dificuldade(v - 1), b = dificuldade(v);
      expect(b.vida).toBeGreaterThan(a.vida);
      expect(b.entreInimigos.horda).toBeLessThan(a.entreInimigos.horda);
      expect(b.maximoVivos.horda).toBeGreaterThanOrEqual(a.maximoVivos.horda);
      expect(b.aviso).toBeGreaterThan(0.67);
      expect(b.entreAtaques).toBeGreaterThan(0.24);
    }
  });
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
      p.ataques = [{ tipo, dono: 1, inicio: 0, origem: { x: 0, y: 0, z: 20 }, de: 1, ate: 1.2, faixas, y0: 0, y1: 1, cancelado: false }];
      return p.ordem()?.fazer;
    };
    expect(em('baixo', [true, true, true])).toBe('pule');
    expect(em('alto', [true, true, true])).toBe('abaixe');
    expect(em('golpe', [false, true, true])).toBe('esquerda');
    expect(em('golpe', [true, true, false])).toBe('direita');
    expect(em('golpe', [true, false, true])).toBeUndefined();
  });
});

describe('Saída clara, mesmo longe', () => {
  it('a 20 km, com a pistola inicial, nenhum golpe fica sem resposta', { timeout: 60_000 }, () => {
    // Semente em que um golpe já chegou a ter uma saída de poucos milésimos de segundo.
    const p = new Partida(29, basico), robo = new JogadorRobo(0.3);
    const eventos: Evento[] = [], efeitos: Efeito[] = [];
    let batidas = 0;
    while (p.estado.vivo && p.estado.distancia < 20_000) {
      robo.jogar(p, eventos, efeitos);
      p.avancar(eventos, efeitos);
      batidas += eventos.filter((e) => e === 'escudo' || e === 'renasceu').length;
      eventos.length = efeitos.length = 0;
    }
    expect(p.estado.vivo).toBe(true);
    expect(robo.semSaida).toBe(0);
    expect(batidas).toBe(0);
  });
});
