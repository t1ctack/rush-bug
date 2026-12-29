import { agir, avancar, DT, estadoInicial, type Acao, type Estado, type Evento } from './corrida';
import type { Pista } from './pista';

const OPCOES: readonly (Acao | null)[] = [null, 'esquerda', 'direita', 'pular', 'abaixar'];

export interface Resultado { passou: boolean; ateOnde: number; acoes: { tempo: number; acao: Acao }[] }

interface No { e: Estado; espera: number; pai: No | null; acao: Acao | null }

/**
 * Procura um jeito de atravessar a pista usando a MESMA simulação do jogo.
 * O robô só aperta uma tecla a cada `intervalo` segundos e não pode nem tropeçar.
 * Se ele acha um caminho, a pista tem saída de verdade, não só no papel.
 */
export function atravessar(pista: Pista, ate: number, intervalo = 0.2, largura = 48): Resultado {
  const passosPorDecisao = 12;
  pista.garantirAte(ate + 80);
  let nos: No[] = [{ e: estadoInicial(), espera: 0, pai: null, acao: null }];
  const eventos: Evento[] = [];
  let ateOnde = 0;

  while (nos.length > 0) {
    const vistos = new Map<string, No>();
    for (const no of nos) {
      for (const acao of OPCOES) {
        if (acao && no.espera > 0) continue;
        if (acao === 'esquerda' && no.e.faixa === -1) continue;
        if (acao === 'direita' && no.e.faixa === 1) continue;
        const e = { ...no.e };
        eventos.length = 0;
        if (acao) agir(e, acao, pista, eventos);
        for (let i = 0; i < passosPorDecisao && e.vivo; i++) avancar(e, pista, eventos);
        if (!e.vivo || e.tropeco > 0) continue;
        ateOnde = Math.max(ateOnde, e.distancia);
        const espera = Math.max(0, (acao ? intervalo : no.espera) - passosPorDecisao * DT);
        const chave = [e.faixa, e.x.toFixed(1), e.y.toFixed(1), Math.sign(e.vy), Math.ceil(e.deslize * 10),
          +e.deslizarAoPousar, Math.ceil(e.memoriaDoPulo * 10), Math.ceil(espera * 10)].join();
        const novo: No = { e, espera, pai: no, acao };
        if (e.distancia >= ate) return { passou: true, ateOnde, acoes: caminho(novo) };
        if (!vistos.has(chave)) vistos.set(chave, novo);
      }
    }
    nos = [...vistos.values()];
    if (nos.length > largura) nos = espalhar(nos, largura);
  }
  return { passou: false, ateOnde, acoes: [] };
}

/** Corta a busca mantendo variedade de faixas e poses. */
function espalhar(nos: No[], largura: number): No[] {
  const grupos = new Map<string, No[]>();
  for (const n of nos) {
    const c = `${n.e.faixa}${n.e.noChao}${n.e.deslize > 0}`;
    (grupos.get(c) ?? grupos.set(c, []).get(c)!).push(n);
  }
  const saida: No[] = [];
  for (let i = 0; saida.length < largura; i++) for (const g of grupos.values()) if (g[i]) saida.push(g[i]!);
  return saida;
}

function caminho(no: No): Resultado['acoes'] {
  const acoes: Resultado['acoes'] = [];
  for (let n: No | null = no; n?.pai; n = n.pai) if (n.acao) acoes.push({ tempo: n.pai.e.tempo, acao: n.acao });
  return acoes.reverse();
}
