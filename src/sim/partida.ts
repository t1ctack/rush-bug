import { AJUSTES } from '../config/ajustes';
import { armaNoNivel, type Arma, type IdArma } from '../config/armas';
import { CARTAS, folgaDoCoracao, forcaDa, PERFURANTE_NO_BOSS, SORTE, type IdCarta, type Raridade } from '../config/cartas';
import { forcaDoItem, sortearItem, type IdItem, type IdNaPista } from '../config/itens';
import { duracaoDaMoto, MOEDAS_NA_MOTO } from '../config/moto';
import { BOSS, dificuldade, INIMIGOS, type TipoInimigo } from '../config/inimigos';
import { Aleatorio, seedPara } from './aleatorio';
import { avancar, descerDoCeu, DT, estadoInicial, ritmoDoMundo, velocidadeDe, type Estado, type Evento, type Perigo } from './corrida';
import { Pista, type Modo } from './pista';
import { procurarSaida } from './saida';

export type Fase = Modo | 'comemorar' | 'cartas';
export type TipoAtaque = 'tiro' | 'mergulho' | 'baixo' | 'alto' | 'golpe';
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
  /** Altura da rua dele: zero, ou a do voo. */
  base: number;
  saindo: boolean;
  ataque: Ataque | null;
  proximo: number;
  /** Tempo do último acerto, para piscar. */
  ferido: number;
  /** Travado pela pistola até este tempo. */
  tonto: number;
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

export interface MoedaVoando extends Ponto { t: number; de: Ponto; espera: number; vale: number }
export interface CartaNaMao { id: IdCarta; raridade: Raridade }

export type Efeito =
  | { tipo: 'fase'; fase: Modo }
  | { tipo: 'aviso'; ataque: TipoAtaque }
  | { tipo: 'disparo'; ponto: Ponto }
  | { tipo: 'decolou' | 'pousou-do-ceu' | 'montou' | 'bateria-acabou' | 'efeito-acabou' }
  | { tipo: 'pegou'; item: IdNaPista }
  | { tipo: 'vazio' | 'recarregou' | 'recarregando' | 'moeda' | 'boss-fugiu' }
  | { tipo: 'acerto' | 'morte' | 'boss-morreu' | 'explosao'; ponto: Ponto };

export interface Equipamento {
  arma: IdArma;
  nivelDaArma: number;
  nivelDasCartas: Record<IdCarta, number>;
  /** Bateria da moto. Sem informar, vale o nível 1. */
  nivelDaMoto?: number;
  nivelDosItens?: Partial<Record<IdItem, number>>;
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
  { x: -4, y: 6.9, z: 22 }, { x: 4, y: 6.9, z: 22 }, { x: -6.4, y: 3.4, z: 19 }, { x: 6.4, y: 3.4, z: 19 },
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

  /** De 0 a 1. Cada moto chega cheia. */
  bateria = 0;
  /** Segundos de moto com a bateria cheia. */
  readonly duracaoDaMoto: number;
  private inicioDoVoo = 0;
  private fimDoVoo = 0;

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
  private readonly rItens: Aleatorio;
  private proximoItem = Infinity;
  private ultimoItem: IdNaPista | null = null;
  /** Corações achados na pista. Quem guarda é quem chama. */
  coracoes = 0;
  /** Segundos que restam de cada efeito ligado. A câmera lenta mora no estado, porque muda a corrida. */
  readonly ligado = { 'ima-forte': 0, municao: 0 };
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
    this.rItens = new Aleatorio(seedPara(seed, 'itens'));
    const arma = armaNoNivel(equipamento.arma, equipamento.nivelDaArma), v = equipamento.vantagem;
    this.arma = { ...arma, pente: Math.round(arma.pente * (v?.pente ?? 1)) };
    this.estado.extras = v?.vidas ?? 0;
    this.balas = this.arma.pente;
    this.duracaoDaMoto = duracaoDaMoto(equipamento.nivelDaMoto ?? 1);
    this.sortearItem('obstaculos');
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
    if (carta.id === 'coracao-extra') {
      const nivel = this.equipamento.nivelDasCartas[carta.id];
      this.estado.extras += forcaDa(carta.id, carta.raridade, nivel);
      // Com duas dessas cartas, vale a melhor proteção.
      this.estado.folga = Math.max(this.estado.folga, folgaDoCoracao(nivel, carta.raridade));
    }
    this.oferta = [];
    this.volta++;
    this.estado.protegido = Math.max(this.estado.protegido, AJUSTES.protecao.depoisDaCarta);
    this.proximoInimigo = 5;
    this.recarga = 0;
    this.balas = this.arma.pente;
    this.fase = 'obstaculos';
    this.inicioDaFase = this.estado.tempo;
    this.sortearItem('obstaculos');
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
    Object.assign(e, { vivo: true, voando: false, salto: false, causa: null, y: 0, piso: 0, vy: 0, noChao: true, deslize: 0, tropeco: 0, x: e.faixa * AJUSTES.faixa.largura, protegido: AJUSTES.protecao.renascer });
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
    if (this.recarga > 0 || this.balas >= this.arma.pente || this.ligado.municao > 0) return;
    this.recarga = this.recargaTotal = this.tempoDeResfriamento * Math.max(0.4, 1 - this.balas / this.arma.pente);
    efeitos.push({ tipo: 'recarregando' });
  }

  /** Devolve true se o tiro saiu. */
  atirar(alvo: number | null, direcao: Ponto, efeitos: Efeito[]): boolean {
    const e = this.estado;
    if (!e.vivo || this.fase === 'cartas' || this.esfria > 0) return false;
    if (this.recarga > 0 || this.balas <= 0) { efeitos.push({ tipo: 'vazio' }); return false; }
    if (this.ligado.municao <= 0) this.balas--;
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
          for (const b of this.alvos()) if (b.id !== a.id && Math.hypot(b.x - t.x, b.y - t.y, b.z - t.z) < this.arma.area) this.ferir(b.id, t.dano * 0.75, b, efeitos);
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
      b.vida -= dano * this.arma.contraBoss * (1 + this.forca('perfurante') * PERFURANTE_NO_BOSS);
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
    // Morrer ou ser travado antes do golpe cancela o golpe. Quem já está mergulhando não para.
    const a = i.ataque, daTempo = !!a && agora < a.de - (a.tipo === 'mergulho' && i.vida > 0 ? 0.42 : 0);
    if (a && daTempo && (i.vida <= 0 || this.arma.atordoa > 0)) { a.cancelado = true; i.ataque = null; }
    if (i.vida > 0) {
      if (this.arma.atordoa > 0) { i.tonto = agora + this.arma.atordoa; i.proximo = Math.max(i.proximo, i.tonto); }
      efeitos.push({ tipo: 'acerto', ponto });
      return;
    }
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
      this.moedasVoando.push({ ...p, de: p, vale: 1, t: 0, espera: 0.15 + k * Math.min(0.05, 1.2 / inteiras) });
    }
  }

  private pegarMoedas(dt: number, efeitos: Efeito[]): void {
    const e = this.estado, lista = this.pista.moedas;
    const ima = Math.max(this.forca('ima'), this.ligado['ima-forte'] > 0 ? AJUSTES.itens.alcanceDoIma : 0);
    const vale = e.moto && !e.voando ? MOEDAS_NA_MOTO : 1;
    while (this.indiceMoeda < lista.length && lista[this.indiceMoeda]!.s < e.distancia - 2) this.indiceMoeda++;
    for (let i = this.indiceMoeda; i < lista.length; i++) {
      const m = lista[i]!;
      const z = m.s - e.distancia;
      if (z > Math.max(1, ima)) break;
      if (m.pega) continue;
      const dx = m.x - e.x, dy = m.y - (e.y + 0.8);
      if (Math.abs(z) < 0.8 && Math.abs(dx) < 0.95 && Math.abs(dy) < 1.15) { m.pega = true; this.moedas += vale; efeitos.push({ tipo: 'moeda' }); }
      else if (ima > 0 && z > -1 && Math.hypot(dx, dy, z) < ima) { m.pega = true; const p = { x: m.x, y: m.y, z }; this.moedasVoando.push({ ...p, de: p, vale, t: 0, espera: 0 }); }
    }
    for (const m of this.moedasVoando) {
      if (m.espera > 0) { m.espera -= dt; continue; }
      m.t += dt / 0.38;
      const t = Math.min(1, m.t), k = t * t;
      m.x = m.de.x + (e.x - m.de.x) * k;
      m.y = m.de.y + (e.y + 0.9 - m.de.y) * k + Math.sin(t * Math.PI) * 0.8;
      m.z = m.de.z * (1 - k);
      if (m.t >= 1) { this.moedas += m.vale; efeitos.push({ tipo: 'moeda' }); }
    }
    this.moedasVoando = this.moedasVoando.filter((m) => m.t < 1);
  }

  // ---------- Moto ----------

  /** Vale em qualquer fase, boss inclusive. Uma por vez. */
  get podeMontar(): boolean {
    const e = this.estado;
    return e.vivo && !e.moto && !e.voando && this.fase !== 'cartas' && this.fase !== 'comemorar';
  }
  /** Quem controla o estoque é quem chama. */
  montar(efeitos: Efeito[]): boolean {
    if (!this.podeMontar) return false;
    this.subirNaMoto(efeitos);
    return true;
  }
  private subirNaMoto(efeitos: Efeito[]): void {
    this.estado.moto = true;
    this.estado.tropeco = 0;
    this.bateria = 1;
    efeitos.push({ tipo: 'montou' });
  }

  private cuidarDaMoto(efeitos: Efeito[]): void {
    const e = this.estado;
    // No céu ela espera: a bateria só gasta na rua.
    if (!e.moto || e.voando) { if (!e.moto) this.bateria = 0; return; }
    this.bateria = Math.max(0, this.bateria - DT / this.duracaoDaMoto);
    // Acabou no meio do salto: ela ainda leva a pessoa até o chão.
    if (this.bateria > 0 || (e.salto && e.y - e.piso > 0.3)) return;
    e.moto = false;
    e.protegido = Math.max(e.protegido, AJUSTES.protecao.moto);
    efeitos.push({ tipo: 'bateria-acabou' });
  }

  // ---------- Itens da pista ----------

  private sortearItem(fase: Modo): void {
    if (this.equipamento.treino) return;
    const sai = this.rItens.proximo() < (this.volta === 0 && fase === 'obstaculos' ? 1 : AJUSTES.itens.chance[fase]);
    this.proximoItem = sai ? this.estado.tempo + this.rItens.entre(2, AJUSTES.fases[fase] * 0.5) : Infinity;
  }

  private pegarItens(efeitos: Efeito[]): void {
    const e = this.estado, lista = this.pista.itens;
    if (e.tempo >= this.proximoItem && !e.voando && this.fase !== 'comemorar' && this.fase !== 'cartas') {
      this.proximoItem = Infinity;
      this.ultimoItem = sortearItem(this.rItens.proximo(), this.fase, e.distancia, this.ultimoItem, this.teveCoracao, e.moto);
      this.teveCoracao ||= this.ultimoItem === 'coracao';
      this.pista.pedirItem(this.ultimoItem);
    }
    while (lista.length && lista[0]!.s < e.distancia - 3) lista.shift();
    if (e.voando || e.y > 1.9) return;
    const i = lista.find((x) => !x.pego && Math.abs(x.s - e.distancia) < 0.9 && Math.abs(e.x - x.faixa * AJUSTES.faixa.largura) < 1.1);
    if (!i) return;
    i.pego = true;
    this.usarItem(i.id, efeitos);
  }
  private teveCoracao = false;

  /** O que cada item faz. Pegar de novo enquanto dura só volta o relógio ao começo. */
  usarItem(id: IdNaPista, efeitos: Efeito[]): void {
    const e = this.estado;
    efeitos.push({ tipo: 'pegou', item: id });
    if (id === 'coracao') { this.coracoes++; return; }
    if (id === 'jetpack') { this.decolar(efeitos); return; }
    // A da pista não gasta o estoque. Já em cima de uma, enche a bateria.
    if (id === 'moto') { this.subirNaMoto(efeitos); return; }
    const forca = forcaDoItem(id, this.equipamento.nivelDosItens?.[id] ?? 1);
    if (id === 'lenta') e.lento = forca;
    else if (id === 'pulso') this.soltarPulso(forca / 100, efeitos);
    else {
      this.ligado[id] = forca;
      if (id === 'municao') { this.recarga = 0; this.balas = this.arma.pente; }
    }
  }
  /** De 0 a 1, para a barra de tempo de cada efeito ligado. */
  restoDoEfeito(id: 'ima-forte' | 'municao' | 'lenta'): number {
    return (id === 'lenta' ? this.estado.lento : this.ligado[id]) / forcaDoItem(id, this.equipamento.nivelDosItens?.[id] ?? 1);
  }

  private soltarPulso(noBoss: number, efeitos: Efeito[]): void {
    for (const a of this.ataques) a.cancelado = true;
    this.ataques = [];
    for (const i of [...this.inimigos]) if (!i.saindo) { i.ataque = null; this.ferir(i.id, Infinity, i, efeitos); }
    const b = this.boss;
    if (!b || b.saindo) return;
    b.proximo = Math.max(b.proximo, this.estado.tempo + 1);
    this.ferir(ID_BOSS, (b.vidaMaxima * noBoss) / (this.arma.contraBoss * (1 + this.forca('perfurante') * PERFURANTE_NO_BOSS)), b, efeitos);
  }

  private gastarEfeitos(antes: number, efeitos: Efeito[]): void {
    for (const id of ['ima-forte', 'municao'] as const) {
      if (this.ligado[id] <= 0) continue;
      this.ligado[id] = Math.max(0, this.ligado[id] - DT);
      if (this.ligado[id] === 0) efeitos.push({ tipo: 'efeito-acabou' });
    }
    if (antes > 0 && this.estado.lento === 0) efeitos.push({ tipo: 'efeito-acabou' });
  }

  /** Jetpack: sobe, e o relógio da fase para até o pouso. */
  decolar(efeitos: Efeito[]): void {
    const e = this.estado;
    Object.assign(e, { voando: true, salto: false, nivel: 1, noChao: false, vy: 0, deslize: 0, tropeco: 0, memoriaDoPulo: 0 });
    this.inicioDoVoo = e.distancia;
    this.fimDoVoo = e.distancia + forcaDoItem('jetpack', this.equipamento.nivelDosItens?.jetpack ?? 1);
    this.trocarDeAltura();
    this.proximoInimigo = 2.2;
    this.proximoAtaque = e.tempo + 3;
    this.pista.criarCeu(e.distancia + velocidadeDe(e) * 1.1, this.fimDoVoo, dificuldade(this.volta).voo.aperto, this.equipamento.treino);
    efeitos.push({ tipo: 'decolou' });
  }
  /** Da rua para o céu e de volta: quem ficou na outra altura vai embora. */
  private trocarDeAltura(): void {
    for (const a of this.ataques) a.cancelado = true;
    this.ataques = [];
    for (const i of this.inimigos) { i.ataque = null; i.saindo = true; }
    // Quem já estava mergulhando some.
    this.inimigos = this.inimigos.filter((i) => i.z > 8);
  }
  /** De 1, no começo do voo, a 0. */
  get restoDoVoo(): number { return this.estado.voando ? Math.max(0, (this.fimDoVoo - this.estado.distancia) / (this.fimDoVoo - this.inicioDoVoo)) : 0; }
  /** Encerra o voo no próximo passo. */
  descer(): void { this.fimDoVoo = this.estado.distancia; }

  private cuidarDoVoo(voava: boolean, efeitos: Efeito[]): void {
    const e = this.estado;
    if (!voava && !e.voando) return;
    this.inicioDaFase += DT * ritmoDoMundo(e);
    const caiu = voava && !e.voando;
    if (!caiu && e.distancia < this.fimDoVoo) return;
    if (!caiu) { descerDoCeu(e); efeitos.push({ tipo: 'pousou-do-ceu' }); }
    this.trocarDeAltura();
    this.pista.ceu = [];
    this.proximoInimigo = 1.5;
    this.pista.limpar(e.distancia - 5, e.distancia + AJUSTES.reviver.limparAteMetros);
    e.indice = 0;
  }

  // ---------- O que fazer agora ----------

  /** O próximo golpe que vai acertar o jogador se ele não fizer nada, e como escapar. */
  ordem(): Ordem | null {
    const e = this.estado, t = e.tempo;
    const a = this.ataques.filter((x) => !x.cancelado && t < x.ate && x.faixas[e.faixa + 1] && (x.nivel === null || x.nivel === e.nivel)).sort((p, q) => p.de - q.de)[0];
    if (!a || e.protegido > 0.6 || e.salto) return null;
    const base = { falta: Math.max(0, a.de - t), aviso: a.de - a.inicio };
    // De moto, pular resolve qualquer golpe da rua.
    if (e.moto && !e.voando) return { fazer: 'pule', ...base };
    if (a.tipo === 'baixo') return { fazer: 'pule', ...base };
    if (a.tipo === 'alto') return { fazer: 'abaixe', ...base };
    const alcance = velocidadeDe(e) * (base.falta + 0.3);
    /** No céu, a casa está livre de obstáculos até o golpe passar? */
    const limpa = (f: number, n: number) => !this.pista.ceu.some((o) => o.faixas[f + 1] && o.niveis[n] && o.fim > e.distancia && o.inicio < e.distancia + alcance);
    const serve = (f: number) => f >= -1 && f <= 1 && !a.faixas[f + 1] && (e.voando ? limpa(f, e.nivel) : !this.pista.obstaculos.some((o) => o.faixa === f && o.tipo !== 'rampa' && o.fim > e.distancia && o.inicio < e.distancia + alcance));
    // Se o lado vizinho também será atingido, vale o caminho até a faixa livre.
    const esquerda = serve(e.faixa - 1) || (e.faixa === 1 && a.faixas[1]! && serve(-1)), direita = serve(e.faixa + 1) || (e.faixa === -1 && a.faixas[1]! && serve(1));
    if (e.voando && !esquerda && !direita) return { fazer: e.nivel < 2 && (e.nivel === 0 || limpa(e.faixa, 2)) ? 'suba' : 'desca', ...base };
    return { fazer: esquerda === direita ? 'desvie' : esquerda ? 'esquerda' : 'direita', ...base };
  }

  // ---------- Inimigos e ataques ----------

  private nascer(): void {
    const base = this.estado.voando ? AJUSTES.voo.altitude - 0.6 : 0, { inimigos } = this;
    const livre = this.r.embaralhar(CASAS.filter((c) => !inimigos.some((i) => i.base === base && i.casa.x === c.x && i.casa.z === c.z)))[0];
    if (!livre) return;
    const casa = { ...livre, y: livre.y + base };
    const t = this.estado.tempo;
    // O jogador conhece um tipo por vez.
    const n = this.volta * 10 + this.mortes + this.proximoId;
    const tipos: TipoInimigo[] = this.volta === 0 && this.fase === 'obstaculos' ? ['drone'] : n < 6 || this.estado.voando ? ['drone', 'cursor'] : ['drone', 'cursor', 'monitor'];
    const tipo = this.r.escolher(tipos);
    const vida = INIMIGOS[tipo].vida * dificuldade(this.volta).vida;
    const lado = casa.x === 0 ? (this.r.proximo() < 0.5 ? -1 : 1) : Math.sign(casa.x);
    this.inimigos.push({ id: this.proximoId++, tipo, vida, vidaMaxima: vida, casa, x: lado * 13, y: casa.y + 5, z: casa.z + 14, nasceu: t, base, saindo: false, ataque: null, proximo: t + 1.5 + this.r.proximo() * 1.2, ferido: -9, tonto: -9 });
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
    // E olha bem além do golpe: fugir dele não pode levar a pessoa para um beco.
    const horizonte = ultimo - e.tempo + 1.9;
    // Nem pode depender do instante exato: as jogadas têm de funcionar também um pouco antes e um pouco depois.
    for (const [reacao, atraso] of [[0.48, 0], [0.48, 1 / 30], [0.48, 2 / 30], [0.32, 0]] as const)
      if (!procurarSaida(e, this.pista, perigos, { reacao, atraso, intervalo: 0.2, horizonte, limite: 4000 })) return false;
    this.ataques.push(...novos);
    return true;
  }

  private criarAtaque(tipo: TipoAtaque, dono: number, origem: Ponto, quando: number, faixas: readonly [boolean, boolean, boolean], nivel: number | null = null): Ataque {
    const alturas: Record<TipoAtaque, [number, number, number]> = { tiro: [0.85, 1.7, 0.08], mergulho: [0, 2.3, 0.14], golpe: [0, 4, 0.22], baixo: [0, 0.55, 0.12], alto: [1.05, 4, 0.16] };
    let [y0, y1, dura] = alturas[tipo];
    if (nivel !== null) { y0 = nivel * AJUSTES.voo.alturaDoNivel - 0.1; y1 = y0 + AJUSTES.voo.corpo + 0.2; }
    return { tipo, dono, inicio: this.estado.tempo, origem: { x: origem.x, y: origem.y, z: origem.z }, de: quando, ate: quando + dura, faixas, y0, y1, nivel, cancelado: false };
  }

  private golpeDe(i: Inimigo, aviso: number): Ataque {
    const quando = this.estado.tempo + aviso + (i.tipo === 'cursor' ? 0.1 : 0);
    const mira = this.r.proximo() < 0.7 ? this.estado.faixa + 1 : this.r.inteiro(0, 2);
    const nivel = this.estado.voando ? (this.r.proximo() < 0.75 ? this.estado.nivel : this.r.inteiro(0, 2)) : null;
    return i.tipo === 'drone' ? this.criarAtaque('tiro', i.id, i, quando, soUma(mira), nivel)
      : i.tipo === 'cursor' ? this.criarAtaque('mergulho', i.id, i, quando, soUma(mira), nivel)
      : this.criarAtaque(this.r.proximo() < 0.5 ? 'baixo' : 'alto', i.id, i, quando, TODAS);
  }

  private moverInimigos(dt: number, efeitos: Efeito[]): void {
    const t = this.estado.tempo;
    const d = dificuldade(this.volta);
    const treino = this.equipamento.treino, voando = this.estado.voando, lutando = !treino && (voando || this.fase === 'obstaculos' || this.fase === 'horda');
    const ritmo = this.fase as 'horda';

    if (lutando) {
      const restante = AJUSTES.fases[this.fase as 'obstaculos' | 'horda'] - (t - this.inicioDaFase);
      this.proximoInimigo -= dt;
      const vivos = this.inimigos.filter((i) => !i.saindo).length;
      if (this.proximoInimigo <= 0 && (voando ? this.restoDoVoo > 0.1 : restante > 4)) {
        if (vivos < (voando ? d.voo.maximoVivos : d.maximoVivos[ritmo])) this.nascer();
        this.proximoInimigo = (voando ? d.voo.entreInimigos : d.entreInimigos[ritmo]) * (0.8 + this.r.proximo() * 0.4);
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
      const by = (i.saindo ? i.casa.y + 9 : i.casa.y) + Math.sin(t * 2.1 + i.id * 2) * 0.28;
      const f = 1 - Math.exp(-(i.saindo ? 1.4 : 2.6) * dt);
      i.x += (bx - i.x) * f; i.y += (by - i.y) * f; i.z += (i.casa.z - i.z) * f;
    }
    this.inimigos = this.inimigos.filter((i) => i.z > -7 && !(i.saindo && Math.abs(i.x) > 19));

    // Um ataque de cada vez, com um respiro entre eles.
    if (lutando && t >= this.proximoAtaque && this.estado.protegido <= 0) {
      const prontos = this.inimigos.filter((i) => !i.saindo && !i.ataque && t >= i.proximo).sort((a, b) => a.proximo - b.proximo);
      const pronto = prontos[0];
      if (pronto) {
        const ataque = this.golpeDe(pronto, d.aviso);
        // De longe em diante, às vezes vêm dois juntos. Se os dois não deixarem saída, vem só um.
        const par = prontos[1] && this.r.proximo() < d.dupla ? this.golpeDe(prontos[1], d.aviso + 0.25 + this.r.proximo() * 0.35) : null;
        const juntos = !!par && this.tentar([ataque, par]);
        if (juntos || this.tentar([ataque])) {
          for (const [i, a] of [[pronto, ataque], ...(juntos ? [[prontos[1]!, par!] as const] : [])] as const) {
            i.ataque = a;
            i.proximo = a.de + d.folego + this.r.proximo() * d.folego;
            efeitos.push({ tipo: 'aviso', ataque: a.tipo });
          }
          this.proximoAtaque = t + (voando ? d.voo.entreAtaques : d.entreAtaques);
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
    this.pista.tirarItens('jetpack');
    this.sortearItem('boss');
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

    // Nas voltas de longe ele se enfurece mais cedo.
    const furioso = b.vida < b.vidaMaxima * (this.volta < 5 ? 0.5 : 0.75);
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

    if (this.fase === 'obstaculos' && passou >= fases.obstaculos) { mudar('horda'); this.anunciar = 'horda'; this.proximoInimigo = 0.4; this.sortearItem('horda'); }
    else if (this.fase === 'horda' && passou >= fases.horda) { mudar('boss'); this.anunciar = 'boss'; this.chamarBoss(); }
    else if (this.fase === 'comemorar' && passou >= fases.comemorar && this.moedasVoando.length === 0) { mudar('cartas'); this.sortearCartas(); return; }

    // A pista nasce bem à frente, então já é criada para a fase em que será pisada.
    const antecedencia = pista.visao / velocidadeDe(e);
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

    const escudos = e.escudos, voava = e.voando, lento = e.lento, mundo = DT * ritmoDoMundo(e);
    avancar(e, this.pista, eventos, DT, this.ataques);
    if (!e.vivo || e.escudos < escudos) this.combo = 0;
    this.pegarItens(efeitos);
    this.cuidarDaMoto(efeitos);
    this.cuidarDoVoo(voava, efeitos);
    this.gastarEfeitos(lento, efeitos);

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

    this.moverInimigos(mundo, efeitos);
    this.moverBoss(mundo, efeitos);
    this.moverTiros(DT, efeitos);
    this.pegarMoedas(DT, efeitos);
  }
}
