import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import type { IdNaPista } from '../config/itens';
import type { ItemNaPista, ObstaculoDoCeu } from '../sim/pista';
import { CORES } from './cores';
import { peca } from './modelos';
import { Copias, limitar, materialTraco } from './pecas';
import { materialCenario } from './saopaulo';

const L = AJUSTES.faixa.largura, { altitude: ALT, alturaDoNivel: H } = AJUSTES.voo;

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

const MODELO_DO_ITEM: Record<IdNaPista, readonly [peca: string, escala: number, luz: number]> = {
  jetpack: ['jetpack', 1.9, 0xffe79a], 'ima-forte': ['item_ima', 1.9, 0xffe79a], municao: ['item_municao', 1.9, 0xffe79a], lenta: ['item_lenta', 1.75, 0xffe79a], pulso: ['item_pulso', 1.9, 0xffe79a], moto: ['moto', 1, 0x9dffc4], coracao: ['item_coracao', 1.7, 0xff6a80],
};

/** Itens para pegar: giram sobre um disco de luz, com uma coluna que se vê de longe. */
export class Itens {
  readonly grupo = new THREE.Group();
  private readonly corpos: Record<IdNaPista, readonly Copias[]>;
  private readonly disco: Copias;
  private readonly coluna: Copias;

  constructor() {
    const luz = (opacity: number, side: THREE.Side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side });
    const corpo = materialCenario({ leve: true }), traco = materialTraco(0.016);
    this.corpos = Object.fromEntries(Object.entries(MODELO_DO_ITEM).map(([id, [nome]]) => [id, [new Copias(peca(nome), corpo, 4), new Copias(peca(nome), traco, 4)]])) as unknown as Record<IdNaPista, Copias[]>;
    this.disco = new Copias(new THREE.RingGeometry(0.5, 0.86, 28).rotateX(-Math.PI / 2), luz(0.9), 4);
    this.coluna = new Copias(new THREE.CylinderGeometry(0.6, 0.8, 3.4, 20, 1, true).translate(0, 1.7, 0), luz(0.2, THREE.DoubleSide), 4);
    for (const c of this.todas) this.grupo.add(c.malha);
  }
  private get todas(): Copias[] { return [...Object.values(this.corpos).flat(), this.disco, this.coluna]; }
  private readonly cor = new THREE.Color();

  atualizar(lista: readonly ItemNaPista[], distancia: number, tempo: number): void {
    const todas = this.todas;
    todas.forEach((c) => c.comecar());
    for (const i of lista) {
      const z = distancia - i.s;
      if (i.pego || z > 3 || z < -130) continue;
      const [, escala, luz] = MODELO_DO_ITEM[i.id];
      const x = i.faixa * AJUSTES.faixa.largura, y = 1.25 + Math.sin(tempo * 3.2) * 0.12, e = escala * limitar((z + 130) / 12);
      for (const c of this.corpos[i.id]) c.por(x, y, z, e, e, e, 0, tempo * 2.4, 0.12);
      const pulso = 1 + Math.sin(tempo * 6) * 0.08;
      this.disco.tingir(this.disco.por(x, 0.06, z, pulso, 1, pulso), this.cor.setHex(luz));
      this.coluna.tingir(this.coluna.por(x, 0, z, 1, 1, 1), this.cor);
    }
    todas.forEach((c) => c.terminar());
  }
}

/** Onda do pulso: uma casca de luz que se abre do jogador até o fim da rua. */
export class Onda {
  readonly malha = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: 0xff5a68, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.BackSide }));
  private idade = 9;
  constructor() { this.malha.visible = false; }
  soltar(): void { this.idade = 0; }
  atualizar(x: number, y: number, dt: number): void {
    this.idade += dt;
    const k = this.idade / 0.7;
    this.malha.visible = k < 1;
    if (k >= 1) return;
    const r = 1 + (1 - (1 - k) ** 3) * 34;
    this.malha.scale.set(r, r * 0.7, r);
    this.malha.position.set(x, y + 1, 0);
    (this.malha.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - k);
  }
}
