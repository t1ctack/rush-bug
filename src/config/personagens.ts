export type IdPersonagem = 'menino' | 'menina';
export type RaridadePersonagem = 'comum' | 'raro' | 'epico' | 'lendario';

/** Quanto custa resgatar um personagem. Quanto mais raro, mais caro. */
export const RESGATE: Record<RaridadePersonagem, { nome: string; moedas: number; coracoes: number }> = {
  comum: { nome: 'Comum', moedas: 3000, coracoes: 5 },
  raro: { nome: 'Raro', moedas: 8000, coracoes: 15 },
  epico: { nome: 'Épico', moedas: 18000, coracoes: 30 },
  lendario: { nome: 'Lendário', moedas: 40000, coracoes: 60 },
};

/** O que muda na corrida. `pente` multiplica as balas; `vidas` são batidas que ele aguenta a mais. */
export interface Vantagem { nome: string; texto: string; pente?: number; vidas?: number }

/** `inicial`: aparece na escolha do primeiro acesso. */
export const PERSONAGENS: readonly { id: IdPersonagem; nome: string; artigo: 'o' | 'a'; raridade: RaridadePersonagem; inicial: boolean; vantagem: Vantagem }[] = [
  { id: 'menino', nome: 'Luis', artigo: 'o', raridade: 'comum', inicial: true, vantagem: { nome: 'Pente maior', texto: '50% mais balas em qualquer arma', pente: 1.5 } },
  { id: 'menina', nome: 'Gabi', artigo: 'a', raridade: 'comum', inicial: true, vantagem: { nome: 'Duas vidas a mais', texto: 'Pode bater duas vezes e seguir correndo', vidas: 2 } },
];
export const personagemPorId = (id: IdPersonagem) => PERSONAGENS.find((p) => p.id === id)!;
export const precoDoResgate = (id: IdPersonagem) => RESGATE[personagemPorId(id).raridade];
