import { QUALIDADES, type Qualidade } from '../config/graficos';

export type Posicao = 'em-pe' | 'deitado';
export interface Preferencias {
  posicao: Posicao;
  /** 'auto': o jogo avalia o aparelho. `medido` guarda onde ele chegou, para já começar certo na próxima vez. */
  grafico: 'auto' | Qualidade;
  medido: Qualidade | null;
  calmo: boolean;
  quadros: boolean;
  musica: boolean;
  efeitos: boolean;
  /** De 0 a 100. */
  volumeMusica: number;
  volumeEfeitos: number;
  /** Já fez ou pulou o tutorial neste aparelho. */
  tutorial: boolean;
}

const CHAVE = 'rushbug:preferencias';

/** O navegador pode bloquear o armazenamento; nesse caso o jogo segue com o padrão. */
export function lerPreferencias(): Preferencias {
  const padrao: Preferencias = {
    posicao: innerWidth > innerHeight ? 'deitado' : 'em-pe', grafico: 'auto', medido: null,
    calmo: matchMedia('(prefers-reduced-motion: reduce)').matches, quadros: false,
    musica: true, efeitos: true, volumeMusica: 80, volumeEfeitos: 80, tutorial: false,
  };
  try {
    // Nomes antigos: mudo e semMusica.
    const s = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<Preferencias> & { mudo?: boolean; semMusica?: boolean };
    const sim = (v: unknown, p: boolean) => (typeof v === 'boolean' ? v : p);
    const volume = (v: unknown, p: number) => (typeof v === 'number' && v >= 0 && v <= 100 ? v : p);
    const nivel = (v: unknown) => QUALIDADES.find((q) => q === v);
    return {
      posicao: s.posicao === 'em-pe' || s.posicao === 'deitado' ? s.posicao : padrao.posicao,
      grafico: nivel(s.grafico) ?? 'auto', medido: nivel(s.medido) ?? null,
      calmo: sim(s.calmo, padrao.calmo), quadros: sim(s.quadros, false),
      musica: sim(s.musica, !(s.mudo || s.semMusica)), efeitos: sim(s.efeitos, !s.mudo),
      volumeMusica: volume(s.volumeMusica, 80), volumeEfeitos: volume(s.volumeEfeitos, 80), tutorial: sim(s.tutorial, false),
    };
  } catch {
    return padrao;
  }
}

export function salvarPreferencias(p: Preferencias): void {
  try { localStorage.setItem(CHAVE, JSON.stringify(p)); } catch { /* sem armazenamento */ }
}
