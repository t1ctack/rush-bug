import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, setLogLevel, updateDoc, writeBatch } from 'firebase/firestore/lite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { patrimonio, type Corrida } from '../src/config/limites';
import { Conta } from '../src/dados/conta';
import { comprarCoracoes, escolherPrimeiro, progressoInicial } from '../src/dados/progresso';
import { NuvemFirebase } from '../src/nuvem/firebase';
import { ApelidoEmUso, Recusado, type Cadastro } from '../src/nuvem/tipos';

/** O código de verdade do jogo contra as regras de verdade, num banco descartável. */
const config = { apiKey: 'demo', authDomain: 'demo', projectId: 'demo-rushbug', appId: 'demo' };
const pessoa = async (nome: string) => {
  const n = new NuvemFirebase(config, `${nome}-${Math.random()}`);
  await n.entrarDeTeste(nome);
  return { n, uid: n.auth.currentUser!.uid };
};
type Pessoa = Awaited<ReturnType<typeof pessoa>>;
const cadastro = (apelido: string, moedas = 0): Cadastro => {
  const progresso = progressoInicial(); escolherPrimeiro(progresso, 'menino'); progresso.moedas = moedas;
  return { jogador: { progresso, creditos: patrimonio(progresso), tempo: 0, partida: '', rev: 1 }, perfil: { apelido, personagem: 'menino', distancia: 0, mortes: 0, bosses: 0, totalMortes: 0, corridas: 0, partida: '' } };
};
let conta = 0;
const corrida = (o: Partial<Corrida> = {}): Corrida => ({ id: `corrida${String(++conta).padStart(16, '0')}`, personagem: 'menino', distancia: 200, duracao: 10, mortes: 3, bosses: 0, bossesFugidos: 0, moedas: 40, ...o });
/** O que o jogo mandaria depois desta corrida. */
const depois = (c: Cadastro, k: Corrida) => ({
  jogador: { ...c.jogador, progresso: { ...c.jogador.progresso, moedas: c.jogador.progresso.moedas + k.moedas }, creditos: c.jogador.creditos + k.moedas, tempo: c.jogador.tempo + k.duracao, partida: k.id, rev: c.jogador.rev + 1 },
  perfil: { ...c.perfil, partida: k.id, corridas: c.perfil.corridas + 1, totalMortes: c.perfil.totalMortes + k.mortes, distancia: Math.max(c.perfil.distancia, k.distancia), mortes: Math.max(c.perfil.mortes, k.mortes), bosses: Math.max(c.perfil.bosses, k.bosses) },
});
const recusa = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: 'permission-denied' });

setLogLevel('silent');
let ana: Pessoa, bia: Pessoa, anonimo: NuvemFirebase;
beforeAll(async () => { [ana, bia] = await Promise.all([pessoa('ana'), pessoa('bia')]); anonimo = new NuvemFirebase(config, 'ninguem'); });
afterAll(async () => { await Promise.all([ana.n.fechar(), bia.n.fechar(), anonimo.fechar()]); });

describe('caminho normal', () => {
  it('cria, corre, compra, aparece no ranking', async () => {
    await ana.n.criar(ana.uid, cadastro('Ana', 500));
    let c = (await ana.n.carregar(ana.uid))!;
    const k = corrida();
    let d = depois(c, k);
    await ana.n.gravar(ana.uid, d.jogador, { corrida: k, perfil: d.perfil });
    c = (await ana.n.carregar(ana.uid))!;
    expect(c.perfil).toMatchObject({ distancia: 200, corridas: 1, totalMortes: 3 });
    // Recorde menor não substitui o maior
    const k2 = corrida({ distancia: 90, mortes: 5 });
    d = depois(c, k2);
    await ana.n.gravar(ana.uid, d.jogador, { corrida: k2, perfil: d.perfil });
    c = (await ana.n.carregar(ana.uid))!;
    expect(c.perfil).toMatchObject({ distancia: 200, mortes: 5, corridas: 2 });
    expect(comprarCoracoes(c.jogador.progresso, 0)).toBe(true);
    await ana.n.gravar(ana.uid, { ...c.jogador, rev: c.jogador.rev + 1 });
    expect((await anonimo.ranking('distancia')).linhas[0]).toMatchObject({ apelido: 'Ana', distancia: 200 });
    expect(await anonimo.naFrente('distancia', 100)).toBe(1);
    expect(await ana.n.ultimas(ana.uid)).toHaveLength(2);
    expect(await bia.n.carregar(bia.uid).catch(() => 'recusado')).toBe(null);
  });

  it('a classe Conta inteira funciona contra o banco', async () => {
    const carla = await pessoa('carla'), p = progressoInicial(), d = new Map<string, string>();
    escolherPrimeiro(p, 'menina'); p.moedas = 700;
    const k = new Conta(p, () => {}, () => {}, { ler: (x) => d.get(x) ?? null, gravar: (x, v) => { if (v === null) d.delete(x); else d.set(x, v); } });
    k.ligar(carla.n);
    await expect.poll(() => k.estado, { timeout: 10_000 }).toBe('sem-apelido');
    await k.criar('carla_1');
    for (let i = 0; i < 3; i++) { p.moedas += 30; k.andamento({ estado: { distancia: 150, tempo: 9.2 }, moedas: 30, mortes: 1, bossesMortos: 0, volta: 0 } as never, 'menina'); k.terminou(); }
    comprarCoracoes(p, 0); k.mexeu();
    await k.enviar(); await k.enviar();
    expect(k.recusou).toBe(false);
    expect((await carla.n.carregar(carla.uid))!).toMatchObject({ jogador: { progresso: { moedas: 490, coracoes: 11 }, creditos: 790, tempo: 30 }, perfil: { corridas: 3, distancia: 150 } });
    await k.renomear('Carla2');
    await expect(bia.n.criar(bia.uid, cadastro('carla2'))).rejects.toBeInstanceOf(ApelidoEmUso);
    await k.apagar();
    expect((await getDoc(doc(anonimo.banco, 'perfis', carla.uid))).exists()).toBe(false);
    expect((await getDoc(doc(anonimo.banco, 'apelidos', 'carla2'))).exists()).toBe(false);
    await carla.n.fechar();
  });
});

describe('trapaças', () => {
  const atual = async () => (await ana.n.carregar(ana.uid))!;
  const mandar = async (k: Corrida, mexe: (d: ReturnType<typeof depois>) => void = () => {}) => { const d = depois(await atual(), k); mexe(d); await ana.n.gravar(ana.uid, d.jogador, { corrida: k, perfil: d.perfil }); };

  it('corrida impossível', async () => {
    for (const o of [{ distancia: 5000 }, { mortes: 500 }, { bosses: 1 }, { moedas: 9000 }, { duracao: 0 }, { duracao: 3000, distancia: 50_000 }, { distancia: 10.5 }, { personagem: 'outro' }]) await expect(mandar(corrida(o))).rejects.toBeInstanceOf(Recusado);
  });
  it('moeda do nada, saldo negativo e item sem pagar', async () => {
    const c = await atual(), g = (p: object, j: object = {}) => ana.n.gravar(ana.uid, { ...c.jogador, rev: c.jogador.rev + 1, progresso: { ...c.jogador.progresso, ...p }, ...j });
    for (const p of [{ moedas: 99_999 }, { moedas: -1 }, { coracoes: 500 }, { motos: 90 }, { armas: { pistola: 5, rajada: 5, canhao: 5 } }, { personagens: { menino: true, menina: true } }, { extra: 1 }]) await expect(g(p)).rejects.toBeInstanceOf(Recusado);
    await expect(g({ moedas: 5000 }, { creditos: 99_999 })).rejects.toBeInstanceOf(Recusado);
    await expect(g({}, { rev: c.jogador.rev + 5 })).rejects.toBeInstanceOf(Recusado);
  });
  it('recorde maior que o da corrida, ou a mesma corrida duas vezes', async () => {
    await expect(mandar(corrida(), (d) => { d.perfil.distancia = 9999; })).rejects.toBeInstanceOf(Recusado);
    await expect(mandar(corrida(), (d) => { d.perfil.totalMortes += 100; })).rejects.toBeInstanceOf(Recusado);
    const c = await atual(), velha = (await ana.n.ultimas(ana.uid))[0]!;
    const { quando: _, ...k } = velha, d = depois(c, k);
    await expect(ana.n.gravar(ana.uid, d.jogador, { corrida: k, perfil: d.perfil })).rejects.toBeInstanceOf(Recusado);
  });
  it('gravar direto, sem passar pelo jogo', async () => {
    const b = ana.n.banco, perfil = doc(b, 'perfis', ana.uid);
    await recusa(updateDoc(perfil, { distancia: 50_000 }));
    await recusa(updateDoc(perfil, { apelido: '<img src=x>' }));
    await recusa(updateDoc(perfil, { email: 'x@y.z' }));
    await recusa(setDoc(doc(b, 'jogadores', ana.uid, 'partidas', 'solta0000000000000000'), { ...corrida(), quando: serverTimestamp() }));
    await recusa(setDoc(doc(b, 'apelidos', 'reservado'), { uid: ana.uid }));
    await recusa(setDoc(doc(b, 'qualquer', 'coisa'), { a: 1 }));
    await recusa(getDocs(query(collection(b, 'perfis'), limit(5000))));
  });
  it('mexer na conta dos outros', async () => {
    await bia.n.criar(bia.uid, cadastro('Bia'));
    const b = bia.n.banco;
    await recusa(getDoc(doc(b, 'jogadores', ana.uid)));
    await recusa(getDoc(doc(anonimo.banco, 'jogadores', ana.uid)));
    await recusa(updateDoc(doc(b, 'perfis', ana.uid), { apelido: 'feio' }));
    await recusa(deleteDoc(doc(b, 'perfis', ana.uid)));
    await recusa(deleteDoc(doc(b, 'apelidos', 'ana')));
    // Tomar um apelido que já tem dono
    const lote = writeBatch(b); lote.set(doc(b, 'apelidos', 'ana'), { uid: bia.uid }); lote.update(doc(b, 'perfis', bia.uid), { apelido: 'ana' });
    await recusa(lote.commit());
  });
  it('transferir uma fortuna ao criar a conta', async () => {
    const duda = await pessoa('duda');
    await expect(duda.n.criar(duda.uid, cadastro('duda', 9_000_000))).rejects.toBeInstanceOf(Recusado);
    await duda.n.fechar();
  });
});
