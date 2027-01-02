import { AJUSTES } from '../config/ajustes';
import type { Evento } from './corrida';
import type { Partida } from './partida';
import type { Faixa, Tipo } from './pista';

export type Gesto = 'esquerda' | 'direita' | 'pular' | 'abaixar' | 'atirar' | 'moto';
export type IdLicao = 'lados' | 'pular' | 'abaixar' | 'desviar' | 'subir' | 'atirar' | 'moto' | 'jetpack';
export const LICOES: readonly IdLicao[] = ['lados', 'pular', 'abaixar', 'desviar', 'subir', 'atirar', 'moto', 'jetpack'];

/** A quantos metros do obstáculo a cena para e espera o gesto. Dali, ele sempre dá certo. */
const PARADA = { pular: 3.6, abaixar: 3.2, desviar: 6.5, moto: 7 } as const;
const FAIXAS: readonly Faixa[] = [-1, 0, 1];

/**
 * Tutorial jogado de verdade. Cada lição põe algo na pista e espera a pessoa agir.
 * Perto do obstáculo o tempo desacelera e congela: ninguém bate por não ter lido a tempo.
 * Se bater mesmo assim, a lição recomeça.
 */
export class Treino {
  indice = 0;
  readonly feitos = new Set<Gesto>();
  /** A última tentativa bateu. */
  errou = false;
  acabou = false;
  congelado = false;
  /** Velocidade do tempo, de 0 a 1. */
  ritmo = 1;
  private obstaculo: { inicio: number; fim: number } | null = null;
  private folga = 1.2;
  private faixa: Faixa;
  private mortes = 0;
  private montou = false;

  constructor(readonly partida: Partida) {
    this.faixa = partida.estado.faixa;
    partida.estado.extras = 1;
  }

  /** Já está na moto: agora é hora de pular. */
  get naMoto(): boolean { return this.licao === 'moto' && this.montou; }
  get licao(): IdLicao { return LICOES[Math.min(this.indice, LICOES.length - 1)]!; }

  /** O que a pessoa precisa fazer agora. Vazio = é só olhar. */
  get pede(): Gesto[] {
    const lados: Gesto[] = [...(this.partida.estado.faixa > -1 ? ['esquerda' as const] : []), ...(this.partida.estado.faixa < 1 ? ['direita' as const] : [])];
    const todos: Record<IdLicao, Gesto[]> = { lados: ['esquerda', 'direita'], pular: ['pular'], abaixar: ['abaixar'], desviar: lados, subir: [], atirar: ['atirar'], moto: !this.montou ? ['moto'] : this.partida.estado.moto && !this.partida.estado.salto ? ['pular'] : [], jetpack: this.partida.estado.voando ? ['pular', 'abaixar'] : [] };
    return todos[this.licao];
  }
  /** Com a cena parada, só o gesto certo solta. */
  aceita(g: Gesto): boolean { return !this.congelado || this.pede.includes(g); }

  /** O gesto aceito foi feito: o tempo volta a andar. */
  soltar(): void { this.congelado = false; }

  private por(tipo: Tipo, faixas: readonly Faixa[], comprimento: number, daqui: number): void {
    const inicio = this.partida.estado.distancia + daqui;
    for (const faixa of faixas) this.partida.pista.por({ tipo, faixa, inicio, fim: inicio + comprimento });
    this.obstaculo = { inicio: this.obstaculo ? Math.min(this.obstaculo.inicio, inicio) : inicio, fim: inicio + comprimento };
  }

  private montar(): void {
    const { obstaculo: o, faixa } = AJUSTES, p = this.partida, d = p.estado.distancia;
    this.obstaculo = null;
    this.feitos.clear();
    this.montou = false;
    this.mortes = p.mortes;
    switch (this.licao) {
      case 'lados': for (const f of [-1, 1]) for (let s = d + 24; s < d + 150; s += 1.7) p.pista.porMoeda(s, f * faixa.largura, 0.75); break;
      case 'pular': this.por('baixo', FAIXAS, o.baixo.comprimento, 36); break;
      case 'abaixar': this.por('alto', FAIXAS, o.alto.comprimento, 36); break;
      case 'desviar': this.por('bloco', [p.estado.faixa], o.bloco.comprimento, 38); break;
      case 'subir':
        this.por('rampa', FAIXAS, o.plataforma.rampa, 34);
        this.por('plataforma', FAIXAS, 20, 34 + o.plataforma.rampa);
        for (const f of FAIXAS) for (let s = d + 42; s < d + 56; s += 1.7) p.pista.porMoeda(s, f * faixa.largura, o.plataforma.altura + 0.75);
        break;
      case 'atirar': p.chamarInimigos(3); break;
      case 'jetpack': for (const f of FAIXAS) p.pista.itens.push({ id: 'jetpack', s: d + 34, faixa: f, pego: false }); break;
      default:
    }
  }

  private pronta(): boolean {
    const p = this.partida, e = p.estado;
    switch (this.licao) {
      case 'lados': return this.feitos.has('esquerda') && this.feitos.has('direita');
      case 'atirar': return p.mortes - this.mortes >= 3;
      // Passou por cima. Se bateu, a moto pagou, e a lição também vale.
      case 'moto': return this.montou && !!this.obstaculo && e.distancia > this.obstaculo.fim + 2 && e.noChao && e.protegido < 1;
      case 'jetpack': return e.voando && this.feitos.has('pular') && this.feitos.has('abaixar');
      default: return !!this.obstaculo && e.distancia > this.obstaculo.fim + 2 && e.noChao;
    }
  }

  private montada = false;
  /** Um passo depois de cada passo da partida. */
  passo(eventos: readonly Evento[], dt: number): void {
    const p = this.partida, e = p.estado;
    if (this.acabou) return;
    // Bateu na parede? A moto é quem paga.
    if (this.licao === 'moto' && this.montada) {
      e.tropeco = 0;
      if (e.moto && !this.montou) { this.montou = true; this.por('bloco', FAIXAS, AJUSTES.obstaculo.bloco.comprimento, 46); }
    } else if (eventos.includes('renasceu') || eventos.includes('tropecou')) {
      p.pista.limpar(e.distancia - 5, Infinity);
      Object.assign(e, { extras: 1, tropeco: 0 });
      this.errou = true; this.montada = false; this.congelado = false; this.ritmo = 1; this.folga = 0.7; this.faixa = e.faixa;
      return;
    }
    if (!this.montada) {
      if ((this.folga -= dt) > 0) return;
      this.montar();
      this.montada = true;
    }
    if (e.faixa !== this.faixa) { this.feitos.add(e.faixa < this.faixa ? 'esquerda' : 'direita'); this.faixa = e.faixa; }
    if (eventos.includes('subiu')) this.feitos.add('pular');
    if (eventos.includes('desceu')) this.feitos.add('abaixar');

    // Pulou por cima do item: aparece outro.
    if (this.licao === 'jetpack' && !e.voando && !p.pista.itens.length) { this.montada = false; this.folga = 0.3; return; }

    if (this.pronta()) {
      if (this.licao === 'jetpack') p.descer();
      this.indice++;
      this.errou = false; this.montada = false; this.ritmo = 1;
      this.folga = this.indice === LICOES.length ? 0.9 : 0.6;
      if (this.indice >= LICOES.length) this.acabou = true;
      return;
    }

    this.ritmo = 1;
    const l = this.licao;
    if (!this.obstaculo || (l !== 'pular' && l !== 'abaixar' && l !== 'desviar' && l !== 'moto')) return;
    const falta = this.obstaculo.inicio - PARADA[l] - e.distancia;
    // Já fez o gesto: não atrapalha.
    const resolvido = l === 'moto' ? !e.noChao || !e.moto : l === 'pular' ? !e.noChao : l === 'abaixar' ? e.deslize > 0 || e.deslizarAoPousar : !p.pista.obstaculos.some((o) => o.inicio === this.obstaculo!.inicio && o.faixa === e.faixa);
    // A moto pode pousar já perto da parede. Mesmo assim a cena para: dali o salto ainda passa.
    if (resolvido || falta < (l === 'moto' ? -PARADA.moto : -1)) return;
    this.ritmo = Math.min(1, 0.3 + Math.max(0, falta) / 14);
    if (falta <= 0) this.congelado = true;
  }
}
