export type Qualidade = 'baixo' | 'medio' | 'alto';
export const QUALIDADES: readonly Qualidade[] = ['baixo', 'medio', 'alto'];
export const NOME_DA_QUALIDADE: Record<Qualidade, string> = { baixo: 'Baixo', medio: 'Médio', alto: 'Alto' };

export interface Grafico {
  /** Pontos desenhados por ponto da tela, no máximo. */
  escala: number;
  /** Tamanho do mapa de sombra. 0 = sem sombra projetada. */
  sombra: number;
  /** Shaders mais simples. */
  leve: boolean;
  /** Até quantos metros à frente a cidade é desenhada. */
  frente: number;
  /** Prédios altos atrás da primeira fileira. */
  fundo: boolean;
  /** Contorno de desenho nos personagens. */
  traco: boolean;
}

export function graficoDe(q: Qualidade, celular: boolean): Grafico {
  if (q === 'baixo') return { escala: 1, sombra: 0, leve: true, frente: 115, fundo: false, traco: false };
  if (q === 'medio') return { escala: celular ? 1.5 : 1.25, sombra: celular ? 0 : 1024, leve: celular, frente: 150, fundo: true, traco: true };
  return { escala: 2, sombra: 2048, leve: false, frente: 185, fundo: true, traco: true };
}

/** O que dá para saber do aparelho sem pedir nada à pessoa. */
export interface Aparelho { placa: string; memoria: number; nucleos: number; celular: boolean }

/** Primeiro palpite. Depois o jogo mede os quadros de verdade e corrige para baixo se precisar. */
export function avaliarAparelho(a: Aparelho): Qualidade {
  const p = a.placa.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(p)) return 'baixo';
  if (a.memoria <= 3 || a.nucleos <= 2) return 'baixo';
  if (a.celular) {
    if (/apple/.test(p)) return 'alto';
    const adreno = /adreno[^0-9]*(\d{3})/.exec(p), mali = /mali-g(\d{2,3})/.exec(p);
    if (adreno) return Number(adreno[1]) >= 730 ? 'alto' : Number(adreno[1]) >= 610 ? 'medio' : 'baixo';
    if (mali) return Number(mali[1]) >= 710 ? 'alto' : Number(mali[1]) >= 57 ? 'medio' : 'baixo';
    return a.memoria >= 6 ? 'medio' : 'baixo';
  }
  if (/nvidia|geforce|rtx|gtx|radeon rx|radeon pro|apple m|arc/.test(p)) return 'alto';
  if (/intel.*(hd graphics|gma)/.test(p)) return 'baixo';
  return 'medio';
}

export const descer = (q: Qualidade): Qualidade => (q === 'alto' ? 'medio' : 'baixo');
