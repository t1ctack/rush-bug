import { AJUSTES } from '../config/ajustes';
import { Aleatorio, seedPara } from './aleatorio';
import { misturar, progresso, velocidadeEm } from './velocidade';

/** baixo: pular. alto: abaixar. bloco: trocar de faixa. rampa e plataforma: subir. */
export type Tipo = 'baixo' | 'alto' | 'bloco' | 'rampa' | 'plataforma';
export type Faixa = -1 | 0 | 1;

export interface Obstaculo {
  tipo: Tipo;
  faixa: Faixa;
  inicio: number;
  fim: number;
}

export type Modo = 'obstaculos' | 'horda' | 'boss';
/** Obstáculo do céu: quais faixas e quais alturas ele ocupa. */
export interface ObstaculoDoCeu {
  tipo: 'outdoor' | 'onibus' | 'ponte' | 'torre';
  inicio: number;
  fim: number;
  faixas: [boolean, boolean, boolean];
  niveis: [boolean, boolean, boolean];
}
export interface Moeda { s: number; x: number; y: number; pega: boolean }

/** 'subida' é uma rampa com plataformas; 'degrau' é uma plataforma sem rampa. */
type Casa = 'baixo' | 'alto' | 'bloco' | 'longo' | 'subida' | 'degrau' | null;
type Linha = [Casa, Casa, Casa];

interface Modelo {
  /** Peso no começo e na velocidade máxima. */
  peso: readonly [number, number];
  criar(r: Aleatorio): Linha;
}

const simples = (r: Aleatorio): 'baixo' | 'alto' => (r.proximo() < 0.5 ? 'baixo' : 'alto');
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
  { peso: [1.5, 1.6], criar: (r) => misturada(r, ['subida', simples(r), null]) },
  { peso: [0.6, 1.5], criar: (r) => misturada(r, ['subida', 'bloco', simples(r)]) },
  { peso: [0.3, 1.2], criar: (r) => misturada(r, ['subida', 'degrau', 'bloco']) },
  { peso: [0.4, 1.0], criar: (r) => misturada(r, ['degrau', simples(r), 'bloco']) },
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
  readonly moedas: Moeda[] = [];
  /** Só existe durante um voo. */
  ceu: ObstaculoDoCeu[] = [];
  private voos = 0;
  /** Vale para as próximas linhas criadas. Na horda e no boss a pista fica mais folgada. */
  modo: Modo = 'obstaculos';
  private readonly r: Aleatorio;
  private readonly rMoedas: Aleatorio;
  private ultima = 0;
  private fimDaUltima = 0;
  private alcancavel: [boolean, boolean, boolean] = [true, true, true];
  private ocupadaAte: [number, number, number] = [0, 0, 0];
  /** Até onde vai o caminho por cima em cada faixa, e até onde a descida precisa estar livre. */
  private topoAte: [number, number, number] = [0, 0, 0];
  private descidaAte: [number, number, number] = [0, 0, 0];
  private semObstaculo: [number, number, number] = [0, 0, 0];
  private ateDescanso: number;

  /** `vazia`: a pista do tutorial, onde cada obstáculo é posto à mão. */
  constructor(readonly seed: number, private readonly vazia = false) {
    this.r = new Aleatorio(seedPara(seed, 'pista'));
    this.rMoedas = new Aleatorio(seedPara(seed, 'moedas'));
    this.ateDescanso = this.r.inteiro(...AJUSTES.pista.linhasAteDescanso);
  }

  garantirAte(distancia: number): void {
    if (this.vazia) return;
    while (this.ultima < distancia) this.criarLinha();
  }

  /** Tira o que está à frente do jogador, para ele voltar em segurança. */
  limpar(de: number, ate: number): void {
    for (let i = this.obstaculos.length - 1; i >= 0; i--) {
      const o = this.obstaculos[i]!;
      if (o.fim > de && o.inicio < ate) this.obstaculos.splice(i, 1);
    }
  }

  private criarLinha(): void {
    const { pista } = AJUSTES;
    const linhaAnterior = this.fimDaUltima;
    if (this.ultima === 0) {
      this.ultima = pista.primeiraLinha;
      this.fimDaUltima = this.ultima - 20;
    } else {
      const p = progresso(this.ultima);
      let tempo = misturar(pista.respiroNoInicio, pista.respiroNoMaximo, p) * this.r.entre(0.92, 1.12) * pista.folga[this.modo];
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
      if (this.aplicarSeJusta(linha, compridos, s)) { this.porMoedas(linhaAnterior, s); return; }
    }
    // Reserva: uma linha vazia é sempre justa.
    this.aplicarSeJusta([null, null, null], [0, 0, 0], s);
  }

  /**
   * Cria o trecho de céu de um voo. Entre uma linha e outra sempre dá tempo de ir de
   * qualquer casa para qualquer outra, e sempre sobram pelo menos três casas livres.
   */
  criarCeu(de: number, ate: number): void {
    const { voo, faixa } = AJUSTES;
    const r = new Aleatorio(seedPara(this.seed, `ceu${this.voos++}`));
    const uma = (i: number): [boolean, boolean, boolean] => [i === 0, i === 1, i === 2];
    const menos = (i: number): [boolean, boolean, boolean] => [i !== 0, i !== 1, i !== 2];
    const tudo = (): [boolean, boolean, boolean] => [true, true, true];
    this.ceu = [];
    let casa = [1, 1];
    let anterior = de + velocidadeEm(de) * 1.2;
    for (let s = de + velocidadeEm(de) * 2.3; s < ate;) {
      const v = velocidadeEm(s), a = r.inteiro(0, 2), b = r.inteiro(0, 2), sorte = r.proximo();
      const novos: ObstaculoDoCeu[] = [];
      const por = (tipo: ObstaculoDoCeu['tipo'], comprimento: number, faixas: [boolean, boolean, boolean], niveis: [boolean, boolean, boolean]) => novos.push({ tipo, inicio: s, fim: s + comprimento, faixas, niveis });
      if (sorte < 0.26) por('ponte', 2.6, tudo(), uma(b));
      else if (sorte < 0.5) por('onibus', 7, menos(a), uma(b));
      else if (sorte < 0.72) por('torre', 2.4, uma(a), tudo());
      else if (sorte < 0.86) por('outdoor', 0.6, menos(a), menos(b));
      else { por('torre', 2.4, uma(a), tudo()); por('onibus', 7, menos(a), uma(b)); }
      this.ceu.push(...novos);

      const livres: number[][] = [];
      for (const f of INDICES) for (const n of INDICES) if (!novos.some((o) => o.faixas[f] && o.niveis[n])) livres.push([f, n]);
      casa = r.escolher(livres);
      for (let m = Math.max(anterior + 6, s - 11); m < s + 4; m += 1.7) this.porMoeda(m, (casa[0]! - 1) * faixa.largura, voo.altitude + casa[1]! * voo.alturaDoNivel + 0.7);
      anterior = s;
      s += v * voo.respiro * r.entre(0.9, 1.15);
    }
  }

  /** Mantém a lista em ordem de distância: as plataformas passam da linha seguinte. */
  por(o: Obstaculo): void { this.inserir(o); }
  private inserir(o: Obstaculo): void {
    let k = this.obstaculos.length;
    while (k > 0 && this.obstaculos[k - 1]!.inicio > o.inicio) k--;
    this.obstaculos.splice(k, 0, o);
  }

  porMoeda(s: number, x: number, y: number): void {
    let k = this.moedas.length;
    while (k > 0 && this.moedas[k - 1]!.s > s) k--;
    this.moedas.splice(k, 0, { s, x, y, pega: false });
  }

  private criarPlataformas(i: number, s: number, comRampa: boolean, v: number): void {
    const c = AJUSTES.obstaculo.plataforma;
    const faixa = (i - 1) as Faixa, x = faixa * AJUSTES.faixa.largura;
    let onde = s;
    if (comRampa) { this.inserir({ tipo: 'rampa', faixa, inicio: s, fim: s + c.rampa }); onde += c.rampa; }
    const quantas = comRampa ? this.r.inteiro(1, progresso(s) > 0.12 ? 3 : 1) : 1;
    for (let k = 0; k < quantas; k++) {
      const fim = onde + this.r.entre(c.minimo, c.maximo);
      this.inserir({ tipo: 'plataforma', faixa, inicio: onde, fim });
      // O caminho de cima sempre tem moedas: é o prêmio por subir.
      for (let m = onde + 2.5; m < fim - 2; m += 1.7) this.porMoeda(m, x, c.altura + 0.75);
      if (k < quantas - 1) {
        const vao = v * c.vao;
        for (let m = 1; m <= 3; m++) this.porMoeda(fim + (vao * m) / 4, x, c.altura + 1.9);
        onde = fim + vao;
      } else onde = fim;
    }
    this.topoAte[i] = this.ocupadaAte[i] = onde;
    this.descidaAte[i] = onde + v * 0.62;
  }

  /** Fileira de moedas numa faixa por onde dá para passar. Sobre a barreira, ela faz o arco do pulo. */
  private porMoedas(de: number, s: number): void {
    const r = this.rMoedas;
    const livres = INDICES.filter((i) => this.alcancavel[i]);
    const sorte = r.proximo(), i = livres[Math.floor(r.proximo() * livres.length)], quantas = r.inteiro(5, 8);
    if (sorte > AJUSTES.pista.moedas[this.modo] || i === undefined) return;
    const x = (i - 1) * AJUSTES.faixa.largura;
    const aqui = this.obstaculos.filter((o) => o.inicio === s && o.faixa === i - 1)[0]?.tipo;
    if (aqui === 'rampa' || aqui === 'plataforma' || this.descidaAte[i]! >= s) return;
    if (aqui === 'baixo') {
      const alcance = velocidadeEm(s) * 0.26;
      for (let k = -3; k <= 3; k++) {
        const t = k / 3;
        this.porMoeda(s + 0.25 + t * alcance, x, 0.75 + AJUSTES.pulo.altura * (1 - t * t));
      }
      return;
    }
    const passo = 1.7;
    const inicio = Math.max(de + 3, this.ocupadaAte[i]! + 2, s - 4 - quantas * passo);
    for (let k = 0; k < quantas; k++) {
      const onde = inicio + k * passo;
      if (onde < s - 2) this.porMoeda(onde, x, 0.75);
    }
  }

  private sortear(p: number): Linha {
    // Fora da fase de obstáculos só entram os modelos simples.
    const pesos = MODELOS.map((m, i) => (this.modo === 'obstaculos' || i < 3 ? misturar(m.peso[0], m.peso[1], p) : 0));
    let alvo = this.r.proximo() * pesos.reduce((a, b) => a + b, 0);
    for (let i = 0; i < MODELOS.length; i++) {
      alvo -= pesos[i]!;
      if (alvo < 0) return MODELOS[i]!.criar(this.r);
    }
    return MODELOS[0]!.criar(this.r);
  }

  private livreEm(i: number, s: number): boolean {
    return this.ocupadaAte[i]! + 5 < s && this.descidaAte[i]! < s;
  }

  private aplicarSeJusta(linha: Linha, compridos: number[], s: number): boolean {
    const { faixa, obstaculo, pista } = AJUSTES;
    const v = velocidadeEm(s);
    const reacao = misturar(pista.reacaoNoInicio, pista.reacaoNoMaximo, progresso(s));
    // Quem já está em cima de uma plataforma pode seguir por ela.
    const porCima = INDICES.map((i) => this.descidaAte[i]! >= s);
    const passa = INDICES.map((i) => porCima[i] || (this.livreEm(i, s) && linha[i] !== 'bloco' && linha[i] !== 'longo'));

    const novo: [boolean, boolean, boolean] = [false, false, false];
    for (const de of INDICES) {
      if (!this.alcancavel[de]) continue;
      let temSaida = false;
      for (const para of INDICES) {
        if (!passa[para] || (porCima[para] && de !== para && this.topoAte[para]! > this.fimDaUltima)) continue;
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
      if (casa === 'subida' || casa === 'degrau') { this.criarPlataformas(i, s, casa === 'subida', v); continue; }
      const tipo = casa === 'longo' ? 'bloco' : casa!;
      const comprimento = casa === 'longo' ? compridos[i]! : obstaculo[tipo].comprimento;
      this.inserir({ tipo, faixa: (i - 1) as Faixa, inicio: s, fim: s + comprimento });
      if (casa === 'longo') this.ocupadaAte[i] = s + comprimento;
      else fim = Math.max(fim, s + comprimento);
    }
    this.fimDaUltima = fim;
    this.alcancavel = novo;
    return true;
  }
}
