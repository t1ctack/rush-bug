import { AJUSTES } from './ajustes';
import { ARMAS, NIVEL_MAXIMO, precoDaArma } from './armas';
import { CARTAS, NIVEL_MAXIMO_CARTA, precoDaCarta } from './cartas';
import { ITENS, NIVEL_MAXIMO_ITEM, precoDoItem } from './itens';
import { CORACOES, MOTOS } from './loja';
import { NIVEL_MAXIMO_MOTO, precoDaMoto } from './moto';
import { PERSONAGENS, precoDoResgate } from './personagens';

/**
 * O que é possível numa corrida. O robô perfeito, sem morrer, faz 26 m/s, 0,53 inimigo por segundo
 * e 0,24 moeda por metro; os limites ficam acima disso. O servidor recusa o que passar deles
 * (firebase/regras.ts).
 */
export const LIMITES = {
  corrida: { metrosPorSegundo: 30, metrosDeFolga: 50, inimigosPorSegundo: 1.5, inimigosDeFolga: 10, segundosPorBoss: 55, moedasPorMetro: 0.8, moedasDeFolga: 60, segundosMaximos: 4 * 3600, coracoes: 1, metrosParaCoracao: AJUSTES.itens.coracaoDesde },
  /** Uma conta não pode ter corrido por mais tempo do que ela existe. */
  segundosDeFolga: 60,
  /** Tudo que um progresso local pode valer ao virar conta. Acima disso, começa do zero. */
  transferenciaMaxima: 100_000,
  apelido: { minimo: 3, maximo: 16 },
  pagina: 20,
  /** Posição no ranking só é contada até aqui, para não gastar a cota de leituras. */
  posicaoMaxima: 100,
} as const;

/** Só letras sem acento, números e _: assim ninguém imita o apelido de outro com letra parecida. */
export const PADRAO_DO_APELIDO = `^[A-Za-z0-9_]{${LIMITES.apelido.minimo},${LIMITES.apelido.maximo}}$`;
export const apelidoValido = (a: string) => new RegExp(PADRAO_DO_APELIDO).test(a);

export interface Corrida { id: string; personagem: string; distancia: number; duracao: number; mortes: number; bosses: number; bossesFugidos: number; moedas: number; /** Achados na pista. */ coracoes?: number }

export function corridaPossivel(c: Corrida): boolean {
  const l = LIMITES.corrida, inteiro = (v: number) => Number.isInteger(v) && v >= 0;
  const coracoes = c.coracoes ?? 0;
  return [c.distancia, c.duracao, c.mortes, c.bosses, c.bossesFugidos, c.moedas, coracoes].every(inteiro) && c.duracao >= 1 && c.duracao <= l.segundosMaximos
    && c.distancia <= c.duracao * l.metrosPorSegundo + l.metrosDeFolga
    && c.mortes <= c.duracao * l.inimigosPorSegundo + l.inimigosDeFolga
    && (c.bosses + c.bossesFugidos) * l.segundosPorBoss <= c.duracao
    && c.moedas <= c.distancia * l.moedasPorMetro + l.moedasDeFolga
    && (coracoes === 0 || (coracoes <= l.coracoes && c.distancia >= l.metrosParaCoracao));
}

/** Quanto custou chegar a cada nível: posição = nível. */
const soma = (n: number, preco: (nivel: number) => number) => Array.from({ length: n + 1 }, (_, nivel) => Array.from({ length: nivel }, (_, i) => preco(i)).reduce((a, b) => a + b, 0));
const menorPreco = (l: { pacotes: readonly { quantos: number; preco: number }[] }) => Math.min(...l.pacotes.map((p) => p.preco / p.quantos));

/** Tabela de preços que vai para o servidor. Sai daqui, então loja e regras nunca discordam. */
export const CUSTOS = {
  armas: Object.fromEntries(ARMAS.map((a) => [a.id, soma(NIVEL_MAXIMO, (n) => (n === 0 ? a.preco : precoDaArma(a.id, n)))])),
  carta: soma(NIVEL_MAXIMO_CARTA, (n) => (n === 0 ? 0 : precoDaCarta(n))),
  moto: soma(NIVEL_MAXIMO_MOTO, (n) => (n === 0 ? 0 : precoDaMoto(n))),
  itens: Object.fromEntries(ITENS.map((i) => [i.id, soma(NIVEL_MAXIMO_ITEM, (n) => (n === 0 ? 0 : precoDoItem(i.id, n)))])),
  personagens: Object.fromEntries(PERSONAGENS.map((p) => [p.id, precoDoResgate(p.id).moedas])),
  /** O primeiro personagem é de graça. */
  brinde: Math.max(...PERSONAGENS.filter((p) => p.inicial).map((p) => precoDoResgate(p.id).moedas)),
  coracao: menorPreco(CORACOES),
  motoEmEstoque: menorPreco(MOTOS),
};

/** Quanto uma corrida soma ao que a conta já ganhou: as moedas e o valor do coração achado. */
export const ganhoDe = (c: Corrida) => c.moedas + (c.coracoes ?? 0) * CUSTOS.coracao;

interface Bens { moedas: number; coracoes: number; motos: number; moto: number; armas: Record<string, number>; cartas: Record<string, number>; itens?: Record<string, number>; personagens: Record<string, boolean> }
/** Tudo que a pessoa tem, em moedas. Nunca pode passar do que ela ganhou correndo. */
export function patrimonio(p: Bens): number {
  const total = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  const gente = total(Object.fromEntries(PERSONAGENS.map((c) => [c.id, p.personagens[c.id] ? CUSTOS.personagens[c.id]! : 0])));
  return p.moedas + Math.max(0, gente - CUSTOS.brinde) + CUSTOS.moto[p.moto]!
    + total(Object.fromEntries(ARMAS.map((a) => [a.id, CUSTOS.armas[a.id]![p.armas[a.id]!]!])))
    + total(Object.fromEntries(CARTAS.map((c) => [c.id, CUSTOS.carta[p.cartas[c.id]!]!])))
    + total(Object.fromEntries(ITENS.map((i) => [i.id, CUSTOS.itens[i.id]![p.itens?.[i.id] ?? 1]!])))
    + Math.max(0, p.coracoes - CORACOES.iniciais) * CUSTOS.coracao + Math.max(0, p.motos - MOTOS.iniciais) * CUSTOS.motoEmEstoque;
}
