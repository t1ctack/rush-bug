export type IdArma = 'pistola' | 'rajada' | 'canhao';

export interface Arma {
  id: IdArma;
  nome: string;
  descricao: string;
  /** 0 = já vem com o jogador. */
  preco: number;
  dano: number;
  pente: number;
  recarga: number;
  /** Tempo mínimo entre dois tiros. */
  intervalo: number;
  /** Segurar o botão continua atirando até o pente acabar. */
  automatica: boolean;
  /** Raio da explosão em metros. */
  area: number;
}

export const ARMAS: readonly Arma[] = [
  { id: 'pistola', nome: 'Pistola', descricao: 'Um tiro por clique. Precisa e sempre à mão.', preco: 0, dano: 1, pente: 9, recarga: 1.1, intervalo: 0.15, automatica: false, area: 0 },
  { id: 'rajada', nome: 'Rajada', descricao: 'Segure para disparar sem parar até o pente acabar.', preco: 450, dano: 0.55, pente: 26, recarga: 1.6, intervalo: 0.085, automatica: true, area: 0 },
  { id: 'canhao', nome: 'Canhão', descricao: 'Poucos tiros, mas cada um explode e atinge quem está perto.', preco: 900, dano: 3.4, pente: 3, recarga: 1.7, intervalo: 0.42, automatica: false, area: 4.2 },
];

export const NIVEL_MAXIMO = 5;
/** Preço para ir do nível atual ao próximo. */
export const precoDaArma = (nivel: number) => [0, 120, 240, 420, 680][nivel] ?? 0;

export function armaNoNivel(id: IdArma, nivel: number): Arma {
  const a = ARMAS.find((x) => x.id === id)!;
  const n = nivel - 1;
  return { ...a, dano: a.dano * (1 + n * 0.18), pente: Math.round(a.pente * (1 + n * 0.1)), recarga: a.recarga * (1 - n * 0.06) };
}
