import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator, deleteUser, GoogleAuthProvider, indexedDBLocalPersistence, initializeAuth, inMemoryPersistence, onAuthStateChanged, reauthenticateWithPopup, signInWithCredential, signInWithPopup, signOut, type Auth } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getCount, getDoc, getDocs, getFirestore, limit, orderBy, query, serverTimestamp, startAfter, Timestamp, where, writeBatch, type Firestore } from 'firebase/firestore/lite';
import { LIMITES, type Corrida } from '../config/limites';
import { ApelidoEmUso, Desistiu, JanelaBloqueada, Recusado, type Cadastro, type CorridaFeita, type Jogador, type Linha, type Nuvem, type Perfil, type Placar } from './tipos';

export interface ConfigFirebase { apiKey: string; authDomain: string; projectId: string; appId: string }

const codigo = (e: unknown) => (e as { code?: string }).code ?? '';
/** Troca os códigos do Firebase pelos erros que o jogo entende. */
async function traduzir<T>(p: Promise<T>): Promise<T> {
  try { return await p; } catch (e) {
    const c = codigo(e);
    if (c.includes('permission-denied')) throw new Recusado(c);
    if (/popup-closed|cancelled-popup|user-cancelled/.test(c)) throw new Desistiu(c);
    if (c.includes('popup-blocked')) throw new JanelaBloqueada(c);
    throw e;
  }
}

/** Contas e rankings no Firebase, plano gratuito. Quem valida são as regras em firebase/. */
export class NuvemFirebase implements Nuvem {
  readonly app: FirebaseApp;
  readonly auth: Auth;
  readonly banco: Firestore;

  /** `emulador`: só para os testes automáticos, com um banco de mentira na própria máquina. */
  constructor(config: ConfigFirebase, emulador?: string) {
    this.app = initializeApp(config, emulador);
    this.auth = initializeAuth(this.app, emulador ? { persistence: inMemoryPersistence } : { persistence: [indexedDBLocalPersistence, browserLocalPersistence], popupRedirectResolver: browserPopupRedirectResolver });
    this.banco = getFirestore(this.app);
    if (emulador) {
      connectAuthEmulator(this.auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectFirestoreEmulator(this.banco, '127.0.0.1', 8080);
    }
  }

  aoMudar(fn: (uid: string | null) => void): void { onAuthStateChanged(this.auth, (u) => fn(u?.uid ?? null)); }

  async entrar(): Promise<void> {
    const google = new GoogleAuthProvider();
    // Em aparelho dividido, a pessoa escolhe com qual conta entrar.
    google.setCustomParameters({ prompt: 'select_account' });
    await traduzir(signInWithPopup(this.auth, google));
  }
  async entrarDeTeste(sub: string): Promise<void> { await signInWithCredential(this.auth, GoogleAuthProvider.credential(JSON.stringify({ sub, email: `${sub}@teste.dev`, email_verified: true }))); }
  async fechar(): Promise<void> { await deleteApp(this.app); }
  async sair(): Promise<void> { await signOut(this.auth); }

  private jogador(uid: string) { return doc(this.banco, 'jogadores', uid); }
  private perfil(uid: string) { return doc(this.banco, 'perfis', uid); }
  private apelido(a: string) { return doc(this.banco, 'apelidos', a.toLowerCase()); }
  private partidas(uid: string) { return collection(this.banco, 'jogadores', uid, 'partidas'); }

  async carregar(uid: string): Promise<Cadastro | null> {
    const [j, p] = await traduzir(Promise.all([getDoc(this.jogador(uid)), getDoc(this.perfil(uid))]));
    if (!j.exists() || !p.exists()) return null;
    return { jogador: j.data() as Jogador, perfil: p.data() as Perfil };
  }

  async criar(uid: string, { jogador, perfil }: Cadastro): Promise<void> {
    if ((await getDoc(this.apelido(perfil.apelido))).exists()) throw new ApelidoEmUso();
    const b = writeBatch(this.banco), agora = serverTimestamp();
    b.set(this.jogador(uid), { ...jogador, criado: agora, atualizado: agora });
    b.set(this.perfil(uid), { ...perfil, desde: agora });
    b.set(this.apelido(perfil.apelido), { uid });
    await traduzir(b.commit());
  }

  async gravar(uid: string, jogador: Jogador, com?: { corrida: Corrida; perfil: Perfil }): Promise<void> {
    const b = writeBatch(this.banco), agora = serverTimestamp(), { progresso, creditos, tempo, partida, rev } = jogador;
    b.update(this.jogador(uid), { progresso, creditos, tempo, partida, rev, atualizado: agora });
    if (com) {
      const { id, ...corrida } = com.corrida, { distancia, mortes, bosses, totalMortes, corridas, personagem } = com.perfil;
      b.set(doc(this.partidas(uid), id), { ...corrida, quando: agora });
      b.update(this.perfil(uid), { distancia, mortes, bosses, totalMortes, corridas, personagem, partida: id });
    }
    await traduzir(b.commit());
  }

  async renomear(uid: string, perfil: Perfil, antigo: string, pago?: Jogador): Promise<void> {
    const novo = this.apelido(perfil.apelido), temDono = async () => (await traduzir(getDoc(novo))).data()?.uid !== undefined;
    const b = writeBatch(this.banco);
    // Mudar só maiúsculas mantém o mesmo registro.
    if (antigo.toLowerCase() !== perfil.apelido.toLowerCase()) {
      if (await temDono()) throw new ApelidoEmUso();
      b.set(novo, { uid });
      b.delete(this.apelido(antigo));
    }
    b.update(this.perfil(uid), { apelido: perfil.apelido });
    if (pago) { const { progresso, creditos, rev } = pago; b.update(this.jogador(uid), { progresso, creditos, rev, atualizado: serverTimestamp() }); }
    try { await traduzir(b.commit()); } catch (e) {
      // Outra pessoa pode ter pego o nome entre a conferência e a gravação.
      if (e instanceof Recusado && antigo.toLowerCase() !== perfil.apelido.toLowerCase() && await temDono()) throw new ApelidoEmUso();
      throw e;
    }
  }

  async apagar(uid: string, perfil: Perfil): Promise<void> {
    // O Google pede para confirmar quem é antes de apagar um acesso antigo.
    const u = this.auth.currentUser!;
    if (Date.now() - Date.parse(u.metadata.lastSignInTime ?? '') > 4 * 60_000) await traduzir(reauthenticateWithPopup(u, new GoogleAuthProvider()));
    for (;;) {
      const lote = await getDocs(query(this.partidas(uid), limit(400)));
      if (lote.empty) break;
      const b = writeBatch(this.banco);
      lote.forEach((d) => b.delete(d.ref));
      await traduzir(b.commit());
    }
    const b = writeBatch(this.banco);
    b.delete(this.apelido(perfil.apelido));
    b.delete(this.perfil(uid));
    b.delete(this.jogador(uid));
    await traduzir(b.commit());
    await deleteUser(u);
  }

  async ranking(placar: Placar, depoisDe?: Linha): Promise<{ linhas: Linha[]; temMais: boolean }> {
    const n = LIMITES.pagina, ordem = [where(placar, '>', 0), orderBy(placar, 'desc'), orderBy('__name__', 'desc')];
    const r = await traduzir(getDocs(query(collection(this.banco, 'perfis'), ...ordem, ...(depoisDe ? [startAfter(depoisDe[placar], depoisDe.uid)] : []), limit(n + 1))));
    return { linhas: r.docs.slice(0, n).map((d) => ({ ...(d.data() as Perfil), uid: d.id })), temMais: r.size > n };
  }
  async naFrente(placar: Placar, valor: number): Promise<number> {
    return (await traduzir(getCount(query(collection(this.banco, 'perfis'), where(placar, '>', valor), orderBy(placar, 'desc'), limit(LIMITES.posicaoMaxima))))).data().count;
  }
  async ultimas(uid: string): Promise<CorridaFeita[]> {
    const r = await traduzir(getDocs(query(this.partidas(uid), orderBy('quando', 'desc'), limit(5))));
    return r.docs.map((d) => { const { quando, ...c } = d.data() as Omit<Corrida, 'id'> & { quando: Timestamp }; return { ...c, id: d.id, quando: quando.toMillis() }; });
  }
}
