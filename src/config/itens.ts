import { AJUSTES } from './ajustes';

/** Itens que a loja melhora. */
export type IdItem = 'jetpack' | 'ima-forte' | 'municao' | 'lenta' | 'pulso';
/** Tudo que dá para pegar no meio da corrida. */
export type IdNaPista = IdItem | 'moto' | 'coracao';
type FaseComItem = 'obstaculos' | 'horda' | 'boss';

export interface Item {
  id: IdItem;
  nome: string;
  descricao: string;
  /** Força em cada nível comprado na loja. */
  niveis: readonly number[];
  medida: string;
  unidade: string;
  /** Preço para ir do nível atual ao próximo. */
  precos: readonly number[];
}

const TEMPO = { medida: 'Dura', unidade: ' s', precos: [600, 1500, 3200, 6200] } as const;
export const ITENS: readonly Item[] = [
  { id: 'jetpack', nome: 'Jetpack', descricao: 'Voa acima da rua, com muitas moedas. Bater lá em cima derruba você, mas não acaba a corrida.', niveis: [500, 700, 900, 1200, 1500], medida: 'Distância do voo', unidade: ' m', precos: [800, 2000, 4200, 8000] },
  { id: 'ima-forte', nome: 'Ímã forte', descricao: 'Puxa as moedas das três faixas.', niveis: [8, 10, 12, 15, 18], ...TEMPO },
  { id: 'municao', nome: 'Munição infinita', descricao: 'Atire sem gastar balas e sem esperar a arma esfriar.', niveis: [5, 6, 7, 8.5, 10], ...TEMPO },
  { id: 'lenta', nome: 'Câmera lenta', descricao: 'Tudo anda na metade da velocidade, menos você.', niveis: [4, 5, 6, 7, 8], ...TEMPO },
  { id: 'pulso', nome: 'Pulso', descricao: 'Destrói todos os inimigos da tela e tira um pedaço da vida do boss.', niveis: [12, 15, 18, 21, 25], medida: 'Dano no boss', unidade: '%', precos: [800, 2000, 4200, 8000] },
];
export const NIVEL_MAXIMO_ITEM = 5;
export const itemPorId = (id: IdItem) => ITENS.find((i) => i.id === id)!;
export const forcaDoItem = (id: IdItem, nivel: number) => itemPorId(id).niveis[Math.min(NIVEL_MAXIMO_ITEM, Math.max(1, nivel)) - 1]!;
export const precoDoItem = (id: IdItem, nivel: number) => itemPorId(id).precos[nivel - 1] ?? 0;

/** Peso de cada item no sorteio. Zero: não aparece naquela fase. O jetpack tiraria a pessoa do boss. */
const PESOS: Record<IdNaPista, Record<FaseComItem, number>> = {
  'ima-forte': { obstaculos: 26, horda: 16, boss: 0 },
  municao: { obstaculos: 9, horda: 30, boss: 46 },
  jetpack: { obstaculos: 38, horda: 20, boss: 0 },
  lenta: { obstaculos: 16, horda: 14, boss: 32 },
  moto: { obstaculos: 32, horda: 24, boss: 34 },
  pulso: { obstaculos: 7, horda: 17, boss: 22 },
  coracao: { obstaculos: 4, horda: 3, boss: 0 },
};

/** Sorteia um item para a fase. O mesmo nunca vem duas vezes seguidas, e o coração só de longe e uma vez por corrida. */
export function sortearItem(sorte: number, fase: FaseComItem, distancia: number, ultimo: IdNaPista | null, jaTeveCoracao: boolean, naMoto = false): IdNaPista {
  const lista = (Object.keys(PESOS) as IdNaPista[]).filter((id) => id !== ultimo && !(id === 'moto' && naMoto) && (id !== 'coracao' || (!jaTeveCoracao && distancia >= AJUSTES.itens.coracaoDesde)));
  let alvo = sorte * lista.reduce((s, id) => s + PESOS[id][fase], 0);
  for (const id of lista) if ((alvo -= PESOS[id][fase]) < 0) return id;
  return lista[0]!;
}
