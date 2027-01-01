import { beforeEach, describe, expect, it } from 'vitest';
import { patrimonio } from '../src/config/limites';
import { PRECO_DO_APELIDO } from '../src/config/loja';
import { Conta, type Deposito } from '../src/dados/conta';
import { comprarCoracoes, escolherPrimeiro, interpretar, progressoInicial, type Progresso } from '../src/dados/progresso';
import { ApelidoEmUso, SemMoedas } from '../src/nuvem/tipos';
import { NuvemDeMentira } from '../src/nuvem/memoria';
import type { Partida } from '../src/sim/partida';

/** Um aparelho: progresso, armazenamento e conta. */
function aparelho(nuvem: NuvemDeMentira, guardado = new Map<string, string>()) {
  const d: Deposito = { ler: (k) => guardado.get(k) ?? null, gravar: (k, v) => { if (v === null) guardado.delete(k); else guardado.set(k, v); } };
  const progresso: Progresso = interpretar(d.ler('p'));
  const conta = new Conta(progresso, () => d.gravar('p', JSON.stringify(progresso)), () => {}, d, 1e8);
  return { progresso, conta, guardado, d, ligar: async () => { conta.ligar(nuvem); await pausa(); } };
}
const pausa = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const corrida = (moedas: number, distancia = 1000, tempo = 60, mortes = 9): Partida => ({ estado: { distancia, tempo }, moedas, mortes, bossesMortos: 0, volta: 0 }) as unknown as Partida;
type Aparelho = ReturnType<typeof aparelho>;
/** As moedas caem na carteira durante a corrida, como no jogo. */
function correr(a: Aparelho, moedas: number, ...r: [number?, number?, number?]): void {
  a.progresso.moedas += moedas;
  a.conta.andamento(corrida(moedas, ...r), a.progresso.personagem);
  a.d.gravar('p', JSON.stringify(a.progresso));
}

let nuvem: NuvemDeMentira, agora: number;
beforeEach(() => { agora = 1e12; nuvem = new NuvemDeMentira(() => agora); });

async function cadastrado(moedas = 0): Promise<Aparelho> {
  const a = aparelho(nuvem);
  escolherPrimeiro(a.progresso, 'menino');
  a.progresso.moedas = moedas;
  await a.ligar();
  await nuvem.entrar(); await pausa();
  expect(a.conta.estado).toBe('sem-apelido');
  await a.conta.criar('Ana');
  agora += 3600_000;
  return a;
}

describe('conta', () => {
  it('leva o progresso local, mas o ranking começa do zero', async () => {
    const a = await cadastrado(1234);
    expect(a.conta.estado).toBe('dentro');
    expect(nuvem.contas.get('ana')!.jogador.progresso.moedas).toBe(1234);
    expect(nuvem.contas.get('ana')!.perfil.distancia).toBe(0);
  });

  it('corrida terminada vira crédito, recorde e histórico', async () => {
    const a = await cadastrado();
    correr(a, 100, 1500); a.conta.terminou(); await a.conta.enviar();
    correr(a, 40, 700, 40, 30); a.conta.terminou(); await a.conta.enviar();
    const c = nuvem.contas.get('ana')!;
    expect(c.jogador).toMatchObject({ creditos: 140, tempo: 100 });
    expect(c.perfil).toMatchObject({ distancia: 1500, mortes: 30, totalMortes: 39, corridas: 2 });
    expect(c.feitas).toHaveLength(2);
  });

  it('sem conexão guarda tudo e manda depois, com as compras', async () => {
    const a = await cadastrado();
    nuvem.semConexao = true;
    for (let i = 0; i < 4; i++) { correr(a, 100); a.conta.terminou(); await a.conta.enviar(); }
    expect(comprarCoracoes(a.progresso, 0)).toBe(true); a.conta.mexeu();
    expect(a.conta.semConexao).toBe(true);
    nuvem.semConexao = false;
    await a.conta.enviar();
    expect(a.conta.pendentes).toBe(0);
    const j = nuvem.contas.get('ana')!.jogador;
    expect(j.progresso).toMatchObject({ moedas: 100, coracoes: 11 });
    expect(patrimonio(j.progresso)).toBeLessThanOrEqual(j.creditos);
  });

  it('fechar a aba no meio da corrida não perde nada', async () => {
    const a = await cadastrado();
    correr(a, 70);
    const b = aparelho(nuvem, a.guardado);
    nuvem.dentro = 'ana';
    await b.ligar(); await b.conta.enviar();
    expect(nuvem.contas.get('ana')!.jogador).toMatchObject({ creditos: 70 });
    expect(b.progresso.moedas).toBe(70);
  });

  it('dois aparelhos: vale o servidor, somando as corridas que faltavam', async () => {
    const a = await cadastrado(1000), b = aparelho(nuvem);
    nuvem.dentro = 'ana'; await b.ligar();
    expect(b.progresso.moedas).toBe(1000);
    comprarCoracoes(b.progresso, 0); b.conta.mexeu(); await b.conta.enviar();
    correr(a, 50); a.conta.terminou(); await a.conta.enviar(); await pausa(); await a.conta.enviar();
    expect(a.progresso).toMatchObject({ moedas: 750, coracoes: 11 });
    expect(nuvem.contas.get('ana')!.jogador.progresso).toMatchObject({ moedas: 750, coracoes: 11 });
  });

  it('coração achado na pista sobe com a corrida, sem gastar o que a pessoa já comprovou', async () => {
    const a = await cadastrado(0), comCoracao = (metros: number) => ({ ...corrida(100, metros, 120), coracoes: 1 }) as Partida;
    a.progresso.coracoes = 11; a.progresso.moedas = 100; a.conta.mexeu();
    a.conta.andamento(comCoracao(2500), 'menino'); a.conta.terminou(); await a.conta.enviar();
    const c = nuvem.contas.get(a.conta.uid!)!;
    expect(a.conta.recusou).toBe(false);
    expect(c.jogador.progresso).toMatchObject({ coracoes: 11, moedas: 100 });
    expect(c.jogador.creditos).toBe(patrimonio(c.jogador.progresso));
    // Perto demais para ter achado um: não passa, e o que já estava salvo continua.
    a.progresso.coracoes = 12; a.conta.mexeu();
    a.conta.andamento(comCoracao(1500), 'menino'); a.conta.terminou(); await a.conta.enviar();
    expect(a.conta.recusou).toBe(true);
    expect(a.progresso.coracoes).toBe(11);
  });

  it('outro aparelho jogou antes: o coração da corrida que faltava não se perde', async () => {
    const a = await cadastrado(0), b = aparelho(nuvem);
    await b.ligar(); await pausa();
    correr(b, 50); b.conta.terminou(); await b.conta.enviar();
    a.progresso.coracoes++; a.progresso.moedas += 100;
    a.conta.andamento({ ...corrida(100, 2500, 120), coracoes: 1 } as Partida, 'menino'); a.conta.terminou();
    await a.conta.enviar(); await pausa(); await a.conta.enviar();
    expect(nuvem.contas.get(a.conta.uid!)!.jogador.progresso).toMatchObject({ coracoes: 11, moedas: 150 });
  });

  it('moeda inventada no navegador não passa', async () => {
    const a = await cadastrado(200);
    a.progresso.moedas = 999_999; a.conta.mexeu(); await a.conta.enviar();
    expect(a.conta.recusou).toBe(true);
    expect(a.progresso.moedas).toBe(200);
    correr(a, 9_000, 100); a.conta.terminou(); await a.conta.enviar();
    expect(a.progresso.moedas).toBe(200);
    expect(nuvem.contas.get('ana')!.perfil.corridas).toBe(0);
  });

  it('corrida mais longa que a vida da conta não passa', async () => {
    const a = await cadastrado();
    correr(a, 0, 90_000, 4000); a.conta.terminou(); await a.conta.enviar();
    expect(nuvem.contas.get('ana')!.perfil.distancia).toBe(0);
  });

  it('entrar numa conta que já existe não apaga o progresso de visitante', async () => {
    await cadastrado(500);
    const b = aparelho(nuvem);
    escolherPrimeiro(b.progresso, 'menina'); b.progresso.moedas = 33;
    nuvem.dentro = null; await b.ligar(); await nuvem.entrar(); await pausa();
    expect(b.progresso.moedas).toBe(500);
    await b.conta.sair(); await pausa();
    expect(b.progresso).toMatchObject({ moedas: 33, personagem: 'menina' });
  });

  it('apelido repetido, mesmo com outra caixa, é avisado', async () => {
    await cadastrado();
    const b = aparelho(nuvem); escolherPrimeiro(b.progresso, 'menina');
    nuvem.dentro = null; nuvem.proximo = 'bia'; await b.ligar(); await nuvem.entrar(); await pausa();
    await expect(b.conta.criar('ANA')).rejects.toThrow();
    await b.conta.criar('Bia');
    expect(b.conta.perfil!.apelido).toBe('Bia');
  });

  it('trocar de apelido cobra uma vez, e só quando dá certo', async () => {
    const a = await cadastrado(PRECO_DO_APELIDO + 500), c = () => nuvem.contas.get('ana')!;
    nuvem.contas.set('bia', { ...structuredClone(c()), perfil: { ...c().perfil, apelido: 'Bia' } });
    await expect(a.conta.renomear('BIA')).rejects.toBeInstanceOf(ApelidoEmUso);
    nuvem.semConexao = true;
    await expect(a.conta.renomear('Nova')).rejects.toThrow();
    nuvem.semConexao = false;
    expect(a.progresso.moedas).toBe(PRECO_DO_APELIDO + 500);
    await a.conta.renomear('Ana');
    expect(a.progresso.moedas).toBe(PRECO_DO_APELIDO + 500);
    await a.conta.renomear('Nova');
    expect(a.progresso.moedas).toBe(500);
    expect(c()).toMatchObject({ perfil: { apelido: 'Nova' }, jogador: { creditos: 500, progresso: { moedas: 500 } } });
    await expect(a.conta.renomear('Outra')).rejects.toBeInstanceOf(SemMoedas);
    // Depois da troca, o resto continua subindo.
    expect(comprarCoracoes(a.progresso, 0)).toBe(true); a.conta.mexeu(); await a.conta.enviar();
    correr(a, 80); a.conta.terminou(); await a.conta.enviar();
    expect(a.conta.recusou).toBe(false);
    expect(c().jogador.progresso.moedas).toBe(280);
    expect(c().perfil).toMatchObject({ apelido: 'Nova', corridas: 1 });
  });

  it('uma aba velha gravou por cima do aparelho: ao abrir, vale o servidor', async () => {
    const a = await cadastrado(100);
    correr(a, 500); a.conta.terminou(); await a.conta.enviar();
    // A aba esquecida ainda tinha 100 moedas na memória.
    a.d.gravar('p', JSON.stringify({ ...a.progresso, moedas: 100, recorde: { distancia: 0, mortes: 0, bosses: 0 } }));
    const b = aparelho(nuvem, a.guardado);
    expect(b.progresso.moedas).toBe(100);
    await b.ligar();
    expect(b.progresso.moedas).toBe(600);
    b.conta.mexeu(); await b.conta.enviar();
    expect(nuvem.contas.get('ana')!.jogador.progresso.moedas).toBe(600);
  });
  it('compra feita antes de a conta responder não se perde', async () => {
    const a = await cadastrado(1000);
    const b = aparelho(nuvem, new Map(a.guardado));
    comprarCoracoes(b.progresso, 0); b.conta.mexeu();
    await b.ligar(); await b.conta.enviar();
    expect(nuvem.contas.get('ana')!.jogador.progresso).toMatchObject({ coracoes: 11 });
  });
  it('a aba que perdeu a vez não envia mais nada', async () => {
    const a = await cadastrado(0);
    correr(a, 50); a.conta.terminou(); a.conta.parar(); await a.conta.enviar();
    expect(nuvem.contas.get('ana')!.feitas).toHaveLength(0);
    const b = aparelho(nuvem, a.guardado); await b.ligar(); await b.conta.enviar();
    expect(nuvem.contas.get('ana')!.feitas).toHaveLength(1);
    expect(b.progresso.moedas).toBe(50);
  });

  it('progresso absurdo começa do zero na conta', async () => {
    const a = await cadastrado(9_000_000);
    expect(a.progresso.moedas).toBe(0);
    expect(progressoInicial().coracoes).toBe(a.progresso.coracoes);
  });

  it('jogar sem conta não chama o servidor', async () => {
    const a = aparelho(nuvem); await a.ligar();
    correr(a, 10); a.conta.terminou(); a.conta.mexeu(); await a.conta.enviar();
    expect(nuvem.gravacoes).toBe(0);
    expect(a.conta.estado).toBe('fora');
  });
});
