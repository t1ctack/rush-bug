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
    distanciaDeSubida: 2300,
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
    /** Saiu da beirada agora há pouco? Ainda dá para pular. */
    beirada: 0.09,
    /** Descer no ar puxa o boneco para o chão com esta velocidade. */
    quedaRapida: 30,
  },

  /**
   * Salto da moto: passa por cima de qualquer obstáculo ou golpe da rua.
   * Acima de `livre` nada acerta. Na descida, se embaixo não der para pousar, ela plana nessa altura.
   */
  salto: {
    altura: 6.2,
    duracao: 1.1,
    livre: 4.6,
    /** Quem planava desce a esta velocidade assim que abre um vão. */
    mergulho: 20,
    /** Se o lugar do pouso some no meio da descida, ela volta a subir a esta velocidade. */
    retomada: 16,
    /** Segundos de chão livre depois do pouso, para a pessoa reagir. A exigência cai enquanto ela plana, para não ficar presa no ar. */
    folga: { ideal: 0.5, minima: 0.2, pressa: 0.6 },
  },

  deslize: { duracao: 0.6 },

  corpo: { meiaLargura: 0.32, meiaProfundidade: 0.3, alturaEmPe: 1.75, alturaDeslizando: 0.75 },

  obstaculo: {
    meiaLargura: 0.95,
    baixo: { altura: 0.7, comprimento: 0.5 },
    alto: { vao: 1.05, topo: 3.1, comprimento: 0.8 },
    bloco: { altura: 3, comprimento: 2.4 },
    longo: { minimo: 11, maximo: 24 },
    /** Dá para subir pela rampa ou com um pulo, correr por cima e saltar os vãos. */
    plataforma: { altura: 1.35, comprimento: 16, minimo: 12, maximo: 21, rampa: 4.5, vao: 0.3, degrau: 0.4 },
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
    /** De longe em diante, quanto o espaço entre linhas ainda encolhe. */
    aperto: { desde: 7000, metros: 9000, quanto: 0.2 },
    /** Quanto o espaço entre linhas cresce em cada fase. */
    folga: { obstaculos: 1, horda: 2.1, boss: 2.4 },
    /** Chance de cada linha trazer uma fileira de moedas. */
    moedas: { obstaculos: 0.62, horda: 0.45, boss: 0.25 },
    /** A pista é criada até esta distância à frente. */
    visao: 170,
  },

  fases: {
    /** Duração em segundos. O primeiro boss chega perto de 1 minuto. */
    obstaculos: 30,
    horda: 27,
    /** Se o boss não cair neste tempo, ele foge. */
    boss: 34,
    /** Pausa para comemorar antes de mostrar as cartas. */
    comemorar: 2,
  },

  /** Jetpack: 3 faixas por 3 alturas, bem acima da rua. Bater só derruba, não mata. */
  voo: {
    altitude: 13,
    alturaDoNivel: 2.3,
    tempoDeNivel: 0.16,
    subida: 18,
    /** No começo da corrida, voar é mais rápido que correr. */
    velocidade: 24,
    /** Altura do corpo de quem voa. */
    corpo: 1.3,
    /** Tempo entre um obstáculo do céu e o próximo: na primeira volta e lá longe. */
    respiro: [1.6, 1.15] as const,
    /** Parte dos trechos tem moedas mostrando o caminho livre. Nos outros, só olhando. */
    comMoedas: 0.75,
  },

  itens: {
    /** Chance de aparecer um item em cada fase. Na primeira, sempre vem um. Qual deles: itens.ts. */
    chance: { obstaculos: 0.8, horda: 0.6, boss: 0.45 },
    /** O coração só aparece depois destes metros, e no máximo um por corrida. */
    coracaoDesde: 2000,
    /** Até onde o ímã forte puxa. */
    alcanceDoIma: 15,
    /** Câmera lenta: velocidade do mundo enquanto a pessoa segue na dela. */
    mundoLento: 0.5,
  },

  /** `moto`: depois que ela quebra ou descarrega. `queda`: depois de bater no voo. */
  protecao: { moto: 3, queda: 3, pouso: 2.4, escudo: 1.3, renascer: 2.6, depoisDaCarta: 1.5 },
  reviver: { segundosParaDecidir: 6, limparAteMetros: 75 },
  combo: { duracao: 5, bonusPorPasso: 0.1, bonusMaximo: 1 },
} as const;
