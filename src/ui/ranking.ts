import { LIMITES } from '../config/limites';
import { personagemPorId } from '../config/personagens';
import type { Conta } from '../dados/conta';
import type { Linha, Nuvem, Placar } from '../nuvem/tipos';
import { CAUSA_DA_FALTA, ficha } from './conta';
import { ehAdm } from '../config/adm';
import { coroa, icone } from './icones';

const n = (v: number) => v.toLocaleString('pt-BR');
const valor = (l: Linha, p: Placar) => (p === 'distancia' ? `${n(l.distancia)} m` : n(l[p]));
interface Lista { linhas: Linha[]; temMais: boolean; lugar: number | null; quando: number }
/** Reabrir a mesma aba em menos de um minuto não gasta a cota de leituras. */
const VALE = 60_000;

export class TelaDoRanking {
  placar: Placar = 'distancia';
  private readonly listas = new Map<Placar, Lista>();
  private aberto: string | null = null;
  private estado: 'pronto' | 'buscando' | 'erro' = 'pronto';
  private pedido = 0;

  constructor(private readonly alvo: HTMLElement, private readonly conta: Conta, private readonly ligar: (() => Promise<Nuvem>) | null) {
    alvo.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (b?.dataset.uid) { this.aberto = this.aberto === b.dataset.uid ? null : b.dataset.uid; this.desenhar(b.dataset.uid); }
      else if (b?.dataset.faz === 'mais') void this.mais();
      else if (b?.dataset.faz === 'tentar') void this.abrir();
    });
  }

  /** Subiu um recorde: a lista guardada ficou velha. */
  esquecer(): void { this.listas.clear(); }

  async abrir(placar: Placar = this.placar): Promise<void> {
    this.placar = placar;
    this.aberto = null;
    const meu = ++this.pedido, l = this.listas.get(placar);
    if (!this.ligar || (l && Date.now() - l.quando < VALE)) { this.estado = 'pronto'; this.desenhar(); return; }
    this.estado = 'buscando';
    this.desenhar();
    try {
      const nuvem = await this.ligar(), r = await nuvem.ranking(placar), eu = this.conta.perfil;
      const i = r.linhas.findIndex((x) => x.uid === this.conta.uid);
      const lugar = !eu || eu[placar] === 0 ? null : i >= 0 ? i + 1 : (await nuvem.naFrente(placar, eu[placar])) + 1;
      this.listas.set(placar, { ...r, lugar, quando: Date.now() });
      if (meu === this.pedido) this.estado = 'pronto';
    } catch { if (meu === this.pedido) this.estado = 'erro'; }
    if (meu === this.pedido) this.desenhar();
  }

  private async mais(): Promise<void> {
    const l = this.listas.get(this.placar);
    if (!l?.temMais || this.estado === 'buscando') return;
    const meu = ++this.pedido;
    this.estado = 'buscando';
    this.desenhar();
    try {
      const r = await (await this.ligar!()).ranking(this.placar, l.linhas.at(-1));
      l.linhas.push(...r.linhas.filter((x) => !l.linhas.some((y) => y.uid === x.uid)));
      l.temMais = r.temMais;
    } catch { /* o botão continua lá para tentar de novo */ }
    if (meu !== this.pedido) return;
    this.estado = 'pronto';
    this.desenhar();
  }

  private desenhar(foco?: string): void {
    const l = this.listas.get(this.placar), topo = this.alvo.scrollTop, p = this.placar;
    if (!this.ligar) this.alvo.innerHTML = `<div class="recado"><h3>O ranking não abre aqui</h3><p>${CAUSA_DA_FALTA}</p></div>`;
    else if (this.estado === 'erro') this.alvo.innerHTML = '<div class="recado"><h3>Sem conexão com o ranking</h3><p>Dá para continuar jogando. Suas corridas sobem quando a conexão voltar.</p><button type="button" class="segundo" data-faz="tentar">Tentar de novo</button></div>';
    else if (!l) this.alvo.innerHTML = '<div class="recado"><p role="status">Buscando o ranking</p></div>';
    else if (!l.linhas.length) this.alvo.innerHTML = '<div class="recado"><h3>Ninguém aqui ainda</h3><p>A primeira corrida de quem tem conta já entra em primeiro lugar.</p></div>';
    else {
      const minha = l.lugar ? `Você está em <b>${l.lugar > LIMITES.posicaoMaxima ? `mais de ${LIMITES.posicaoMaxima}º` : `${l.lugar}º`}</b> lugar.` : this.conta.perfil ? 'Você ainda não pontuou aqui. Corra para entrar na lista.' : 'Entre com sua conta, no menu, para aparecer aqui.';
      this.alvo.innerHTML = `<p class="minha">${minha}</p><ol class="colocados">${l.linhas.map((x, i) => {
        const aberto = this.aberto === x.uid;
        return `<li${x.uid === this.conta.uid ? ' class="eu"' : ''}><button type="button" data-uid="${x.uid}" aria-expanded="${aberto}"><span class="lugar">${i + 1}</span>${icone(x.personagem)}<strong><span>${x.apelido}</span>${ehAdm(x.uid) ? coroa() : ''}</strong><b>${valor(x, p)}</b></button>${aberto
          ? ficha([['Corre com', personagemPorId(x.personagem).nome], ['Recorde', `${n(x.distancia)} m`], ['Inimigos numa corrida', n(x.mortes)], ['Bosses numa corrida', n(x.bosses)], ['Inimigos no total', n(x.totalMortes)], ['Corridas', n(x.corridas)]]) : ''}</li>`;
      }).join('')}</ol>${l.temMais ? `<div><button type="button" class="segundo" data-faz="mais"${this.estado === 'buscando' ? ' disabled' : ''}>Ver mais</button></div>` : ''}`;
    }
    this.alvo.scrollTop = topo;
    if (foco) this.alvo.querySelector<HTMLElement>(`[data-uid="${foco}"]`)?.focus({ preventScroll: true });
  }
}
