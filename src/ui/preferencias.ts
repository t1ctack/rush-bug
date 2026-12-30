export type Posicao = 'em-pe' | 'deitado';
export interface Preferencias { posicao: Posicao; calmo: boolean; mudo: boolean; semMusica: boolean; estilo: 'quebrada' | 'neon' }

const CHAVE = 'rushbug:preferencias';

/** O navegador pode bloquear o armazenamento; nesse caso o jogo segue com o padrão. */
export function lerPreferencias(): Preferencias {
  const padrao: Preferencias = {
    posicao: innerWidth > innerHeight ? 'deitado' : 'em-pe',
    calmo: matchMedia('(prefers-reduced-motion: reduce)').matches,
    mudo: false,
    semMusica: false,
    estilo: 'quebrada',
  };
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<Preferencias>;
    return {
      posicao: salvo.posicao === 'em-pe' || salvo.posicao === 'deitado' ? salvo.posicao : padrao.posicao,
      calmo: typeof salvo.calmo === 'boolean' ? salvo.calmo : padrao.calmo,
      mudo: salvo.mudo === true,
      semMusica: salvo.semMusica === true,
      estilo: salvo.estilo === 'neon' ? 'neon' : 'quebrada',
    };
  } catch {
    return padrao;
  }
}

export function salvarPreferencias(p: Preferencias): void {
  try { localStorage.setItem(CHAVE, JSON.stringify(p)); } catch { /* sem armazenamento */ }
}
