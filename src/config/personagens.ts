export type IdPersonagem = 'menino' | 'menina';

/** Nomes, personalidade e poder ainda serão definidos com o Luis. Por enquanto só muda a aparência. */
export const PERSONAGENS: readonly { id: IdPersonagem; nome: string }[] = [
  { id: 'menino', nome: 'Menino' },
  { id: 'menina', nome: 'Menina' },
];
