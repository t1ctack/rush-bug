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

/**
 * Tudo que fica mais difícil a cada volta do ciclo (volta 0 é a primeira).
 * A velocidade para de subir perto dos 7 mil metros, na terceira volta. Dali em diante quem aperta
 * são os inimigos: mais vida, mais gente e menos pausa. O aviso de cada golpe não encolhe mais.
 */
export function dificuldade(volta: number) {
  const t = 1 - Math.exp(-volta / 3.5);
  /** Começa na quarta volta e chega perto de 1 na vigésima. */
  const longe = 1 - Math.exp(-Math.max(0, volta - 3) / 6);
  const entre = (a: number, b: number, fim = b) => a + (b - a) * t + (fim - b) * longe;
  return {
    vida: 1 + volta * 0.3 + Math.max(0, volta - 3) ** 2 * 0.09,
    vidaDoBoss: 1 + volta * 0.38 + Math.max(0, volta - 3) ** 2 * 0.07,
    /** Aviso antes de cada ataque. Encolhe, mas nunca some. */
    aviso: entre(1.05, 0.68),
    entreAtaques: entre(1.15, 0.5, 0.25),
    /** Pausa de cada inimigo entre um golpe e o próximo. */
    folego: entre(1.4, 1.4, 0.5),
    /** Chance de dois inimigos atacarem juntos. */
    dupla: 0.55 * longe,
    entreAtaquesDoBoss: entre(1.5, 0.75, 0.45),
    entreInimigos: { obstaculos: entre(8, 3.6, 1.8), horda: entre(1.9, 0.9, 0.5) },
    /** No céu os obstáculos já ocupam a pessoa: menos gente, com mais pausa. */
    voo: { entreInimigos: entre(3.4, 2, 1.3), entreAtaques: entre(2, 1.1, 0.7), maximoVivos: Math.min(4, 1 + Math.floor(volta / 2)), aperto: t },
    maximoVivos: { obstaculos: Math.min(6, 1 + Math.floor(volta / 2)), horda: Math.min(11, 3 + volta) },
  };
}
