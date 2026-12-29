/**
 * "Não para" — música original do Rush Bug.
 * 150 batidas por minuto, em lá menor: cada passo é uma semicolcheia de 0,1 s.
 * A levada é de funk (tum-tcha-tcha-tum-tum-tcha) e a melodia encaixa nas mesmas batidas.
 */
export const PASSO = 0.1;
export const PASSOS_POR_COMPASSO = 16;

/** [passo dentro do compasso, nota MIDI, duração em passos] */
export type Nota = readonly [number, number, number];

/** Refrão: quatro compassos fáceis de cantarolar, com final diferente na segunda vez. */
const R1: Nota[] = [[0, 76, 2], [3, 76, 2], [6, 74, 1], [8, 76, 2], [10, 79, 2], [12, 76, 3]];
const R2: Nota[] = [[0, 72, 2], [3, 72, 2], [6, 69, 1], [8, 72, 2], [10, 74, 2], [12, 72, 2], [14, 69, 2]];
const R3: Nota[] = [[0, 76, 2], [3, 76, 2], [6, 74, 1], [8, 76, 2], [10, 79, 2], [12, 81, 4]];
const R4: Nota[] = [[0, 79, 2], [3, 76, 2], [6, 74, 1], [8, 74, 2], [10, 76, 2], [12, 74, 2], [14, 71, 2]];
const R8: Nota[] = [[0, 79, 1], [2, 79, 1], [4, 81, 2], [8, 76, 1], [10, 74, 1], [12, 72, 1], [13, 74, 1], [14, 71, 2]];
/** Ponte: notas longas, para o ouvido descansar antes do refrão voltar. */
const P1: Nota[] = [[0, 77, 6], [6, 76, 2], [8, 72, 6], [14, 74, 2]];
const P2: Nota[] = [[0, 74, 6], [6, 76, 2], [8, 79, 8]];
const P3: Nota[] = [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 69, 4]];
const P4: Nota[] = [[0, 71, 6], [6, 72, 2], [8, 74, 4], [12, 76, 4]];
const P8: Nota[] = [[0, 76, 1], [2, 76, 1], [4, 76, 1], [6, 76, 1], [8, 79, 1], [9, 79, 1], [10, 81, 1], [11, 81, 1], [12, 83, 4]];
export const MELODIA: readonly Nota[][] = [R1, R2, R3, R4, R1, R2, R3, R8, R1, R2, R3, R4, R1, R2, R3, R8, P1, P2, P3, P4, P1, P2, P3, P8, R1, R2, R3, R4, R1, R2, R3, R8];

export interface Acorde { baixo: number; notas: readonly [number, number, number] }
const Am: Acorde = { baixo: 45, notas: [69, 72, 76] }, F: Acorde = { baixo: 41, notas: [65, 69, 72] }, C: Acorde = { baixo: 48, notas: [67, 72, 76] };
const G: Acorde = { baixo: 43, notas: [67, 71, 74] }, Em: Acorde = { baixo: 40, notas: [64, 67, 71] };
const VERSO = [Am, F, C, G], PONTE = [F, G, Am, Em];
export const ACORDES: readonly Acorde[] = [...VERSO, ...VERSO, ...VERSO, ...VERSO, ...PONTE, ...PONTE, ...VERSO, ...VERSO];
export const COMPASSOS = MELODIA.length;

/** Boss: a mesma levada, com um riff que não resolve. */
export const RIFF_DO_BOSS: readonly Nota[][] = [
  [[0, 57, 2], [3, 57, 2], [6, 58, 1], [8, 57, 2], [10, 60, 2], [12, 58, 3]],
  [[0, 57, 2], [3, 57, 2], [6, 58, 1], [8, 63, 2], [10, 62, 2], [12, 58, 3]],
  [[0, 57, 2], [3, 57, 2], [6, 58, 1], [8, 57, 2], [10, 60, 2], [12, 62, 3]],
  [[0, 65, 2], [3, 64, 2], [6, 62, 1], [8, 60, 2], [10, 58, 2], [12, 57, 1], [13, 58, 1], [14, 60, 1], [15, 61, 1]],
];
export const ACORDES_DO_BOSS: readonly Acorde[] = [
  { baixo: 45, notas: [57, 60, 64] }, { baixo: 45, notas: [57, 60, 63] }, { baixo: 46, notas: [58, 62, 65] }, { baixo: 40, notas: [56, 59, 64] },
];

/** Bateria, em passos do compasso. */
export const TUM = [0, 8, 10], TCHA = [3, 6, 12], VIRADA = [13, 14, 15];
