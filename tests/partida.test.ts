import { describe, expect, it } from 'vitest';
import { AJUSTES } from '../src/config/ajustes';
import { CARTAS, forcaDa, NIVEL_MAXIMO_CARTA, SORTE, type IdCarta } from '../src/config/cartas';
import { JogadorRobo } from '../src/sim/jogador-robo';
import { ARMAS, NIVEL_MAXIMO } from '../src/config/armas';
import { dificuldade } from '../src/config/inimigos';
import { personagemPorId } from '../src/config/personagens';
import { ITENS, sortearItem, type IdNaPista } from '../src/config/itens';
import { Aleatorio } from '../src/sim/aleatorio';
import { Partida, type Efeito, type Equipamento } from '../src/sim/partida';
import { agir, avancar, DT, estadoInicial, velocidadeDe, type Evento } from '../src/sim/corrida';
import { Pista } from '../src/sim/pista';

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

  it('o salto passa por cima de qualquer obstáculo, em qualquer velocidade e comprimento', () => {
    for (const metros of [0, 3000, 20_000]) for (const [tipo, comprimento] of [['baixo', 0.5], ['alto', 0.8], ['bloco', 2.4], ['bloco', 24], ['bloco', 70], ['plataforma', 21]] as const) {
      const pista = new Pista(1, true), e = { ...estadoInicial(), distancia: metros, moto: true }, ev: Evento[] = [];
      const inicio = metros + velocidadeDe(e) * 0.3;
      for (const faixa of [-1, 0, 1] as const) pista.por({ tipo, faixa, inicio, fim: inicio + comprimento });
      agir(e, 'pular', pista, ev);
      while (e.distancia < inicio + comprimento + 60) avancar(e, pista, ev);
      expect([e.moto, e.noChao, ev.includes('tropecou')], `${tipo} ${comprimento} a ${metros} m`).toEqual([true, true, false]);
    }
  });

  it('o salto passa por cima de qualquer golpe, nas três faixas', () => {
    for (const [y0, y1] of [[0, 4], [1.05, 4], [0, 0.55], [0.85, 1.7], [0, 2.3]] as const) for (let atraso = 0.25; atraso < 2; atraso += 0.05) {
      const pista = new Pista(1, true), e = { ...estadoInicial(), moto: true }, ev: Evento[] = [];
      agir(e, 'pular', pista, ev);
      const golpe = { de: atraso, ate: atraso + 0.22, faixas: [true, true, true] as const, y0, y1, cancelado: false };
      while (e.tempo < Math.min(1, atraso + 0.4)) avancar(e, pista, ev, DT, [golpe]);
      // Golpe que chega depois do pouso já é caso de pular de novo.
      if (e.tempo >= atraso + 0.22) expect(e.moto, `golpe até ${y1} em ${atraso.toFixed(2)} s`).toBe(true);
    }
  });

  it('quem só pula, sem nunca trocar de faixa, atravessa obstáculos, hordas e bosses', { timeout: 120_000 }, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const p = new Partida(seed, { ...basico, nivelDaMoto: 5 }), ev: Evento[] = [], ef: Efeito[] = [];
      let planando = 0;
      p.montar(ef);
      while (p.estado.distancia < 12_000) {
        p.bateria = 1;
        p.pista.tirarItens();
        if (p.fase === 'cartas') p.escolherCarta(0);
        if (p.estado.noChao) agir(p.estado, 'pular', p.pista, ev);
        p.avancar(ev, ef);
        // Plana só o bastante para achar chão, sem prender a pessoa no ar.
        planando = p.estado.salto && p.estado.y === AJUSTES.salto.livre ? planando + DT : 0;
        expect(planando).toBeLessThan(3);
        expect(ev.includes('moto-quebrou'), `seed ${seed} a ${p.estado.distancia.toFixed(0)} m`).toBe(false);
        ev.length = ef.length = 0;
      }
    }
  });

  it('trocar de faixa, descer ou pular em cima da hora no meio do salto também não faz bater', { timeout: 120_000 }, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const p = new Partida(seed, { ...basico, nivelDaMoto: 5 }), e = p.estado, r = new Aleatorio(seed), ev: Evento[] = [], ef: Efeito[] = [];
      p.montar(ef);
      while (e.distancia < 12_000) {
        p.bateria = 1;
        p.pista.tirarItens();
        if (p.fase === 'cartas') p.escolherCarta(0);
        if (e.noChao) agir(e, 'pular', p.pista, ev);
        else if (e.salto && r.proximo() < 0.02) agir(e, r.escolher(['esquerda', 'direita', 'abaixar'] as const), p.pista, ev);
        p.avancar(ev, ef);
        expect(ev.includes('moto-quebrou') || ev.includes('tropecou'), `seed ${seed} a ${e.distancia.toFixed(0)} m`).toBe(false);
        ev.length = ef.length = 0;
      }
    }
    const pista = new Pista(1, true), e = { ...estadoInicial(), moto: true }, ev: Evento[] = [];
    for (const faixa of [-1, 0, 1] as const) pista.por({ tipo: 'bloco', faixa, inicio: 1, fim: 25 });
    agir(e, 'pular', pista, ev);
    while (e.distancia < 60) avancar(e, pista, ev);
    expect(e.moto).toBe(true);
  });

  it('a da pista sobe na hora, sem gastar estoque, e enche a bateria de quem já está em uma', () => {
    const p = new Partida(1, basico), ef: Efeito[] = [];
    p.usarItem('moto', ef);
    expect([p.estado.moto, p.bateria]).toEqual([true, 1]);
    p.bateria = 0.2;
    p.usarItem('moto', ef);
    expect(p.bateria).toBe(1);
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
  const subir = (seed: number, nivel = 1) => {
    const p = new Partida(seed, { ...basico, nivelDosItens: { jetpack: nivel } }), ev: Evento[] = [], ef: Efeito[] = [];
    while (p.estado.distancia < 400) { p.estado.protegido = 1; p.avancar(ev, ef); p.pista.tirarItens(); }
    const fase = p.andamento;
    p.estado.protegido = 0; p.decolar(ef); ev.length = ef.length = 0;
    return { p, ev, ef, fase, de: p.estado.distancia };
  };

  it('voa de 500 a 1.500 metros conforme o nível, com a fase parada, e quem desvia chega ao fim', () => {
    [500, 700, 900, 1200, 1500].forEach((m, i) => {
      for (let seed = 1; seed <= 6; seed++) {
        const { p, ev, ef, fase, de } = subir(seed, i + 1), robo = new JogadorRobo(0.3);
        while (p.estado.voando) { robo.jogar(p, ev, ef); p.avancar(ev, ef); }
        expect(ev, `seed ${seed}`).not.toContain('caiu');
        expect(robo.semSaida).toBe(0);
        expect(p.estado.distancia - de).toBeGreaterThanOrEqual(m); expect(p.estado.distancia - de).toBeLessThan(m + 1);
        expect(Math.abs(p.andamento - fase)).toBeLessThan(0.02);
      }
    });
  });

  it('quem não desvia cai, não morre e fica alguns segundos sem levar dano', () => {
    let quedas = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { p, ev, ef } = subir(seed, 5);
      p.estado.escudos = 1; p.estado.extras = 1;
      while (p.estado.voando) p.avancar(ev, ef);
      expect([p.estado.vivo, p.estado.escudos, p.estado.extras]).toEqual([true, 1, 1]);
      if (!ev.includes('caiu')) continue;
      quedas++;
      expect(p.estado.protegido).toBe(AJUSTES.protecao.queda);
      expect(p.pista.ceu).toEqual([]);
      const fim = p.estado.tempo + 2.9;
      while (p.estado.tempo < fim) p.avancar(ev, ef);
      expect([p.estado.vivo, p.estado.noChao, p.estado.escudos], `seed ${seed}`).toEqual([true, true, 1]);
    }
    expect(quedas).toBeGreaterThan(15);
  });

  it('no céu sempre sobram pelo menos três casas livres', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { p } = subir(seed, 5);
      expect(p.pista.ceu.length).toBeGreaterThan(20);
      for (const o of p.pista.ceu) {
        const juntos = p.pista.ceu.filter((x) => x.inicio === o.inicio);
        expect([0, 1, 2].flatMap((f) => [0, 1, 2].filter((n) => !juntos.some((x) => x.faixas[f] && x.niveis[n]))).length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe('itens da pista', () => {
  const rodar = (p: Partida, segundos: number, ev: Evento[] = [], ef: Efeito[] = []) => { for (let i = 0; i < segundos * 120; i++) { p.estado.protegido = 1; p.avancar(ev, ef); } return { ev, ef }; };

  it('na primeira volta sempre vem um, numa faixa livre', () => {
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

  it('são raros, não repetem em seguida, e o coração é o mais raro', () => {
    const r = new Aleatorio(3), vezes: Record<string, number> = {};
    let ultimo: IdNaPista | null = null;
    for (let k = 0; k < 20_000; k++) {
      const id: IdNaPista = sortearItem(r.proximo(), k % 2 ? 'horda' : 'obstaculos', 5000, ultimo, false);
      expect(id).not.toBe(ultimo);
      ultimo = id; vezes[id] = (vezes[id] ?? 0) + 1;
    }
    for (const i of ITENS) expect(vezes[i.id]!).toBeGreaterThan(vezes.coracao! * 2);
    for (let k = 0; k < 2000; k++) {
      expect(sortearItem(r.proximo(), 'horda', 9000, null, false, true)).not.toBe('moto');
      expect(sortearItem(r.proximo(), 'obstaculos', 1999, null, false)).not.toBe('coracao');
      expect(sortearItem(r.proximo(), 'obstaculos', 9000, null, true)).not.toBe('coracao');
      expect(['municao', 'lenta', 'pulso', 'moto']).toContain(sortearItem(r.proximo(), 'boss', 9000, null, false));
    }
  });

  it('numa corrida longa, aparece perto de um por quilômetro e meio', { timeout: 60_000 }, () => {
    let total = 0, metros = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const p = new Partida(seed, basico), robo = new JogadorRobo(0.3), ev: Evento[] = [], ef: Efeito[] = [], vistos = new Set<object>();
      while (p.estado.vivo && p.estado.distancia < 12_000) { robo.jogar(p, ev, ef); p.avancar(ev, ef); p.pista.itens.forEach((i) => vistos.add(i)); ev.length = ef.length = 0; }
      total += vistos.size; metros += p.estado.distancia;
    }
    expect(metros / total).toBeGreaterThan(1200);
    expect(metros / total).toBeLessThan(2400);
  });

  it('munição infinita não gasta balas e zera a espera', () => {
    const p = new Partida(1, basico), ef: Efeito[] = [];
    p.balas = 0; p.recarregar(ef);
    p.usarItem('municao', ef);
    for (let k = 0; k < 20; k++) { p.atirar(null, { x: 0, y: 0, z: 1 }, ef); rodar(p, 0.2); }
    expect([p.balas, p.recarga]).toEqual([p.arma.pente, 0]);
    expect(ef.filter((f) => f.tipo === 'disparo').length).toBeGreaterThan(12);
    rodar(p, 2);
    expect(p.ligado.municao).toBe(0);
  });

  it('ímã forte traz as moedas das três faixas', () => {
    const p = new Partida(1, basico);
    p.pista.moedas.length = 0;
    for (const f of [-1, 1]) for (let s = 5; s < 25; s += 2) p.pista.porMoeda(s, f * AJUSTES.faixa.largura, 0.75);
    p.usarItem('ima-forte', []);
    rodar(p, 2.5);
    expect(p.moedas).toBeGreaterThanOrEqual(20);
  });

  it('na câmera lenta o mundo anda pela metade, e o pulo não muda', () => {
    const correr = (lenta: boolean) => {
      const p = new Partida(1, basico), ev: Evento[] = [];
      if (lenta) p.usarItem('lenta', []);
      agir(p.estado, 'pular', p.pista, ev);
      let pousou = 0;
      for (let i = 1; i <= 120; i++) { p.estado.protegido = 1; p.avancar(ev, []); if (!pousou && ev.includes('pousou')) pousou = i; }
      return { metros: p.estado.distancia, pousou };
    };
    const a = correr(false), b = correr(true);
    expect(b.metros / a.metros).toBeCloseTo(AJUSTES.itens.mundoLento, 1);
    expect(b.pousou).toBe(a.pousou);
  });

  it('o pulso limpa a tela, cancela os golpes e tira do boss só a parte dele', () => {
    const p = new Partida(1, basico), ef: Efeito[] = [];
    p.chamarInimigos(5); rodar(p, 1);
    p.usarItem('pulso', ef);
    expect([p.inimigos.length, p.ataques.length]).toEqual([0, 0]);
    expect(p.mortes).toBeGreaterThanOrEqual(5);
    for (const arma of ['pistola', 'canhao', 'rajada'] as const) {
      const q = new Partida(2, { ...basico, arma }), robo = new JogadorRobo(0), ev: Evento[] = [];
      while (q.fase !== 'boss') { robo.jogar(q, ev, ef); q.avancar(ev, ef); }
      const b = q.boss!, antes = b.vida;
      q.usarItem('pulso', ef);
      expect((antes - b.vida) / b.vidaMaxima).toBeCloseTo(0.12, 5);
    }
  });

  it('o coração perdido conta uma vez', () => {
    const p = new Partida(1, basico);
    p.usarItem('coracao', []);
    expect(p.coracoes).toBe(1);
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
      const a = { tipo: 'tiro' as const, dono: i.id, inicio: p.estado.tempo, origem: i, de: p.estado.tempo + 1, ate: p.estado.tempo + 1.1, faixas: [true, false, false] as const, y0: 0, y1: 1, nivel: null, cancelado: false };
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
      p.ataques = [{ tipo, dono: 1, inicio: 0, origem: { x: 0, y: 0, z: 20 }, de: 1, ate: 1.2, faixas, y0: 0, y1: 1, nivel: null, cancelado: false }];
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

describe('melhorias da loja', () => {
  it('toda compra de nível muda pelo menos um valor mostrado em cada raridade', () => {
    for (const c of CARTAS) for (const r of ['comum', 'rara', 'lendaria'] as const) for (let nivel = 1; nivel < NIVEL_MAXIMO_CARTA; nivel++) {
      const ver = (k: number) => c.medidas.map((m) => m.valor(forcaDa(c.id, r, k), k, r)).join('|');
      expect(ver(nivel + 1), `${c.id} ${r} ${nivel}`).not.toBe(ver(nivel));
    }
  });

  it('carta mais rara é sempre melhor que a mais comum, no mesmo nível', () => {
    for (const c of CARTAS) for (let k = 1; k <= NIVEL_MAXIMO_CARTA; k++) {
      const ver = (r: 'comum' | 'rara' | 'lendaria') => c.medidas.map((m) => m.valor(forcaDa(c.id, r, k), k, r)).join('|');
      expect(new Set([ver('comum'), ver('rara'), ver('lendaria')]).size, `${c.id} ${k}`).toBe(3);
    }
  });

  it('Coração Extra melhorado protege por mais tempo depois da batida', () => {
    const tempo = (raridade: 'comum' | 'rara' | 'lendaria') => (nivel: number) => {
      const p = new Partida(1, { ...basico, nivelDasCartas: { ...basico.nivelDasCartas, 'coracao-extra': nivel } }), ev: Evento[] = [];
      p.fase = 'cartas'; p.oferta = [{ id: 'coracao-extra', raridade }]; p.escolherCarta(0);
      expect(p.estado.extras).toBe(raridade === 'lendaria' ? 2 : 1);
      p.estado.protegido = 0;
      while (!ev.includes('renasceu') && p.estado.tempo < 120) p.avancar(ev, []);
      return p.estado.protegido;
    };
    expect([1, 3, 5].map(tempo('comum'))).toEqual([3, 5, 7]);
    expect([1, 3, 5].map(tempo('rara'))).toEqual([4, 7, 10]);
    expect([1, 3, 5].map(tempo('lendaria'))).toEqual([5, 9, 13]);
  });
});
