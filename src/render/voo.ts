import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import type { ObstaculoDoCeu } from '../sim/pista';
import { CORES } from './cores';
import { peca } from './modelos';
import { Copias, materialTraco } from './pecas';
import { materialCenario } from './saopaulo';

const L = AJUSTES.faixa.largura, { altitude: ALT, alturaDoNivel: H } = AJUSTES.voo;

/** Moto voadora (blender/criaturas.py): sem rodas, duas turbinas e a bateria à mostra. Anda para -z. */
export class Veiculo {
  readonly grupo = new THREE.Group();
  private readonly chamas: THREE.Mesh[] = [];
  private readonly carga: THREE.Mesh;

  constructor() {
    const malha = new THREE.Mesh(peca('moto'), materialCenario({ leve: true }));
    malha.castShadow = true;
    this.grupo.add(malha, new THREE.Mesh(peca('moto'), materialTraco(0.02)));
    const chama = (r: number, c: number, cor: number, opacity: number) => new THREE.Mesh(new THREE.ConeGeometry(r, c, 12).rotateX(Math.PI / 2).translate(0, 0, c / 2), new THREE.MeshBasicMaterial({ color: cor, transparent: opacity < 1, opacity }));
    for (const x of [-0.76, 0.76]) {
      const c = chama(0.17, 1.2, CORES.abaixar, 0.75);
      c.add(chama(0.09, 0.62, 0xe9fdff, 1));
      c.position.set(x, -0.05, 0.99);
      this.chamas.push(c);
      this.grupo.add(c);
    }
    this.carga = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.36).translate(0, 0, -0.18), new THREE.MeshBasicMaterial({ color: CORES.subir }));
    this.carga.position.set(0, 0.29, 1.0);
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
  private readonly pecas: Record<ObstaculoDoCeu['tipo'] | 'base', Copias>;
  private readonly tempo = { value: 0 };

  constructor() {
    const material = materialCenario({ leve: true, tempo: this.tempo });
    const criar = (nome: string, n: number) => { const c = new Copias(peca(`ceu_${nome}`), material, n); this.grupo.add(c.malha); return c; };
    // Todas as peças ocupam uma casa (ou a largura toda, na ponte) e são repetidas conforme o obstáculo.
    this.pecas = { ponte: criar('ponte', 14), onibus: criar('onibus', 20), torre: criar('torre', 30), base: criar('base', 14), outdoor: criar('outdoor', 30) };
  }

  atualizar(lista: readonly ObstaculoDoCeu[], distancia: number, tempo: number): void {
    this.tempo.value = tempo;
    const p = this.pecas, todas = Object.values(p);
    todas.forEach((c) => c.comecar());
    for (const o of lista) {
      // Some assim que passa pelo jogador: não pode tapar a câmera.
      if (o.fim < distancia - 1.2 || o.inicio > distancia + 170) continue;
      const z = distancia - (o.inicio + o.fim) / 2;
      o.niveis.forEach((n, j) => {
        if (!n) return;
        const y = ALT + j * H + 0.65;
        if (o.tipo === 'ponte') { p.ponte.por(0, y, z); return; }
        // O ônibus boia, preso no ar pela gosma.
        const boia = o.tipo === 'onibus' ? Math.sin(tempo * 2 + o.inicio) * 0.025 : 0;
        o.faixas.forEach((f, i) => { if (f) p[o.tipo].por((i - 1) * L, y, z, 1, 1, 1, 0, 0, boia); });
      });
      // A torre vem do chão.
      const pe = ALT + 0.65 - H / 2;
      if (o.tipo === 'torre') o.faixas.forEach((f, i) => { if (f) p.base.por((i - 1) * L, pe / 2, z, 1, pe, 1); });
    }
    todas.forEach((c) => c.terminar());
  }
}
