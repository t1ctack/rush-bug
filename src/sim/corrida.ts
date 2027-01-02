import { AJUSTES } from '../config/ajustes';
import { Pista, type Faixa, type Obstaculo } from './pista';
import { misturar, progresso, velocidadeEm } from './velocidade';

export type Acao = 'esquerda' | 'direita' | 'pular' | 'abaixar';
export type Evento = 'trocou' | 'borda' | 'pulou' | 'pousou' | 'deslizou' | 'tropecou' | 'raspou' | 'escudo' | 'renasceu' | 'morreu' | 'subiu' | 'desceu' | 'moto-quebrou' | 'caiu';
export type Causa = 'batida' | 'alcancado' | 'ataque';

/**
 * Um ataque a caminho, em termos simples: quando acerta, quais faixas e entre quais alturas.
 * Tiro, mergulho, laser e golpe de boss usam o mesmo formato.
 */
export interface Perigo {
  de: number;
  ate: number;
  faixas: readonly [boolean, boolean, boolean];
  y0: number;
  y1: number;
  cancelado: boolean;
  /** Na busca por saída, não vale escapar pela fresta entre duas faixas. */
  semFresta?: boolean;
}

/** Só dados: dá para copiar, testar e simular sem abrir o jogo. */
export interface Estado {
  tempo: number;
  distancia: number;
  faixa: Faixa;
  x: number;
  y: number;
  vy: number;
  noChao: boolean;
  /** Altura do piso logo abaixo: 0 na pista, mais alto numa rampa ou plataforma. */
  piso: number;
  /** Tempo que ainda resta para pular depois de sair de uma beirada. */
  beirada: number;
  deslize: number;
  memoriaDoPulo: number;
  deslizarAoPousar: boolean;
  tropeco: number;
  /** Segundos em que nada acerta o jogador. */
  protegido: number;
  /** Em cima da moto: a próxima batida quebra a moto, não a pessoa. */
  moto: boolean;
  /** No salto da moto, do pulo até o pouso. */
  salto: boolean;
  /** Segundos planando neste salto. */
  planando: number;
  /** No jetpack: a altura vai de 0 a 2 e o chão deixa de importar. */
  voando: boolean;
  nivel: number;
  /** Segundos de câmera lenta que ainda restam. */
  lento: number;
  /** Segundos sem levar dano depois de renascer. */
  folga: number;
  /** Cargas do escudo e renascimentos dados por cartas. */
  escudos: number;
  extras: number;
  vivo: boolean;
  causa: Causa | null;
  /** Primeiro obstáculo que ainda importa (evita percorrer a pista toda). */
  indice: number;
}

export const DT = 1 / AJUSTES.passosPorSegundo;

export function estadoInicial(): Estado {
  return {
    tempo: 0, distancia: 0, faixa: 0, x: 0, y: 0, vy: 0, noChao: true, piso: 0, beirada: 0, deslize: 0, memoriaDoPulo: 0,
    deslizarAoPousar: false, tropeco: 0, protegido: 0, moto: false, salto: false, planando: 0, voando: false, nivel: 1, lento: 0, folga: AJUSTES.protecao.renascer, escudos: 0, extras: 0, vivo: true, causa: null, indice: 0,
  };
}

/** Metros por segundo agora, na rua ou no céu. */
export const velocidadeDe = (e: Estado) => (e.voando ? Math.max(AJUSTES.voo.velocidade, velocidadeEm(e.distancia)) : velocidadeEm(e.distancia));

/** Quanto o mundo anda para cada segundo da pessoa. */
export const ritmoDoMundo = (e: Estado) => (e.lento > 0 ? AJUSTES.itens.mundoLento : 1);

const xDaFaixa = (f: number) => f * AJUSTES.faixa.largura;
const ALCANCE_LATERAL = AJUSTES.corpo.meiaLargura + AJUSTES.obstaculo.meiaLargura;

/** Altura de quem está embaixo dos pés. Só conta o que dá para pisar a partir da altura atual. */
function pisoEm(e: Estado, pista: Pista): number {
  const { altura, degrau } = AJUSTES.obstaculo.plataforma;
  let piso = 0;
  for (let i = e.indice; i < pista.obstaculos.length; i++) {
    const o = pista.obstaculos[i]!;
    if (o.inicio > e.distancia + AJUSTES.corpo.meiaProfundidade) break;
    if ((o.tipo !== 'rampa' && o.tipo !== 'plataforma') || o.fim < e.distancia) continue;
    if (Math.abs(e.x - xDaFaixa(o.faixa)) >= ALCANCE_LATERAL - 0.1) continue;
    const topo = alturaDe(o, e.distancia);
    if (e.y >= topo - degrau) piso = Math.max(piso, Math.min(topo, altura));
  }
  return piso;
}

/** Altura do obstáculo no ponto em que o jogador está. */
function alturaDe(o: Obstaculo, distancia: number): number {
  const { altura } = AJUSTES.obstaculo.plataforma;
  return o.tipo === 'rampa' ? altura * Math.min(1, Math.max(0, (distancia - o.inicio) / (o.fim - o.inicio))) : altura;
}

function pular(e: Estado, eventos: Evento[]): void {
  const { altura, duracaoNoInicio, duracaoNoMaximo } = AJUSTES.pulo, { salto } = AJUSTES;
  e.salto = e.moto;
  e.planando = 0;
  e.vy = e.salto ? (4 * salto.altura) / salto.duracao : (4 * altura) / misturar(duracaoNoInicio, duracaoNoMaximo, progresso(e.distancia));
  e.noChao = false;
  e.beirada = 0;
  e.deslize = 0;
  e.memoriaDoPulo = 0;
  e.deslizarAoPousar = false;
  eventos.push('pulou');
}

function deslizar(e: Estado, eventos: Evento[]): void {
  e.deslize = AJUSTES.deslize.duracao;
  e.deslizarAoPousar = false;
  eventos.push('deslizou');
}

const GRAVIDADE_DO_SALTO = (8 * AJUSTES.salto.altura) / AJUSTES.salto.duracao ** 2;

/** Descendo agora, a moto cairia em cima de um obstáculo ou no meio de um golpe? */
function semPouso(e: Estado, pista: Pista, perigos: readonly Perigo[]): boolean {
  const mz = AJUSTES.corpo.meiaProfundidade, ritmo = ritmoDoMundo(e);
  const { livre, mergulho, folga } = AJUSTES.salto, vy = e.y === livre ? -mergulho : e.vy;
  const queda = (vy + Math.sqrt(vy * vy + 2 * GRAVIDADE_DO_SALTO * e.y)) / GRAVIDADE_DO_SALTO + Math.max(folga.minima, folga.ideal - e.planando * folga.pressa);
  const ate = e.distancia + velocidadeDe(e) * ritmo * queda + mz;
  const embaixo = (f: number) => f === e.faixa || Math.abs(e.x - xDaFaixa(f)) < ALCANCE_LATERAL;
  if (perigos.some((p) => !p.cancelado && p.de <= e.tempo + queda * ritmo && p.ate >= e.tempo && p.faixas.some((sim, i) => sim && embaixo(i - 1)))) return true;
  for (let i = e.indice; i < pista.obstaculos.length; i++) {
    const o = pista.obstaculos[i]!;
    if (o.inicio > ate) return false;
    if (o.fim < e.distancia - mz - 0.5 || o.tipo === 'rampa' || !embaixo(o.faixa)) continue;
    // Em cima de uma plataforma dá para pousar. O que não pode é dar de frente com ela.
    if (o.tipo !== 'plataforma' || (o.inicio <= e.distancia + mz && e.y < AJUSTES.obstaculo.plataforma.altura - AJUSTES.obstaculo.plataforma.degrau) || (o.inicio > e.distancia + mz && !pista.obstaculos.some((r) => r.tipo === 'rampa' && r.faixa === o.faixa && r.fim === o.inicio))) return true;
  }
  return false;
}

/** Está embaixo de um obstáculo alto? Então não dá para levantar ainda. */
function debaixoDeAlgo(e: Estado, pista: Pista): boolean {
  const mz = AJUSTES.corpo.meiaProfundidade;
  for (let i = e.indice; i < pista.obstaculos.length; i++) {
    const o = pista.obstaculos[i]!;
    if (o.inicio > e.distancia + mz) return false;
    if (o.tipo === 'alto' && o.fim > e.distancia - mz && Math.abs(e.x - xDaFaixa(o.faixa)) < ALCANCE_LATERAL) return true;
  }
  return false;
}

export function agir(e: Estado, acao: Acao, pista: Pista, eventos: Evento[]): void {
  if (!e.vivo) return;
  if (e.voando && (acao === 'pular' || acao === 'abaixar')) {
    const novo = e.nivel + (acao === 'pular' ? 1 : -1);
    if (novo < 0 || novo > 2) eventos.push('borda');
    else { e.nivel = novo; eventos.push(acao === 'pular' ? 'subiu' : 'desceu'); }
    return;
  }
  switch (acao) {
    case 'esquerda':
    case 'direita': {
      const nova = e.faixa + (acao === 'esquerda' ? -1 : 1);
      if (nova < -1 || nova > 1) { eventos.push('borda'); return; }
      e.faixa = nova as Faixa;
      eventos.push('trocou');
      return;
    }
    case 'pular':
      if ((e.noChao || e.beirada > 0) && !(e.deslize > 0 && debaixoDeAlgo(e, pista))) pular(e, eventos);
      else e.memoriaDoPulo = AJUSTES.pulo.memoria;
      return;
    case 'abaixar':
      e.memoriaDoPulo = 0;
      if (e.noChao) deslizar(e, eventos);
      else { e.vy = -AJUSTES.pulo.quedaRapida; e.deslizarAoPousar = true; }
  }
}

function morrer(e: Estado, causa: Causa, eventos: Evento[]): void {
  if (e.moto) {
    e.moto = e.salto = false;
    e.tropeco = 0;
    e.protegido = AJUSTES.protecao.moto;
    eventos.push('moto-quebrou');
    return;
  }
  if (e.escudos > 0) {
    e.escudos--;
    e.protegido = AJUSTES.protecao.escudo;
    eventos.push('escudo');
    return;
  }
  if (e.extras > 0) {
    e.extras--;
    e.protegido = e.folga;
    eventos.push('renasceu');
    return;
  }
  e.vivo = false;
  e.causa = causa;
  eventos.push('morreu');
}

function tropecar(e: Estado, o: Obstaculo, eventos: Evento[]): void {
  const lado = Math.sign(e.x - xDaFaixa(o.faixa)) || 1;
  e.faixa = Math.max(-1, Math.min(1, o.faixa + lado)) as Faixa;
  if (e.tropeco > 0) { morrer(e, 'alcancado', eventos); return; }
  e.tropeco = AJUSTES.tropeco.recuperacao;
  eventos.push('tropecou');
}

/** O jetpack acabou ou bateu: a pessoa cai de volta na corrida, protegida. */
export function descerDoCeu(e: Estado, protegido: number = AJUSTES.protecao.pouso): void {
  Object.assign(e, { voando: false, salto: false, noChao: false, vy: 0, deslize: 0, memoriaDoPulo: 0, deslizarAoPousar: false, beirada: 0, tropeco: 0, protegido });
}

function voar(e: Estado, pista: Pista, eventos: Evento[], dt: number, antes: number, perigos: readonly Perigo[]): void {
  const { voo, faixa, corpo } = AJUSTES;
  const alvo = voo.altitude + e.nivel * voo.alturaDoNivel;
  const passo = (e.y < voo.altitude - 0.5 ? voo.subida : voo.alturaDoNivel / voo.tempoDeNivel) * dt;
  e.y = Math.abs(alvo - e.y) <= passo ? alvo : e.y + Math.sign(alvo - e.y) * passo;
  e.piso = voo.altitude;
  e.noChao = false;
  // Subindo da rua, ainda não há em que bater.
  if (e.protegido > 0 || e.y < voo.altitude - 0.5) return;

  const y0 = e.y - voo.altitude, y1 = y0 + voo.corpo;
  const naFaixa = (faixas: readonly boolean[], alcance: number) => faixas.some((sim, i) => sim && Math.abs(e.x - xDaFaixa(i - 1)) < faixa.largura * alcance);
  let bateu = perigos.some((p) => !p.cancelado && e.tempo >= p.de && e.tempo <= p.ate && y0 < p.y1 && y1 > p.y0 && naFaixa(p.faixas, p.semFresta ? 0.55 : 0.42));
  for (const o of pista.ceu) {
    if (bateu) break;
    if (o.inicio >= e.distancia + corpo.meiaProfundidade || o.fim <= antes - corpo.meiaProfundidade) continue;
    bateu = naFaixa(o.faixas, 0.45) && o.niveis.some((sim, n) => sim && y0 < n * voo.alturaDoNivel + voo.corpo + 0.15 && y1 > n * voo.alturaDoNivel - 0.15);
  }
  if (bateu) { descerDoCeu(e, AJUSTES.protecao.queda); eventos.push('caiu'); }
}

export function avancar(e: Estado, pista: Pista, eventos: Evento[], dt = DT, perigos: readonly Perigo[] = []): void {
  if (!e.vivo) return;
  const { faixa, corpo, pulo, obstaculo, perdao } = AJUSTES;

  // Na câmera lenta, o relógio e a rua andam devagar; pulo, troca de faixa e deslize seguem normais.
  const mundo = dt * ritmoDoMundo(e);
  e.tempo += mundo;
  e.lento = Math.max(0, e.lento - dt);
  e.tropeco = Math.max(0, e.tropeco - dt);
  e.protegido = Math.max(0, e.protegido - dt);
  e.memoriaDoPulo = Math.max(0, e.memoriaDoPulo - dt);
  e.beirada = Math.max(0, e.beirada - dt);

  const antes = e.distancia;
  const xAntes = e.x;
  e.distancia += velocidadeDe(e) * mundo;

  const alvo = xDaFaixa(e.faixa);
  const maximo = (faixa.largura / faixa.tempoDeTroca) * dt;
  const falta = alvo - e.x;
  e.x = Math.abs(falta) <= maximo ? alvo : e.x + Math.sign(falta) * maximo;

  if (e.voando) { voar(e, pista, eventos, dt, antes, perigos); return; }

  e.piso = pisoEm(e, pista);
  if (e.noChao) {
    if (e.piso >= e.y - 0.12) e.y = e.piso;
    else { e.noChao = false; e.vy = 0; e.beirada = AJUSTES.pulo.beirada; }
  }

  if (!e.noChao) {
    const duracao = misturar(pulo.duracaoNoInicio, pulo.duracaoNoMaximo, progresso(e.distancia));
    const { livre, mergulho, retomada } = AJUSTES.salto, alto = e.y;
    if (e.salto && alto === livre) e.vy = -mergulho;
    e.vy -= (e.salto ? GRAVIDADE_DO_SALTO : (8 * pulo.altura) / (duracao * duracao)) * dt;
    e.y += e.vy * dt;
    // Sem lugar para pousar, plana. Se o lugar sumiu no meio da descida (trocou de faixa, veio um golpe), volta a subir.
    if (e.salto && e.vy <= 0 && e.y < livre && semPouso(e, pista, perigos)) { e.y = Math.min(livre, alto + retomada * dt); e.vy = 0; e.planando += dt; }
    if (e.y <= e.piso && e.vy <= 0) {
      e.y = e.piso;
      e.vy = 0;
      e.noChao = true;
      e.salto = false;
      eventos.push('pousou');
      if (e.deslizarAoPousar) deslizar(e, eventos);
      else if (e.memoriaDoPulo > 0) pular(e, eventos);
    }
  } else if (e.deslize > 0) {
    e.deslize -= dt;
    if (e.deslize <= 0) e.deslize = debaixoDeAlgo(e, pista) ? dt : 0;
    if (e.memoriaDoPulo > 0 && !debaixoDeAlgo(e, pista)) pular(e, eventos);
  }

  // Colisões
  const mz = corpo.meiaProfundidade;
  const lista = pista.obstaculos;
  while (e.indice < lista.length && lista[e.indice]!.inicio + obstaculo.longo.maximo + 2 < e.distancia) e.indice++;

  const topo = e.y + (e.deslize > 0 ? corpo.alturaDeslizando : corpo.alturaEmPe);
  // Subindo, a moto também não bate: vale apertar em cima da hora.
  if (e.protegido > 0 || (e.salto && (e.vy >= 0 || e.y >= AJUSTES.salto.livre))) return;
  for (const p of perigos) {
    if (p.cancelado || e.tempo < p.de || e.tempo > p.ate || e.y - e.piso >= p.y1 || topo - e.piso <= p.y0) continue;
    for (let f = -1; f <= 1; f++) {
      if (p.faixas[f + 1] && Math.abs(e.x - xDaFaixa(f)) < faixa.largura * (p.semFresta ? 0.55 : 0.42)) { morrer(e, 'ataque', eventos); return; }
    }
  }

  for (let i = e.indice; i < lista.length; i++) {
    const o = lista[i]!;
    if (o.inicio >= e.distancia + mz) break;
    if (o.fim <= antes - mz) continue;

    const centro = xDaFaixa(o.faixa);
    const entrou = ALCANCE_LATERAL - Math.abs(e.x - centro);
    if (entrou <= 0) continue;
    if (o.tipo === 'baixo' && e.y >= obstaculo.baixo.altura) continue;
    if (o.tipo === 'alto' && topo <= obstaculo.alto.vao) continue;
    if (e.salto && ((o.tipo === 'alto' && e.y >= obstaculo.alto.topo) || (o.tipo === 'bloco' && e.y >= obstaculo.bloco.altura))) continue;

    if ((o.tipo === 'rampa' || o.tipo === 'plataforma') && e.y >= alturaDe(o, e.distancia) - obstaculo.plataforma.degrau) continue;

    const entrouAntes = ALCANCE_LATERAL - Math.abs(xAntes - centro);
    const saindo = Math.abs(alvo - centro) > Math.abs(e.x - centro);
    const estavaAoLado = o.inicio < antes + mz;

    if (!estavaAoLado) {
      if (saindo && entrou < perdao.saindo) eventos.push('raspou');
      else if (!saindo && Math.abs(alvo - e.x) > 0 && entrou < perdao.entrando) tropecar(e, o, eventos);
      else morrer(e, 'batida', eventos);
    } else if (!saindo && (entrouAntes <= 0 || (entrou > entrouAntes && entrou > perdao.saindo))) {
      tropecar(e, o, eventos);
    }
    if (!e.vivo || e.protegido > 0) return;
  }
}
