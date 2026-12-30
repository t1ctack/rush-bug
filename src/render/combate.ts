import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import type { Ataque, Partida } from '../sim/partida';
import { velocidadeEm } from '../sim/velocidade';
import { CORES } from './cores';
import { peca } from './modelos';
import { aro, caixa, cilindro, Copias, juntar, limitar } from './pecas';
import { materialCenario } from './saopaulo';

const L = AJUSTES.faixa.largura;
const cor = (h: number) => new THREE.Color(h);
/** Mesma regra dos obstáculos: vermelho desvia, amarelo pula, ciano desliza. */
const COR = { tiro: cor(CORES.desviar), mergulho: cor(CORES.desviar), golpe: cor(CORES.desviar), baixo: cor(CORES.pular), alto: cor(CORES.abaixar), linha: cor(CORES.desviar) };
const VOO = AJUSTES.voo;
const auxiliar = new THREE.Color(), BRANCO = new THREE.Color(1, 1, 1);

/** Avisos no chão, projéteis, tiros do jogador e moedas. */
export class Combate {
  readonly grupo = new THREE.Group();
  private readonly marcas: Copias;
  private readonly bolas: Copias;
  private readonly ondas: Copias;
  private readonly sucata: Copias;
  private readonly tiros: Copias;
  private readonly clarao: Copias;
  private readonly moedas: Copias;
  private readonly teclado: Copias;
  private readonly letreiro: Copias;
  private readonly tempo = { value: 0 };

  constructor() {
    const luz = (opacity: number) => new THREE.MeshBasicMaterial({ transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const cheio = () => new THREE.MeshBasicMaterial({ fog: false });
    this.marcas = new Copias(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), luz(0.55), 40);
    this.bolas = new Copias(new THREE.IcosahedronGeometry(0.32, 1), cheio(), 16);
    this.ondas = new Copias(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, fog: false }), 16);
    this.tiros = new Copias(new THREE.BoxGeometry(0.11, 0.11, 1.5), new THREE.MeshBasicMaterial({ color: 0xfff3b8, fog: false }), 60);
    this.clarao = new Copias(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), 2);
    this.moedas = new Copias(juntar([[cilindro(0.34, 0.34, 0.09, 0, 0, 0, Math.PI / 2, 0, 18), CORES.moeda], [aro(0.31, 0.055), 0xffe79a], [caixa(0.12, 0.3, 0.12), 0xfff2c2]]), new THREE.MeshBasicMaterial({ vertexColors: true }), 170);
    // Golpes do boss e do monitor (blender/criaturas.py). A cor e a altura são as mesmas da pista: a pessoa já sabe o que fazer.
    const objeto = materialCenario({ leve: true, tempo: this.tempo });
    this.teclado = new Copias(peca('golpe_baixo'), objeto, 12);
    this.letreiro = new Copias(peca('golpe_alto'), objeto, 12);
    this.sucata = new Copias(peca('sucata'), objeto, 40);
    for (const c of [this.teclado, this.letreiro, this.sucata]) { c.malha.castShadow = true; c.malha.setColorAt(0, new THREE.Color(1, 1, 1)); }
    for (const c of this.todas) this.grupo.add(c.malha);
  }
  private get todas(): Copias[] { return [this.marcas, this.bolas, this.ondas, this.sucata, this.tiros, this.clarao, this.moedas, this.teclado, this.letreiro]; }

  private velocidade = 14;

  atualizar(p: Partida, distancia: number, tempo: number, piso: number): void {
    this.velocidade = velocidadeEm(distancia);
    this.tempo.value = tempo;
    this.todas.forEach((c) => c.comecar());
    const t = p.estado.tempo;
    for (const a of p.ataques) if (!a.cancelado) this.ataque(a, t, tempo, piso);

    for (const s of p.tiros) this.tiros.por(s.x, s.y, -s.z, 1, 1, 1, Math.atan2(s.dy, s.dz), -Math.atan2(s.dx, s.dz), 0);
    if (t - p.ultimoDisparo < 0.05) this.clarao.por(p.estado.x + 0.34, p.estado.y + 1.25, -1.05, 1.3, 1.3, 1.3, tempo * 30, tempo * 20, 0);

    const lista = p.pista.moedas;
    let i = 0, fim = lista.length;
    while (i < fim) { const m = (i + fim) >> 1; if (lista[m]!.s < distancia - 3) i = m + 1; else fim = m; }
    for (; i < lista.length && lista[i]!.s < distancia + 105; i++) {
      const m = lista[i]!;
      if (!m.pega) this.moedas.por(m.x, m.y + Math.sin(tempo * 3 + m.s) * 0.06, distancia - m.s, 1, 1, 1, 0, tempo * 4 + m.s * 0.35, 0);
    }
    for (const m of p.moedasVoando) this.moedas.por(m.x, m.y, -m.z, 0.9, 0.9, 0.9, 0, tempo * 14, 0);
    this.todas.forEach((c) => c.terminar());
  }

  private ataque(a: Ataque, t: number, tempo: number, piso: number): void {
    if (a.tipo === 'baixo' || a.tipo === 'alto') {
      // Surge à frente, preso à rua, e chega aos pés do jogador na hora exata.
      const z = -(a.de - t) * this.velocidade, nasce = limitar((t - a.inicio) / 0.18);
      if (z > 5) return;
      const copias = a.tipo === 'baixo' ? this.teclado : this.letreiro, brilho = 1.15 + 0.35 * Math.sin(tempo * 22);
      for (let f = -1; f <= 1; f++) copias.tingir(copias.por(f * L, piso + (1 - nasce) * (a.tipo === 'alto' ? 5 : -1), z, 1, nasce, 1.1), auxiliar.setScalar(brilho));
      return;
    }
    const c = COR[a.tipo], y = a.nivel === null ? piso + 0.05 : VOO.altitude + a.nivel * VOO.alturaDoNivel + 0.1;
    const k = limitar((t - a.inicio) / (a.de - a.inicio));
    const pisca = 0.55 + 0.45 * Math.sin(tempo * (14 + k * 26));

    if (t < a.de) {
      a.faixas.forEach((sim, i) => {
        if (!sim) return;
        const x = (i - 1) * L;
        // Faixa marcada; o preenchimento chega aos pés do jogador na hora do golpe.
        this.marcas.tingir(this.marcas.por(x, y, -9, L * 0.92, 1, 23), auxiliar.copy(c).multiplyScalar(0.55));
        this.marcas.tingir(this.marcas.por(x, y + 0.01, -20.5 + k * 10.2, L * 0.92, 1, 0.1 + k * 20.4), auxiliar.copy(c).multiplyScalar(0.5 + k * 0.6 * pisca));
      });
    }

    const viagem = a.tipo === 'golpe' ? 0.24 : 0.5;
    const v = (t - (a.de - viagem)) / viagem;
    if (v <= 0) return;
    const q = Math.min(v, 1.35);
    const x = (a.faixas.indexOf(true) - 1) * L;
    if (a.tipo === 'tiro') {
      const f = Math.min(1, q);
      for (let r = 0; r < 4; r++) {
        const g = q - r * 0.05, h = Math.min(1, g);
        if (g > 0) this.bolas.tingir(this.bolas.por(a.origem.x + (x - a.origem.x) * h, a.origem.y + (y + 1.1 - a.origem.y) * h, -a.origem.z * (1 - g), 1 - r * 0.2, 1 - r * 0.2, 1 - r * 0.2, tempo * 12, 0, 0), r || f < 0 ? c : auxiliar.setRGB(1, 0.85, 0.85));
      }
    } else if (a.tipo === 'linha') {
      if (q > 1.06) return;
      const z = -26 * (1 - q);
      this.ondas.tingir(this.ondas.por(0, y + 0.55, z, L * 3.2, 0.9, 0.35), c);
      this.ondas.tingir(this.ondas.por(0, y + 0.55, z - 0.7, L * 3.2, 0.45, 0.6), auxiliar.copy(c).multiplyScalar(0.5));
    } else if (a.tipo === 'golpe') {
      a.faixas.forEach((sim, i) => {
        if (!sim) return;
        const fx = (i - 1) * L, queda = Math.max(0, 1 - q) ** 1.4 * 15;
        // Cai girando, bate, quica de leve e afunda.
        const passou = Math.max(0, t - a.de), quica = Math.sin(Math.min(1, passou / 0.18) * Math.PI) * 0.35, afunda = Math.max(0, passou - 0.2) * 9;
        for (let n = 0; n < 4; n++) {
          const torto = Math.min(1, queda / 6);
          this.sucata.tingir(this.sucata.por(fx, piso + 0.78 + queda + n * 0.2 * torto + quica - afunda, 1.4 - n * 3.4, 1, 1, 1, torto * (n % 2 ? 0.9 : -0.7), 0, torto * (n % 2 ? -0.5 : 0.6) + (n % 2 ? 0.06 : -0.05)), BRANCO);
        }
      });
    }
  }
}
