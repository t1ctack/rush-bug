import { LOTE, LOTES_POR_QUADRA } from './cidade';

export type IdMapa = 'saopaulo' | 'neon';
export const MAPAS: readonly IdMapa[] = ['saopaulo', 'neon'];

interface Trecho { inicio: number; mapa: IdMapa }
/** Metros antes e depois do portal em que uma luz vira a outra. */
const ANTES = 30, DEPOIS = 10;

/**
 * Sorteia a ordem dos mapas. A troca acontece sempre num cruzamento, onde as duas cidades se encaixam.
 * Com mais mapas na lista, o próximo é qualquer um menos o atual.
 */
export class Roteiro {
  private trechos: Trecho[] = [];

  constructor(private readonly sorte: () => number = Math.random, private readonly mapas: readonly IdMapa[] = MAPAS) { this.reiniciar(0); }

  reiniciar(distancia: number, primeiro?: IdMapa): void {
    this.trechos = [{ inicio: -Infinity, mapa: primeiro ?? this.um(this.mapas) }];
    this.esticar(Math.floor(distancia / LOTE));
  }

  private um(lista: readonly IdMapa[]): IdMapa { return lista[Math.min(lista.length - 1, Math.floor(this.sorte() * lista.length))]!; }

  /** Garante roteiro bem além do que se vê a partir deste lote. */
  private esticar(lote: number): void {
    while (true) {
      const u = this.trechos[this.trechos.length - 1]!;
      if (u.inicio > lote + 60) return;
      const de = Number.isFinite(u.inicio) ? u.inicio : lote;
      // De 5 a 9 quadras em cada mapa: uns 25 a 45 segundos.
      const quadra = Math.ceil(de / LOTES_POR_QUADRA) + 5 + Math.floor(this.sorte() * 5);
      this.trechos.push({ inicio: quadra * LOTES_POR_QUADRA, mapa: this.um(this.mapas.filter((m) => m !== u.mapa)) });
    }
  }

  mapaNoLote(lote: number): IdMapa {
    this.esticar(lote);
    let m = this.trechos[0]!.mapa;
    for (const t of this.trechos) { if (t.inicio > lote) break; m = t.mapa; }
    return m;
  }

  /** Divisas entre dois pontos do caminho, em metros. */
  divisas(de: number, ate: number): number[] {
    this.esticar(Math.floor(ate / LOTE));
    return this.trechos.slice(1).map((t) => t.inicio * LOTE).filter((d) => d >= de && d <= ate);
  }

  /** Quais luzes valem aqui e quanto da segunda já entrou. */
  luzEm(distancia: number): { de: IdMapa; para: IdMapa; quanto: number } {
    const [d] = this.divisas(distancia - DEPOIS, distancia + ANTES);
    if (d === undefined) { const m = this.mapaNoLote(Math.floor(distancia / LOTE)); return { de: m, para: m, quanto: 0 }; }
    const t = Math.min(1, Math.max(0, (distancia - d + ANTES) / (ANTES + DEPOIS)));
    const lote = Math.round(d / LOTE);
    return { de: this.mapaNoLote(lote - 1), para: this.mapaNoLote(lote), quanto: t * t * (3 - 2 * t) };
  }
}
