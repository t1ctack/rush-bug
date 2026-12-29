import { AJUSTES } from '../config/ajustes';

/** De 0 (começo) a quase 1 (velocidade máxima). Só depende da distância. */
export function progresso(distancia: number): number {
  return 1 - Math.exp(-Math.max(0, distancia) / AJUSTES.velocidade.distanciaDeSubida);
}

export function velocidadeEm(distancia: number): number {
  const { inicial, maxima } = AJUSTES.velocidade;
  return inicial + (maxima - inicial) * progresso(distancia);
}

export function misturar(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
