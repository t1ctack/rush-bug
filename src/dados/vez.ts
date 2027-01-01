/**
 * Só uma aba joga por vez. Cada aba guarda o progresso na memória; com duas abertas,
 * a esquecida gravava o saldo antigo por cima do novo.
 */
const DONA = 'rushbug:aba', CANAL = 'rushbug:aba';
const eu = crypto.randomUUID();
const dona = (): string | null => { try { return localStorage.getItem(DONA); } catch { return null; } };
const assumir = () => { try { localStorage.setItem(DONA, eu); } catch { /* sem armazenamento não há o que misturar */ } };

let assumiu = false, perdeu = false;
/** Quem perdeu a vez não grava mais nada. Conferido a cada gravação. */
export const minhaVez = (): boolean => { if (!assumiu) return true; if (perdeu) return false; const d = dona(); return d === null || d === eu; };

interface Aba {
  /** Esta aba tem uma corrida em andamento? Então ela não cede sozinha. */
  ocupada(): boolean;
  /** Salva o que falta. Depois disto, esta aba não grava mais. */
  ceder(): void;
  /** A outra aba está no meio de uma corrida: só resolve quando a pessoa pedir para jogar aqui. */
  perguntar(): Promise<void>;
}

/** Resolve quando esta aba pode ler e gravar o progresso. */
export async function pegarVez(aba: Aba): Promise<void> {
  const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CANAL);
  const pedir = (forcar: boolean) => new Promise<'livre' | 'ocupada'>((ok) => {
    // Sem resposta: a outra aba travou ou já fechou.
    const limite = setTimeout(() => ok('livre'), 700);
    canal!.onmessage = (m: MessageEvent<{ de: string; resposta?: 'livre' | 'ocupada' }>) => { if (m.data.resposta) { clearTimeout(limite); ok(m.data.resposta); } };
    canal!.postMessage({ de: eu, pedido: forcar ? 'forcar' : 'pedir' });
  });
  if (canal && dona() && (await pedir(false)) === 'ocupada') { await aba.perguntar(); await pedir(true); }
  assumir();
  assumiu = true;

  // Uma vez perdida, não volta: mesmo que a outra aba feche, a memória desta está velha.
  let cedendo = false;
  const perder = () => { if (!cedendo) { cedendo = true; aba.ceder(); perdeu = true; } };
  if (canal) canal.onmessage = (m: MessageEvent<{ pedido?: 'pedir' | 'forcar' }>) => {
    if (!m.data.pedido || cedendo) return;
    if (m.data.pedido === 'pedir' && aba.ocupada()) { canal.postMessage({ de: eu, resposta: 'ocupada' }); return; }
    perder();
    canal.postMessage({ de: eu, resposta: 'livre' });
  };
  window.addEventListener('storage', (ev) => { if (ev.key === DONA && ev.newValue && ev.newValue !== eu) perder(); });
  window.addEventListener('pagehide', () => { try { if (dona() === eu) localStorage.removeItem(DONA); } catch { /* nada a soltar */ } });
  // Voltou pelo botão "voltar" do navegador: a memória pode estar velha.
  window.addEventListener('pageshow', (ev) => { if (ev.persisted) location.reload(); });
}
