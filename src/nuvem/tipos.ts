import type { Corrida } from '../config/limites';
import type { IdPersonagem } from '../config/personagens';
import type { Progresso } from '../dados/progresso';

export type Placar = 'distancia' | 'mortes' | 'bosses';

/** O que qualquer pessoa pode ver. Nunca tem e-mail nem o nome da conta Google. */
export interface Perfil { apelido: string; personagem: IdPersonagem; distancia: number; mortes: number; bosses: number; totalMortes: number; corridas: number; partida: string }
export interface Linha extends Perfil { uid: string }

/** O que só o dono lê. `creditos` são as moedas que a conta já comprovou ter ganho; `rev` sobe a cada gravação. */
export interface Jogador { progresso: Progresso; creditos: number; tempo: number; partida: string; rev: number }
export interface Cadastro { jogador: Jogador; perfil: Perfil }
export interface CorridaFeita extends Corrida { quando: number }

/** O servidor leu e recusou. É diferente de estar sem conexão, quando vale tentar de novo. */
export class Recusado extends Error {}
export class ApelidoEmUso extends Error {}
export class SemMoedas extends Error {}
/** A pessoa fechou a janela do Google: não é erro. */
export class Desistiu extends Error {}
export class JanelaBloqueada extends Error {}

/** Tudo que o jogo pede ao servidor. Trocar de serviço é escrever outra destas. */
export interface Nuvem {
  /** Avisa quem está dentro: na abertura e a cada entrada ou saída. */
  aoMudar(fn: (uid: string | null) => void): void;
  entrar(): Promise<void>;
  sair(): Promise<void>;
  carregar(uid: string): Promise<Cadastro | null>;
  criar(uid: string, c: Cadastro): Promise<void>;
  /** Grava tudo junto, ou nada. */
  gravar(uid: string, jogador: Jogador, comCorrida?: { corrida: Corrida; perfil: Perfil }): Promise<void>;
  /** Troca o apelido e cobra por ele na mesma gravação. Sem `pago`, é a troca grátis do ADM. */
  renomear(uid: string, perfil: Perfil, antigo: string, pago?: Jogador): Promise<void>;
  apagar(uid: string, perfil: Perfil): Promise<void>;
  ranking(placar: Placar, depoisDe?: Linha): Promise<{ linhas: Linha[]; temMais: boolean }>;
  /** Quantas pessoas estão na frente deste valor, contando até o limite. */
  naFrente(placar: Placar, valor: number): Promise<number>;
  ultimas(uid: string): Promise<CorridaFeita[]>;
}
