import type { Acao } from '../sim/corrida';

const DISTANCIA = 22;

/**
 * Deslizar o dedo. A ação sai assim que o dedo anda um pouco, sem esperar ele levantar.
 * Dá para emendar direções sem tirar o dedo; repetir a mesma direção pede um novo toque.
 */
export function ouvirToque(alvo: HTMLElement, girado: () => 0 | 90 | -90, aoAgir: (a: Acao) => void): void {
  let id: number | null = null;
  let x0 = 0, y0 = 0;
  let ultima: Acao | null = null;

  alvo.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' || id !== null) return;
    id = ev.pointerId;
    x0 = ev.clientX; y0 = ev.clientY;
    ultima = null;
  });
  alvo.addEventListener('pointermove', (ev) => {
    if (ev.pointerId !== id) return;
    const [dx, dy] = desgirar(ev.clientX - x0, ev.clientY - y0, girado());
    if (Math.max(Math.abs(dx), Math.abs(dy)) < DISTANCIA) return;
    const acao: Acao = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'esquerda' : 'direita') : (dy < 0 ? 'pular' : 'abaixar');
    x0 = ev.clientX; y0 = ev.clientY;
    if (acao === ultima) return;
    ultima = acao;
    aoAgir(acao);
  });
  const soltar = (ev: PointerEvent) => { if (ev.pointerId === id) id = null; };
  window.addEventListener('pointerup', soltar);
  window.addEventListener('pointercancel', soltar);
}

/** Com a tela girada por nós, o "para cima" do jogador não é o "para cima" do aparelho. */
export function desgirar(dx: number, dy: number, graus: 0 | 90 | -90): [number, number] {
  if (graus === 90) return [dy, -dx];
  if (graus === -90) return [-dy, dx];
  return [dx, dy];
}
