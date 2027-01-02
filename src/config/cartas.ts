export type IdCarta = 'tiro-duplo' | 'recarga-rapida' | 'escudo' | 'ima' | 'perfurante' | 'coracao-extra';
export type Raridade = 'comum' | 'rara' | 'lendaria';

export interface Carta {
  id: IdCarta;
  nome: string;
  /** Explicação dentro do universo do jogo (texto provisório). */
  historia: string;
  /** O que a carta faz, em uma frase, para a loja. */
  resumo: string;
  /** Força em cada raridade, no nível 1. */
  forca: Record<Raridade, number>;
  /** Quanto cada nível comprado na loja soma à força. */
  porNivel: number;
  /** O que a loja mostra antes e depois. Todo nível precisa mudar pelo menos uma destas medidas. */
  medidas: readonly { nome: string; valor(forca: number, nivel: number, raridade: Raridade): string }[];
  efeito(forca: number, nivel: number, raridade: Raridade): string;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const seg = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;
/** Cada inimigo atravessado também vale dano a mais no boss, que é um alvo só. */
export const PERFURANTE_NO_BOSS = 0.15;
/** Segundos sem levar dano depois que o Coração Extra segura uma batida: [no nível 1, a mais por nível]. */
const FOLGA_DO_CORACAO: Record<Raridade, readonly [number, number]> = { comum: [3, 1], rara: [4, 1.5], lendaria: [5, 2] };
export const folgaDoCoracao = (nivel: number, raridade: Raridade) => FOLGA_DO_CORACAO[raridade][0] + FOLGA_DO_CORACAO[raridade][1] * (nivel - 1);

export const CARTAS: readonly Carta[] = [
  { id: 'tiro-duplo', nome: 'Tiro Duplo', historia: 'O sistema executa a linha do disparo duas vezes.', resumo: 'Cada tiro sai com outro junto.',
    forca: { comum: 0.4, rara: 0.65, lendaria: 1 }, porNivel: 0.06, medidas: [{ nome: 'Dano do segundo tiro', valor: pct }], efeito: (f) => `Cada tiro sai com outro de ${pct(f)} do dano.` },
  { id: 'recarga-rapida', nome: 'Recarga Rápida', historia: 'Um atalho na memória pula parte da espera.', resumo: 'A arma volta a atirar mais cedo depois de esvaziar.',
    forca: { comum: 0.2, rara: 0.32, lendaria: 0.45 }, porNivel: 0.03, medidas: [{ nome: 'Espera a menos', valor: pct }], efeito: (f) => `A arma esfria ${pct(f)} mais rápido.` },
  { id: 'escudo', nome: 'Escudo', historia: 'Uma cópia de segurança recebe o golpe no seu lugar.', resumo: 'Aguenta uma batida e depois volta sozinho.',
    forca: { comum: 40, rara: 30, lendaria: 20 }, porNivel: -2, medidas: [{ nome: 'Volta depois de', valor: seg }], efeito: (f) => `Aguenta uma batida e volta depois de ${seg(f)}.` },
  { id: 'ima', nome: 'Ímã de Moedas', historia: 'Moedas perdidas passam a apontar para você.', resumo: 'As moedas por perto vêm até você.',
    forca: { comum: 4, rara: 7, lendaria: 11 }, porNivel: 1, medidas: [{ nome: 'Alcance', valor: (f) => `${f.toFixed(0)} m` }], efeito: (f) => `Puxa moedas a até ${f.toFixed(0)} m.` },
  { id: 'perfurante', nome: 'Tiro Perfurante', historia: 'O tiro ignora a checagem de colisão.', resumo: 'O tiro atravessa um inimigo e acerta quem está atrás.',
    forca: { comum: 1, rara: 2, lendaria: 3 }, porNivel: 0.25, medidas: [{ nome: 'Dano a mais no boss', valor: (f) => pct(f * PERFURANTE_NO_BOSS) }, { nome: 'Inimigos atravessados', valor: (f) => `${Math.floor(f)}` }], efeito: (f) => `Atravessa e acerta mais ${Math.floor(f)}. Causa ${pct(f * PERFURANTE_NO_BOSS)} a mais no boss.` },
  { id: 'coracao-extra', nome: 'Coração Extra', historia: 'Um ponto de restauração criado antes da falha.', resumo: 'Bateu? Continua sozinho, sem gastar corações.',
    forca: { comum: 1, rara: 1, lendaria: 2 }, porNivel: 0, medidas: [{ nome: 'Sem levar dano depois', valor: (_, nivel, raridade) => seg(folgaDoCoracao(nivel, raridade)) }, { nome: 'Batidas que segura', valor: (f) => `${f}` }],
    efeito: (f, nivel, raridade) => `Continua sozinho depois de ${f > 1 ? `${f} batidas` : 'uma batida'} e fica ${seg(folgaDoCoracao(nivel, raridade))} sem levar dano.` },
];

export const RARIDADES: Record<Raridade, string> = { comum: 'Comum', rara: 'Rara', lendaria: 'Lendária' };

/** Chance de cada carta sair melhor que comum. Matar o boss aumenta essas chances em 75%. */
export const SORTE = { rara: 0.24, lendaria: 0.06, bonusPorMatar: 0.75 } as const;

export const NIVEL_MAXIMO_CARTA = 5;
export const precoDaCarta = (nivel: number) => [0, 500, 1200, 2600, 5000][nivel] ?? 0;

export const cartaPorId = (id: IdCarta) => CARTAS.find((c) => c.id === id)!;
export const forcaDa = (id: IdCarta, raridade: Raridade, nivel: number) => {
  const c = cartaPorId(id);
  return c.forca[raridade] + c.porNivel * (nivel - 1);
};
