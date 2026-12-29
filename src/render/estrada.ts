import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import { CORES } from './cores';
import { Copias, fixo, limitar, montar, type Caixa } from './pecas';

const PLACA = 3;
const ATRAS = 12;
const FRENTE = 186;

/** A pista é feita de placas. As que ficam para trás se soltam e caem no vazio. */
export class Estrada {
  readonly grupo = new THREE.Group();
  private readonly placas: Copias[];
  private readonly guias: Copias;
  private readonly postes: Copias;

  constructor() {
    const L = AJUSTES.faixa.largura;
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const n = Math.ceil((ATRAS + FRENTE) / PLACA) + 3;
    const placa = (cor: number, comRisco: boolean) => {
      const c: Caixa[] = [[L - 0.02, 0.5, PLACA - 0.03, 0, -0.25, 0, cor]];
      if (comRisco) c.push([0.09, 0.02, PLACA * 0.55, L / 2 - 0.02, 0.005, 0, CORES.faixa]);
      return montar(c);
    };
    this.placas = [
      new Copias(placa(CORES.asfalto, true), material, n * 2),
      new Copias(placa(CORES.asfaltoClaro, true), material, n * 2),
      new Copias(placa(CORES.asfalto, false), material, n),
    ];
    this.guias = new Copias(montar([
      [0.5, 0.85, PLACA - 0.08, 0, 0.1, 0, CORES.guia],
      [0.12, 0.1, PLACA - 0.08, 0, 0.56, 0, CORES.ceuMeio],
    ]), material, n * 2);
    this.postes = new Copias(montar([
      [0.16, 6, 0.16, 0, 3, 0, CORES.guia],
      [1.9, 0.14, 0.24, -0.9, 6, 0, CORES.guia],
      [1.1, 0.07, 0.3, -1.2, 5.9, 0, 0xfff3d6],
    ]), material, 40);
    for (const c of [...this.placas, this.guias, this.postes]) {
      c.malha.receiveShadow = true;
      this.grupo.add(c.malha);
    }
  }

  atualizar(distancia: number, tempo: number): void {
    const L = AJUSTES.faixa.largura;
    const todas = [...this.placas, this.guias, this.postes];
    todas.forEach((c) => c.comecar());
    const primeira = Math.floor((distancia - ATRAS) / PLACA);
    const ultima = Math.floor((distancia + FRENTE) / PLACA);
    for (let i = primeira; i <= ultima; i++) {
      const falta = (i + 0.5) * PLACA - distancia;
      for (let k = -2; k <= 2; k++) {
        const atraso = fixo(i, k + 5);
        // Cai só depois que o jogador passou: nada some debaixo dele.
        const q = Math.max(0, -falta - PLACA / 2 - 0.5 - atraso * 1.5);
        const y = -q * q * 0.5;
        const giro = q * (atraso - 0.5) * 0.35;
        const treme = q > 0 ? Math.sin(tempo * 40 + atraso * 30) * 0.05 : 0;
        const tam = 1 - limitar(q / 9) * 0.6;
        if (Math.abs(k) === 2) {
          this.guias.por(k * 0.5 * (3 * L + 0.55) + treme, y, -falta, 1, tam, tam, giro, 0, giro);
        } else {
          const c = k === 1 ? this.placas[2]! : this.placas[(i + k) & 1]!;
          c.por(k * L + treme, y, -falta, tam, 1, tam, giro, 0, -giro);
        }
      }
      if (i % 7 === 0) {
        const lado = (i / 7) & 1 ? 1 : -1;
        const q = Math.max(0, -falta - 1);
        this.postes.por(lado * 4.4, -q * q * 0.2, -falta, 1, 1, 1, 0, lado > 0 ? 0 : Math.PI, q * 0.06 * lado);
      }
    }
    todas.forEach((c) => c.terminar());
  }
}
