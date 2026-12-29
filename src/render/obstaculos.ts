import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import type { Pista } from '../sim/pista';
import { CORES } from './cores';
import { Copias, montar, type Caixa } from './pecas';

const VISAO = 150;
const MODULO = AJUSTES.obstaculo.bloco.comprimento;

/** Barreira listrada, na altura do joelho: pule. */
function barreira(): { corpo: Caixa[]; brilho: Caixa[] } {
  const corpo: Caixa[] = [[0.16, 0.9, 0.5, -0.8, 0.45, 0, CORES.corpoObstaculo], [0.16, 0.9, 0.5, 0.8, 0.45, 0, CORES.corpoObstaculo],
    [1.9, 0.46, 0.2, 0, 0.62, 0, CORES.corpoObstaculo]];
  const brilho: Caixa[] = [[1.94, 0.09, 0.26, 0, 0.88, 0, CORES.pular]];
  for (let i = -2; i <= 2; i++) brilho.push([0.17, 0.38, 0.03, i * 0.37, 0.6, 0.11, CORES.pular, -0.5]);
  return { corpo, brilho };
}

/** Placa flutuante com setas para baixo: deslize. */
function placaSuspensa(): { corpo: Caixa[]; brilho: Caixa[] } {
  const corpo: Caixa[] = [[2.0, 1.75, 0.5, 0, 2.05, 0, CORES.corpoObstaculo]];
  const brilho: Caixa[] = [[2.06, 0.13, 0.56, 0, 1.2, 0, CORES.abaixar]];
  for (const x of [-0.55, 0, 0.55]) for (const y of [1.72, 2.2]) {
    brilho.push([0.3, 0.09, 0.03, x - 0.09, y, 0.27, CORES.abaixar, -0.8], [0.3, 0.09, 0.03, x + 0.09, y, 0.27, CORES.abaixar, 0.8]);
  }
  return { corpo, brilho };
}

/** Bloco alto com X: troque de faixa. */
function bloco(): { corpo: Caixa[]; brilho: Caixa[] } {
  const m = MODULO / 2;
  const corpo: Caixa[] = [[1.9, 2.8, MODULO - 0.06, 0, 1.4, 0, CORES.corpoObstaculo]];
  const c = CORES.desviar;
  const brilho: Caixa[] = [
    [1.5, 0.2, 0.04, 0, 1.45, m, c, 0.86], [1.5, 0.2, 0.04, 0, 1.45, m, c, -0.86],
    [1.96, 0.1, 0.1, 0, 2.8, m - 0.05, c], [0.08, 0.1, MODULO, -0.94, 2.8, 0, c], [0.08, 0.1, MODULO, 0.94, 2.8, 0, c], [1.94, 0.08, MODULO - 0.02, 0, 0.06, 0, c],
    [0.08, 2.8, 0.08, -0.94, 1.4, m - 0.05, c], [0.08, 2.8, 0.08, 0.94, 1.4, m - 0.05, c],
  ];
  return { corpo, brilho };
}

export class Obstaculos {
  readonly grupo = new THREE.Group();
  private readonly pecas: Record<'baixo' | 'alto' | 'bloco', [Copias, Copias]>;

  constructor() {
    const fosco = new THREE.MeshLambertMaterial({ vertexColors: true });
    const aceso = new THREE.MeshBasicMaterial({ vertexColors: true });
    const criar = (p: { corpo: Caixa[]; brilho: Caixa[] }, n: number): [Copias, Copias] => {
      const par: [Copias, Copias] = [new Copias(montar(p.corpo), fosco, n), new Copias(montar(p.brilho), aceso, n)];
      par[0].malha.castShadow = true;
      this.grupo.add(par[0].malha, par[1].malha);
      return par;
    };
    this.pecas = { baixo: criar(barreira(), 60), alto: criar(placaSuspensa(), 60), bloco: criar(bloco(), 240) };
  }

  atualizar(pista: Pista, indice: number, distancia: number): void {
    const todas = Object.values(this.pecas).flat();
    todas.forEach((c) => c.comecar());
    for (let i = indice; i < pista.obstaculos.length; i++) {
      const o = pista.obstaculos[i]!;
      if (o.inicio > distancia + VISAO) break;
      if (o.fim < distancia - 9) continue;
      const x = o.faixa * AJUSTES.faixa.largura;
      const comprimento = o.fim - o.inicio;
      const partes = o.tipo === 'bloco' ? Math.max(1, Math.round(comprimento / MODULO)) : 1;
      const cada = comprimento / partes;
      const esticar = o.tipo === 'bloco' ? cada / MODULO : 1;
      for (let k = 0; k < partes; k++) {
        const falta = o.inicio + (k + 0.5) * cada - distancia;
        const q = Math.max(0, -falta - 2.4);
        const y = -q * q * 0.3;
        for (const c of this.pecas[o.tipo]) c.por(x, y, -falta, 1, 1, esticar, 0, 0, q * 0.05);
      }
    }
    todas.forEach((c) => c.terminar());
  }
}
