import { ARMAS, NIVEL_MAXIMO, precoDaArma, type IdArma } from '../config/armas';
import { CARTAS, NIVEL_MAXIMO_CARTA, precoDaCarta, type IdCarta } from '../config/cartas';
import { CORACOES } from '../config/loja';
import { NIVEL_MAXIMO_MOTO, precoDaMoto } from '../config/moto';
import { PERSONAGENS, type IdPersonagem } from '../config/personagens';

export interface Recorde { distancia: number; mortes: number; bosses: number }

export interface Progresso {
  versao: 1;
  moedas: number;
  coracoes: number;
  personagem: IdPersonagem;
  arma: IdArma;
  /** Nível de cada arma. 0 = ainda não comprou. */
  armas: Record<IdArma, number>;
  cartas: Record<IdCarta, number>;
  /** Nível da bateria da moto. */
  moto: number;
  recorde: Recorde;
}

const CHAVE = 'rushbug:progresso';

export function progressoInicial(): Progresso {
  return {
    versao: 1, moedas: 0, coracoes: CORACOES.iniciais, personagem: 'menino', arma: 'pistola',
    armas: { pistola: 1, rajada: 0, canhao: 0 },
    cartas: Object.fromEntries(CARTAS.map((c) => [c.id, 1])) as Record<IdCarta, number>,
    moto: 1,
    recorde: { distancia: 0, mortes: 0, bosses: 0 },
  };
}

const inteiro = (v: unknown, min: number, max: number, padrao: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : padrao;

/** Lê o que estiver salvo e conserta o que faltar ou vier estranho. */
export function interpretar(texto: string | null): Progresso {
  const p = progressoInicial();
  let s: Partial<Progresso>;
  try { s = JSON.parse(texto ?? '{}') as Partial<Progresso>; } catch { return p; }
  if (typeof s !== 'object' || s === null) return p;
  p.moedas = inteiro(s.moedas, 0, 9_999_999, p.moedas);
  p.coracoes = inteiro(s.coracoes, 0, 9_999_999, p.coracoes);
  for (const a of ARMAS) p.armas[a.id] = inteiro(s.armas?.[a.id], a.preco === 0 ? 1 : 0, NIVEL_MAXIMO, p.armas[a.id]);
  for (const c of CARTAS) p.cartas[c.id] = inteiro(s.cartas?.[c.id], 1, NIVEL_MAXIMO_CARTA, 1);
  p.moto = inteiro(s.moto, 1, NIVEL_MAXIMO_MOTO, 1);
  if (PERSONAGENS.some((x) => x.id === s.personagem)) p.personagem = s.personagem!;
  if (s.arma && p.armas[s.arma] > 0) p.arma = s.arma;
  for (const k of ['distancia', 'mortes', 'bosses'] as const) p.recorde[k] = inteiro(s.recorde?.[k], 0, 99_999_999, 0);
  return p;
}

export function ler(): Progresso {
  try { return interpretar(localStorage.getItem(CHAVE)); } catch { return progressoInicial(); }
}
export function salvar(p: Progresso): void {
  try { localStorage.setItem(CHAVE, JSON.stringify(p)); } catch { /* sem armazenamento: vale só nesta visita */ }
}

/** Toda compra passa por aqui: ou paga e recebe, ou nada muda. */
function pagar(p: Progresso, preco: number): boolean {
  if (preco <= 0 || p.moedas < preco) return false;
  p.moedas -= preco;
  return true;
}

export function comprarArma(p: Progresso, id: IdArma): boolean {
  const nivel = p.armas[id];
  if (nivel >= NIVEL_MAXIMO) return false;
  if (!pagar(p, nivel === 0 ? ARMAS.find((a) => a.id === id)!.preco : precoDaArma(id, nivel))) return false;
  p.armas[id]++;
  if (nivel === 0) p.arma = id;
  return true;
}
export function melhorarCarta(p: Progresso, id: IdCarta): boolean {
  if (p.cartas[id] >= NIVEL_MAXIMO_CARTA || !pagar(p, precoDaCarta(p.cartas[id]))) return false;
  p.cartas[id]++;
  return true;
}
export function melhorarMoto(p: Progresso): boolean {
  if (p.moto >= NIVEL_MAXIMO_MOTO || !pagar(p, precoDaMoto(p.moto))) return false;
  p.moto++;
  return true;
}
export function comprarCoracoes(p: Progresso, i: number): boolean {
  const pacote = CORACOES.pacotes[i];
  if (!pacote || !pagar(p, pacote.preco)) return false;
  p.coracoes += pacote.quantos;
  return true;
}
export function gastarCoracoes(p: Progresso, quantos: number): boolean {
  if (p.coracoes < quantos) return false;
  p.coracoes -= quantos;
  return true;
}
