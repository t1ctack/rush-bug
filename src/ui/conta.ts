import { apelidoValido, LIMITES } from '../config/limites';
import { personagemPorId } from '../config/personagens';
import { PRECO_DO_APELIDO } from '../config/loja';
import type { Conta } from '../dados/conta';
import { ApelidoEmUso, Desistiu, JanelaBloqueada, SemMoedas, type CorridaFeita, type Nuvem } from '../nuvem/tipos';
import { ehAdm } from '../config/adm';
import { coroa, icone } from './icones';

const n = (v: number) => v.toLocaleString('pt-BR');
const tempo = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const CAUSA_DA_FALTA = 'Contas e ranking funcionam no endereço oficial do jogo. Aqui você joga normalmente, e o progresso fica salvo neste aparelho.';

/** Entrar, escolher apelido, ver o próprio perfil. */
export class TelaDaConta {
  private aviso = '';
  private bom = false;
  private ocupado = false;
  private renomeando = false;
  private confirmando: 'apagar' | 'sair' | null = null;
  private feitas: CorridaFeita[] | null = null;
  private digitado = '';

  /** `ligar` carrega o serviço de contas; null quando ele não existe nesta versão. */
  constructor(private readonly alvo: HTMLElement, private readonly conta: Conta, private readonly ligar: (() => Promise<Nuvem>) | null, private readonly teste: { ligado(): boolean; trocar(): void }) {
    alvo.addEventListener('click', (ev) => { const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-faz]'); if (b) void this.fazer(b.dataset.faz!); });
    alvo.addEventListener('submit', (ev) => { ev.preventDefault(); void this.enviarApelido(new FormData(ev.target as HTMLFormElement).get('apelido') as string); });
    alvo.addEventListener('input', (ev) => { this.digitado = (ev.target as HTMLInputElement).value; });
  }

  async abrir(): Promise<void> {
    this.aviso = ''; this.renomeando = false; this.confirmando = null; this.feitas = null; this.digitado = '';
    this.desenhar();
    if (!this.ligar) return;
    // Carregado antes do clique: o navegador só deixa abrir a janela do Google logo depois dele.
    let nuvem: Nuvem;
    try { nuvem = await this.ligar(); } catch { this.dizer('Sem conexão com o servidor. Dá para jogar normalmente e tentar de novo depois.'); return; }
    if (this.conta.estado !== 'dentro') { this.desenhar(); return; }
    try { this.feitas = await nuvem.ultimas(this.conta.uid!); } catch { this.feitas = []; }
    this.desenhar();
  }

  private dizer(aviso: string, bom = false): void { this.aviso = aviso; this.bom = bom; this.desenhar(); }
  private async tentar(fn: () => Promise<void>, falhou: string): Promise<boolean> {
    if (this.ocupado) return false;
    this.ocupado = true; this.aviso = ''; this.desenhar();
    let deu = true;
    try { await fn(); } catch (e) {
      deu = false;
      this.aviso = e instanceof Desistiu ? '' : e instanceof JanelaBloqueada ? 'O navegador bloqueou a janela do Google. Permita janelas pop-up neste site e tente de novo.' : e instanceof ApelidoEmUso ? 'Esse apelido já tem dono. Tente outro.' : e instanceof SemMoedas ? this.falta() : falhou;
      this.bom = false;
    }
    this.ocupado = false;
    this.desenhar();
    return deu;
  }

  private async fazer(o: string): Promise<void> {
    const c = this.conta;
    if (o === 'entrar') await this.tentar(async () => { await (await this.ligar!()).entrar(); }, 'Não deu para entrar. Confira a conexão e tente de novo.');
    else if (o === 'teste') { if (ehAdm(c.uid)) this.teste.trocar(); this.desenhar(); }
    else if (o === 'renomear' && !this.gratis() && c.faltaParaRenomear) this.dizer(this.falta());
    else if (o === 'renomear') { this.renomeando = true; this.digitado = c.perfil!.apelido; this.aviso = ''; this.desenhar(); this.alvo.querySelector<HTMLInputElement>('.campo')?.select(); }
    else if (o === 'cancelar') { this.renomeando = false; this.confirmando = null; this.aviso = ''; this.desenhar(); }
    else if (o === 'sair') {
      if (this.confirmando !== 'sair' && c.estado === 'dentro' && !(await c.podeSair())) { this.confirmando = 'sair'; this.desenhar(); return; }
      this.confirmando = null;
      await this.tentar(() => c.sair(), 'Não deu para sair agora. Tente de novo.');
    } else if (o === 'apagar') { this.confirmando = 'apagar'; this.desenhar(); }
    else if (o === 'apagar-mesmo') { if (await this.tentar(() => c.apagar(), 'Não deu para apagar agora. Confira a conexão e tente de novo.')) this.confirmando = null; this.desenhar(); }
  }

  private async enviarApelido(texto: string): Promise<void> {
    const apelido = texto.trim();
    if (!apelidoValido(apelido)) { this.dizer(`Use de ${LIMITES.apelido.minimo} a ${LIMITES.apelido.maximo} letras sem acento, números ou _.`); this.alvo.querySelector<HTMLInputElement>('.campo')?.focus(); return; }
    const novo = this.conta.estado === 'sem-apelido', gratis = this.gratis();
    if (!novo && apelido === this.conta.perfil!.apelido) { this.dizer('Esse já é o seu apelido.'); return; }
    if (await this.tentar(() => (novo ? this.conta.criar(apelido) : this.conta.renomear(apelido, gratis)), 'Não deu para salvar. Confira a conexão e tente de novo.')) {
      this.renomeando = false; this.digitado = '';
      this.dizer(novo ? 'Conta criada. Seu progresso está salvo.' : gratis ? 'Apelido trocado.' : `Apelido trocado por ${n(PRECO_DO_APELIDO)} moedas.`, true);
    }
  }

  /** O ADM, em modo teste, troca sem gastar. */
  private gratis = () => ehAdm(this.conta.uid) && this.teste.ligado();
  private falta(): string { const f = this.conta.faltaParaRenomear; return `Trocar de apelido custa ${n(PRECO_DO_APELIDO)} moedas. ${f === 1 ? 'Falta 1' : `Faltam ${n(f)}`}.`; }
  private preco = () => `<b class="custo">${icone('moeda')}${this.gratis() ? 'grátis' : n(PRECO_DO_APELIDO)}</b>`;
  private recado = () => `<p class="aviso${this.bom ? ' bom' : ''}" role="status">${this.aviso}</p>`;
  private campo(botao: string, troca: boolean): string {
    return `<form><label for="apelido">Apelido</label><input class="campo" id="apelido" name="apelido" type="text" maxlength="${LIMITES.apelido.maximo}" autocomplete="off" autocapitalize="off" spellcheck="false" value="${this.digitado.replace(/[^A-Za-z0-9_ ]/g, '')}">
      <span class="dica">É o nome que aparece no ranking. Letras sem acento, números e _. ${troca ? 'Cada nome tem um dono só.' : `Escolha com calma: trocar depois custa ${n(PRECO_DO_APELIDO)} moedas.`}</span>${this.recado()}<div class="acoes"><button class="principal" type="submit"${this.ocupado ? ' disabled' : ''}>${botao}${troca && !this.ocupado ? this.preco() : ''}</button>${troca ? '<button type="button" class="segundo" data-faz="cancelar">Cancelar</button>' : ''}</div></form>`;
  }

  desenhar(): void {
    const c = this.conta, foco = (document.activeElement as HTMLElement | null)?.id === 'apelido', trava = this.ocupado ? ' disabled' : '';
    if (!this.ligar) this.alvo.innerHTML = `<div class="recado"><h3>Ainda não dá para entrar aqui</h3><p>${CAUSA_DA_FALTA}</p></div>`;
    else if (c.estado === 'carregando') this.alvo.innerHTML = `<div class="recado"><h3>${c.semConexao || this.aviso ? 'Sem conexão' : 'Abrindo sua conta'}</h3><p>${c.semConexao || this.aviso ? 'Pode jogar: as corridas ficam guardadas neste aparelho e sobem quando a conexão voltar.' : 'Só um instante.'}</p></div>`;
    else if (c.estado === 'fora') {
      this.alvo.innerHTML = `<div class="recado"><h3>Entre no ranking</h3><p>Com uma conta, seus recordes aparecem para todo mundo e o progresso vai junto para qualquer aparelho. O que você já tem aqui vai com você.</p>
        <button type="button" class="principal" data-faz="entrar"${trava}>${this.ocupado ? 'Esperando o Google' : 'Entrar com Google'}</button>${this.recado()}
        <p class="dica">Os outros só veem apelido, personagem, recordes e inimigos derrotados. O e-mail serve apenas para entrar e nunca aparece.</p></div>`;
    } else if (c.estado === 'sem-apelido') {
      this.alvo.innerHTML = `<div class="recado"><h3>Escolha seu apelido</h3><p>Moedas, compras e personagens deste aparelho vão para a conta. O ranking conta as corridas feitas a partir de agora.</p>${this.campo(this.ocupado ? 'Salvando' : 'Criar conta', false)}<button type="button" class="segundo" data-faz="sair"${trava}>Usar outra conta Google</button></div>`;
    } else this.alvo.innerHTML = this.dentro(trava);
    if (foco) { const i = this.alvo.querySelector<HTMLInputElement>('.campo'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }
    // No celular deitado, o aviso pode cair fora da tela.
    if (this.aviso) this.alvo.querySelector('.aviso')?.nextElementSibling?.scrollIntoView({ block: 'nearest' });
  }

  /** Só aparece na conta do ADM. */
  private modoTeste(): string {
    const l = this.teste.ligado();
    return `<div class="teste"><div><h4>Modo teste</h4><p class="dica">${l ? 'Tudo liberado, com moedas, corações e motos sem fim. Suba e desça os níveis na loja. Estas corridas não entram no ranking.' : 'Desligado. Você joga com o seu progresso, e as corridas contam no ranking.'}</p></div><button type="button" class="segundo" data-faz="teste">${l ? 'Desligar' : 'Ligar'}</button></div>`;
  }

  private dentro(trava: string): string {
    const c = this.conta, p = c.perfil!;
    const situacao = c.recusou ? 'O servidor não aceitou uma gravação. Seu progresso voltou ao último ponto salvo.' : c.semConexao ? `Sem conexão. ${c.pendentes ? `${c.pendentes} ${c.pendentes === 1 ? 'corrida espera' : 'corridas esperam'} para subir.` : 'Tudo está guardado neste aparelho.'}` : 'Progresso salvo na conta.';
    const linhas = (this.feitas ?? []).map((f) => `<tr><td>${new Date(f.quando).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</td><td>${n(f.distancia)} m</td><td>${n(f.mortes)}</td><td>${n(f.bosses)}</td><td class="some">${n(f.moedas)}</td><td class="some">${tempo(f.duracao)}</td></tr>`).join('');
    const fim = this.confirmando === 'apagar' ? `<div class="recado"><h3>Apagar a conta?</h3><p>Moedas, personagens, compras, histórico e lugar no ranking somem para sempre. O apelido fica livre para outra pessoa.</p>${this.recado()}<div class="acoes"><button type="button" class="segundo perigo" data-faz="apagar-mesmo"${trava}>${this.ocupado ? 'Apagando' : 'Apagar para sempre'}</button><button type="button" class="segundo" data-faz="cancelar"${trava}>Manter a conta</button></div></div>`
      : this.confirmando === 'sair' ? `<div class="recado"><h3>Sair agora?</h3><p>A última parte do progresso ainda não subiu, por falta de conexão. Saindo agora, ela se perde.</p><div class="acoes"><button type="button" class="segundo perigo" data-faz="sair">Sair mesmo assim</button><button type="button" class="segundo" data-faz="cancelar">Ficar</button></div></div>`
      : this.renomeando ? this.campo(this.ocupado ? 'Trocando' : 'Trocar', true)
      : `${this.recado()}<div class="acoes"><button type="button" class="segundo" data-faz="renomear"${trava}>Trocar apelido${this.preco()}</button><button type="button" class="segundo" data-faz="sair"${trava}>Sair da conta</button><button type="button" class="segundo perigo" data-faz="apagar"${trava}>Apagar conta</button></div>`;
    return `<div class="perfil"><div class="topo">${icone(p.personagem)}<div><h3>${p.apelido}${ehAdm(c.uid) ? coroa() : ''}</h3><p class="dica">${personagemPorId(p.personagem).nome}. ${situacao}</p></div></div>
      ${ficha([['Recorde', `${n(p.distancia)} m`], ['Inimigos numa corrida', n(p.mortes)], ['Bosses numa corrida', n(p.bosses)], ['Inimigos no total', n(p.totalMortes)], ['Corridas', n(p.corridas)]])}
      ${linhas ? `<h4>Últimas corridas</h4><table class="partidas"><thead><tr><th>Dia</th><th>Distância</th><th>Inimigos</th><th>Bosses</th><th class="some">Moedas</th><th class="some">Tempo</th></tr></thead><tbody>${linhas}</tbody></table>` : ''}${ehAdm(c.uid) ? this.modoTeste() : ''}${fim}</div>`;
  }
}

export const ficha = (l: readonly (readonly [string, string])[]) => `<dl class="ficha">${l.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
