import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import { FACHADA, LOTE, LOTES_POR_QUADRA } from './cidade';
import { CORES } from './cores';
import { bola, caixa, cilindro, Copias, fixo, juntar, montar, type Caixa } from './pecas';

const ATRAS = 22;
const FRENTE = 190;
const L = AJUSTES.faixa.largura;
const MEIA = L * 1.5;
const C = { meioFio: 0x8d86bd, calcada: 0x5b5590, junta: 0x4a4579, asfalto: 0x34325c, remendo: 0x3b3967, pintura: CORES.faixa, chao: 0x2a2850 };

type Parte = [THREE.BufferGeometry, number];

/** Um lote de rua: três faixas, guia e calçada encostada nos prédios. */
function trecho(): THREE.BufferGeometry {
  const c: Caixa[] = [[MEIA * 2 + 0.3, 0.3, LOTE, 0, -0.15, 0, C.asfalto]];
  for (const x of [-0.5, 0.5]) for (let k = 0; k < 3; k++) c.push([0.11, 0.02, 1.9, x * L, 0.005, (k - 1) * (LOTE / 3), C.pintura]);
  c.push([L * 0.8, 0.012, 2.6, -L, 0.004, 2.4, C.remendo], [L * 0.7, 0.012, 1.9, L, 0.004, -2.8, C.remendo]);
  for (const l of [-1, 1]) {
    c.push([0.12, 0.02, LOTE, l * (MEIA + 0.02), 0.006, 0, C.pintura]);
    c.push([0.28, 0.3, LOTE, l * (MEIA + 0.32), 0.05, 0, C.meioFio]);
    const larg = FACHADA + 0.8 - (MEIA + 0.46);
    c.push([larg, 0.3, LOTE, l * (MEIA + 0.46 + larg / 2), 0.04, 0, C.calcada]);
    for (let k = 0; k < 5; k++) c.push([larg, 0.012, 0.06, l * (MEIA + 0.46 + larg / 2), 0.194, (k - 2) * (LOTE / 5), C.junta]);
    c.push([0.06, 0.012, LOTE, l * (MEIA + 2.6), 0.194, 0, C.junta]);
  }
  return montar(c);
}

/** Cruzamento: a rua se abre para os dois lados, com faixas de pedestre. */
function cruzamento(): THREE.BufferGeometry {
  const c: Caixa[] = [[80, 0.3, LOTE, 0, -0.15, 0, C.asfalto]];
  for (const z of [-1, 1]) for (let x = -3; x <= 3; x++) c.push([0.62, 0.02, 1.7, x * 1.02, 0.005, z * (LOTE / 2 - 1.1), C.pintura]);
  for (const l of [-1, 1]) {
    for (let z = -2; z <= 2; z++) c.push([1.9, 0.02, 0.62, l * 5.6, 0.005, z * 1.05, C.pintura]);
    for (let k = 0; k < 5; k++) c.push([2.4, 0.02, 0.12, l * (10 + k * 5), 0.005, 0, C.pintura]);
  }
  return montar(c);
}

/** Objetos da calçada: [corpo, partes acesas]. */
const MOBILIA: (() => [Parte[], Parte[]])[] = [
  // Máquina de bebidas
  () => [[[caixa(1.0, 1.95, 0.8, 0, 0.98, 0), 0x3a356b], [caixa(1.06, 0.14, 0.86, 0, 1.98, 0), 0x25224a]], [[caixa(0.06, 1.1, 0.6, -0.52, 1.25, 0), 0x35e0e6], [caixa(0.06, 0.16, 0.4, -0.52, 0.4, 0), 0xffc93c], [caixa(0.9, 0.9, 0.04, 0, 1.3, 0.42), 0x2bb5bb]]],
  // Floreira com árvore
  () => [[[caixa(1.3, 0.5, 1.3, 0, 0.25, 0), 0x6d66a6], [cilindro(0.09, 0.13, 1.9, 0, 1.3, 0), 0x4a3a52], [bola(0.85, 0, 2.7, 0, 1, 0.95, 1, 9), 0x2f7d74], [bola(0.6, -0.5, 2.3, 0.3, 1, 0.9, 1, 8), 0x276a68], [bola(0.6, 0.45, 2.45, -0.3, 1, 0.9, 1, 8), 0x3a9484]], [[caixa(1.34, 0.06, 1.34, 0, 0.5, 0), 0x63f59a]]],
  // Banco
  () => [[[caixa(0.6, 0.1, 2.2, 0, 0.5, 0), 0x9a8fd6], [caixa(0.1, 0.6, 2.2, 0.3, 0.85, 0), 0x9a8fd6], [caixa(0.5, 0.45, 0.12, 0, 0.24, 0.85), 0x37336a], [caixa(0.5, 0.45, 0.12, 0, 0.24, -0.85), 0x37336a]], [[caixa(0.04, 0.05, 2.1, -0.28, 0.42, 0), 0xff7a3d]]],
  // Hidrante e lixeira
  () => [[[cilindro(0.17, 0.2, 0.7, 0, 0.35, 0.9), 0xff3f5e], [bola(0.19, 0, 0.74, 0.9, 1, 0.8, 1, 8), 0xff3f5e], [cilindro(0.33, 0.28, 0.95, 0, 0.48, -0.7), 0x4a4579]], [[cilindro(0.345, 0.345, 0.07, 0, 0.94, -0.7), 0x35e0e6]]],
];

const poste = (): [Parte[], Parte[]] => [[[cilindro(0.07, 0.11, 5.4, 0, 2.7, 0), 0x25224a], [caixa(1.7, 0.12, 0.2, -0.8, 5.4, 0), 0x25224a]], [[caixa(1.0, 0.07, 0.28, -1.1, 5.32, 0), 0xfff3d6]]];
const semaforo = (): [Parte[], Parte[]] => [[[cilindro(0.08, 0.1, 5.0, 0, 2.5, 0), 0x25224a], [caixa(2.6, 0.1, 0.12, -1.3, 4.95, 0), 0x25224a], [caixa(0.42, 1.15, 0.36, -2.4, 4.5, 0), 0x17142c]], [[bola(0.13, -2.4, 4.86, 0.19, 1, 1, 0.4, 10), 0xff3f5e], [bola(0.13, -2.4, 4.5, 0.19, 1, 1, 0.4, 10), 0x5a4a1c], [bola(0.13, -2.4, 4.14, 0.19, 1, 1, 0.4, 10), 0x1c4a3a]]];
/** Letreiro preso na fachada, atravessado sobre a calçada. */
const letreiro = (cor: number) => (): [Parte[], Parte[]] => [[[caixa(1.5, 3.6, 0.24, 0, 0, 0), 0x17142c], [caixa(0.6, 0.1, 0.1, 1.0, 1.3, 0), 0x25224a], [caixa(0.6, 0.1, 0.1, 1.0, -1.3, 0), 0x25224a]],
  [[caixa(1.56, 0.1, 0.28, 0, 1.8, 0), cor], [caixa(1.56, 0.1, 0.28, 0, -1.8, 0), cor], ...[1.05, 0.35, -0.35, -1.05].flatMap((y, i): Parte[] => [[caixa(0.9 - (i % 2) * 0.3, 0.16, 0.3, -(i % 2) * 0.1, y + 0.12, 0), cor], [caixa(0.16, 0.44, 0.3, (i % 2 ? 0.25 : -0.3), y - 0.06, 0), cor]])]];
/** Passarela que liga os prédios dos dois lados. */
const passarela = (): [Parte[], Parte[]] => [[[caixa(19, 0.45, 2.6, 0, 7.6, 0), 0x3a356b], [caixa(19, 1.0, 0.12, 0, 8.3, 1.25), 0x2c2956], [caixa(19, 1.0, 0.12, 0, 8.3, -1.25), 0x2c2956], [caixa(19, 0.2, 2.8, 0, 10.2, 0), 0x25224a], ...[-7, -3.5, 0, 3.5, 7].map((x): Parte => [caixa(0.14, 2.4, 0.14, x, 9, 1.25), 0x25224a])],
  [[caixa(19, 0.1, 0.08, 0, 7.45, 1.34), CORES.ceuBaixo], [caixa(19, 0.08, 0.08, 0, 8.84, 1.3), 0x9a8fd6]]];
/** Varal de luzes de um lado ao outro da rua. */
const varal = (): [Parte[], Parte[]] => {
  const pontos = Array.from({ length: 13 }, (_, i) => { const x = (i - 6) * 1.46; return [x, 6.1 + (x / 8.7) ** 2 * 1.3] as const; });
  return [pontos.slice(1).map(([x, y], i): Parte => { const [x0, y0] = pontos[i]!; return [caixa(Math.hypot(x - x0, y - y0), 0.04, 0.04, 0, 0, 0, 0, 0, Math.atan2(y - y0, x - x0)).translate((x + x0) / 2, (y + y0) / 2, 0), 0x25224a]; }),
    pontos.map(([x, y], i): Parte => [bola(0.13, x, y - 0.18, 0, 1, 1.2, 1, 7), [0xffc93c, 0xff7a9c, 0x7fe9ff][i % 3]!])];
};

/** A rua: chão, calçadas, cruzamentos e tudo que a liga aos prédios. */
export class Estrada {
  readonly grupo = new THREE.Group();
  /** Chão sem fim por baixo de tudo: só aparece no mapa em que se está. */
  readonly chao: THREE.Mesh;
  private readonly trechos: Copias;
  private readonly cruzamentos: Copias;
  private readonly mobilia: [Copias, Copias][];
  private readonly postes: [Copias, Copias];
  private readonly semaforos: [Copias, Copias];
  private readonly letreiros: [Copias, Copias][];
  private readonly passarelas: [Copias, Copias];
  private readonly varais: [Copias, Copias];

  constructor(private readonly frente = FRENTE) {
    const fosco = new THREE.MeshLambertMaterial({ vertexColors: true }), aceso = new THREE.MeshBasicMaterial({ vertexColors: true });
    const unir = (c: Copias) => { c.malha.receiveShadow = true; this.grupo.add(c.malha); return c; };
    const par = (f: () => [Parte[], Parte[]], n: number): [Copias, Copias] => { const [a, b] = f(); const p: [Copias, Copias] = [unir(new Copias(juntar(a), fosco, n)), unir(new Copias(juntar(b), aceso, n))]; p[0].malha.castShadow = true; return p; };
    this.chao = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2).translate(0, -0.35, -120), new THREE.MeshLambertMaterial({ color: C.chao }));
    this.grupo.add(this.chao);
    this.trechos = unir(new Copias(trecho(), fosco, 24));
    this.cruzamentos = unir(new Copias(cruzamento(), fosco, 6));
    this.mobilia = MOBILIA.map((f) => par(f, 26));
    this.postes = par(poste, 24);
    this.semaforos = par(semaforo, 12);
    this.letreiros = [0xff5c86, 0x35e0e6, 0xffc93c].map((c) => par(letreiro(c), 18));
    this.passarelas = par(passarela, 4);
    this.varais = par(varal, 6);
  }

  atualizar(distancia: number, meu: (lote: number) => boolean): void {
    const todas = [this.trechos, this.cruzamentos, ...this.mobilia.flat(), ...this.postes, ...this.semaforos, ...this.letreiros.flat(), ...this.passarelas, ...this.varais];
    todas.forEach((c) => c.comecar());
    const por = (par: [Copias, Copias], x: number, y: number, z: number, ry = 0) => par.forEach((c) => c.por(x, y, z, 1, 1, 1, 0, ry, 0));
    const primeiro = Math.floor((distancia - ATRAS) / LOTE), ultimo = Math.floor((distancia + this.frente) / LOTE);
    for (let i = primeiro; i <= ultimo; i++) {
      if (!meu(i)) continue;
      const z = distancia - (i + 0.5) * LOTE;
      const q = ((i % LOTES_POR_QUADRA) + LOTES_POR_QUADRA) % LOTES_POR_QUADRA;
      if (q === 0) {
        this.cruzamentos.por(0, 0, z);
        por(this.semaforos, MEIA + 0.9, 0.19, z - LOTE / 2 - 0.4);
        por(this.semaforos, -MEIA - 0.9, 0.19, z + LOTE / 2 + 0.4, Math.PI);
        continue;
      }
      this.trechos.por(0, 0, z);
      if (q === 4) por(fixo(i, 77) > 0.45 ? this.passarelas : this.varais, 0, 0, z);
      if (q === 2 || q === 6) por(this.varais, 0, 0, z + 2);
      if (z > 1) continue; // o que já passou não fica na frente da câmera
      for (const l of [-1, 1]) {
        const s = l > 0 ? 50 : 60;
        if ((q + (l > 0 ? 1 : 0)) % 2) por(this.postes, l * (MEIA + 0.95), 0.19, z + 3.6, l > 0 ? 0 : Math.PI);
        const a = fixo(i, s), b = fixo(i, s + 1);
        if (a > 0.24) por(this.mobilia[Math.floor(b * this.mobilia.length)]!, l * (FACHADA - 1.15), 0.19, z - 2.6 + a * 2, l > 0 ? 0 : Math.PI);
        if (fixo(i, s + 2) > 0.4) por(this.letreiros[Math.floor(fixo(i, s + 3) * 3)]!, l * (FACHADA - 1.0), 6.6 + fixo(i, s + 4) * 1.6, z + 2.4, l > 0 ? 0 : Math.PI);
      }
    }
    todas.forEach((c) => c.terminar());
  }
}
