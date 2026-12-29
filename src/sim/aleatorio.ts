/** Gerador próprio (mulberry32): o mesmo seed dá a mesma sequência em qualquer navegador. */
export class Aleatorio {
  private estado: number;

  constructor(seed: number) {
    this.estado = seed >>> 0;
  }

  /** De 0 (inclusive) a 1 (exclusive). */
  proximo(): number {
    this.estado = (this.estado + 0x6d2b79f5) >>> 0;
    let t = this.estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  entre(min: number, max: number): number {
    return min + (max - min) * this.proximo();
  }

  inteiro(min: number, max: number): number {
    return Math.floor(this.entre(min, max + 1));
  }

  escolher<T>(lista: readonly T[]): T {
    return lista[Math.floor(this.proximo() * lista.length)]!;
  }

  embaralhar<T>(lista: T[]): T[] {
    for (let i = lista.length - 1; i > 0; i--) {
      const j = Math.floor(this.proximo() * (i + 1));
      [lista[i], lista[j]] = [lista[j]!, lista[i]!];
    }
    return lista;
  }
}

/** Cada sistema tem o próprio seed: mexer num não embaralha os outros. */
export function seedPara(seed: number, sistema: string): number {
  let h = seed >>> 0;
  for (let i = 0; i < sistema.length; i++) h = Math.imul(h ^ sistema.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}
