import type { Acao } from '../sim/corrida';

/** Mudar uma tecla é mudar uma linha aqui. */
const CORRIDA: Record<string, Acao> = {
  KeyA: 'esquerda', ArrowLeft: 'esquerda',
  KeyD: 'direita', ArrowRight: 'direita',
  KeyW: 'pular', ArrowUp: 'pular',
  KeyS: 'abaixar', ArrowDown: 'abaixar',
};
export type Comando = 'confirmar' | 'pausar' | 'painel';
const MENU: Record<string, Comando> = { Space: 'confirmar', Enter: 'confirmar', Escape: 'pausar', KeyP: 'pausar', KeyF: 'painel' };

export function ouvirTeclado(aoAgir: (a: Acao) => void, aoComandar: (c: Comando) => boolean): void {
  window.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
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
