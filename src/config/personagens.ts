export type IdPersonagem = 'menino' | 'menina';
export type RaridadePersonagem = 'comum' | 'raro' | 'epico' | 'lendario';

/** Quanto custa resgatar um personagem. Quanto mais raro, mais caro. */
export const RESGATE: Record<RaridadePersonagem, { nome: string; moedas: number; coracoes: number }> = {
  comum: { nome: 'Comum', moedas: 3000, coracoes: 5 },
  raro: { nome: 'Raro', moedas: 8000, coracoes: 15 },
  epico: { nome: 'Épico', moedas: 18000, coracoes: 30 },
  lendario: { nome: 'Lendário', moedas: 40000, coracoes: 60 },
};

/** Nomes e vantagens ainda serão definidos com o Luis. `inicial`: aparece na escolha do primeiro acesso. */
export const PERSONAGENS: readonly { id: IdPersonagem; nome: string; artigo: 'o' | 'a'; raridade: RaridadePersonagem; inicial: boolean }[] = [
  { id: 'menino', nome: 'Menino', artigo: 'o', raridade: 'comum', inicial: true },
  { id: 'menina', nome: 'Menina', artigo: 'a', raridade: 'comum', inicial: true },
];
export const personagemPorId = (id: IdPersonagem) => PERSONAGENS.find((p) => p.id === id)!;
export const precoDoResgate = (id: IdPersonagem) => RESGATE[personagemPorId(id).raridade];
