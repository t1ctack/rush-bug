import type { Acao } from '../sim/corrida';

const DISTANCIA = 22;

export type Giro = 0 | 90 | -90;

interface Dedo { x: number; y: number; x0: number; y0: number; quando: number; ultima: Acao | null; mirando: boolean }

export interface Toques {
  girado(): Giro;
  agir(a: Acao): void;
  /** Encostou o dedo. Devolve true se havia um alvo ali e o tiro já saiu. */
  encostar(x: number, y: number): boolean;
  /** Toque curto onde não havia alvo: atira naquela direção. */
  tocar(x: number, y: number): void;
}

/**
 * Cada dedo é independente: um move enquanto o outro atira.
 * Deslizar move, e a ação sai assim que o dedo anda um pouco. Tocar atira.
 * Dá para emendar direções sem tirar o dedo; repetir a mesma pede um novo toque.
 */
export function ouvirToque(alvo: HTMLElement, t: Toques): { mirando(): { x: number; y: number } | null } {
  const dedos = new Map<number, Dedo>();

  alvo.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' || (ev.target as HTMLElement).closest('button, a, input, label, .rolagem')) return;
    dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, quando: performance.now(), ultima: null, mirando: t.encostar(ev.clientX, ev.clientY) });
  });
  alvo.addEventListener('pointermove', (ev) => {
    const d = dedos.get(ev.pointerId);
    if (!d) return;
    d.x = ev.clientX; d.y = ev.clientY;
    const [dx, dy] = desgirar(d.x - d.x0, d.y - d.y0, t.girado());
    if (Math.max(Math.abs(dx), Math.abs(dy)) < DISTANCIA) return;
    const acao: Acao = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'esquerda' : 'direita') : (dy < 0 ? 'pular' : 'abaixar');
    d.x0 = d.x; d.y0 = d.y;
    d.mirando = false;
    if (acao === d.ultima) return;
    d.ultima = acao;
    t.agir(acao);
  });
  window.addEventListener('pointerup', (ev) => {
    const d = dedos.get(ev.pointerId);
    if (d && !d.ultima && !d.mirando && performance.now() - d.quando < 280) t.tocar(d.x, d.y);
    dedos.delete(ev.pointerId);
  });
  window.addEventListener('pointercancel', (ev) => dedos.delete(ev.pointerId));
  return { mirando: () => [...dedos.values()].find((d) => d.mirando) ?? null };
}

/** Com a tela girada por nós, o "para cima" do jogador não é o "para cima" do aparelho. */
export function desgirar(dx: number, dy: number, graus: Giro): [number, number] {
  if (graus === 90) return [dy, -dx];
  if (graus === -90) return [-dy, dx];
  return [dx, dy];
}
