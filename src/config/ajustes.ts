/**
 * Todos os números de balanceamento da corrida ficam aqui.
 * Distâncias em metros, tempos em segundos.
 */
export const AJUSTES = {
  /** Passos da simulação por segundo. Fixo: o mesmo seed dá sempre a mesma corrida. */
  passosPorSegundo: 120,

  velocidade: {
    inicial: 14,
    maxima: 30,
    /** Quanto maior, mais demora para chegar perto da máxima. */
    distanciaDeSubida: 1500,
  },

  faixa: {
    largura: 2.3,
    tempoDeTroca: 0.15,
  },

  pulo: {
    altura: 1.75,
    duracaoNoInicio: 0.62,
    duracaoNoMaximo: 0.52,
    /** Apertou um pouco antes de pousar? O pulo sai no pouso. */
    memoria: 0.16,
    /** Descer no ar puxa o boneco para o chão com esta velocidade. */
    quedaRapida: 30,
  },

  deslize: { duracao: 0.6 },

  corpo: { meiaLargura: 0.32, meiaProfundidade: 0.3, alturaEmPe: 1.75, alturaDeslizando: 0.75 },

  obstaculo: {
    meiaLargura: 0.95,
    baixo: { altura: 0.7, comprimento: 0.5 },
    alto: { vao: 1.05, comprimento: 0.8 },
    bloco: { altura: 3, comprimento: 2.4 },
    longo: { minimo: 11, maximo: 24 },
  },

  /**
   * Bater de lado não mata na hora: o boneco volta para a faixa e tropeça.
   * Tropeçar de novo antes de se recuperar é o fim.
   */
  tropeco: { recuperacao: 4 },

  perdao: {
    /** Raspou no canto enquanto já estava saindo da faixa: passa. */
    saindo: 0.55,
    /** Encostou só a ponta ao entrar na faixa: conta como tropeço, não como batida. */
    entrando: 0.45,
  },

  pista: {
    primeiraLinha: 48,
    /** Tempo entre uma linha de obstáculos e a próxima. */
    respiroNoInicio: 1.25,
    respiroNoMaximo: 0.72,
    /** A cada tantas linhas vem um trecho mais folgado. */
    linhasAteDescanso: [9, 14] as const,
    descanso: 1.7,
    /** Folga mínima para ler e reagir, além do tempo do movimento. */
    reacaoNoInicio: 0.4,
    reacaoNoMaximo: 0.22,
  },
} as const;
