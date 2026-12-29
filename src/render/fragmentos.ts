import * as THREE from 'three';
import { CORES } from './cores';
import { Copias } from './pecas';

interface Pedaco { x: number; y: number; z: number; vx: number; vy: number; vz: number; vida: number; total: number; tam: number; cor: THREE.Color }
const PALETA = [CORES.desviar, 0xf23bd8, CORES.abaixar, CORES.faixa, CORES.asfaltoClaro].map((c) => new THREE.Color(c));
const POEIRA = [new THREE.Color(CORES.faixa), new THREE.Color(CORES.ceuMeio)];
const MAXIMO = 260;

/** Pixels soltos: poeira de pouso, batida e os restos do que foi apagado. */
export class Fragmentos {
  readonly malha: THREE.InstancedMesh;
  private readonly copias: Copias;
  private lista: Pedaco[] = [];
  private acumulado = 0;

  constructor() {
    this.copias = new Copias(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), MAXIMO);
    this.malha = this.copias.malha;
    this.malha.setColorAt(0, PALETA[0]!);
  }

  limpar(): void { this.lista = []; }

  private soltar(p: Pedaco): void { if (this.lista.length < MAXIMO) this.lista.push(p); }

  poeira(x: number, quantos = 9): void {
    for (let i = 0; i < quantos; i++) {
      const a = Math.random() * 6.28;
      this.soltar({ x, y: 0.08, z: 0.1, vx: Math.cos(a) * 2.6, vy: 1 + Math.random() * 1.8, vz: Math.sin(a) * 2 + 3, vida: 0.34, total: 0.34, tam: 0.1, cor: POEIRA[i % 2]! });
    }
  }

  explodir(x: number, y: number, quantos = 90): void {
    for (let i = 0; i < quantos; i++) {
      const vida = 0.5 + Math.random() * 0.9;
      this.soltar({ x: x + (Math.random() - 0.5) * 0.6, y: y + Math.random() * 1.6, z: (Math.random() - 0.5) * 0.5,
        vx: (Math.random() - 0.5) * 11, vy: 1 + Math.random() * 8, vz: Math.random() * 7 - 1.5, vida, total: vida, tam: 0.1 + Math.random() * 0.2, cor: PALETA[i % PALETA.length]! });
    }
  }

  atualizar(dt: number, velocidade: number): void {
    // Restos da pista subindo atrás do jogador, no ritmo da corrida.
    this.acumulado += dt * velocidade * 1.5;
    for (; this.acumulado > 1; this.acumulado--) {
      const vida = 0.7 + Math.random() * 0.6;
      this.soltar({ x: (Math.random() - 0.5) * 8, y: -0.6, z: 1.8 + Math.random() * 3, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 4.5, vz: velocidade * 0.12,
        vida, total: vida, tam: 0.08 + Math.random() * 0.2, cor: PALETA[Math.floor(Math.random() * PALETA.length)]! });
    }
    this.copias.comecar();
    this.lista = this.lista.filter((p) => (p.vida -= dt) > 0);
    for (const p of this.lista) {
      p.vy -= 11 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = p.tam * Math.min(1, (p.vida / p.total) * 2);
      const n = this.copias.por(p.x, p.y, p.z, t, t, t);
      if (n >= 0) this.malha.setColorAt(n, p.cor);
    }
    this.copias.terminar();
    if (this.malha.instanceColor) this.malha.instanceColor.needsUpdate = true;
  }
}
