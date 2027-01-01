import { corridaPossivel, ganhoDe, LIMITES, patrimonio, type Corrida } from '../config/limites';
import { PRECO_DO_APELIDO } from '../config/loja';
import type { IdPersonagem } from '../config/personagens';
import { Recusado, SemMoedas, type Cadastro, type Nuvem, type Perfil } from '../nuvem/tipos';
import type { Partida } from '../sim/partida';
import { minhaVez } from './vez';
import { interpretar, jaEscolheu, progressoInicial, type Progresso } from './progresso';

export type EstadoDaConta = 'fora' | 'carregando' | 'sem-apelido' | 'dentro';

/** O que fica no aparelho: de quem é o progresso salvo aqui e o que ainda não chegou ao servidor. */
interface Pendencias { uid: string; rev: number; sujo: boolean; fila: Corrida[]; atual: Corrida | null }
export interface Deposito { ler(chave: string): string | null; gravar(chave: string, valor: string | null): void }

const CHAVE = 'rushbug:conta', VISITANTE = 'rushbug:visitante', FILA_MAXIMA = 60;
export const noNavegador: Deposito = {
  ler: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  gravar: (k, v) => { if (!minhaVez()) return; try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sem armazenamento */ } },
};
/** Já entrou neste aparelho? Só nesse caso o jogo carrega o serviço de contas logo na abertura. */
export const temConta = (d: Deposito = noNavegador) => d.ler(CHAVE) !== null;

const novoId = () => crypto.randomUUID().replaceAll('-', '');
export function corridaDe(p: Partida, personagem: IdPersonagem, id: string): Corrida {
  return { id, personagem, distancia: Math.floor(p.estado.distancia), duracao: Math.ceil(p.estado.tempo), mortes: p.mortes, bosses: p.bossesMortos, bossesFugidos: Math.max(0, p.volta - p.bossesMortos), moedas: Math.floor(p.moedas), ...(p.coracoes ? { coracoes: p.coracoes } : {}) };
}

/**
 * Leva o progresso do aparelho para a conta e de volta.
 * O jogo nunca espera por ela: tudo é salvo aqui primeiro e enviado quando der.
 */
export class Conta {
  estado: EstadoDaConta = 'fora';
  uid: string | null = null;
  perfil: Perfil | null = null;
  semConexao = false;
  /** O servidor não aceitou uma gravação e o progresso voltou ao último valor aceito. */
  recusou = false;
  private nuvem: Nuvem | null = null;
  private confirmado: Cadastro | null = null;
  private pend: Pendencias | null;
  private enviando: Promise<void> | null = null;
  private relogio: ReturnType<typeof setTimeout> | undefined;
  private tentativas = 0;
  private conferido = 0;

  /** `mudou(trocouProgresso)`: algo para redesenhar. */
  constructor(private readonly progresso: Progresso, private readonly guardar: () => void, private readonly mudou: (trocouProgresso: boolean) => void, private readonly deposito: Deposito = noNavegador, private readonly espera = 1500) {
    try { this.pend = JSON.parse(deposito.ler(CHAVE) ?? 'null') as Pendencias | null; } catch { this.pend = null; }
    // A aba fechou no meio de uma corrida: ela terminou ali.
    if (this.pend?.atual) { this.pend.fila.push(this.pend.atual); this.pend.atual = null; this.anotar(); }
    if (this.pend) { this.uid = this.pend.uid; this.estado = 'carregando'; }
  }

  ligar(nuvem: Nuvem): void {
    this.nuvem = nuvem;
    nuvem.aoMudar((uid) => { void this.trocou(uid); });
  }
  get ligada(): boolean { return this.nuvem !== null; }
  private get temPendencia(): boolean { const p = this.pend; return !!p && (p.sujo || p.atual !== null || p.fila.length > 0); }
  /** A aba voltou para a frente: a pessoa pode ter jogado em outro aparelho. */
  async conferir(): Promise<void> {
    if (this.estado !== 'dentro' || this.enviando || this.temPendencia || Date.now() - this.conferido < 20_000) return;
    await this.abrir();
  }
  /** Outra aba assumiu: esta não envia mais nada. O que faltava está salvo no aparelho, e ela envia. */
  parar(): void { clearTimeout(this.relogio); this.nuvem = null; }
  get pendentes(): number { return this.pend?.fila.length ?? 0; }

  private anotar(): void { this.deposito.gravar(CHAVE, this.pend ? JSON.stringify(this.pend) : null); }
  private trocarProgresso(p: Progresso): void {
    Object.assign(this.progresso, interpretar(JSON.stringify(p)));
    this.guardar();
  }

  private async trocou(uid: string | null): Promise<void> {
    if (!uid) {
      // Saiu: o aparelho volta para o progresso de visitante.
      if (this.pend) this.trocarProgresso(interpretar(this.deposito.ler(VISITANTE)));
      this.deposito.gravar(VISITANTE, null);
      this.uid = null; this.perfil = null; this.confirmado = null; this.pend = null; this.semConexao = false; this.recusou = false;
      this.anotar();
      this.estado = 'fora';
      this.mudou(true);
      return;
    }
    this.uid = uid;
    this.estado = 'carregando';
    this.mudou(false);
    await this.abrir();
  }

  /** Busca a conta e decide quem está mais novo: o aparelho ou o servidor. */
  async abrir(): Promise<void> {
    const uid = this.uid, nuvem = this.nuvem;
    if (!uid || !nuvem) return;
    let c: Cadastro | null;
    try { c = await nuvem.carregar(uid); } catch { if (this.uid === uid) this.caiu(() => this.abrir()); return; }
    if (this.uid !== uid) return;
    this.semConexao = false; this.tentativas = 0; this.conferido = Date.now();
    if (!c) { this.confirmado = null; this.estado = 'sem-apelido'; this.mudou(false); return; }
    const daqui = this.pend?.uid === uid;
    this.confirmado = c;
    this.perfil = c.perfil;
    let trocou = false;
    if (!daqui) {
      if (jaEscolheu(this.progresso)) this.deposito.gravar(VISITANTE, JSON.stringify(this.progresso));
      this.pend = { uid, rev: c.jogador.rev, sujo: false, fila: [], atual: null };
      this.trocarProgresso(c.jogador.progresso);
      trocou = true;
      // Sem nada para enviar, o servidor é que está certo, mesmo que o aparelho diga outra coisa.
    } else if (this.pend!.rev !== c.jogador.rev || !this.temPendencia) { this.voltarAoServidor(); trocou = true; }
    this.anotar();
    this.estado = 'dentro';
    this.mudou(trocou);
    if (this.pend!.sujo || this.pend!.fila.length) await this.enviar();
  }

  /** Jogou em outro aparelho: vale o que está no servidor, mais as moedas e os corações das corridas que ainda não subiram. */
  private voltarAoServidor(): void {
    const c = this.confirmado!, p = this.pend!, corridas = [...p.fila, ...(p.atual ? [p.atual] : [])], q = c.jogador.progresso;
    this.trocarProgresso({ ...q, moedas: q.moedas + corridas.reduce((s, k) => s + k.moedas, 0), coracoes: q.coracoes + corridas.reduce((s, k) => s + (k.coracoes ?? 0), 0) });
    p.rev = c.jogador.rev;
    p.sujo = false;
  }

  /** Primeira vez: o progresso deste aparelho vira o da conta. */
  async criar(apelido: string): Promise<void> {
    const uid = this.uid!, creditos = patrimonio(this.progresso);
    let progresso = this.progresso;
    if (creditos > LIMITES.transferenciaMaxima) progresso = { ...progressoInicial(), personagem: this.progresso.personagem, personagens: { ...progressoInicial().personagens, [this.progresso.personagem]: true } };
    const cadastro: Cadastro = {
      jogador: { progresso: structuredClone(progresso), creditos: patrimonio(progresso), tempo: 0, partida: '', rev: 1 },
      perfil: { apelido, personagem: progresso.personagem, distancia: 0, mortes: 0, bosses: 0, totalMortes: 0, corridas: 0, partida: '' },
    };
    await this.nuvem!.criar(uid, cadastro);
    this.confirmado = cadastro;
    this.perfil = cadastro.perfil;
    this.pend = { uid, rev: 1, sujo: false, fila: [], atual: null };
    this.deposito.gravar(VISITANTE, null);
    this.anotar();
    this.trocarProgresso(progresso);
    this.estado = 'dentro';
    this.mudou(true);
  }

  // ---------- O que acontece no jogo ----------

  /** A corrida em andamento, guardada a cada parada: se a aba fechar, ela não se perde. */
  andamento(p: Partida, personagem: IdPersonagem): void {
    if (!this.pend || p.estado.tempo <= 0) return;
    this.pend.atual = corridaDe(p, personagem, this.pend.atual?.id ?? novoId());
    this.anotar();
  }
  /** A corrida acabou: entra na fila para subir. */
  terminou(): void {
    const p = this.pend, c = p?.atual;
    if (!p || !c) return;
    p.atual = null;
    if ((c.moedas > 0 || c.distancia >= 50) && p.fila.length < FILA_MAXIMA) p.fila.push(c);
    this.anotar();
    this.agendar(0);
  }
  /** Compra, troca de personagem ou de arma. */
  mexeu(): void {
    if (!this.pend) return;
    this.pend.sujo = true;
    this.anotar();
    if (!this.pend.atual) this.agendar(this.espera);
  }

  private agendar(ms: number): void {
    clearTimeout(this.relogio);
    this.relogio = setTimeout(() => { void this.enviar(); }, ms);
  }
  private caiu(repetir: () => Promise<void>): void {
    this.semConexao = true;
    // Espera cada vez mais, até cinco minutos.
    const ms = Math.min(300_000, 4000 * 2 ** this.tentativas++);
    clearTimeout(this.relogio);
    this.relogio = setTimeout(() => { void repetir(); }, ms);
    this.mudou(false);
  }

  /** Um envio por vez. */
  enviar(): Promise<void> {
    this.enviando ??= this.subir().finally(() => { this.enviando = null; });
    return this.enviando;
  }
  private async subir(): Promise<void> {
    for (;;) {
      const p = this.pend, nuvem = this.nuvem, a = this.confirmado;
      if (!p || !nuvem || !a || this.estado !== 'dentro' || p.atual || (!p.fila.length && !p.sujo)) return;
      const corrida = p.fila[0], ultima = p.fila.length <= 1, uid = p.uid;
      // Com várias corridas na fila, as compras sobem junto da última, quando todas as moedas já foram comprovadas.
      const progresso = structuredClone(ultima ? this.progresso : { ...a.jogador.progresso, moedas: a.jogador.progresso.moedas + corrida!.moedas, coracoes: a.jogador.progresso.coracoes + (corrida!.coracoes ?? 0) });
      const jogador = { ...a.jogador, progresso, rev: a.jogador.rev + 1 };
      let perfil = a.perfil;
      if (corrida) {
        jogador.creditos += ganhoDe(corrida); jogador.tempo += corrida.duracao; jogador.partida = corrida.id;
        perfil = { ...perfil, personagem: corrida.personagem as IdPersonagem, partida: corrida.id, corridas: perfil.corridas + 1, totalMortes: perfil.totalMortes + corrida.mortes,
          distancia: Math.max(perfil.distancia, corrida.distancia), mortes: Math.max(perfil.mortes, corrida.mortes), bosses: Math.max(perfil.bosses, corrida.bosses) };
      }
      if (ultima) p.sujo = false;
      try {
        if (corrida && !corridaPossivel(corrida)) throw new Recusado('corrida impossível');
        await nuvem.gravar(uid, jogador, corrida && { corrida, perfil });
      } catch (e) {
        if (this.pend !== p) return;
        p.sujo = true;
        if (e instanceof Recusado) { await this.recusado(corrida); return; }
        this.anotar();
        this.caiu(() => this.enviar());
        return;
      }
      if (this.pend !== p) return;
      if (corrida) p.fila.shift();
      this.confirmado = { jogador, perfil };
      this.perfil = perfil;
      p.rev = jogador.rev;
      this.semConexao = false; this.tentativas = 0;
      this.anotar();
      this.mudou(false);
    }
  }
  /** Outro aparelho gravou antes, ou a corrida não passou na validação. */
  private async recusado(corrida?: Corrida): Promise<void> {
    const p = this.pend!, revAntes = this.confirmado!.jogador.rev;
    let c: Cadastro | null;
    try { c = await this.nuvem!.carregar(p.uid); } catch { this.caiu(() => this.enviar()); return; }
    if (this.pend !== p) return;
    if (!c) { this.pend = null; this.anotar(); this.estado = 'sem-apelido'; this.mudou(false); return; }
    const conflito = c.jogador.rev !== revAntes;
    this.confirmado = c; this.perfil = c.perfil;
    // Se a gravação tinha chegado e só a resposta se perdeu, a corrida já está lá.
    if (corrida && (!conflito || c.jogador.partida === corrida.id)) p.fila.shift();
    this.recusou = !conflito;
    this.voltarAoServidor();
    this.anotar();
    this.mudou(true);
    if (p.fila.length) this.agendar(500);
  }

  // ---------- Perfil ----------

  /** Quantas moedas faltam para trocar de apelido. */
  get faltaParaRenomear(): number { return Math.max(0, PRECO_DO_APELIDO - this.progresso.moedas); }
  /** Troca o apelido e paga por ele. Ou acontecem as duas coisas, ou nenhuma. */
  async renomear(apelido: string, gratis = false): Promise<void> {
    if (apelido === this.perfil!.apelido) return;
    // As moedas desta sessão precisam estar comprovadas antes de gastar.
    await this.enviar();
    const p = this.pend, a = this.confirmado;
    if (!p || !a || !this.nuvem || p.atual || p.fila.length || p.sujo) throw new Error('ainda há progresso para subir');
    if (!gratis && this.faltaParaRenomear > 0) throw new SemMoedas();
    // Ocupa a vez de enviar, para nenhuma compra subir no meio.
    const troca = this.trocar(p, a, apelido, gratis);
    this.enviando = troca.then(() => {}, () => {}).finally(() => { this.enviando = null; if (p.sujo || p.fila.length) this.agendar(0); });
    await troca;
  }
  private async trocar(p: Pendencias, a: Cadastro, apelido: string, gratis: boolean): Promise<void> {
    const custo = gratis ? 0 : PRECO_DO_APELIDO, perfil = { ...a.perfil, apelido };
    this.progresso.moedas -= custo;
    const jogador = gratis ? a.jogador : { ...a.jogador, progresso: structuredClone(this.progresso), creditos: a.jogador.creditos - custo, rev: a.jogador.rev + 1 };
    try { await this.nuvem!.renomear(p.uid, perfil, a.perfil.apelido, gratis ? undefined : jogador); } catch (e) {
      if (this.pend === p) {
        this.progresso.moedas += custo;
        if (e instanceof Recusado) await this.recusado();
      }
      throw e;
    }
    if (this.pend !== p) return;
    this.confirmado = { jogador, perfil };
    this.perfil = perfil;
    p.rev = jogador.rev;
    this.guardar();
    this.anotar();
    this.mudou(false);
  }
  /** Antes de sair, tenta mandar o que falta. Devolve false se ainda há corrida presa no aparelho. */
  async podeSair(): Promise<boolean> { await this.enviar(); return !this.pend?.fila.length && !this.pend?.sujo; }
  async sair(): Promise<void> { clearTimeout(this.relogio); await this.nuvem!.sair(); }
  async apagar(): Promise<void> { clearTimeout(this.relogio); await this.enviando; await this.nuvem!.apagar(this.uid!, this.perfil!); }
}
