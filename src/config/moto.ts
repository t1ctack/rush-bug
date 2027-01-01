/** Segundos em cima da moto em cada nível da bateria. */
const DURACAO = [15, 18, 21, 25, 30] as const;
export const NIVEL_MAXIMO_MOTO = DURACAO.length;
export const duracaoDaMoto = (nivel: number) => DURACAO[Math.min(NIVEL_MAXIMO_MOTO, Math.max(1, nivel)) - 1]!;
/** Preço para ir do nível atual ao próximo. */
export const precoDaMoto = (nivel: number) => [0, 700, 1700, 3600, 7000][nivel] ?? 0;
/** Em cima dela, cada moeda da pista vale isto. */
export const MOEDAS_NA_MOTO = 2;
