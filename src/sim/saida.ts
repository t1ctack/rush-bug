import { agir, avancar, type Acao, type Estado, type Evento, type Perigo } from './corrida';
import type { Pista } from './pista';

const OPCOES: readonly (Acao | null)[] = [null, 'esquerda', 'direita', 'pular', 'abaixar'];
const DECISAO = 0.1;

export interface Pedido {
  /** Tempo de reação: antes disso a pessoa ainda não fez nada. */
  reacao: number;
  /** Tempo mínimo entre duas teclas. */
  intervalo: number;
  horizonte: number;
  /** Desloca o instante das jogadas testadas, em segundos. */
  atraso?: number;
  passo?: number;
  limite?: number;
  /** Conta com o salto da moto. Os ataques nunca contam: precisam ter saída a pé. */
  comMoto?: boolean;
}

/**
 * Existe um jeito de sair ileso daqui? Testa jogadas usando a própria simulação.
 * Todo ataque passa por aqui antes de começar: sem saída, ele não acontece.
 * Devolve a lista de ações (uma a cada 0,1 s) ou null.
 */
export function procurarSaida(estado: Estado, pista: Pista, perigos: readonly Perigo[], p: Pedido): (Acao | null)[] | null {
  const dt = p.passo ?? 1 / 60;
  const passos = Math.round(DECISAO / dt);
  const fim = estado.tempo + p.horizonte;
  const visto = new Set<string>();
  const eventos: Evento[] = [];
  let orcamento = p.limite ?? 1400;

  const descer = (e: Estado, espera: number, jogada = 0): (Acao | null)[] | null => {
    if (e.tempo >= fim) return [];
    for (const acao of OPCOES) {
      if (acao && espera > 0.001) break;
      if ((acao === 'esquerda' && e.faixa === -1) || (acao === 'direita' && e.faixa === 1)) continue;
      if (--orcamento < 0) return null;
      const n: Estado = { ...e };
      eventos.length = 0;
      if (acao) agir(n, acao, pista, eventos);
      for (let i = 0; i < passos && n.vivo; i++) avancar(n, pista, eventos, dt, perigos);
      if (!n.vivo || eventos.includes('tropecou') || eventos.includes('caiu') || eventos.includes('moto-quebrou')) continue;
      const nova = Math.max(0, (acao ? p.intervalo : espera) - DECISAO);
      const chave = `${jogada}|${n.faixa}|${n.nivel}|${n.x.toFixed(1)}|${n.y.toFixed(1)}|${Math.sign(n.vy)}|${Math.ceil(n.deslize * 10)}|${+n.deslizarAoPousar}|${Math.ceil(n.memoriaDoPulo * 10)}|${Math.ceil(nova * 10)}`;
      if (visto.has(chave)) continue;
      visto.add(chave);
      const resto = descer(n, nova, jogada + 1);
      if (resto) { resto.unshift(acao); return resto; }
    }
    return null;
  };
  const inicio: Estado = { ...estado, moto: !!p.comMoto && estado.moto, escudos: 0, extras: 0 };
  for (let i = Math.round((p.atraso ?? 0) / dt); i > 0 && inicio.vivo; i--) avancar(inicio, pista, eventos, dt, perigos);
  if (!inicio.vivo) return null;
  return descer(inicio, Math.max(0, p.reacao - (p.atraso ?? 0)));
}
