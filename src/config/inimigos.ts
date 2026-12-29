export type TipoInimigo = 'drone' | 'cursor' | 'monitor';

export interface FichaInimigo {
  vida: number;
  moedas: number;
  raio: number;
  /** Segundos em cena antes de ir embora. */
  permanencia: number;
}

/** Nomes e aparência provisórios. */
export const INIMIGOS: Record<TipoInimigo, FichaInimigo> = {
  /** Mira numa faixa e atira. Dá para trocar de faixa ou deslizar por baixo. */
  drone: { vida: 2, moedas: 3, raio: 1.1, permanencia: 11 },
  /** Marca uma faixa e se joga nela. */
  cursor: { vida: 1.5, moedas: 3, raio: 1.15, permanencia: 8 },
  /** Varre as três faixas: rasteiro (pule) ou alto (deslize). */
  monitor: { vida: 3.5, moedas: 5, raio: 1.3, permanencia: 13 },
};

export const BOSS = { vida: 19, moedasAoMatar: 45, moedasAoSobreviver: 12, raio: 3.2 };

/** Tudo que fica mais difícil a cada volta do ciclo (volta 0 é a primeira). */
export function dificuldade(volta: number) {
  const t = 1 - Math.exp(-volta / 3.5);
  const entre = (a: number, b: number) => a + (b - a) * t;
  return {
    vida: 1 + volta * 0.3,
    vidaDoBoss: 1 + volta * 0.38,
    /** Aviso antes de cada ataque. Encolhe, mas nunca some. */
    aviso: entre(1.05, 0.68),
    entreAtaques: entre(1.15, 0.5),
    entreAtaquesDoBoss: entre(1.5, 0.75),
    entreInimigos: { obstaculos: entre(8, 3.6), horda: entre(1.9, 0.9) },
    maximoVivos: { obstaculos: Math.min(3, 1 + Math.floor(volta / 2)), horda: Math.min(7, 3 + volta) },
  };
}
