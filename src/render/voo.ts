import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import type { ObstaculoDoCeu } from '../sim/pista';
import { CORES } from './cores';
import { bola, caixa, cilindro, Copias, juntar, materialContorno, materialDesenho } from './pecas';

const L = AJUSTES.faixa.largura, { altitude: ALT, alturaDoNivel: H } = AJUSTES.voo;
type Parte = [THREE.BufferGeometry, number];

/** Moto voadora: sem rodas, dois propulsores e bateria à mostra. Olha para -z. */
export class Veiculo {
  readonly grupo = new THREE.Group();
  private readonly chamas: THREE.Mesh[] = [];
  private readonly carga: THREE.Mesh;

  constructor() {
    const corpo = juntar([
      [caixa(0.42, 0.3, 1.7, 0, 0.02, 0), 0x3b3856], [bola(0.34, 0, 0.12, -0.78, 0.8, 0.75, 1.25, 12), 0xff7a3d], [caixa(0.3, 0.12, 0.8, 0, 0.23, 0.22), 0x17142c],
      [caixa(0.34, 0.22, 0.5, 0, 0.2, 0.86, 0.35), 0xff7a3d], [caixa(0.86, 0.06, 0.07, 0, 0.62, -0.52), 0x17142c], [caixa(0.08, 0.42, 0.08, 0, 0.42, -0.6, 0.3), 0x3b3856],
      [caixa(1.5, 0.09, 0.4, 0, -0.05, 0.34), 0x3b3856], [cilindro(0.2, 0.25, 0.95, -0.76, -0.05, 0.35, Math.PI / 2), 0xf6f2ff], [cilindro(0.2, 0.25, 0.95, 0.76, -0.05, 0.35, Math.PI / 2), 0xf6f2ff],
      [caixa(0.9, 0.07, 0.3, 0, -0.08, -0.62), 0x3b3856], [bola(0.16, -0.5, -0.08, -0.62, 1, 0.7, 1.4, 8), 0xf6f2ff], [bola(0.16, 0.5, -0.08, -0.62, 1, 0.7, 1.4, 8), 0xf6f2ff],
    ] satisfies Parte[]);
    const malha = new THREE.Mesh(corpo, materialDesenho());
    malha.castShadow = true;
    this.grupo.add(malha, new THREE.Mesh(corpo, materialContorno(0.022)));
    for (const x of [-0.76, 0.76]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.19, 1.2, 10).rotateX(Math.PI / 2).translate(0, 0, 0.6), new THREE.MeshBasicMaterial({ color: CORES.abaixar, transparent: true, opacity: 0.85 }));
      c.position.set(x, -0.05, 0.82);
      this.chamas.push(c);
      this.grupo.add(c);
    }
    this.carga = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.42).translate(0, 0, -0.21), new THREE.MeshBasicMaterial({ color: CORES.subir }));
    this.carga.position.set(0, 0.36, 1.06);
    this.carga.rotation.x = 0.35;
    this.grupo.add(this.carga);
    this.grupo.visible = false;
  }

  atualizar(voando: boolean, x: number, y: number, inclina: number, bateria: number, tempo: number): void {
    this.grupo.visible = voando;
    if (!voando) return;
    this.grupo.position.set(x, y + 0.34 + Math.sin(tempo * 5) * 0.04, 0);
    this.grupo.rotation.set(-0.05, -inclina * 0.4, -inclina * 1.2);
    const fraca = bateria < 0.2;
    this.chamas.forEach((c, i) => c.scale.set(1, 1, (fraca && Math.floor(tempo * 12) % 3 === 0 ? 0.2 : 0.8) + Math.sin(tempo * 45 + i * 2) * 0.2));
    this.carga.scale.z = Math.max(0.05, bateria);
    (this.carga.material as THREE.MeshBasicMaterial).color.setHex(fraca ? CORES.desviar : CORES.subir);
  }
}

/** Obstáculos do voo, todos com borda vermelha: ali não se passa. */
export class Ceu {
  readonly grupo = new THREE.Group();
  private readonly pecas: Record<ObstaculoDoCeu['tipo'], [Copias, Copias]>;

  constructor() {
    const fosco = new THREE.MeshLambertMaterial({ vertexColors: true }), aceso = new THREE.MeshBasicMaterial({ vertexColors: true }), R = CORES.desviar;
    const borda = (l: number, a: number, z: number): Parte[] => [[caixa(l, 0.1, 0.1, 0, a / 2, z), R], [caixa(l, 0.1, 0.1, 0, -a / 2, z), R], [caixa(0.1, a, 0.1, -l / 2, 0, z), R], [caixa(0.1, a, 0.1, l / 2, 0, z), R]];
    const criar = (corpo: Parte[], brilho: Parte[], n = 14): [Copias, Copias] => {
      const p: [Copias, Copias] = [new Copias(juntar(corpo), fosco, n), new Copias(juntar(brilho), aceso, n)];
      p.forEach((c) => this.grupo.add(c.malha));
      return p;
    };
    // Todas as peças ocupam uma casa (ou a largura toda, na ponte) e são repetidas conforme o obstáculo.
    this.pecas = {
      ponte: criar([[caixa(19, 1.35, 2.5), 0x4a4579], [caixa(19.2, 0.16, 2.7, 0, 0.72, 0), 0x6d66a6]], [[caixa(L * 3, 0.1, 0.1, 0, 0.66, 1.28), R], [caixa(L * 3, 0.1, 0.1, 0, -0.66, 1.28), R], ...[-1, 0, 1].flatMap((k): Parte[] => [[caixa(1, 0.15, 0.06, k * L, 0, 1.28, 0, 0, 0.7), R], [caixa(1, 0.15, 0.06, k * L, 0, 1.28, 0, 0, -0.7), R]])]),
      onibus: criar([[caixa(2.0, 1.3, 7), 0x5a5396], [caixa(1.7, 0.3, 6.4, 0, 0.75, 0), 0x3b3767], [cilindro(0.3, 0.3, 6, -0.75, -0.7, 0, Math.PI / 2), 0x25224a], [cilindro(0.3, 0.3, 6, 0.75, -0.7, 0, Math.PI / 2), 0x25224a]],
        [[caixa(1.6, 0.42, 0.06, 0, 0.26, 3.52), 0xffe0a6], [caixa(0.04, 0.4, 5.8, -1.02, 0.22, 0), 0xffe0a6], [caixa(0.04, 0.4, 5.8, 1.02, 0.22, 0), 0xffe0a6], [caixa(0.34, 0.2, 0.08, -0.72, -0.38, 3.52), R], [caixa(0.34, 0.2, 0.08, 0.72, -0.38, 3.52), R], ...borda(2.06, 1.36, 3.5)], 20),
      torre: criar([[caixa(1.9, 2.32, 2.3), 0x37336a], [caixa(1.5, 0.3, 2.4, 0, 0.6, 0), 0x25224a], [caixa(1.5, 0.3, 2.4, 0, -0.6, 0), 0x25224a]], [[caixa(0.1, 2.32, 0.1, -0.95, 0, 1.16), R], [caixa(0.1, 2.32, 0.1, 0.95, 0, 1.16), R], [caixa(1.3, 0.16, 0.06, 0, 0, 1.18, 0, 0, 0.78), R], [caixa(1.3, 0.16, 0.06, 0, 0, 1.18, 0, 0, -0.78), R]], 30),
      outdoor: criar([[caixa(2.2, 2.1, 0.4), 0x17142c]], [...borda(2.16, 2.06, 0.22), [caixa(1.3, 0.2, 0.06, 0, 0, 0.23, 0, 0, 0.78), R], [caixa(1.3, 0.2, 0.06, 0, 0, 0.23, 0, 0, -0.78), R]], 30),
    };
  }

  atualizar(lista: readonly ObstaculoDoCeu[], distancia: number): void {
    const todas = Object.values(this.pecas).flat();
    todas.forEach((c) => c.comecar());
    for (const o of lista) {
      // Some assim que passa pelo jogador: não pode tapar a câmera.
      if (o.fim < distancia - 1.2 || o.inicio > distancia + 170) continue;
      const z = distancia - (o.inicio + o.fim) / 2;
      o.niveis.forEach((n, j) => {
        if (!n) return;
        const y = ALT + j * H + 0.65;
        if (o.tipo === 'ponte') { this.pecas.ponte.forEach((c) => c.por(0, y, z)); return; }
        o.faixas.forEach((f, i) => { if (f) this.pecas[o.tipo].forEach((c) => c.por((i - 1) * L, y, z)); });
      });
      // A torre vem do chão.
      if (o.tipo === 'torre') o.faixas.forEach((f, i) => { if (f) this.pecas.torre[0].por((i - 1) * L, ALT / 2 - 0.6, z, 0.7, ALT / 2.32, 0.7); });
    }
    todas.forEach((c) => c.terminar());
  }
}
