/** O que dá para pegar no meio da corrida. */
export type IdItem = 'jetpack';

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

export const ITENS: readonly Item[] = [
  { id: 'jetpack', nome: 'Jetpack', descricao: 'Aparece na pista. Voa acima de tudo, sem inimigos, com moedas pelo caminho.', niveis: [500, 700, 900, 1200, 1500], medida: 'Distância do voo', unidade: ' m', precos: [800, 2000, 4200, 8000] },
];
export const NIVEL_MAXIMO_ITEM = 5;
export const itemPorId = (id: IdItem) => ITENS.find((i) => i.id === id)!;
export const forcaDoItem = (id: IdItem, nivel: number) => itemPorId(id).niveis[Math.min(NIVEL_MAXIMO_ITEM, Math.max(1, nivel)) - 1]!;
export const precoDoItem = (id: IdItem, nivel: number) => itemPorId(id).precos[nivel - 1] ?? 0;
