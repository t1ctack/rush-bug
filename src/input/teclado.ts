import type { Acao } from '../sim/corrida';

/** Mudar uma tecla é mudar uma linha aqui. */
const CORRIDA: Record<string, Acao> = {
  KeyA: 'esquerda', ArrowLeft: 'esquerda',
  KeyD: 'direita', ArrowRight: 'direita',
  KeyW: 'pular', ArrowUp: 'pular',
  KeyS: 'abaixar', ArrowDown: 'abaixar',
};
export type Comando = 'confirmar' | 'pausar' | 'painel' | 'recarregar' | 'voar' | 'carta1' | 'carta2' | 'carta3';
const MENU: Record<string, Comando> = { Space: 'confirmar', Enter: 'confirmar', Escape: 'pausar', KeyP: 'pausar', KeyF: 'painel', KeyR: 'recarregar', KeyE: 'voar',
  Digit1: 'carta1', Digit2: 'carta2', Digit3: 'carta3', Numpad1: 'carta1', Numpad2: 'carta2', Numpad3: 'carta3' };

export function ouvirTeclado(aoAgir: (a: Acao) => void, aoComandar: (c: Comando) => boolean): void {
  window.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    // Escrevendo o apelido, W, A, S e D são letras.
    if (ev.target instanceof HTMLInputElement && ev.target.type === 'text' && ev.code !== 'Escape') return;
    const acao = CORRIDA[ev.code];
    if (acao) {
      ev.preventDefault();
      if (!ev.repeat) aoAgir(acao);
      return;
    }
    const comando = MENU[ev.code];
    if (comando && !ev.repeat && aoComandar(comando)) ev.preventDefault();
  });
}
