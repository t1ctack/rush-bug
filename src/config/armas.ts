export type IdArma = 'pistola' | 'rajada' | 'canhao';

export interface Arma {
  id: IdArma;
  nome: string;
  descricao: string;
  /** 0 = já vem com o jogador. */
  preco: number;
  dano: number;
  pente: number;
  /** Segundos parada depois de esvaziar o pente. */
  resfriamento: number;
  /** Tempo mínimo entre dois tiros. */
  intervalo: number;
  /** Segurar o botão continua atirando até o pente acabar. */
  automatica: boolean;
  /** Raio da explosão em metros. */
  area: number;
  /** Segundos que o inimigo acertado fica sem atacar. Também cancela o golpe que ele preparava. */
  atordoa: number;
  /** Multiplica o dano no boss. */
  contraBoss: number;
  vantagem: string;
  desvantagem: string;
}

export const ARMAS: readonly Arma[] = [
  { id: 'pistola', nome: 'Pistola', descricao: 'Um tiro por clique. A arma de quem quer ir longe.', preco: 0, dano: 1.15, pente: 9, resfriamento: 2.1, intervalo: 0.15, automatica: false, area: 0, atordoa: 1.6, contraBoss: 0.9,
    vantagem: 'Trava o inimigo: cancela o golpe que ele preparava.', desvantagem: 'Acerta um inimigo por vez.' },
  { id: 'rajada', nome: 'Rajada', descricao: 'Segure para disparar sem parar até o pente acabar.', preco: 2800, dano: 0.48, pente: 26, resfriamento: 3.6, intervalo: 0.085, automatica: true, area: 0, atordoa: 0, contraBoss: 2,
    vantagem: 'Destrói o boss: o dobro do dano nele.', desvantagem: 'Demora para esfriar e não trava ninguém.' },
  { id: 'canhao', nome: 'Canhão', descricao: 'Poucos tiros, e cada um explode.', preco: 7000, dano: 4, pente: 3, resfriamento: 3.3, intervalo: 0.42, automatica: false, area: 6, atordoa: 0, contraBoss: 0.5,
    vantagem: 'Limpa a horda: a explosão pega quem está perto.', desvantagem: 'Só três tiros, e só metade do dano no boss.' },
];

export const NIVEL_MAXIMO = 5;
/** Preço para ir do nível atual ao próximo. Armas melhores custam mais para melhorar. */
const FATOR: Record<IdArma, number> = { pistola: 1, rajada: 1.5, canhao: 2 };
export const precoDaArma = (id: IdArma, nivel: number) => ([0, 600, 1500, 3200, 6000][nivel] ?? 0) * FATOR[id];

export function armaNoNivel(id: IdArma, nivel: number): Arma {
  const a = ARMAS.find((x) => x.id === id)!;
  const n = nivel - 1;
  return { ...a, dano: a.dano * (1 + n * 0.18), pente: Math.round(a.pente * (1 + n * 0.1)), resfriamento: a.resfriamento * (1 - n * 0.06), atordoa: a.atordoa * (1 + n * 0.15) };
}
