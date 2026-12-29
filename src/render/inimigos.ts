import * as THREE from 'three';
import type { TipoInimigo } from '../config/inimigos';
import type { Boss, Inimigo, Partida } from '../sim/partida';
import { CORES } from './cores';
import { amortecer, bola, caixa, cilindro, Copias, juntar, limitar, materialContorno, materialDesenho } from './pecas';

const VERMELHO = 0xff3355;
const BRANCO = new THREE.Color(1, 1, 1), FERIDO = new THREE.Color(4, 3.2, 3.6), AVISO = new THREE.Color(1.9, 0.75, 0.85);

/** A seta do mouse, de pé, com a ponta virada para o jogador. */
function cursor(escala: number, fundura: number): THREE.BufferGeometry {
  const p: [number, number][] = [[0, 0], [0, -1.5], [0.36, -1.18], [0.6, -1.72], [0.86, -1.6], [0.62, -1.08], [1.08, -1.05]];
  const s = new THREE.Shape(p.map(([x, y]) => new THREE.Vector2((x - 0.42) * escala, (y + 0.85) * escala)));
  return new THREE.ExtrudeGeometry(s, { depth: fundura, bevelEnabled: false }).translate(0, 0, -fundura / 2);
}

const MODELOS: Record<TipoInimigo, () => [corpo: THREE.BufferGeometry, brilho: THREE.BufferGeometry]> = {
  drone: () => [
    juntar([[bola(0.55, 0, 0, 0, 1, 0.86, 0.95, 18), CORES.metal], [bola(0.5, 0, 0.0, 0.13, 0.92, 0.6, 0.95, 16), 0x1d1a33],
      [caixa(0.55, 0.1, 0.34, -0.74, 0.16, -0.05, 0, 0, -0.5), CORES.metal], [caixa(0.55, 0.1, 0.34, 0.74, 0.16, -0.05, 0, 0, 0.5), CORES.metal],
      [cilindro(0.24, 0.13, 0.24, 0, -0.5, 0), CORES.metalEscuro], [caixa(0.07, 0.34, 0.07, 0, 0.6, 0), CORES.metalEscuro]]),
    juntar([[bola(0.1, -0.2, 0.02, 0.56, 1, 1.1, 0.5), VERMELHO], [bola(0.1, 0.2, 0.02, 0.56, 1, 1.1, 0.5), VERMELHO], [bola(0.07, 0, 0.8, 0), VERMELHO], [cilindro(0.11, 0.02, 0.36, 0, -0.76, 0), 0x35e0e6]]),
  ],
  cursor: () => [
    juntar([[cursor(1, 0.26), 0xf7f5ff]]),
    juntar([[cursor(1.22, 0.16), CORES.erro]]),
  ],
  monitor: () => [
    juntar([[caixa(1.35, 1.08, 0.62), CORES.metal], [caixa(0.95, 0.76, 0.5, 0, 0.02, -0.45), CORES.metalEscuro], [caixa(1.1, 0.8, 0.06, 0, 0.04, 0.31), 0x17142c],
      [caixa(0.05, 0.6, 0.05, -0.22, 0.8, 0, 0, 0, 0.45), CORES.metalEscuro], [caixa(0.05, 0.6, 0.05, 0.22, 0.8, 0, 0, 0, -0.45), CORES.metalEscuro], [caixa(0.5, 0.16, 0.4, 0, -0.62, 0), CORES.metalEscuro]]),
    juntar([[caixa(0.3, 0.075, 0.04, -0.25, 0.12, 0.35, 0, 0, 0.78), VERMELHO], [caixa(0.3, 0.075, 0.04, -0.25, 0.12, 0.35, 0, 0, -0.78), VERMELHO], [caixa(0.3, 0.075, 0.04, 0.25, 0.12, 0.35, 0, 0, 0.78), VERMELHO],
      [caixa(0.3, 0.075, 0.04, 0.25, 0.12, 0.35, 0, 0, -0.78), VERMELHO], [caixa(0.4, 0.06, 0.04, 0, -0.2, 0.35), VERMELHO], [bola(0.07, -0.36, 1.08, 0), VERMELHO], [bola(0.07, 0.36, 1.08, 0), VERMELHO]]),
  ],
};

export class Inimigos {
  readonly grupo = new THREE.Group();
  private readonly tipos: Record<TipoInimigo, Copias[]>;
  private readonly fundoVida: Copias;
  private readonly vida: Copias;

  constructor() {
    const corpo = materialDesenho(), brilho = new THREE.MeshBasicMaterial({ vertexColors: true }), linha = materialContorno(0.035);
    const criar = (t: TipoInimigo) => {
      const [c, b] = MODELOS[t]();
      const l = [new Copias(c, corpo, 10), new Copias(b, brilho, 10), new Copias(c, linha, 10)];
      l.forEach((k) => this.grupo.add(k.malha));
      l[0]!.malha.castShadow = true;
      return l;
    };
    this.tipos = { drone: criar('drone'), cursor: criar('cursor'), monitor: criar('monitor') };
    const barra = new THREE.BoxGeometry(1, 0.12, 0.02).translate(0.5, 0, 0);
    this.fundoVida = new Copias(barra, new THREE.MeshBasicMaterial({ color: 0x17142c }), 12);
    this.vida = new Copias(barra, new THREE.MeshBasicMaterial({ color: CORES.desviar }), 12);
    this.grupo.add(this.fundoVida.malha, this.vida.malha);
  }

  atualizar(p: Partida, tempo: number): void {
    const todas = [...Object.values(this.tipos).flat(), this.fundoVida, this.vida];
    todas.forEach((c) => c.comecar());
    for (const i of p.inimigos) this.colocar(i, p.estado.tempo, tempo, p.estado.piso);
    todas.forEach((c) => c.terminar());
  }

  private colocar(i: Inimigo, t: number, tempo: number, piso: number): void {
    const a = i.ataque;
    const perto = a ? limitar((t - a.inicio) / (a.de - a.inicio)) : 0;
    const treme = perto > 0 && perto < 1 ? Math.sin(tempo * 60) * 0.05 * perto : 0;
    let rx = 0.12, ry = -i.x * 0.05, rz = Math.sin(tempo * 1.7 + i.id) * 0.1 - (i.saindo ? Math.sign(i.x) * 0.5 : 0);
    if (i.tipo === 'cursor') {
      // Gira até apontar para baixo e para a frente, na direção do jogador.
      rx = a ? -0.4 - perto * 0.9 : -0.35;
      rz = 2.75 + (a ? 0 : Math.sin(tempo * 2 + i.id) * 0.25);
      ry = 0;
    }
    const e = (i.tipo === 'monitor' ? 1.45 : 1.5) * (1 + perto * 0.12);
    const mergulho = i.z < 12 ? piso * (1 - Math.max(0, i.z) / 12) : 0;
    const pecas = this.tipos[i.tipo];
    const cor = t - i.ferido < 0.09 ? FERIDO : a && Math.floor(tempo * 14) % 2 ? AVISO : BRANCO;
    pecas.forEach((c, k) => { const n = c.por(i.x + treme, i.y + mergulho, -i.z, e, e, e, rx, ry, rz); if (k < 2) c.tingir(n, cor); });
    if (i.vida < i.vidaMaxima && i.z > 6) {
      this.fundoVida.por(i.x - 0.65, i.y + 1.75, -i.z, 1.3, 1.5, 1);
      this.vida.por(i.x - 0.61, i.y + 1.75, -i.z + 0.03, 1.22 * limitar(i.vida / i.vidaMaxima), 0.9, 1);
    }
  }
}

/** Boss provisório: um gigante montado com sucata do sistema, que se desfaz da cintura para baixo. */
export class BossVisual {
  readonly grupo = new THREE.Group();
  private readonly cabeca = new THREE.Group();
  private readonly bracos: THREE.Group[] = [];
  private readonly nucleo: THREE.Mesh;
  private readonly restos: Copias;
  private readonly corpo = materialDesenho();
  private readonly brilho = new THREE.MeshBasicMaterial({ vertexColors: true });
  private ergue = 0;

  constructor() {
    const linha = materialContorno(0.07), E = 0x514a80, M = 0x7a71b0, C = 0x2c274b;
    const peca = (corpo: [THREE.BufferGeometry, number][], brilho: [THREE.BufferGeometry, number][] = []) => {
      const g = new THREE.Group(), b = juntar(corpo), m = new THREE.Mesh(b, this.corpo);
      m.castShadow = true;
      g.add(m, new THREE.Mesh(b, linha));
      if (brilho.length) g.add(new THREE.Mesh(juntar(brilho), this.brilho));
      return g;
    };
    const tronco = peca(
      [[caixa(3.6, 2.3, 1.7, 0, 0.3, 0), E], [caixa(2.7, 1.1, 1.4, 0, -1.25, 0), C], [caixa(1.8, 0.8, 1.1, 0, -2.0, 0), E], [caixa(1.5, 0.95, 0.4, -0.98, 0.72, 0.85, 0, 0.12, 0.1), M], [caixa(1.5, 0.95, 0.4, 0.98, 0.72, 0.85, 0, -0.12, -0.1), M],
        [cilindro(0.78, 0.78, 0.34, 0, 0.1, 0.9, Math.PI / 2, 0, 6), C], [caixa(0.5, 0.5, 0.3, -0.95, -1.2, 0.72), M], [caixa(0.5, 0.5, 0.3, 0.95, -1.2, 0.72), M]],
      [[caixa(3.62, 0.08, 1.72, 0, -0.62, 0), CORES.erro], [caixa(0.12, 0.7, 0.1, -1.5, -0.1, 0.86), CORES.erro], [caixa(0.12, 0.7, 0.1, 1.5, -0.1, 0.86), CORES.erro]]);
    this.nucleo = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.3, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: VERMELHO }));
    this.nucleo.position.set(0, 0.1, 1.02);
    this.cabeca.add(peca(
      [[caixa(1.35, 1.2, 1.2, 0, 0, 0), E], [caixa(1.1, 0.42, 0.3, 0, 0.36, 0.55), M], [caixa(1.0, 0.36, 0.4, 0, -0.52, 0.45), C], [cilindro(0.02, 0.2, 0.9, -0.72, 0.8, 0, 0, 0.4, 5), M], [cilindro(0.02, 0.2, 0.9, 0.72, 0.8, 0, 0, -0.4, 5), M]],
      [[caixa(0.4, 0.14, 0.08, -0.3, 0.06, 0.62, 0, 0, -0.32), VERMELHO], [caixa(0.4, 0.14, 0.08, 0.3, 0.06, 0.62, 0, 0, 0.32), VERMELHO], ...[-2, -1, 0, 1, 2].map((k): [THREE.BufferGeometry, number] => [caixa(0.12, 0.14, 0.06, k * 0.17, -0.34 + (k & 1) * 0.07, 0.64), VERMELHO])]));
    this.cabeca.position.y = 2.1;
    for (const l of [-1, 1]) {
      const b = peca(
        [[caixa(1.5, 1.25, 1.5, l * 0.35, 0.1, 0, 0, 0, l * -0.12), M], [caixa(0.85, 1.4, 0.85, l * 0.5, -1.15, 0), C], [caixa(1.15, 1.35, 1.15, l * 0.55, -2.45, 0.2), E], [caixa(1.3, 1.0, 1.3, l * 0.55, -3.45, 0.3), M],
          ...[-1, 0, 1].map((k): [THREE.BufferGeometry, number] => [caixa(0.34, 0.5, 0.4, l * 0.55 + k * 0.4, -3.95, 0.8), E])],
        [[caixa(1.52, 0.1, 1.52, l * 0.35, -0.42, 0, 0, 0, l * -0.12), CORES.erro], [caixa(1.2, 0.09, 1.2, l * 0.55, -1.9, 0.2), CORES.erro]]);
      b.position.set(l * 2.2, 0.95, 0);
      this.bracos.push(b);
      this.grupo.add(b);
    }
    this.restos = new Copias(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 26);
    this.restos.malha.setColorAt(0, BRANCO);
    this.grupo.add(tronco, this.nucleo, this.cabeca, this.restos.malha);
    this.grupo.visible = false;
  }

  atualizar(b: Boss | null, p: Partida, tempo: number, dt: number): void {
    this.grupo.visible = !!b;
    if (!b) return;
    const t = p.estado.tempo, vida = b.vida / b.vidaMaxima;
    const meu = p.ataques.filter((a) => a.dono === b.id && t < a.de).sort((x, y) => x.de - y.de)[0];
    this.ergue = amortecer(this.ergue, meu ? 1 : 0, 7, dt);
    const raiva = vida < 0.5 ? Math.sin(tempo * 50) * 0.04 : 0;
    this.grupo.position.set(b.x + raiva, b.y, -b.z);
    this.grupo.rotation.set(0.1, -b.x * 0.05, Math.sin(tempo * 0.9) * 0.03);
    this.grupo.scale.setScalar(1.3);
    const ferido = t - b.ferido < 0.08;
    this.corpo.color.copy(ferido ? FERIDO : BRANCO);
    this.brilho.color.setScalar(ferido ? 2 : vida < 0.5 && Math.floor(tempo * 8) % 2 ? 1.6 : 1);
    this.nucleo.scale.setScalar(1 + Math.sin(tempo * (vida < 0.5 ? 14 : 5)) * 0.08);
    this.cabeca.rotation.set(-this.ergue * 0.25, Math.sin(tempo * 0.8) * 0.12, raiva * 2);
    this.bracos.forEach((g, i) => {
      const l = i ? 1 : -1;
      const alto = meu?.tipo === 'golpe' ? 2.5 : meu?.tipo === 'alto' ? 1.5 : -0.5;
      g.rotation.set(-this.ergue * alto + Math.sin(tempo * 1.3 + i * 2) * 0.09, 0, l * (0.13 + this.ergue * 0.18));
    });
    this.restos.comecar();
    for (let k = 0; k < 26; k++) {
      const q = (tempo * 0.7 + k * 0.137) % 1, a = k * 2.4;
      const n = this.restos.por(Math.cos(a) * (1.1 - q * 0.4), -2.3 - q * 2.6, Math.sin(a) * 0.6, 0.42 * (1 - q), 0.42 * (1 - q), 0.42 * (1 - q));
      this.restos.tingir(n, RESTOS[k % 3]!);
    }
    this.restos.terminar();
  }
}
const RESTOS = [new THREE.Color(0x3d3860), new THREE.Color(CORES.erro), new THREE.Color(0x5a5388)];
