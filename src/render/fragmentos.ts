import * as THREE from 'three';
import { CORES } from './cores';
import { Copias } from './pecas';

interface Pedaco { x: number; y: number; z: number; vx: number; vy: number; vz: number; vida: number; total: number; tam: number; cor: THREE.Color }
const PALETA = [CORES.desviar, 0xf23bd8, CORES.abaixar, CORES.faixa, CORES.asfaltoClaro].map((c) => new THREE.Color(c));
/** Pingos da gosma: quase tudo preto, com um colorido aqui e ali. */
const PINGOS = [0x07060d, 0x100c1c, 0x07060d, 0x0d0a18, 0x07060d, 0xf23bd8, 0x07060d, 0x100c1c, 0x35e0e6, 0x07060d, 0xff3f5e].map((c) => new THREE.Color(c));
const POEIRA = [new THREE.Color(CORES.faixa), new THREE.Color(CORES.ceuMeio)];
const DOURADO = [new THREE.Color(CORES.moeda), new THREE.Color(0xfff2c2)];
const MAXIMO = 420;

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

  poeira(x: number, quantos = 9, y = 0): void {
    for (let i = 0; i < quantos; i++) {
      const a = Math.random() * 6.28;
      this.soltar({ x, y: y + 0.08, z: 0.1, vx: Math.cos(a) * 2.6, vy: 1 + Math.random() * 1.8, vz: Math.sin(a) * 2 + 3, vida: 0.34, total: 0.34, tam: 0.1, cor: POEIRA[i % 2]! });
    }
  }

  faiscas(x: number, y: number, z: number, quantos = 6, forca = 5): void {
    for (let i = 0; i < quantos; i++) {
      const vida = 0.16 + Math.random() * 0.2;
      this.soltar({ x, y, z, vx: (Math.random() - 0.5) * forca * 2, vy: (Math.random() - 0.3) * forca * 1.6, vz: Math.random() * forca, vida, total: vida, tam: 0.09 + Math.random() * 0.1, cor: DOURADO[i % 2]! });
    }
  }

  explodir(x: number, y: number, quantos = 90, z = 0, tamanho = 1): void {
    for (let i = 0; i < quantos; i++) {
      const vida = 0.5 + Math.random() * 0.9;
      this.soltar({ x: x + (Math.random() - 0.5) * 0.6, y: y + Math.random() * 1.6, z: z + (Math.random() - 0.5) * 0.5 * tamanho,
        vx: (Math.random() - 0.5) * 11 * tamanho, vy: 1 + Math.random() * 8 * tamanho, vz: Math.random() * 7 - 1.5, vida, total: vida, tam: (0.1 + Math.random() * 0.2) * tamanho, cor: (i % 3 ? PINGOS[i % PINGOS.length] : PALETA[i % PALETA.length])! });
    }
  }

  atualizar(dt: number, velocidade: number): void {
    // Pingos de gosma saltando atrás do jogador, no ritmo da corrida.
    this.acumulado += dt * velocidade * 1.5;
    for (; this.acumulado > 1; this.acumulado--) {
      const vida = 0.7 + Math.random() * 0.6;
      this.soltar({ x: (Math.random() - 0.5) * 13, y: 0.2, z: 1.6 + Math.random() * 3, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 4.5, vz: velocidade * 0.12,
        vida, total: vida, tam: 0.1 + Math.random() * 0.24, cor: PINGOS[Math.floor(Math.random() * PINGOS.length)]! });
    }
    this.copias.comecar();
    this.lista = this.lista.filter((p) => (p.vida -= dt) > 0);
    for (const p of this.lista) {
      p.vy -= 11 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = p.tam * Math.min(1, (p.vida / p.total) * 2);
      const n = this.copias.por(p.x, p.y, p.z, t, t, t);
      this.copias.tingir(n, p.cor);
    }
    this.copias.terminar();
  }
}
