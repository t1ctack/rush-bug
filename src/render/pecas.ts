import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Caixa colorida: [largura, altura, fundura, x, y, z, cor, inclinação em Z, giro em Y]. */
export type Caixa = [number, number, number, number, number, number, number, number?, number?];

/** Junta várias caixas numa geometria só, com a cor gravada nos vértices. */
export function montar(caixas: Caixa[]): THREE.BufferGeometry {
  const partes = caixas.map(([l, a, f, x, y, z, cor, incl = 0, giro = 0]) => {
    const g = new THREE.BoxGeometry(l, a, f);
    g.rotateZ(incl);
    g.rotateY(giro);
    g.translate(x, y, z);
    const c = new THREE.Color(cor);
    const n = g.attributes.position!.count;
    const cores = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(cores, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
    g.deleteAttribute('uv');
    return g;
  });
  const junta = mergeGeometries(partes);
  partes.forEach((p) => p.dispose());
  return junta;
}

const matriz = new THREE.Matrix4();
const posicao = new THREE.Vector3();
const giro = new THREE.Quaternion();
const euler = new THREE.Euler();
const escala = new THREE.Vector3();

/** Lista de cópias de uma mesma peça, redesenhada a cada quadro sem criar objetos. */
export class Copias {
  readonly malha: THREE.InstancedMesh;
  private n = 0;

  constructor(geometria: THREE.BufferGeometry, material: THREE.Material, private readonly maximo: number) {
    this.malha = new THREE.InstancedMesh(geometria, material, maximo);
    this.malha.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.malha.frustumCulled = false;
    this.malha.count = 0;
  }

  comecar(): void { this.n = 0; }

  por(x: number, y: number, z: number, ex = 1, ey = 1, ez = 1, rx = 0, ry = 0, rz = 0): number {
    if (this.n >= this.maximo) return -1;
    posicao.set(x, y, z);
    giro.setFromEuler(euler.set(rx, ry, rz));
    escala.set(ex, ey, ez);
    this.malha.setMatrixAt(this.n, matriz.compose(posicao, giro, escala));
    return this.n++;
  }

  terminar(): void {
    this.malha.count = this.n;
    this.malha.instanceMatrix.needsUpdate = true;
  }
}

/** Número fixo de 0 a 1 para um índice: o cenário é igual sempre que se passa por ele. */
export function fixo(a: number, b = 0): number {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const limitar = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
/** Aproxima suavemente, igual em qualquer taxa de quadros. */
export const amortecer = (de: number, para: number, forca: number, dt: number) => para + (de - para) * Math.exp(-forca * dt);
