import { AJUSTES } from '../config/ajustes';
import { armaNoNivel, type Arma, type IdArma } from '../config/armas';
import { CARTAS, forcaDa, SORTE, type IdCarta, type Raridade } from '../config/cartas';
import { duracaoDoVoo } from '../config/moto';
import { BOSS, dificuldade, INIMIGOS, type TipoInimigo } from '../config/inimigos';
import { Aleatorio, seedPara } from './aleatorio';
import { avancar, DT, estadoInicial, sairDoVeiculo, type Estado, type Evento, type Perigo } from './corrida';
import { Pista, type Modo } from './pista';
import { procurarSaida } from './saida';
import { velocidadeEm } from './velocidade';

export type Fase = Modo | 'comemorar' | 'cartas';
/** 'linha' só existe no céu: um feixe que ocupa uma altura inteira. */
export type TipoAtaque = 'tiro' | 'mergulho' | 'baixo' | 'alto' | 'golpe' | 'linha';
export type Ordem = { fazer: 'pule' | 'abaixe' | 'esquerda' | 'direita' | 'desvie' | 'suba' | 'desca'; falta: number; aviso: number };

/** z é a distância à frente do jogador. */
export interface Ponto { x: number; y: number; z: number }

export interface Ataque extends Perigo {
  tipo: TipoAtaque;
  dono: number;
  inicio: number;
  origem: Ponto;
  /** Altura mirada durante um voo; null na rua. */
  nivel: number | null;
}

export interface Inimigo extends Ponto {
  id: number;
  tipo: TipoInimigo;
  vida: number;
  vidaMaxima: number;
  casa: Ponto;
  nasceu: number;
  saindo: boolean;
  ataque: Ataque | null;
  proximo: number;
  /** Tempo do último acerto, para piscar. */
  ferido: number;
}

export interface Boss extends Ponto {
  id: number;
  vida: number;
  vidaMaxima: number;
  chegou: number;
  proximo: number;
  ferido: number;
  saindo: boolean;
}

export interface Tiro extends Ponto {
  alvo: number | null;
  dx: number; dy: number; dz: number;
  dano: number;
  furos: number;
  acertou: number[];
  vida: number;
}

export interface MoedaVoando extends Ponto { t: number; de: Ponto; espera: number }
export interface CartaNaMao { id: IdCarta; raridade: Raridade }

export type Efeito =
  | { tipo: 'fase'; fase: Modo }
  | { tipo: 'aviso'; ataque: TipoAtaque }
  | { tipo: 'disparo'; ponto: Ponto }
  | { tipo: 'decolou' | 'caiu' | 'bateria-acabou' }
  | { tipo: 'vazio' | 'recarregou' | 'recarregando' | 'moeda' | 'boss-fugiu' }
  | { tipo: 'acerto' | 'morte' | 'boss-morreu' | 'explosao'; ponto: Ponto };

export interface Equipamento {
  arma: IdArma;
  nivelDaArma: number;
  nivelDasCartas: Record<IdCarta, number>;
  /** Bateria da moto. Sem informar, vale o nível 1. */
  nivelDaMoto?: number;
  /** O que o personagem traz: balas a mais no pente e batidas que ele aguenta. */
  vantagem?: { pente?: number; vidas?: number };
  /** Tutorial: sem fases, sem ataques e com a pista vazia. Quem conduz é o Treino. */
  treino?: boolean;
}

const ID_BOSS = 1;
const VELOCIDADE_DO_TIRO = 95;
const CASAS: readonly Ponto[] = [
  { x: 0, y: 4, z: 16 }, { x: -3.3, y: 3.2, z: 14 }, { x: 3.3, y: 3.2, z: 14 }, { x: -2, y: 5.4, z: 19 },
  { x: 2, y: 5.4, z: 19 }, { x: -5.2, y: 4.8, z: 16.5 }, { x: 5.2, y: 4.8, z: 16.5 }, { x: 0, y: 6.6, z: 21 },
];
const TODAS = [true, true, true] as const;
const soUma = (i: number) => [i === 0, i === 1, i === 2] as const;

/** Uma corrida inteira: as fases em looping, os inimigos, o tiro, as moedas e as cartas. */
export class Partida {
  readonly estado: Estado = estadoInicial();
  readonly pista: Pista;
  fase: Fase = 'obstaculos';
  volta = 0;
  inicioDaFase = 0;

  inimigos: Inimigo[] = [];
  boss: Boss | null = null;
  ataques: Ataque[] = [];
  tiros: Tiro[] = [];
  moedasVoando: MoedaVoando[] = [];

  arma: Arma;
  balas: number;
  recarga = 0;
  recargaTotal = 1;

  /** De 0 a 1. Cada moto chega cheia e a bateria só gasta no ar. */
  bateria = 0;
  /** Segundos de voo com a bateria cheia. */
  readonly duracaoDoVoo: number;
  private altitude = 0;

  private esfria = 0;
  ultimoDisparo = -9;

  mao: CartaNaMao[] = [];
  oferta: CartaNaMao[] = [];
  bossMorto = false;

  moedas = 0;
  mortes = 0;
  bossesMortos = 0;
  bossesSobrevividos = 0;
  combo = 0;
  tempoDoCombo = 0;
  revividas = 0;

  private readonly r: Aleatorio;
  private readonly rCartas: Aleatorio;
  private proximoId = ID_BOSS + 1;
  private proximoInimigo = 7;
  private proximoAtaque = 0;
  private indiceMoeda = 0;
  private fracao = 0;
  private escudoVolta = 0;

  constructor(readonly seed: number, private readonly equipamento: Equipamento) {
    this.pista = new Pista(seed, equipamento.treino);
    this.r = new Aleatorio(seedPara(seed, 'inimigos'));
    this.rCartas = new Aleatorio(seedPara(seed, 'cartas'));
    const arma = armaNoNivel(equipamento.arma, equipamento.nivelDaArma), v = equipamento.vantagem;
    this.arma = { ...arma, pente: Math.round(arma.pente * (v?.pente ?? 1)) };
    this.estado.extras = v?.vidas ?? 0;
    this.balas = this.arma.pente;
    this.duracaoDoVoo = duracaoDoVoo(equipamento.nivelDaMoto ?? 1);
    this.pista.garantirAte(AJUSTES.pista.visao);
  }

  // ---------- Cartas ----------

  /** Soma a força de todas as cópias de uma carta que o jogador pegou nesta corrida. */
  forca(id: IdCarta): number {
    return this.mao.reduce((s, c) => (c.id === id ? s + forcaDa(id, c.raridade, this.equipamento.nivelDasCartas[id]) : s), 0);
  }
  quantas(id: IdCarta): number { return this.mao.filter((c) => c.id === id).length; }
  get tempoDeResfriamento(): number { return this.arma.resfriamento * Math.max(0.25, 1 - this.forca('recarga-rapida')); }
  /** Várias cópias do escudo encurtam a espera. */
  get esperaDoEscudo(): number {
    const e = this.mao.filter((c) => c.id === 'escudo').map((c) => forcaDa('escudo', c.raridade, this.equipamento.nivelDasCartas.escudo));
    return e.length ? Math.max(8, Math.min(...e) / (1 + (e.length - 1) * 0.5)) : Infinity;
  }

  private sortearCartas(): void {
    const mult = this.bossMorto ? 1 + SORTE.bonusPorMatar : 1;
    const ids = this.rCartas.embaralhar(CARTAS.map((c) => c.id)).slice(0, 3);
    this.oferta = ids.map((id) => {
      const n = this.rCartas.proximo();
      const lendaria = SORTE.lendaria * mult, rara = SORTE.rara * mult;
      return { id, raridade: n < lendaria ? 'lendaria' : n < lendaria + rara ? 'rara' : 'comum' };
    });
  }

  escolherCarta(i: number): void {
    const carta = this.oferta[i];
    if (this.fase !== 'cartas' || !carta) return;
    this.mao.push(carta);
    if (carta.id === 'escudo') { this.estado.escudos = 1; this.escudoVolta = 0; }
    if (carta.id === 'coracao-extra') this.estado.extras += Math.floor(forcaDa(carta.id, carta.raridade, this.equipamento.nivelDasCartas[carta.id]));
    this.oferta = [];
    this.volta++;
    this.estado.protegido = Math.max(this.estado.protegido, AJUSTES.protecao.depoisDaCarta);
    this.proximoInimigo = 5;
    this.recarga = 0;
    this.balas = this.arma.pente;
    this.fase = 'obstaculos';
    this.inicioDaFase = this.estado.tempo;
    this.anunciar = 'obstaculos';
  }
  private anunciar: Modo | null = 'obstaculos';

  // ---------- Reviver ----------

  /** Como a chave do Subway Surfers: 1, depois 2, 4, 8... dentro da mesma corrida. */
  get precoParaReviver(): number { return 2 ** this.revividas; }

  reviver(): void {
    const e = this.estado;
    this.revividas++;
    this.pista.limpar(e.distancia - 5, e.distancia + AJUSTES.reviver.limparAteMetros);
    e.indice = Math.min(e.indice, this.pista.obstaculos.length);
    while (e.indice > 0 && this.pista.obstaculos[e.indice - 1]!.fim > e.distancia - 30) e.indice--;
    for (const a of this.ataques) a.cancelado = true;
    this.ataques = [];
    for (const i of this.inimigos) { i.ataque = null; i.proximo = e.tempo + 2.5; }
    if (this.boss) this.boss.proximo = e.tempo + 2.5;
    Object.assign(e, { vivo: true, voando: false, causa: null, y: 0, piso: 0, vy: 0, noChao: true, deslize: 0, tropeco: 0, x: e.faixa * AJUSTES.faixa.largura, protegido: AJUSTES.protecao.renascer });
    this.balas = this.arma.pente;
    this.recarga = 0;
  }

  // ---------- Tiro ----------

  /** Quem pode ser alvo agora, para a mira assistida. */
  alvos(): (Ponto & { id: number; raio: number })[] {
    const l: (Ponto & { id: number; raio: number })[] = this.inimigos.filter((i) => !i.saindo && i.z > 1).map((i) => ({ id: i.id, x: i.x, y: i.y, z: i.z, raio: INIMIGOS[i.tipo].raio }));
    if (this.boss && !this.boss.saindo) l.push({ id: ID_BOSS, x: this.boss.x, y: this.boss.y, z: this.boss.z, raio: BOSS.raio });
    return l;
  }

  /** Pente vazio: cooldown inteiro. Antes disso, o tempo é proporcional ao que foi gasto. */
  recarregar(efeitos: Efeito[]): void {
    if (this.recarga > 0 || this.balas >= this.arma.pente) return;
    this.recarga = this.recargaTotal = this.tempoDeResfriamento * Math.max(0.4, 1 - this.balas / this.arma.pente);
    efeitos.push({ tipo: 'recarregando' });
  }

  /** Devolve true se o tiro saiu. */
  atirar(alvo: number | null, direcao: Ponto, efeitos: Efeito[]): boolean {
    const e = this.estado;
    if (!e.vivo || this.fase === 'cartas' || this.esfria > 0) return false;
    if (this.recarga > 0 || this.balas <= 0) { efeitos.push({ tipo: 'vazio' }); return false; }
    this.balas--;
    this.esfria = this.arma.intervalo;
    this.ultimoDisparo = e.tempo;
    const de = { x: e.x + 0.3, y: e.y + (e.deslize > 0 ? 0.6 : 1.3), z: 0.6 };
    const n = Math.hypot(direcao.x, direcao.y, direcao.z) || 1;
    const furos = Math.floor(this.forca('perfurante'));
    const novo = (dano: number, lado: number) => this.tiros.push({ x: de.x + lado, y: de.y, z: de.z, alvo, dx: direcao.x / n, dy: direcao.y / n, dz: direcao.z / n, dano, furos, acertou: [], vida: 0.8 });
    novo(this.arma.dano, 0);
    const duplo = this.forca('tiro-duplo');
    if (duplo > 0) novo(this.arma.dano * duplo, -0.35);
    efeitos.push({ tipo: 'disparo', ponto: de });
    if (this.balas === 0) this.recarregar(efeitos);
    return true;
  }

  private moverTiros(dt: number, efeitos: Efeito[]): void {
    for (const t of this.tiros) {
      t.vida -= dt;
      const passo = VELOCIDADE_DO_TIRO * dt;
      const alvo = t.alvo === null ? null : t.alvo === ID_BOSS ? this.boss : this.inimigos.find((i) => i.id === t.alvo && !i.saindo) ?? null;
      if (alvo) {
        const d = Math.hypot(alvo.x - t.x, alvo.y - t.y, alvo.z - t.z) || 1;
        t.dx = (alvo.x - t.x) / d; t.dy = (alvo.y - t.y) / d; t.dz = (alvo.z - t.z) / d;
      }
      t.x += t.dx * passo; t.y += t.dy * passo; t.z += t.dz * passo;
      for (const a of this.alvos()) {
        if (t.acertou.includes(a.id) || Math.hypot(a.x - t.x, a.y - t.y, a.z - t.z) > a.raio + passo) continue;
        t.acertou.push(a.id);
        this.ferir(a.id, t.dano, t, efeitos);
        if (this.arma.area > 0) {
          efeitos.push({ tipo: 'explosao', ponto: { x: t.x, y: t.y, z: t.z } });
          for (const b of this.alvos()) if (b.id !== a.id && Math.hypot(b.x - t.x, b.y - t.y, b.z - t.z) < this.arma.area) this.ferir(b.id, t.dano * 0.6, b, efeitos);
        }
        if (t.furos-- <= 0) { t.vida = 0; break; }
        // Segue para o próximo mais perto.
        t.alvo = this.alvos().filter((b) => !t.acertou.includes(b.id)).sort((p, q) => Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z) - Math.hypot(q.x - t.x, q.y - t.y, q.z - t.z))[0]?.id ?? null;
        break;
      }
    }
    this.tiros = this.tiros.filter((t) => t.vida > 0);
  }

  private ferir(id: number, dano: number, onde: Ponto, efeitos: Efeito[]): void {
    const ponto = { x: onde.x, y: onde.y, z: onde.z };
    const agora = this.estado.tempo;
    if (id === ID_BOSS) {
      const b = this.boss;
      if (!b || b.saindo) return;
      b.vida -= dano * (1 + this.forca('perfurante') * 0.15);
      b.ferido = agora;
      efeitos.push({ tipo: 'acerto', ponto });
      if (b.vida <= 0) {
        efeitos.push({ tipo: 'boss-morreu', ponto: { x: b.x, y: b.y, z: b.z } });
        this.soltarMoedas(b, BOSS.moedasAoMatar + this.volta * 15);
        this.bossesMortos++;
        this.pontuarCombo();
        this.terminarBoss(true);
      }
      return;
    }
    const i = this.inimigos.find((x) => x.id === id);
    if (!i) return;
    i.vida -= dano;
    i.ferido = agora;
    if (i.vida > 0) { efeitos.push({ tipo: 'acerto', ponto }); return; }
    // Matar antes do golpe cancela o golpe.
    if (i.ataque && agora < i.ataque.de) i.ataque.cancelado = true;
    this.inimigos.splice(this.inimigos.indexOf(i), 1);
    this.mortes++;
    this.pontuarCombo();
    this.soltarMoedas(i, INIMIGOS[i.tipo].moedas + Math.floor(this.volta / 2));
    efeitos.push({ tipo: 'morte', ponto: { x: i.x, y: i.y, z: i.z } });
  }

  private pontuarCombo(): void {
    this.combo++;
    this.tempoDoCombo = AJUSTES.combo.duracao;
  }
  get bonus(): number { return 1 + Math.min(AJUSTES.combo.bonusMaximo, Math.max(0, this.combo - 1) * AJUSTES.combo.bonusPorPasso); }

  private soltarMoedas(de: Ponto, quantas: number): void {
    const comBonus = quantas * this.bonus + this.fracao;
    const inteiras = Math.floor(comBonus);
    this.fracao = comBonus - inteiras;
    for (let k = 0; k < inteiras; k++) {
      const p = { x: de.x + (this.r.proximo() - 0.5) * 2.4, y: de.y + (this.r.proximo() - 0.5) * 2, z: de.z + (this.r.proximo() - 0.5) * 2 };
      this.moedasVoando.push({ ...p, de: p, t: 0, espera: 0.15 + k * Math.min(0.05, 1.2 / inteiras) });
    }
  }

  private pegarMoedas(dt: number, efeitos: Efeito[]): void {
    const e = this.estado, lista = this.pista.moedas;
    const ima = this.forca('ima');
    while (this.indiceMoeda < lista.length && lista[this.indiceMoeda]!.s < e.distancia - 2) this.indiceMoeda++;
    for (let i = this.indiceMoeda; i < lista.length; i++) {
      const m = lista[i]!;
      const z = m.s - e.distancia;
      if (z > Math.max(1, ima)) break;
      if (m.pega) continue;
      const dx = m.x - e.x, dy = m.y - (e.y + 0.8);
      if (Math.abs(z) < 0.8 && Math.abs(dx) < 0.95 && Math.abs(dy) < 1.15) { m.pega = true; this.moedas++; efeitos.push({ tipo: 'moeda' }); }
      else if (ima > 0 && z > -1 && Math.hypot(dx, dy, z) < ima) { m.pega = true; const p = { x: m.x, y: m.y, z }; this.moedasVoando.push({ ...p, de: p, t: 0, espera: 0 }); }
    }
    for (const m of this.moedasVoando) {
      if (m.espera > 0) { m.espera -= dt; continue; }
      m.t += dt / 0.38;
      const t = Math.min(1, m.t), k = t * t;
      m.x = m.de.x + (e.x - m.de.x) * k;
      m.y = m.de.y + (e.y + 0.9 - m.de.y) * k + Math.sin(t * Math.PI) * 0.8;
      m.z = m.de.z * (1 - k);
      if (m.t >= 1) { this.moedas++; efeitos.push({ tipo: 'moeda' }); }
    }
    this.moedasVoando = this.moedasVoando.filter((m) => m.t < 1);
  }

  // ---------- Veículo ----------

  get podeVoar(): boolean {
    return this.estado.vivo && !this.estado.voando && (this.fase === 'obstaculos' || this.fase === 'horda');
  }

  /** Chama o veículo: sobe para o céu e o relógio da fase para até o pouso. Quem controla o estoque é quem chama. */
  decolar(efeitos: Efeito[]): boolean {
    if (!this.podeVoar) return false;
    const e = this.estado;
    Object.assign(e, { voando: true, nivel: 1, noChao: false, vy: 0, deslize: 0, tropeco: 0, memoriaDoPulo: 0, protegido: AJUSTES.protecao.voo });
    this.bateria = 1;
    this.esquecerAtaques();
    if (!this.equipamento.treino) this.pista.criarCeu(e.distancia, e.distancia + velocidadeEm(e.distancia) * (this.duracaoDoVoo + 1));
    efeitos.push({ tipo: 'decolou' });
    return true;
  }

  /** Encerra o voo no próximo passo. */
  descer(): void { if (this.estado.voando) this.bateria = 0; }

  private pousar(): void {
    const e = this.estado;
    this.bateria = 0;
    this.esquecerAtaques();
    this.pista.limpar(e.distancia - 5, e.distancia + AJUSTES.reviver.limparAteMetros);
    e.indice = 0;
  }

  private esquecerAtaques(): void {
    for (const a of this.ataques) a.cancelado = true;
    this.ataques = [];
    for (const i of this.inimigos) { i.ataque = null; i.proximo = this.estado.tempo + 1.6 + i.id % 3 * 0.5; }
    // Quem já estava mergulhando some.
    this.inimigos = this.inimigos.filter((i) => i.z > 8);
  }

  private cuidarDoVeiculo(voava: boolean, efeitos: Efeito[]): void {
    const e = this.estado;
    if (voava && !e.voando) { this.pousar(); efeitos.push({ tipo: 'caiu' }); return; }
    if (e.voando) {
      this.inicioDaFase += DT;
      this.bateria -= DT / this.duracaoDoVoo;
      if (this.bateria <= 0) { sairDoVeiculo(e); this.pousar(); efeitos.push({ tipo: 'bateria-acabou' }); }
    }
  }

  // ---------- O que fazer agora ----------

  /** O próximo golpe que vai acertar o jogador se ele não fizer nada, e como escapar. */
  ordem(): Ordem | null {
    const e = this.estado, t = e.tempo;
    const a = this.ataques.filter((x) => !x.cancelado && t < x.ate && x.faixas[e.faixa + 1] && (x.nivel === null || x.nivel === e.nivel)).sort((p, q) => p.de - q.de)[0];
    if (!a || e.protegido > 0.6) return null;
    const base = { falta: Math.max(0, a.de - t), aviso: a.de - a.inicio };
    if (a.tipo === 'baixo') return { fazer: 'pule', ...base };
    if (a.tipo === 'alto') return { fazer: 'abaixe', ...base };
    if (a.tipo === 'linha') return { fazer: e.nivel === 0 ? 'suba' : e.nivel === 2 ? 'desca' : a.dono % 2 ? 'suba' : 'desca', ...base };
    const alcance = velocidadeEm(e.distancia) * (base.falta + 0.3);
    const serve = (f: number) => f >= -1 && f <= 1 && !a.faixas[f + 1] && (e.voando || !this.pista.obstaculos.some((o) => o.faixa === f && o.tipo !== 'rampa' && o.fim > e.distancia && o.inicio < e.distancia + alcance));
    // Se o lado vizinho também será atingido, vale o caminho até a faixa livre.
    const esquerda = serve(e.faixa - 1) || (e.faixa === 1 && a.faixas[1]! && serve(-1)), direita = serve(e.faixa + 1) || (e.faixa === -1 && a.faixas[1]! && serve(1));
    return { fazer: esquerda === direita ? 'desvie' : esquerda ? 'esquerda' : 'direita', ...base };
  }

  // ---------- Inimigos e ataques ----------

  private nascer(): void {
    const ocupadas = this.inimigos.map((i) => i.casa);
    const casa = this.r.embaralhar(CASAS.filter((c) => !ocupadas.includes(c)))[0];
    if (!casa) return;
    const t = this.estado.tempo;
    // O jogador conhece um tipo por vez.
    const n = this.volta * 10 + this.mortes + this.proximoId;
    const tipos: TipoInimigo[] = this.volta === 0 && this.fase === 'obstaculos' ? ['drone'] : n < 6 ? ['drone', 'cursor'] : ['drone', 'cursor', 'monitor'];
    const tipo = this.r.escolher(tipos);
    const vida = INIMIGOS[tipo].vida * dificuldade(this.volta).vida;
    const lado = casa.x === 0 ? (this.r.proximo() < 0.5 ? -1 : 1) : Math.sign(casa.x);
    this.inimigos.push({ id: this.proximoId++, tipo, vida, vidaMaxima: vida, casa, x: lado * 13, y: this.altitude + casa.y + 5, z: casa.z + 14, nasceu: t, saindo: false, ataque: null, proximo: t + 1.5 + this.r.proximo() * 1.2, ferido: -9 });
  }

  /** Traz alguns drones de uma vez, para treinar a mira. */
  chamarInimigos(quantos: number): void { for (let k = 0; k < quantos; k++) this.nascer(); }

  /** Só marca o ataque se a pessoa ainda tiver por onde escapar. */
  private tentar(novos: Ataque[]): boolean {
    const e = this.estado;
    // Com folga nos tempos: a saída não pode depender de um acerto perfeito.
    const perigos = [...this.ataques, ...novos].map((a) => ({ ...a, de: a.de - 0.05, ate: a.ate + 0.05, semFresta: true }));
    const ultimo = Math.max(...novos.map((a) => a.ate));
    // Vale para quem reage rápido e para quem demora mais: uma saída que só dura um instante não conta.
    const horizonte = ultimo - e.tempo + 1;
    for (const reacao of [0.48, 0.32]) if (!procurarSaida(e, this.pista, perigos, { reacao, intervalo: 0.2, horizonte })) return false;
    this.ataques.push(...novos);
    return true;
  }

  private criarAtaque(tipo: TipoAtaque, dono: number, origem: Ponto, quando: number, faixas: readonly [boolean, boolean, boolean], nivel: number | null = null): Ataque {
    const alturas: Record<TipoAtaque, [number, number, number]> = { tiro: [0.85, 1.7, 0.08], mergulho: [0, 2.3, 0.14], golpe: [0, 4, 0.22], baixo: [0, 0.55, 0.12], alto: [1.05, 4, 0.16], linha: [0, 0, 0.12] };
    let [y0, y1, dura] = alturas[tipo];
    if (nivel !== null) { y0 = nivel * AJUSTES.voo.alturaDoNivel - 0.1; y1 = y0 + AJUSTES.voo.corpo + 0.2; }
    return { tipo, dono, inicio: this.estado.tempo, origem: { x: origem.x, y: origem.y, z: origem.z }, de: quando, ate: quando + dura, faixas, y0, y1, nivel, cancelado: false };
  }

  private moverInimigos(dt: number, efeitos: Efeito[]): void {
    const t = this.estado.tempo;
    const d = dificuldade(this.volta);
    const treino = this.equipamento.treino, lutando = !treino && (this.fase === 'obstaculos' || this.fase === 'horda');

    const voando = this.estado.voando;
    this.altitude += ((voando ? AJUSTES.voo.altitude - 0.6 : 0) - this.altitude) * (1 - Math.exp(-3.5 * dt));
    const ritmo = voando ? 'horda' : (this.fase as 'horda');

    if (lutando) {
      const restante = AJUSTES.fases[this.fase as 'obstaculos' | 'horda'] - (t - this.inicioDaFase);
      this.proximoInimigo -= dt;
      const vivos = this.inimigos.filter((i) => !i.saindo).length;
      if (this.proximoInimigo <= 0 && (restante > 4 || voando)) {
        if (vivos < d.maximoVivos[ritmo]) this.nascer();
        this.proximoInimigo = d.entreInimigos[ritmo] * (0.8 + this.r.proximo() * 0.4);
      }
    }

    for (const i of this.inimigos) {
      const a = i.ataque;
      if (!treino && !i.saindo && (t - i.nasceu > INIMIGOS[i.tipo].permanencia || !lutando) && !a) i.saindo = true;
      if (a?.tipo === 'mergulho' && !a.cancelado && t > a.de - 0.42) {
        // Mergulha para a faixa marcada e some atrás do jogador.
        const faixa = a.faixas.indexOf(true) - 1;
        const k = Math.min(1.6, (t - (a.de - 0.42)) / 0.42);
        const p = k * k;
        i.x = a.origem.x + (faixa * AJUSTES.faixa.largura - a.origem.x) * Math.min(1, p * 1.3);
        i.y = Math.max(0.9, a.origem.y + ((a.nivel === null ? 1 : AJUSTES.voo.altitude + a.nivel * AJUSTES.voo.alturaDoNivel + 0.6) - a.origem.y) * Math.min(1, p));
        i.z = a.origem.z * (1 - p);
        continue;
      }
      const bx = i.saindo ? Math.sign(i.x || 1) * 24 : i.casa.x + Math.sin(t * 1.3 + i.id) * 0.5;
      const by = this.altitude + (i.saindo ? i.casa.y + 9 : i.casa.y) + Math.sin(t * 2.1 + i.id * 2) * 0.28;
      const f = 1 - Math.exp(-(i.saindo ? 1.4 : 2.6) * dt);
      i.x += (bx - i.x) * f; i.y += (by - i.y) * f; i.z += (i.casa.z - i.z) * f;
    }
    this.inimigos = this.inimigos.filter((i) => i.z > -7 && !(i.saindo && Math.abs(i.x) > 19));

    // Um ataque de cada vez, com um respiro entre eles.
    if (lutando && t >= this.proximoAtaque && this.estado.protegido <= 0) {
      const pronto = this.inimigos.filter((i) => !i.saindo && !i.ataque && t >= i.proximo).sort((a, b) => a.proximo - b.proximo)[0];
      if (pronto) {
        const quando = t + d.aviso + (pronto.tipo === 'cursor' ? 0.1 : 0);
        const mira = this.r.proximo() < 0.7 ? this.estado.faixa + 1 : this.r.inteiro(0, 2);
        const n = voando ? (this.r.proximo() < 0.75 ? this.estado.nivel : this.r.inteiro(0, 2)) : null;
        const ataque = pronto.tipo === 'drone' ? this.criarAtaque('tiro', pronto.id, pronto, quando, soUma(mira), n)
          : pronto.tipo === 'cursor' ? this.criarAtaque('mergulho', pronto.id, pronto, quando, soUma(mira), n)
          : n !== null ? this.criarAtaque('linha', pronto.id, pronto, quando, TODAS, n)
          : this.criarAtaque(this.r.proximo() < 0.5 ? 'baixo' : 'alto', pronto.id, pronto, quando, TODAS);
        if (this.tentar([ataque])) {
          pronto.ataque = ataque;
          pronto.proximo = quando + 1.4 + this.r.proximo() * 1.4;
          this.proximoAtaque = t + d.entreAtaques;
          efeitos.push({ tipo: 'aviso', ataque: ataque.tipo });
        } else {
          pronto.proximo = t + 0.25;
          this.proximoAtaque = t + 0.1;
        }
      }
    }
    for (const i of this.inimigos) if (i.ataque && (t > i.ataque.ate || i.ataque.cancelado) && i.ataque.tipo !== 'mergulho') i.ataque = null;
    this.ataques = this.ataques.filter((a) => !a.cancelado && t < a.ate + 0.3);
  }

  // ---------- Boss ----------

  private chamarBoss(): void {
    const vida = BOSS.vida * dificuldade(this.volta).vidaDoBoss;
    this.boss = { id: ID_BOSS, x: 0, y: 14, z: 46, vida, vidaMaxima: vida, chegou: this.estado.tempo, proximo: this.estado.tempo + 3, ferido: -9, saindo: false };
  }

  private terminarBoss(morto: boolean): void {
    this.bossMorto = morto;
    for (const a of this.ataques) a.cancelado = true;
    this.ataques = [];
    if (morto) this.boss = null;
    else if (this.boss) this.boss.saindo = true;
    this.fase = 'comemorar';
    this.inicioDaFase = this.estado.tempo;
  }

  private moverBoss(dt: number, efeitos: Efeito[]): void {
    const b = this.boss;
    if (!b) return;
    const t = this.estado.tempo;
    const d = dificuldade(this.volta);
    const f = 1 - Math.exp(-(b.saindo ? 1.1 : 1.8) * dt);
    b.x += ((b.saindo ? 0 : Math.sin(t * 0.7) * 2.2) - b.x) * f;
    b.y += ((b.saindo ? 30 : 5 + Math.sin(t * 1.6) * 0.35) - b.y) * f;
    b.z += ((b.saindo ? 70 : 19) - b.z) * f;
    if (b.saindo) { if (b.y > 26) this.boss = null; return; }

    if (t - this.inicioDaFase > AJUSTES.fases.boss) {
      this.bossesSobrevividos++;
      this.soltarMoedas({ x: 0, y: 3, z: 12 }, BOSS.moedasAoSobreviver);
      efeitos.push({ tipo: 'boss-fugiu' });
      this.terminarBoss(false);
      return;
    }
    if (t < b.proximo || this.estado.protegido > 0) return;

    const furioso = b.vida < b.vidaMaxima / 2;
    const q = t + d.aviso + 0.15;
    const outra = (i: number) => (i + 1 + Math.floor(this.r.proximo() * 2)) % 3;
    const aqui = this.estado.faixa + 1;
    const golpes: (() => Ataque[])[] = [
      () => { const livre = outra(aqui); return [this.criarAtaque('golpe', ID_BOSS, b, q, [livre !== 0, livre !== 1, livre !== 2])]; },
      () => [this.criarAtaque('baixo', ID_BOSS, b, q, TODAS)],
      () => [this.criarAtaque('alto', ID_BOSS, b, q, TODAS)],
      () => { const b1 = outra(aqui); return [aqui, b1, outra(b1)].map((fx, k) => this.criarAtaque('golpe', ID_BOSS, b, q + k * 0.55, soUma(fx))); },
    ];
    if (furioso || this.volta > 0) golpes.push(
      () => [this.criarAtaque('baixo', ID_BOSS, b, q, TODAS), this.criarAtaque('alto', ID_BOSS, b, q + 0.85, TODAS)],
      () => { const livre = outra(aqui); return [this.criarAtaque('golpe', ID_BOSS, b, q, [livre !== 0, livre !== 1, livre !== 2]), this.criarAtaque('baixo', ID_BOSS, b, q + 0.8, TODAS)]; },
    );
    for (const criar of this.r.embaralhar(golpes)) {
      const ataques = criar();
      if (!this.tentar(ataques)) continue;
      efeitos.push({ tipo: 'aviso', ataque: ataques[0]!.tipo });
      b.proximo = Math.max(...ataques.map((a) => a.ate)) + d.entreAtaquesDoBoss * (furioso ? 0.65 : 1);
      return;
    }
    b.proximo = t + 0.2;
  }

  // ---------- Passo ----------

  /** Tempo que falta para a fase acabar (só nas fases com relógio). */
  get andamento(): number {
    if (this.fase === 'comemorar' || this.fase === 'cartas') return 1;
    return Math.min(1, (this.estado.tempo - this.inicioDaFase) / AJUSTES.fases[this.fase]);
  }

  private cuidarDasFases(efeitos: Efeito[]): void {
    if (this.equipamento.treino) return;
    const e = this.estado, { fases, pista } = AJUSTES;
    if (this.anunciar) { efeitos.push({ tipo: 'fase', fase: this.anunciar }); this.anunciar = null; }
    const passou = e.tempo - this.inicioDaFase;
    const mudar = (f: Fase) => { this.fase = f; this.inicioDaFase = e.tempo; };

    if (this.fase === 'obstaculos' && passou >= fases.obstaculos) { mudar('horda'); this.anunciar = 'horda'; this.proximoInimigo = 0.4; }
    else if (this.fase === 'horda' && passou >= fases.horda) { mudar('boss'); this.anunciar = 'boss'; this.chamarBoss(); }
    else if (this.fase === 'comemorar' && passou >= fases.comemorar && this.moedasVoando.length === 0) { mudar('cartas'); this.sortearCartas(); return; }

    // A pista nasce bem à frente, então já é criada para a fase em que será pisada.
    const antecedencia = pista.visao / velocidadeEm(e.distancia);
    if (this.fase === 'obstaculos') this.pista.modo = fases.obstaculos - passou < antecedencia ? 'horda' : 'obstaculos';
    else if (this.fase === 'horda') this.pista.modo = fases.horda - passou < antecedencia ? 'boss' : 'horda';
    else this.pista.modo = 'boss';
    this.pista.garantirAte(e.distancia + pista.visao);
  }

  avancar(eventos: Evento[], efeitos: Efeito[]): void {
    const e = this.estado;
    if (!e.vivo || this.fase === 'cartas') return;
    this.cuidarDasFases(efeitos);
    if ((this.fase as Fase) === 'cartas') return;

    const escudos = e.escudos, voava = e.voando;
    avancar(e, this.pista, eventos, DT, this.ataques);
    if (!e.vivo || e.escudos < escudos) this.combo = 0;
    this.cuidarDoVeiculo(voava, efeitos);

    // Escudo volta sozinho
    if (this.quantas('escudo') > 0 && e.escudos === 0) {
      this.escudoVolta += DT;
      if (this.escudoVolta >= this.esperaDoEscudo) { e.escudos = 1; this.escudoVolta = 0; }
    }

    this.esfria = Math.max(0, this.esfria - DT);
    if (this.recarga > 0) {
      this.recarga -= DT;
      if (this.recarga <= 0) { this.recarga = 0; this.balas = this.arma.pente; efeitos.push({ tipo: 'recarregou' }); }
    }
    if (this.tempoDoCombo > 0 && (this.tempoDoCombo -= DT) <= 0) this.combo = 0;

    this.moverInimigos(DT, efeitos);
    this.moverBoss(DT, efeitos);
    this.moverTiros(DT, efeitos);
    this.pegarMoedas(DT, efeitos);
  }
}
