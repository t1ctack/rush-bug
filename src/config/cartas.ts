export type IdCarta = 'tiro-duplo' | 'recarga-rapida' | 'escudo' | 'ima' | 'perfurante' | 'coracao-extra';
export type Raridade = 'comum' | 'rara' | 'lendaria';

export interface Carta {
  id: IdCarta;
  nome: string;
  /** Explicação dentro do universo do jogo (texto provisório). */
  historia: string;
  /** Força em cada raridade, no nível 1. */
  forca: Record<Raridade, number>;
  /** Quanto cada nível comprado na loja soma. */
  porNivel: number;
  efeito(forca: number): string;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const seg = (v: number) => `${v.toFixed(0)} s`;

export const CARTAS: readonly Carta[] = [
  { id: 'tiro-duplo', nome: 'Tiro Duplo', historia: 'O sistema executa a linha do disparo duas vezes.',
    forca: { comum: 0.4, rara: 0.65, lendaria: 1 }, porNivel: 0.06, efeito: (f) => `Cada tiro sai com outro de ${pct(f)} do dano.` },
  { id: 'recarga-rapida', nome: 'Recarga Rápida', historia: 'Um atalho na memória pula parte da espera.',
    forca: { comum: 0.2, rara: 0.32, lendaria: 0.45 }, porNivel: 0.03, efeito: (f) => `A arma esfria ${pct(f)} mais rápido.` },
  { id: 'escudo', nome: 'Escudo', historia: 'Uma cópia de segurança recebe o golpe no seu lugar.',
    forca: { comum: 40, rara: 30, lendaria: 20 }, porNivel: -2, efeito: (f) => `Aguenta uma batida e volta depois de ${seg(f)}.` },
  { id: 'ima', nome: 'Ímã de Moedas', historia: 'Moedas perdidas passam a apontar para você.',
    forca: { comum: 4, rara: 7, lendaria: 11 }, porNivel: 1, efeito: (f) => `Puxa moedas a até ${f.toFixed(0)} m.` },
  { id: 'perfurante', nome: 'Tiro Perfurante', historia: 'O tiro ignora a checagem de colisão.',
    forca: { comum: 1, rara: 2, lendaria: 3 }, porNivel: 0.25, efeito: (f) => `Atravessa e acerta mais ${Math.floor(f)}. Causa ${pct(f * 0.15)} a mais no boss.` },
  { id: 'coracao-extra', nome: 'Coração Extra', historia: 'Um ponto de restauração criado antes da falha.',
    forca: { comum: 1, rara: 1, lendaria: 2 }, porNivel: 0.2, efeito: (f) => (Math.floor(f) > 1 ? `Continua sozinho depois de ${Math.floor(f)} batidas, sem gastar corações.` : 'Continua sozinho depois de uma batida, sem gastar corações.') },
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
