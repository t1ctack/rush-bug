import { AJUSTES } from '../config/ajustes';
import { Aleatorio, seedPara } from './aleatorio';
import { misturar, progresso, velocidadeEm } from './velocidade';

/** baixo: pular. alto: abaixar. bloco: trocar de faixa. */
export type Tipo = 'baixo' | 'alto' | 'bloco';
export type Faixa = -1 | 0 | 1;

export interface Obstaculo {
  tipo: Tipo;
  faixa: Faixa;
  inicio: number;
  fim: number;
}

type Casa = Tipo | 'longo' | null;
type Linha = [Casa, Casa, Casa];

interface Modelo {
  /** Peso no começo e na velocidade máxima. */
  peso: readonly [number, number];
  criar(r: Aleatorio): Linha;
}

const simples = (r: Aleatorio): Tipo => (r.proximo() < 0.5 ? 'baixo' : 'alto');
const misturada = (r: Aleatorio, casas: Linha): Linha => r.embaralhar(casas) as Linha;

const MODELOS: readonly Modelo[] = [
  { peso: [2.4, 0.3], criar: (r) => misturada(r, [simples(r), null, null]) },
  { peso: [2.6, 0.5], criar: (r) => misturada(r, ['bloco', null, null]) },
  { peso: [1.2, 0.8], criar: (r) => misturada(r, ['bloco', simples(r), null]) },
  { peso: [1.0, 1.8], criar: (r) => misturada(r, ['bloco', 'bloco', null]) },
  { peso: [0.7, 1.0], criar: () => ['baixo', 'baixo', 'baixo'] },
  { peso: [0.6, 1.0], criar: () => ['alto', 'alto', 'alto'] },
  { peso: [0.2, 1.4], criar: (r) => misturada(r, ['baixo', 'alto', simples(r)]) },
  { peso: [0.2, 2.2], criar: (r) => misturada(r, ['bloco', 'baixo', 'alto']) },
  { peso: [0.0, 2.2], criar: (r) => misturada(r, ['bloco', 'bloco', simples(r)]) },
  { peso: [0.8, 1.4], criar: (r) => misturada(r, ['longo', simples(r), null]) },
  { peso: [0.1, 1.3], criar: (r) => misturada(r, ['longo', 'longo', r.proximo() < 0.5 ? null : simples(r)]) },
];

const INDICES = [0, 1, 2] as const;

/**
 * Cria a pista aos poucos, sempre igual para o mesmo seed.
 *
 * Regra de justiça: de TODA faixa em que o jogador pode estar, precisa existir um caminho
 * até a próxima linha, com tempo de sobra para reagir. Se a linha sorteada quebra a regra,
 * ela é descartada e outra é sorteada.
 */
export class Pista {
  readonly obstaculos: Obstaculo[] = [];
  private readonly r: Aleatorio;
  private ultima = 0;
  private fimDaUltima = 0;
  private alcancavel: [boolean, boolean, boolean] = [true, true, true];
  private ocupadaAte: [number, number, number] = [0, 0, 0];
  private semObstaculo: [number, number, number] = [0, 0, 0];
  private ateDescanso: number;

  constructor(readonly seed: number) {
    this.r = new Aleatorio(seedPara(seed, 'pista'));
    this.ateDescanso = this.r.inteiro(...AJUSTES.pista.linhasAteDescanso);
  }

  garantirAte(distancia: number): void {
    while (this.ultima < distancia) this.criarLinha();
  }

  private criarLinha(): void {
    const { pista } = AJUSTES;
    if (this.ultima === 0) {
      this.ultima = pista.primeiraLinha;
      this.fimDaUltima = this.ultima - 20;
    } else {
      const p = progresso(this.ultima);
      let tempo = misturar(pista.respiroNoInicio, pista.respiroNoMaximo, p) * this.r.entre(0.92, 1.12);
      if (--this.ateDescanso <= 0) {
        tempo *= pista.descanso;
        this.ateDescanso = this.r.inteiro(...pista.linhasAteDescanso);
      }
      this.ultima += tempo * velocidadeEm(this.ultima);
    }

    const s = this.ultima;
    for (let tentativa = 0; tentativa < 24; tentativa++) {
      const linha = this.sortear(progresso(s));
      const compridos = INDICES.map(() => this.r.entre(AJUSTES.obstaculo.longo.minimo, AJUSTES.obstaculo.longo.maximo));
      if (this.semObstaculo.some((n, i) => n >= 3 && linha[i] === null && this.livreEm(i, s))) continue;
      if (this.aplicarSeJusta(linha, compridos, s)) return;
    }
    // Reserva: uma linha vazia é sempre justa.
    this.aplicarSeJusta([null, null, null], [0, 0, 0], s);
  }

  private sortear(p: number): Linha {
    const pesos = MODELOS.map((m) => misturar(m.peso[0], m.peso[1], p));
    let alvo = this.r.proximo() * pesos.reduce((a, b) => a + b, 0);
    for (let i = 0; i < MODELOS.length; i++) {
      alvo -= pesos[i]!;
      if (alvo < 0) return MODELOS[i]!.criar(this.r);
    }
    return MODELOS[0]!.criar(this.r);
  }

  private livreEm(i: number, s: number): boolean {
    return this.ocupadaAte[i]! + 5 < s;
  }

  private aplicarSeJusta(linha: Linha, compridos: number[], s: number): boolean {
    const { faixa, obstaculo, pista } = AJUSTES;
    const v = velocidadeEm(s);
    const reacao = misturar(pista.reacaoNoInicio, pista.reacaoNoMaximo, progresso(s));
    const passa = INDICES.map((i) => this.livreEm(i, s) && linha[i] !== 'bloco' && linha[i] !== 'longo');

    const novo: [boolean, boolean, boolean] = [false, false, false];
    for (const de of INDICES) {
      if (!this.alcancavel[de]) continue;
      let temSaida = false;
      for (const para of INDICES) {
        if (!passa[para]) continue;
        const [menor, maior] = de < para ? [de, para] : [para, de];
        let inicio = this.fimDaUltima;
        for (let i = menor; i <= maior; i++) if (i !== de) inicio = Math.max(inicio, this.ocupadaAte[i]!);
        const tempo = (s - inicio) / v;
        if (de !== para && tempo < (maior - menor) * faixa.tempoDeTroca + reacao) continue;
        temSaida = true;
        novo[para] = true;
      }
      if (!temSaida) return false;
    }

    let fim = s;
    for (const i of INDICES) {
      const casa = this.livreEm(i, s) ? linha[i] : 'ocupada';
      this.semObstaculo[i] = casa === null ? this.semObstaculo[i]! + 1 : 0;
      if (casa === null || casa === 'ocupada') continue;
      const tipo: Tipo = casa === 'longo' ? 'bloco' : casa!;
      const comprimento = casa === 'longo' ? compridos[i]! : obstaculo[tipo].comprimento;
      this.obstaculos.push({ tipo, faixa: (i - 1) as Faixa, inicio: s, fim: s + comprimento });
      if (casa === 'longo') this.ocupadaAte[i] = s + comprimento;
      else fim = Math.max(fim, s + comprimento);
    }
    this.fimDaUltima = fim;
    this.alcancavel = novo;
    return true;
  }
}
