import * as THREE from 'three';
import type { IdArma } from '../config/armas';
import type { IdPersonagem } from '../config/personagens';
import type { Estado } from '../sim/corrida';
import { velocidadeEm } from '../sim/velocidade';
import { amortecer, aro, bola, caixa, capsula, cilindro, juntar, limitar, materialContorno, materialDesenho } from './pecas';

type Parte = [THREE.BufferGeometry, number];
interface Visual { peito: Parte[]; quadril: Parte[]; cabeca: Parte[]; rosto: Parte[]; braco: Parte[]; antebraco: Parte[]; coxa: Parte[]; canela: Parte[] }

const PELE_M = 0x9c6240, PELE_F = 0xa96d47, PRETO = 0x24222e, BRANCO = 0xf7f5ff;

/** Cachos: muitas bolinhas espalhadas pela cabeça, sempre no mesmo lugar. */
function cachos(quantos: number, fn: (a: number, i: number) => [number, number, number, number, number]): Parte[] {
  return Array.from({ length: quantos }, (_, i) => { const [x, y, z, r, cor] = fn(i * 2.39996, i); return [bola(r, x, y, z, 1, 1, 1, 7), cor] as Parte; });
}

function rosto(oculos: boolean): Parte[] {
  const p: Parte[] = [];
  for (const l of [-1, 1]) {
    p.push([bola(0.066, l * 0.112, 0.0, -0.262, 0.95, 1.2, 0.4), BRANCO], [bola(0.042, l * 0.106, -0.005, -0.288, 0.95, 1.2, 0.4), 0x3a2115], [bola(0.013, l * 0.106 + 0.014, 0.018, -0.306), 0xffffff]);
    p.push([caixa(0.13, 0.03, 0.03, l * 0.115, 0.115, -0.268, 0, l * -0.25, l * 0.22), 0x1c1212]);
    if (oculos) p.push([aro(0.093, 0.013, l * 0.112, 0.0, -0.292, l * -0.16), 0x17151f]);
  }
  if (oculos) p.push([caixa(0.05, 0.014, 0.014, 0, 0.01, -0.306), 0x17151f]);
  p.push([bola(0.03, 0, -0.068, -0.298, 1, 0.8, 0.8), oculos ? 0x9b613f : 0x8d5737]);
  p.push([aro(0.06, 0.011, 0.012, -0.108, -0.262, 0, Math.PI * 0.8, Math.PI * 1.1), 0x5a2a22]);
  return p;
}

const VISUAIS: Record<IdPersonagem, () => Visual> = {
  menino: () => ({
    peito: [[capsula(0.2, 0.16, 0, 0.27, 0).scale(1.12, 1, 0.82), PRETO], [cilindro(0.215, 0.24, 0.14, 0, 0.08, 0).scale(1.05, 1, 0.84), PRETO], [cilindro(0.075, 0.09, 0.12, 0, 0.52, 0), PELE_M]],
    quadril: [[cilindro(0.225, 0.24, 0.2, 0, -0.02, 0).scale(1, 1, 0.85), 0x2f2d3b]],
    cabeca: [[bola(0.29, 0, 0, 0, 1, 0.98, 0.98, 20), PELE_M], [bola(0.292, 0, 0.055, 0.02, 1.01, 0.9, 1, 18), 0x4a2e22],
      [bola(0.05, -0.285, -0.02, 0, 0.5, 1, 0.8), PELE_M], [bola(0.05, 0.285, -0.02, 0, 0.5, 1, 0.8), PELE_M],
      // Máscara de pele na frente do degradê do cabelo
      [bola(0.288, 0, -0.03, -0.02, 0.98, 0.86, 1.0, 18), PELE_M],
      ...cachos(46, (a, i) => { const k = i / 46, r = Math.sqrt(k) * 0.285; return [Math.cos(a) * r, 0.3 - k * 0.115 + (i % 3) * 0.018, Math.sin(a) * r * 1.02 - 0.015, 0.082 - k * 0.012, i % 4 ? 0x1f1716 : 0x352522]; })],
    rosto: [...rosto(false), [bola(0.02, 0.308, -0.065, -0.01), BRANCO], [bola(0.02, -0.308, -0.065, -0.01), BRANCO]],
    braco: [[capsula(0.078, 0.12, 0, -0.11, 0), PRETO], [capsula(0.056, 0.08, 0, -0.2, 0), PELE_M]],
    antebraco: [[capsula(0.052, 0.14, 0, -0.1, 0), PELE_M], [bola(0.07, 0, -0.23, 0), PELE_M]],
    coxa: [[capsula(0.115, 0.16, 0, -0.12, 0), 0x2f2d3b]],
    canela: [[capsula(0.066, 0.08, 0, -0.03, 0), PELE_M], [cilindro(0.066, 0.06, 0.13, 0, -0.16, 0), PRETO], [bola(0.1, 0, -0.26, -0.05, 0.85, 0.72, 1.55), BRANCO], [caixa(0.17, 0.05, 0.33, 0, -0.315, -0.055), 0xcfcbe0], [caixa(0.09, 0.03, 0.1, 0, -0.2, -0.1, 0.5), 0xcfcbe0]],
  }),
  menina: () => ({
    peito: [[capsula(0.165, 0.15, 0, 0.29, 0).scale(1.12, 1, 0.84), BRANCO], [cilindro(0.15, 0.165, 0.16, 0, 0.09, 0).scale(1.05, 1, 0.84), PELE_F], [cilindro(0.06, 0.075, 0.13, 0, 0.51, 0), PELE_F], [bola(0.085, -0.17, 0.42, 0), PELE_F], [bola(0.085, 0.17, 0.42, 0), PELE_F]],
    quadril: [[cilindro(0.18, 0.225, 0.2, 0, -0.03, 0).scale(1, 1, 0.88), 0xc4a47c], [cilindro(0.19, 0.19, 0.05, 0, 0.06, 0).scale(1, 1, 0.88), PRETO], [caixa(0.07, 0.055, 0.03, 0, 0.06, -0.165), BRANCO]],
    cabeca: [[bola(0.285, 0, 0, 0, 1, 0.98, 0.97, 20), PELE_F],
      ...cachos(40, (a, i) => { const k = i / 40, r = Math.sqrt(k) * 0.3; return [Math.cos(a) * r, 0.285 - k * 0.12, Math.sin(a) * r + 0.02, 0.088, i % 4 ? 0x241816 : 0x3a2620]; }),
      // Cabelo comprido: escuro na raiz, caramelo nas pontas
      ...cachos(74, (_, i) => { const k = i / 74, t = Math.PI * (0.06 + 0.88 * ((i * 0.618) % 1)); const r = 0.27 + Math.sin(k * 2.8) * 0.09; return [Math.cos(t) * r * 1.1, 0.14 - k * 0.6, 0.03 + Math.sin(t) * r * 0.82, 0.088 - k * 0.016, k < 0.4 ? (i % 3 ? 0x241816 : 0x3a2620) : k < 0.68 ? 0x6b4026 : 0xb9783f]; })],
    rosto: [...rosto(true), [aro(0.06, 0.012, -0.29, -0.13, 0.0, 0.5), 0xf3c552], [aro(0.06, 0.012, 0.29, -0.13, 0.0, -0.5), 0xf3c552]],
    braco: [[capsula(0.052, 0.17, 0, -0.13, 0), PELE_F]],
    antebraco: [[capsula(0.047, 0.14, 0, -0.1, 0), PELE_F], [bola(0.063, 0, -0.23, 0), PELE_F], [cilindro(0.056, 0.056, 0.03, 0, -0.17, 0), PRETO]],
    coxa: [[capsula(0.12, 0.14, 0, -0.12, 0), 0xc4a47c], [caixa(0.05, 0.14, 0.15, 0.1, -0.16, 0), 0xb08f66], ...[0, 1, 2, 3].map((i): Parte => [bola(0.055, Math.cos(i * 1.7) * 0.085, -0.06 - i * 0.05, Math.sin(i * 1.7) * 0.085, 1.1, 0.7, 1, 7), i % 2 ? 0x8a6f4c : 0xe0c9a2])],
    canela: [[capsula(0.108, 0.07, 0, -0.05, 0), 0xc4a47c], [cilindro(0.075, 0.085, 0.05, 0, -0.16, 0), 0xa98a60], ...[0, 1, 2].map((i): Parte => [bola(0.05, Math.cos(i * 2.2) * 0.08, -0.02 - i * 0.04, Math.sin(i * 2.2) * 0.08, 1.1, 0.7, 1, 7), i % 2 ? 0xe0c9a2 : 0x8a6f4c]),
      [bola(0.095, 0, -0.25, -0.05, 0.85, 0.75, 1.5), PRETO], [caixa(0.16, 0.05, 0.31, 0, -0.312, -0.055), BRANCO]],
  }),
};

/** O cano aponta para -y: a direção do braço esticado. */
const ARMAS_3D: Record<IdArma, () => Parte[]> = {
  pistola: () => [[caixa(0.07, 0.34, 0.09, 0, -0.33, -0.05), 0x3b3856], [caixa(0.075, 0.07, 0.095, 0, -0.51, -0.05), 0x35e0e6], [caixa(0.06, 0.09, 0.15, 0, -0.22, 0.03), 0x24222e]],
  rajada: () => [[caixa(0.09, 0.5, 0.11, 0, -0.38, -0.05), 0x3b3856], [caixa(0.04, 0.22, 0.05, 0, -0.72, -0.05), 0xd9d7e8], [caixa(0.07, 0.1, 0.24, 0, -0.42, 0.1), 0xff7a3d], [caixa(0.06, 0.09, 0.15, 0, -0.22, 0.03), 0x24222e]],
  canhao: () => [[cilindro(0.13, 0.11, 0.48, 0, -0.38, -0.07), 0x3b3856], [cilindro(0.155, 0.155, 0.08, 0, -0.62, -0.07), 0xf23bd8], [caixa(0.07, 0.1, 0.16, 0, -0.22, 0.03), 0x24222e]],
};

interface Membro { raiz: THREE.Group; dobra: THREE.Group }

export class Personagem {
  readonly grupo = new THREE.Group();
  private readonly corpo = new THREE.Group();
  private readonly tronco = new THREE.Group();
  private cabeca = new THREE.Group();
  private pernas: Membro[] = [];
  private bracos: Membro[] = [];
  private readonly mao = new THREE.Group();
  private readonly material = materialDesenho();
  private readonly contorno = materialContorno(0.016);
  private readonly bolha: THREE.Mesh;
  private atual = '';
  private armaAtual = '';
  private fase = 0;
  private inclina = 0; private abaixado = 0; private noAr = 0; private amassa = 0; private queda = 0; private tranco = 0; private mira = 0;
  private virado = 1;
  private relogio = 0;
  private sentado = 0;
  private conversa = 1;
  private olha = 0;
  /** Na esquina: de que lado está o poste, se está falando, assustado ou sendo puxado (0 a 1). */
  cena: { lado: 1 | -1; fala: boolean; susto: number; pego: number } | null = null;
  /** Inclinação lateral atual, para o veículo acompanhar. */
  get inclinacao(): number { return this.inclina; }

  constructor() {
    this.bolha = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 2), new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.2, depthWrite: false, wireframe: true }));
    this.bolha.position.y = 0.95;
    this.bolha.visible = false;
    this.grupo.add(this.corpo, this.bolha);
    this.corpo.add(this.tronco);
  }

  private peca(partes: Parte[], contornada = true): THREE.Group {
    const g = juntar(partes), grupo = new THREE.Group();
    const malha = new THREE.Mesh(g, this.material);
    malha.castShadow = true;
    grupo.add(malha);
    if (contornada) grupo.add(new THREE.Mesh(g, this.contorno));
    return grupo;
  }

  vestir(quem: IdPersonagem, arma: IdArma): void {
    if (quem !== this.atual) {
      this.atual = quem;
      this.descartar(this.corpo);
      this.tronco.clear();
      this.corpo.clear();
      const v = VISUAIS[quem]();
      const membro = (cima: Parte[], baixo: Parte[], dobraY: number): Membro => {
        const raiz = this.peca(cima), dobra = this.peca(baixo);
        dobra.position.y = dobraY;
        raiz.add(dobra);
        return { raiz, dobra };
      };
      this.cabeca = this.peca(v.cabeca);
      this.cabeca.add(this.peca(v.rosto, false));
      this.cabeca.position.y = 0.79;
      this.cabeca.scale.setScalar(0.9);
      this.tronco.add(this.peca(v.peito), this.cabeca);
      this.pernas = [0, 1].map((i) => { const m = membro(v.coxa, v.canela, -0.29); m.raiz.position.set(i ? 0.115 : -0.115, -0.04, 0); this.corpo.add(m.raiz); return m; });
      const ombro = quem === 'menino' ? 0.27 : 0.225;
      this.bracos = [0, 1].map((i) => { const m = membro(v.braco, v.antebraco, -0.26); m.raiz.position.set(i ? ombro : -ombro, 0.42, 0); this.tronco.add(m.raiz); return m; });
      this.bracos[1]!.dobra.add(this.mao);
      this.corpo.add(this.tronco, this.peca(v.quadril));
    }
    if (arma !== this.armaAtual) {
      this.armaAtual = arma;
      this.descartar(this.mao);
      this.mao.clear();
      this.mao.add(this.peca(ARMAS_3D[arma]()));
    }
  }

  private descartar(g: THREE.Object3D): void { g.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }

  reiniciar(): void { this.queda = this.amassa = this.inclina = this.abaixado = this.noAr = this.tranco = this.mira = 0; }
  pousar(): void { this.amassa = 1; }
  tropecar(): void { this.tranco = 1; }
  disparar(): void { this.mira = 1.6; }

  atualizar(e: Estado, x: number, y: number, dt: number, parado: boolean): void {
    this.relogio += dt;
    const v = velocidadeEm(e.distancia);
    if (e.vivo && !parado) this.fase += dt * (7 + v * 0.36);
    this.virado = amortecer(this.virado, parado ? 1 : 0, 9, dt);
    this.abaixado = amortecer(this.abaixado, e.deslize > 0 ? 1 : 0, 26, dt);
    this.sentado = amortecer(this.sentado, e.voando ? 1 : 0, 14, dt);
    this.noAr = amortecer(this.noAr, e.noChao || e.voando ? 0 : 1, 20, dt);
    this.amassa = amortecer(this.amassa, 0, 13, dt);
    this.tranco = amortecer(this.tranco, 0, 4, dt);
    this.mira = Math.max(0, this.mira - dt * 3.4);
    this.inclina = amortecer(this.inclina, parado ? 0 : limitar((e.faixa * 2.3 - x) * 0.32, -0.42, 0.42), 24, dt);
    this.queda = amortecer(this.queda, e.vivo ? 0 : 1, e.vivo ? 14 : 9, dt);

    const k = this.cena;
    this.conversa = amortecer(this.conversa, k && parado ? 1 - k.susto : 0, 11, dt);
    this.olha = amortecer(this.olha, k ? k.lado * (0.24 + k.susto * 0.35) : -0.12, 9, dt);
    this.mao.visible = !parado;
    const f = this.fase, a = this.abaixado, ar = this.noAr, m = this.virado, q = this.queda;
    const v2 = this.sentado;
    const corre = (1 - a) * (1 - ar) * (1 - m) * (1 - v2);
    const respira = Math.sin(this.relogio * 2.2) * m;
    const mirando = limitar(this.mira) * (1 - q);

    this.grupo.position.set(x, y, 0);
    this.grupo.rotation.y = m * (Math.PI + this.olha);
    this.corpo.visible = e.vivo ? e.protegido <= 0 || parado || Math.floor(e.protegido * 12) % 2 === 0 || e.protegido > 90 : true;
    this.corpo.position.set(0, 0.655 * (1 - a) + 0.24 * a + v2 * 0.07 + Math.abs(Math.sin(f)) * 0.07 * corre + respira * 0.006 - this.amassa * 0.13 + q * 0.12, q * 0.8);
    this.corpo.rotation.set(-0.17 * corre - v2 * 0.3 + a * 1.05 - ar * 0.1 + q * 1.75 - this.tranco * 0.5 * Math.cos(f), -this.inclina * 0.5, -this.inclina + this.tranco * Math.sin(f * 0.8) * 0.3);
    const s = this.amassa * 0.18;
    this.corpo.scale.set(1.12 * (1 + s), 1.12 * (1 - s), 1.12 * (1 + s));
    this.tronco.rotation.set(-a * 0.35, Math.sin(f) * 0.16 * corre - mirando * 0.12, m * 0.05);
    this.cabeca.rotation.set(0.12 * corre - a * 0.6 + q * 0.4 + respira * 0.02, -Math.sin(f) * 0.1 * corre - m * 0.1, this.inclina * 0.5 - m * 0.09);
    this.tronco.scale.y = 1 + respira * 0.012;

    this.pernas.forEach((p, i) => {
      const o = f + i * Math.PI;
      p.raiz.rotation.x = Math.sin(o) * 0.98 * corre + ar * (i ? 1.15 : -0.25) + a * (i ? 0.5 : 0.15) + q * (i ? 0.5 : -0.4);
      p.raiz.rotation.x += v2 * 1.35;
      p.raiz.rotation.z = (i ? 1 : -1) * (m * 0.11 + v2 * 0.34);
      p.dobra.rotation.x = -(0.35 + Math.max(0, Math.cos(o + 2.6)) * 1.5) * corre - ar * (i ? 1.5 : 0.9) - a * (i ? 0.75 : 0.1) - v2 * 1.55;
    });
    this.bracos.forEach((b, i) => {
      const passo = Math.sin(f + (i ? 0 : Math.PI)), lado = i ? 1 : -1;
      let rx = passo * 0.95 * corre + ar * 0.5 - a * (i ? 0.9 : -0.3) + q * 1.6 + m * (i ? 0.55 : -0.1) + v2 * 1.35;
      let rz = lado * (0.12 + ar * 0.85 + a * 0.35 + this.tranco * 1.1 + q * 0.5 + m * (i ? 0.1 : 0.42));
      let dobra = 1.45 * corre + ar * 0.5 + a * 0.4 + m * (i ? 1.25 : 0.95);
      if (i) { rx += (1.62 - this.corpo.rotation.x - rx) * mirando; rz += (-0.08 - rz) * mirando; dobra *= 1 - mirando; }
      b.raiz.rotation.set(rx, 0, rz);
      b.dobra.rotation.set(dobra, 0, i ? 0 : m * 1.1);
    });
    if (k && m > 0.02) this.posarNaEsquina(k, m);
    this.bolha.visible = e.escudos > 0 && !parado;
    this.bolha.rotation.y = this.relogio;
  }

  /** Conversa encostado no poste; depois o susto e, para um dos dois, a gosma. */
  private posarNaEsquina(k: NonNullable<Personagem['cena']>, m: number): void {
    const c = this.conversa * m, t = this.relogio + (k.lado > 0 ? 0 : 1.7), l = k.lado;
    // De frente para a câmera, o lado do poste é o contrário do lado do corpo.
    const dentro = l > 0 ? 0 : 1, fora = 1 - dentro;
    const fala = k.fala ? 1 : 0;
    this.corpo.rotation.z += l * 0.13 * c;
    this.corpo.position.x += l * 0.03 * c;
    this.cabeca.rotation.y += Math.sin(t * 1.1) * 0.06 * c;
    this.cabeca.rotation.x += (fala * Math.sin(t * 9) * 0.05 + (1 - fala) * Math.max(0, Math.sin(t * 2.3)) * 0.08) * c;
    this.cabeca.rotation.z -= l * 0.1 * c;
    const p = this.pernas, b = this.bracos;
    // Uma perna cruzada na frente da outra
    p[fora]!.raiz.rotation.z = (p[fora]!.raiz.rotation.z) * (1 - c) + ((fora ? -0.2 : 0.2) - l * 0.13) * c;
    p[fora]!.raiz.rotation.x += 0.16 * c;
    p[dentro]!.raiz.rotation.z = p[dentro]!.raiz.rotation.z * (1 - c) - l * 0.13 * c;
    // Braço do poste dobrado; o outro gesticula quando fala
    b[dentro]!.raiz.rotation.set(b[dentro]!.raiz.rotation.x * (1 - c) + 0.35 * c, 0, b[dentro]!.raiz.rotation.z * (1 - c) + (dentro ? 1 : -1) * 0.5 * c);
    b[dentro]!.dobra.rotation.set(b[dentro]!.dobra.rotation.x * (1 - c) + 1.9 * c, 0, 0);
    const gesto = fala * (0.5 + 0.5 * Math.sin(t * 5.2));
    b[fora]!.raiz.rotation.set(b[fora]!.raiz.rotation.x * (1 - c) + (0.12 + fala * 0.45 + gesto * 0.25) * c, 0, b[fora]!.raiz.rotation.z * (1 - c) + (fora ? 1 : -1) * (0.16 + gesto * 0.22) * c);
    b[fora]!.dobra.rotation.set(b[fora]!.dobra.rotation.x * (1 - c) + (0.3 + fala * 1.15 + gesto * 0.4) * c, 0, 0);

    const g = k.pego, s = k.susto * (1 - g) * m;
    if (s > 0) {
      // Salta para trás com os braços abertos
      this.corpo.position.y += Math.sin(Math.min(1, s) * Math.PI) * 0.1;
      b.forEach((x, i) => { x.raiz.rotation.z += (i ? 1 : -1) * 0.75 * s; x.dobra.rotation.x = x.dobra.rotation.x * (1 - s) + 1.1 * s; });
    }
    if (g > 0) {
      const luta = Math.sin(this.relogio * 26) * (1 - g * 0.5);
      this.corpo.position.y -= g * g * 2.2;
      this.corpo.rotation.z += luta * 0.12;
      b.forEach((x, i) => { x.raiz.rotation.set(2.9 + luta * 0.25 * (i ? 1 : -1), 0, (i ? 1 : -1) * 0.35); x.dobra.rotation.set(0.35 + luta * 0.3, 0, 0); });
      this.cabeca.rotation.x -= 0.3;
    }
  }
}
