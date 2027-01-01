import { corridaPossivel, LIMITES, patrimonio, type Corrida, ganhoDe } from '../config/limites';
import { ehAdm } from '../config/adm';
import { PRECO_DO_APELIDO } from '../config/loja';
import { ApelidoEmUso, Recusado, type Cadastro, type CorridaFeita, type Jogador, type Linha, type Nuvem, type Perfil, type Placar } from './tipos';

/** Servidor de mentira para os testes, com as mesmas recusas das regras de verdade. Fica fora da versão publicada. */
export class NuvemDeMentira implements Nuvem {
  readonly contas = new Map<string, Cadastro & { criado: number; feitas: CorridaFeita[] }>();
  semConexao = false;
  gravacoes = 0;
  proximo = 'ana';
  private avisar: (uid: string | null) => void = () => {};

  constructor(public agora: () => number = Date.now, public dentro: string | null = null) {}

  private async ir(): Promise<void> { await Promise.resolve(); if (this.semConexao) throw new Error('sem conexão'); }
  aoMudar(fn: (uid: string | null) => void): void { this.avisar = fn; queueMicrotask(() => fn(this.dentro)); }
  async entrar(): Promise<void> { await this.ir(); this.dentro = this.proximo; this.avisar(this.dentro); }
  async sair(): Promise<void> { this.dentro = null; this.avisar(null); }
  async carregar(uid: string): Promise<Cadastro | null> {
    await this.ir();
    const c = this.contas.get(uid);
    return c ? structuredClone({ jogador: c.jogador, perfil: c.perfil }) : null;
  }
  private livre(apelido: string, uid: string): boolean { return ![...this.contas].some(([u, c]) => u !== uid && c.perfil.apelido.toLowerCase() === apelido.toLowerCase()); }
  async criar(uid: string, c: Cadastro): Promise<void> {
    await this.ir();
    if (!this.livre(c.perfil.apelido, uid)) throw new ApelidoEmUso();
    if (patrimonio(c.jogador.progresso) > c.jogador.creditos || c.jogador.creditos > LIMITES.transferenciaMaxima || c.jogador.rev !== 1) throw new Recusado('criar');
    this.contas.set(uid, { ...structuredClone(c), criado: this.agora(), feitas: [] });
  }
  async gravar(uid: string, j: Jogador, com?: { corrida: Corrida; perfil: Perfil }): Promise<void> {
    await this.ir();
    const c = this.contas.get(uid), a = c?.jogador;
    if (!c || !a || j.rev !== a.rev + 1 || patrimonio(j.progresso) > j.creditos || j.progresso.moedas < 0) throw new Recusado('gravar');
    if (com) {
      const k = com.corrida;
      if (!corridaPossivel(k) || c.feitas.some((f) => f.id === k.id) || j.partida !== k.id || j.creditos !== a.creditos + ganhoDe(k) || j.tempo !== a.tempo + k.duracao || j.tempo * 1000 > this.agora() - c.criado + LIMITES.segundosDeFolga * 1000) throw new Recusado('corrida');
      c.feitas.unshift({ ...k, quando: this.agora() });
      c.perfil = structuredClone(com.perfil);
    } else if (j.creditos !== a.creditos || j.tempo !== a.tempo || j.partida !== a.partida) throw new Recusado('moeda sem corrida');
    c.jogador = structuredClone(j);
    this.gravacoes++;
  }
  async renomear(uid: string, p: Perfil, _antigo: string, pago?: Jogador): Promise<void> {
    await this.ir();
    const c = this.contas.get(uid)!, a = c.jogador;
    if (!this.livre(p.apelido, uid)) throw new ApelidoEmUso();
    if (pago ? pago.rev !== a.rev + 1 || pago.creditos !== a.creditos - PRECO_DO_APELIDO || patrimonio(pago.progresso) > pago.creditos || pago.progresso.moedas < 0 : !ehAdm(uid)) throw new Recusado('renomear');
    if (pago) c.jogador = structuredClone(pago);
    c.perfil = { ...c.perfil, apelido: p.apelido };
  }
  async apagar(uid: string): Promise<void> { await this.ir(); this.contas.delete(uid); this.dentro = null; this.avisar(null); }
  private ordenar(placar: Placar): Linha[] { return [...this.contas].map(([uid, c]) => ({ ...c.perfil, uid })).filter((l) => l[placar] > 0).sort((a, b) => b[placar] - a[placar] || (a.uid < b.uid ? 1 : -1)); }
  async ranking(placar: Placar, depois?: Linha): Promise<{ linhas: Linha[]; temMais: boolean }> {
    await this.ir();
    const l = this.ordenar(placar), i = depois ? l.findIndex((x) => x.uid === depois.uid) + 1 : 0;
    return { linhas: l.slice(i, i + LIMITES.pagina), temMais: l.length > i + LIMITES.pagina };
  }
  async naFrente(placar: Placar, valor: number): Promise<number> { await this.ir(); return Math.min(LIMITES.posicaoMaxima, this.ordenar(placar).filter((l) => l[placar] > valor).length); }
  async ultimas(uid: string): Promise<CorridaFeita[]> { await this.ir(); return this.contas.get(uid)!.feitas.slice(0, 5); }
}
