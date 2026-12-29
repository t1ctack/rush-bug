import { describe, expect, it } from 'vitest';
import { AJUSTES } from '../src/config/ajustes';
import { agir, avancar, estadoInicial, type Acao, type Estado, type Evento } from '../src/sim/corrida';
import { Pista, type Obstaculo } from '../src/sim/pista';
import { velocidadeEm } from '../src/sim/velocidade';

/** Pista montada à mão, sem sorteio. */
function pistaCom(...obstaculos: Obstaculo[]): Pista {
  const p = new Pista(1);
  p.obstaculos.push(...obstaculos);
  return p;
}

function correr(pista: Pista, segundos: number, acoes: [number, Acao][] = [], e: Estado = estadoInicial()) {
  const eventos: Evento[] = [];
  const fila = [...acoes];
  const fim = e.tempo + segundos;
  let alturaMaxima = 0;
  while (e.tempo < fim && e.vivo) {
    while (fila[0] && fila[0][0] <= e.tempo) agir(e, fila.shift()![1], pista, eventos);
    avancar(e, pista, eventos);
    alturaMaxima = Math.max(alturaMaxima, e.y);
  }
  return { e, eventos, alturaMaxima };
}

const em = (tipo: Obstaculo['tipo'], faixa: Obstaculo['faixa'], inicio = 14, comprimento?: number): Obstaculo =>
  ({ tipo, faixa, inicio, fim: inicio + (comprimento ?? (tipo === 'rampa' ? AJUSTES.obstaculo.plataforma.rampa : AJUSTES.obstaculo[tipo].comprimento)) });

describe('movimento', () => {
  it('troca de faixa no tempo combinado e para nas bordas', () => {
    const { e } = correr(pistaCom(), AJUSTES.faixa.tempoDeTroca + 0.02, [[0, 'direita']]);
    expect(e.x).toBeCloseTo(AJUSTES.faixa.largura);
    const r = correr(pistaCom(), 0.5, [[0, 'direita'], [0.1, 'direita']]);
    expect(r.e.faixa).toBe(1);
    expect(r.eventos).toContain('borda');
  });

  it('pula na altura combinada e volta ao chão', () => {
    const r = correr(pistaCom(), 0.8, [[0, 'pular']]);
    expect(r.alturaMaxima).toBeGreaterThan(AJUSTES.pulo.altura * 0.96);
    expect(r.alturaMaxima).toBeLessThan(AJUSTES.pulo.altura * 1.04);
    expect(r.e.noChao).toBe(true);
  });

  it('guarda o pulo apertado pouco antes de pousar', () => {
    const r = correr(pistaCom(), 0.8, [[0, 'pular'], [0.52, 'pular']]);
    expect(r.eventos.filter((x) => x === 'pulou')).toHaveLength(2);
  });

  it('abaixar no ar desce rápido e já desliza', () => {
    const r = correr(pistaCom(), 0.4, [[0, 'pular'], [0.2, 'abaixar']]);
    expect(r.e.noChao).toBe(true);
    expect(r.e.deslize).toBeGreaterThan(0);
  });

  it('a velocidade só sobe e nunca passa do limite', () => {
    let anterior = 0;
    for (let d = 0; d < 20000; d += 50) {
      const v = velocidadeEm(d);
      expect(v).toBeGreaterThanOrEqual(anterior);
      expect(v).toBeLessThanOrEqual(AJUSTES.velocidade.maxima);
      anterior = v;
    }
  });
});

describe('colisão', () => {
  it('uma batida de frente encerra a corrida', () => {
    for (const tipo of ['baixo', 'alto', 'bloco'] as const) {
      const { e } = correr(pistaCom(em(tipo, 0)), 2);
      expect(e.vivo).toBe(false);
      expect(e.causa).toBe('batida');
    }
  });

  it('cada obstáculo tem a sua resposta', () => {
    expect(correr(pistaCom(em('baixo', 0)), 2, [[0.75, 'pular']]).e.vivo).toBe(true);
    expect(correr(pistaCom(em('alto', 0)), 2, [[0.8, 'abaixar']]).e.vivo).toBe(true);
    expect(correr(pistaCom(em('bloco', 0)), 2, [[0.7, 'esquerda']]).e.vivo).toBe(true);
    expect(correr(pistaCom(em('bloco', 0)), 2, [[0.7, 'pular']]).e.vivo).toBe(false);
  });

  it('não levanta debaixo de um obstáculo alto', () => {
    const { e } = correr(pistaCom(em('alto', 0, 14, 14)), 3, [[0.8, 'abaixar']]);
    expect(e.vivo).toBe(true);
  });

  it('bater de lado faz tropeçar e voltar; na segunda vez acaba', () => {
    const parede = () => pistaCom(em('bloco', 1, 5, 60));
    const uma = correr(parede(), 2, [[0.6, 'direita']]);
    expect(uma.e.vivo).toBe(true);
    expect(uma.e.faixa).toBe(0);
    expect(uma.eventos).toContain('tropecou');
    const duas = correr(parede(), 2, [[0.6, 'direita'], [1.2, 'direita']]);
    expect(duas.e.causa).toBe('alcancado');
  });
});

describe('plataformas', () => {
  const { plataforma } = AJUSTES.obstaculo;
  const rampaEPlataforma = () => pistaCom(em('rampa', 0, 14, plataforma.rampa), em('plataforma', 0, 14 + plataforma.rampa, 14));

  it('a rampa leva para cima sem apertar nada, e no fim o boneco cai de pé', () => {
    const pista = rampaEPlataforma();
    const emCima = correr(pista, 1.7);
    expect(emCima.e.y).toBeCloseTo(plataforma.altura);
    expect(emCima.e.noChao).toBe(true);
    const { e } = correr(rampaEPlataforma(), 3.2);
    expect(e.vivo).toBe(true);
    expect(e.y).toBe(0);
  });

  it('sem rampa, dá para subir com um pulo; correr contra ela é batida', () => {
    const p = () => pistaCom(em('plataforma', 0, 14, 20));
    const subiu = correr(p(), 1.6, [[0.75, 'pular']]);
    expect(subiu.e.vivo).toBe(true);
    expect(subiu.e.y).toBeCloseTo(plataforma.altura);
    expect(correr(p(), 1.6).e.causa).toBe('batida');
  });

  it('dá para pular de uma plataforma para a do lado', () => {
    const p = pistaCom(em('rampa', 0, 14, plataforma.rampa), em('plataforma', 0, 14 + plataforma.rampa, 30), em('plataforma', 1, 14, 40));
    const { e } = correr(p, 2.2, [[1.6, 'direita']]);
    expect(e.vivo).toBe(true);
    expect(e.x).toBeCloseTo(AJUSTES.faixa.largura);
    expect(e.y).toBeCloseTo(plataforma.altura);
  });

  it('esbarrar na lateral faz tropeçar', () => {
    const { e, eventos } = correr(pistaCom(em('plataforma', 1, 5, 60)), 1.5, [[0.6, 'direita']]);
    expect(e.vivo).toBe(true);
    expect(eventos).toContain('tropecou');
  });
});
