import { minhaVez } from './vez';
import { ARMAS, NIVEL_MAXIMO, type IdArma } from '../config/armas';
import { CARTAS, NIVEL_MAXIMO_CARTA, type IdCarta } from '../config/cartas';
import { ITENS, NIVEL_MAXIMO_ITEM, type IdItem } from '../config/itens';
import { NIVEL_MAXIMO_MOTO } from '../config/moto';
import { PERSONAGENS, type IdPersonagem } from '../config/personagens';
import { interpretar, progressoInicial, type Progresso } from './progresso';

/** Modo teste do ADM: um progresso à parte, com tudo liberado. O progresso de verdade fica parado enquanto ele está ligado. */
export interface Teste { ligado: boolean; progresso: Progresso }
const CHAVE = 'rushbug:adm', SEM_FIM = 9_999_999;

/** Moedas, corações e motos nunca acabam. */
export function encher(p: Progresso): void { p.moedas = p.coracoes = p.motos = SEM_FIM; }

export function tudoNoMaximo(): Progresso {
  const p = progressoInicial();
  for (const c of PERSONAGENS) p.personagens[c.id] = true;
  for (const a of ARMAS) p.armas[a.id] = NIVEL_MAXIMO;
  for (const c of CARTAS) p.cartas[c.id] = NIVEL_MAXIMO_CARTA;
  p.moto = NIVEL_MAXIMO_MOTO;
  for (const i of ITENS) p.itens[i.id] = NIVEL_MAXIMO_ITEM;
  encher(p);
  return p;
}
/** Como quem acabou de chegar, só que com dinheiro para comprar. */
export function tudoDoZero(quem: IdPersonagem): Progresso {
  const p = progressoInicial();
  p.personagens[quem] = true;
  p.personagem = quem;
  encher(p);
  return p;
}

/** Sobe ou desce um item sem pagar. `alvo` é "arma:pistola", "carta:ima", "moto:", "item:jetpack" ou "personagem:menina". */
export function ajustar(p: Progresso, alvo: string, passo: 1 | -1): void {
  const [tipo, id] = alvo.split(':') as [string, string];
  const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
  if (tipo === 'arma') {
    const a = ARMAS.find((x) => x.id === id)!;
    p.armas[a.id as IdArma] = entre(p.armas[a.id] + passo, a.preco === 0 ? 1 : 0, NIVEL_MAXIMO);
    if (p.armas[p.arma] === 0) p.arma = 'pistola';
  } else if (tipo === 'carta') p.cartas[id as IdCarta] = entre(p.cartas[id as IdCarta] + passo, 1, NIVEL_MAXIMO_CARTA);
  else if (tipo === 'moto') p.moto = entre(p.moto + passo, 1, NIVEL_MAXIMO_MOTO);
  else if (tipo === 'item') p.itens[id as IdItem] = entre(p.itens[id as IdItem] + passo, 1, NIVEL_MAXIMO_ITEM);
  else if (tipo === 'personagem') {
    p.personagens[id as IdPersonagem] = passo > 0;
    const livre = PERSONAGENS.find((c) => p.personagens[c.id]);
    if (!livre) p.personagens[id as IdPersonagem] = true; // sempre sobra um para correr
    else if (!p.personagens[p.personagem]) p.personagem = livre.id;
  }
}

export function lerTeste(): Teste {
  try {
    const t = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Teste | null;
    if (t) { const p = interpretar(JSON.stringify(t.progresso)); encher(p); return { ligado: t.ligado !== false, progresso: p }; }
  } catch { /* começa com tudo */ }
  return { ligado: true, progresso: tudoNoMaximo() };
}
export function salvarTeste(t: Teste): void { if (!minhaVez()) return; try { localStorage.setItem(CHAVE, JSON.stringify(t)); } catch { /* vale só nesta visita */ } }
