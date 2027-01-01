import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import type { ItemNaPista } from '../sim/pista';
import { CORES } from './cores';
import { peca } from './modelos';
import { Copias, limitar, materialTraco } from './pecas';
import { materialCenario } from './saopaulo';

const chama = (r: number, c: number, cor: number, opacity: number) => new THREE.Mesh(new THREE.ConeGeometry(r, c, 12).rotateX(Math.PI / 2).translate(0, 0, c / 2), new THREE.MeshBasicMaterial({ color: cor, transparent: opacity < 1, opacity }));
function fogo(r: number, c: number): THREE.Mesh {
  const f = chama(r, c, CORES.abaixar, 0.75);
  f.add(chama(r * 0.53, c * 0.52, 0xe9fdff, 1));
  return f;
}
const comTraco = (nome: string, traco: number): THREE.Mesh[] => {
  const malha = new THREE.Mesh(peca(nome), materialCenario({ leve: true }));
  malha.castShadow = true;
  return [malha, new THREE.Mesh(peca(nome), materialTraco(traco))];
};

/** Moto voadora (blender/criaturas.py): sem rodas, duas turbinas e a bateria à mostra. Anda para -z, rente à rua. */
export class Veiculo {
  readonly grupo = new THREE.Group();
  private readonly chamas: THREE.Mesh[] = [];
  private readonly carga: THREE.Mesh;

  constructor() {
    this.grupo.add(...comTraco('moto', 0.02));
    for (const x of [-0.76, 0.76]) {
      const c = fogo(0.17, 1.2);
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

  /** `deitada`: de 0 a 1, para passar por baixo das coisas. `empina`: sobe o bico no pulo. */
  atualizar(ligada: boolean, x: number, y: number, inclina: number, deitada: number, empina: number, bateria: number, tempo: number): void {
    this.grupo.visible = ligada;
    if (!ligada) return;
    this.grupo.position.set(x, y + 0.34 + Math.sin(tempo * 5) * 0.04, 0);
    this.grupo.rotation.set(-0.05 + empina, -inclina * 0.4, -inclina * 1.2 + deitada * 1.05);
    const fraca = bateria < 0.2;
    this.chamas.forEach((c, i) => c.scale.set(1, 1, (fraca && Math.floor(tempo * 12) % 3 === 0 ? 0.2 : 0.8) + Math.sin(tempo * 45 + i * 2) * 0.2));
    this.carga.scale.z = Math.max(0.05, bateria);
    (this.carga.material as THREE.MeshBasicMaterial).color.setHex(fraca ? CORES.desviar : CORES.subir);
  }
}

/** Jetpack vestido. Quem diz onde ficam as costas é o Personagem. */
export class Jetpack {
  readonly grupo = new THREE.Group();
  private readonly chamas: THREE.Mesh[] = [];

  constructor() {
    this.grupo.add(...comTraco('jetpack', 0.012));
    for (const x of [-0.2, 0.2]) {
      const c = fogo(0.1, 0.95);
      c.rotation.x = Math.PI / 2;
      c.position.set(x, -0.42, -0.06);
      this.chamas.push(c);
      this.grupo.add(c);
    }
    this.grupo.visible = false;
  }
  atualizar(resto: number, tempo: number): void {
    const falha = resto < 0.12 && Math.floor(tempo * 12) % 3 === 0;
    this.chamas.forEach((c, i) => c.scale.set(1, 1, (falha ? 0.2 : 0.95) + Math.sin(tempo * 48 + i * 2) * 0.22));
  }
}

/** Itens para pegar: giram sobre um disco de luz, com uma coluna que se vê de longe. */
export class Itens {
  readonly grupo = new THREE.Group();
  private readonly corpo: Copias;
  private readonly traco: Copias;
  private readonly disco: Copias;
  private readonly coluna: Copias;

  constructor() {
    const luz = (opacity: number, side: THREE.Side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color: 0xffe79a, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side });
    this.corpo = new Copias(peca('jetpack'), materialCenario({ leve: true }), 4);
    this.traco = new Copias(peca('jetpack'), materialTraco(0.016), 4);
    this.disco = new Copias(new THREE.RingGeometry(0.5, 0.86, 28).rotateX(-Math.PI / 2), luz(0.9), 4);
    this.coluna = new Copias(new THREE.CylinderGeometry(0.6, 0.8, 3.4, 20, 1, true).translate(0, 1.7, 0), luz(0.2, THREE.DoubleSide), 4);
    for (const c of [this.corpo, this.traco, this.disco, this.coluna]) this.grupo.add(c.malha);
  }

  atualizar(lista: readonly ItemNaPista[], distancia: number, tempo: number): void {
    const todas = [this.corpo, this.traco, this.disco, this.coluna];
    todas.forEach((c) => c.comecar());
    for (const i of lista) {
      const z = distancia - i.s;
      if (i.pego || z > 3 || z < -130) continue;
      const x = i.faixa * AJUSTES.faixa.largura, y = 1.25 + Math.sin(tempo * 3.2) * 0.12, e = 1.9 * limitar((z + 130) / 12);
      for (const c of [this.corpo, this.traco]) c.por(x, y, z, e, e, e, 0, tempo * 2.4, 0.12);
      const pulso = 1 + Math.sin(tempo * 6) * 0.08;
      this.disco.por(x, 0.06, z, pulso, 1, pulso);
      this.coluna.por(x, 0, z, 1, 1, 1);
    }
    todas.forEach((c) => c.terminar());
  }
}
