/**
 * Preços medidos com o robô. Na primeira volta, um jogador fraco junta perto de 90 moedas,
 * um médio 145 e um bom 175. Um coração sai por umas duas voltas.
 */
export const CORACOES = {
  /** Presente de quem começa. */
  iniciais: 10,
  pacotes: [{ quantos: 1, preco: 300 }, { quantos: 5, preco: 1350 }] as const,
};

/** Trocar de apelido é a compra mais cara do jogo, para o nome no ranking não ficar mudando. O primeiro é de graça. */
export const PRECO_DO_APELIDO = 20_000;

/** Cada voo gasta uma. Metade a mais que o coração. */
export const MOTOS = {
  iniciais: 3,
  pacotes: [{ quantos: 1, preco: 450 }, { quantos: 5, preco: 2000 }] as const,
};
