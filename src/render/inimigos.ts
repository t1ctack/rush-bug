import * as THREE from 'three';
import type { TipoInimigo } from '../config/inimigos';
import type { Boss, Inimigo, Partida } from '../sim/partida';
import { CORES } from './cores';
import { materialGosma } from './gosma';
import { peca } from './modelos';
import { amortecer, Copias, limitar, materialTraco } from './pecas';
import { materialCenario } from './saopaulo';

/** Modelos em blender/criaturas.py: sucata de videogame antigo que a gosma pôs de pé. */
const BRANCO = new THREE.Color(1, 1, 1), FERIDO = new THREE.Color(3.4, 2.8, 3), AVISO = new THREE.Color(1.9, 0.75, 0.85), TONTO = new THREE.Color(0.55, 0.8, 1.5);
const MAXIMO = 14;

export class Inimigos {
  readonly grupo = new THREE.Group();
  private readonly tipos: Record<TipoInimigo, [corpo: Copias, traco: Copias]>;
  private readonly helices: Copias;
  private readonly fundoVida: Copias;
  private readonly vida: Copias;
  private readonly tempo = { value: 0 };
  private readonly giro = new THREE.Euler();
  private readonly ponto = new THREE.Vector3();

  constructor() {
    const corpo = materialCenario({ leve: true, tempo: this.tempo }), traco = materialTraco(0.026);
    const criar = (t: TipoInimigo): [Copias, Copias] => {
      const par: [Copias, Copias] = [new Copias(peca(t), corpo, MAXIMO), new Copias(peca(t), traco, MAXIMO)];
      par.forEach((k) => this.grupo.add(k.malha));
      par[0].malha.castShadow = true;
      return par;
    };
    this.tipos = { drone: criar('drone'), cursor: criar('cursor'), monitor: criar('monitor') };
    this.helices = new Copias(peca('helice'), corpo, MAXIMO * 2);
    const barra = new THREE.BoxGeometry(1, 0.12, 0.02).translate(0.5, 0, 0);
    this.fundoVida = new Copias(barra, new THREE.MeshBasicMaterial({ color: 0x17142c }), MAXIMO);
    this.vida = new Copias(barra, new THREE.MeshBasicMaterial({ color: CORES.desviar }), MAXIMO);
    this.grupo.add(this.helices.malha, this.fundoVida.malha, this.vida.malha);
  }

  atualizar(p: Partida, tempo: number): void {
    this.tempo.value = tempo;
    const todas = [...Object.values(this.tipos).flat(), this.helices, this.fundoVida, this.vida];
    todas.forEach((c) => c.comecar());
    for (const i of p.inimigos) this.colocar(i, p.estado.tempo, tempo, p.estado.voando ? 0 : p.estado.piso);
    todas.forEach((c) => c.terminar());
  }

  private colocar(i: Inimigo, t: number, tempo: number, piso: number): void {
    const a = i.ataque;
    const perto = a ? limitar((t - a.inicio) / (a.de - a.inicio)) : 0;
    const treme = perto > 0 && perto < 1 ? Math.sin(tempo * 60) * 0.05 * perto : 0;
    const balanco = Math.sin(tempo * 1.7 + i.id);
    let rx = 0.12, ry = -i.x * 0.05, rz = balanco * 0.1 - (i.saindo ? Math.sign(i.x) * 0.5 : 0);
    if (i.tipo === 'cursor') {
      // Gira até apontar para baixo e para a frente, na direção do jogador.
      rx = a ? -0.4 - perto * 0.9 : -0.35;
      rz = 2.75 + (a ? 0 : Math.sin(tempo * 2 + i.id) * 0.25);
      ry = 0;
    } else if (a) {
      // Encolhe para trás, junta força e avança: dá para ler o golpe pela silhueta.
      rx += Math.sin(perto * Math.PI) * -0.35 + Math.max(0, perto - 0.8) * 1.6;
    }
    // Travado pela pistola: pende para o lado, azulado, sem atacar.
    const tonto = t < i.tonto;
    if (tonto) { rz += 0.45 + Math.sin(tempo * 9 + i.id) * 0.18; rx += 0.25; }
    const e = (i.tipo === 'monitor' ? 1.3 : 1.45) * (1 + perto * 0.12);
    const mergulho = i.z < 12 ? piso * (1 - Math.max(0, i.z) / 12) : 0;
    const x = i.x + treme, y = i.y + mergulho + balanco * 0.06;
    const cor = t - i.ferido < 0.09 ? FERIDO : tonto ? TONTO : a && Math.floor(tempo * 14) % 2 ? AVISO : BRANCO;
    for (const c of this.tipos[i.tipo]) c.tingir(c.por(x, y, -i.z, e, e, e, rx, ry, rz), cor);
    if (i.tipo === 'drone') {
      this.giro.set(rx, ry, rz);
      for (const l of [-1, 1]) {
        this.ponto.set(l * 1.04, 0.06, 0).multiplyScalar(e).applyEuler(this.giro);
        this.helices.tingir(this.helices.por(x + this.ponto.x, y + this.ponto.y, -i.z + this.ponto.z, e, e, e, rx, tempo * 31 * l + i.id, rz), cor);
      }
    }
    if (i.vida < i.vidaMaxima && i.z > 6) {
      this.fundoVida.por(i.x - 0.65, i.y + 1.95, -i.z, 1.3, 1.5, 1);
      this.vida.por(i.x - 0.61, i.y + 1.95, -i.z + 0.03, 1.22 * limitar(i.vida / i.vidaMaxima), 0.9, 1);
    }
  }
}

interface Braco { ombro: THREE.Group; cotovelo: THREE.Group; lado: number }

/** O fliperama inteiro se levantou: peças soltas presas por cabos e gosma, que se desfaz da cintura para baixo. */
export class BossVisual {
  readonly grupo = new THREE.Group();
  private readonly cabeca = new THREE.Group();
  private readonly queixo: THREE.Group;
  private readonly bracos: Braco[];
  private readonly nucleo: THREE.Mesh;
  private readonly pernas: THREE.Mesh[] = [];
  private readonly restos: Copias;
  private readonly tempo = { value: 0 };
  private readonly corpo = materialCenario({ leve: true, tempo: this.tempo });
  private ergue = 0;

  constructor() {
    const traco = materialTraco(0.05);
    const montar = (nome: string, pai: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const g = new THREE.Group(), m = new THREE.Mesh(peca(nome), this.corpo);
      m.castShadow = true;
      g.add(m, new THREE.Mesh(peca(nome), traco));
      g.position.set(x, y, z);
      pai.add(g);
      return g;
    };
    montar('boss_tronco', this.grupo);
    this.nucleo = montar('boss_nucleo', this.grupo, 0, 0.1, 0.95).children[0] as THREE.Mesh;
    this.cabeca.position.y = 2.35;
    this.grupo.add(this.cabeca);
    montar('boss_cabeca', this.cabeca);
    this.queixo = montar('boss_queixo', this.cabeca, 0, -0.5, 0.12);
    this.bracos = ([['e', -1], ['d', 1]] as const).map(([n, lado]) => {
      const ombro = montar(`boss_braco_${n}`, this.grupo, lado * 2.3, 1, 0);
      return { ombro, cotovelo: montar(`boss_punho_${n}`, ombro, lado * 0.5, -1.5, 0), lado };
    });
    // Da cintura para baixo é só gosma viva, tateando a rua.
    const gosma = materialGosma(true, this.tempo, 1.3, 0.2), perna = new THREE.CylinderGeometry(0.08, 0.4, 3, 9, 9).translate(0, 1.5, 0);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(perna, gosma);
      m.position.set(Math.cos(i * 1.05) * 0.85, -1.75, Math.sin(i * 1.05) * 0.55);
      this.pernas.push(m);
      this.grupo.add(m);
    }
    this.restos = new Copias(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 26);
    this.restos.malha.setColorAt(0, BRANCO);
    this.grupo.add(this.restos.malha);
    this.grupo.visible = false;
  }

  atualizar(b: Boss | null, p: Partida, tempo: number, dt: number): void {
    this.grupo.visible = !!b;
    if (!b) return;
    this.tempo.value = tempo;
    const t = p.estado.tempo, vida = b.vida / b.vidaMaxima, bravo = vida < 0.5;
    const meu = p.ataques.filter((a) => a.dono === b.id && t < a.de).sort((x, y) => x.de - y.de)[0];
    this.ergue = amortecer(this.ergue, meu ? 1 : 0, 7, dt);
    const raiva = bravo ? Math.sin(tempo * 50) * 0.04 : 0;
    this.grupo.position.set(b.x + raiva, b.y, -b.z);
    this.grupo.rotation.set(0.1 + this.ergue * 0.06, -b.x * 0.05, Math.sin(tempo * 0.9) * 0.03);
    this.grupo.scale.setScalar(1.25);
    this.corpo.color.copy(t - b.ferido < 0.08 ? FERIDO : BRANCO);
    this.nucleo.parent!.scale.setScalar(1 + Math.sin(tempo * (bravo ? 14 : 5)) * 0.08);
    this.nucleo.parent!.rotation.z = tempo * 0.6;
    this.cabeca.rotation.set(-this.ergue * 0.22, Math.sin(tempo * 0.8) * 0.12, raiva * 2 + Math.sin(tempo * 1.1) * 0.03);
    // Abre a boca para atacar e rosna quando está perdendo.
    this.queixo.rotation.x = 0.1 + this.ergue * 0.42 + (bravo ? Math.abs(Math.sin(tempo * 9)) * 0.12 : 0);
    // No golpe, os dois punhos sobem e descem junto com a sucata.
    const falta = meu ? meu.de - t : 1, bate = meu?.tipo === 'golpe' ? limitar(1 - falta / 0.16) : 0;
    this.bracos.forEach(({ ombro, cotovelo, lado }, i) => {
      const alto = meu?.tipo === 'golpe' ? 2.4 * (1 - bate * 0.75) : meu?.tipo === 'alto' ? 1.4 : meu?.tipo === 'tiro' ? 0.9 : -0.4;
      ombro.rotation.set(-this.ergue * alto + Math.sin(tempo * 1.3 + i * 2) * 0.09, 0, lado * (0.1 + this.ergue * 0.18));
      cotovelo.rotation.x = -0.22 - this.ergue * (meu?.tipo === 'golpe' ? 0.5 * (1 - bate) : 0.75) + Math.sin(tempo * 1.3 + i * 2 + 0.7) * 0.07;
    });
    this.pernas.forEach((m, i) => {
      const a = i * 1.05;
      m.rotation.set(Math.PI + Math.sin(tempo * 1.9 + i * 1.7) * 0.22 - Math.sin(a) * 0.3, 0, Math.cos(tempo * 1.6 + i * 2.3) * 0.2 + Math.cos(a) * 0.32);
      m.scale.y = 0.85 + Math.sin(tempo * 2.2 + i) * 0.12;
    });
    this.restos.comecar();
    for (let k = 0; k < 26; k++) {
      const q = (tempo * 0.7 + k * 0.137) % 1, a = k * 2.4, e = 0.2 * (1 - q);
      this.restos.tingir(this.restos.por(Math.cos(a) * (1.3 - q * 0.4), -2.3 - q * 2.4, Math.sin(a) * 0.7, e, e, e), RESTOS[k % RESTOS.length]!);
    }
    this.restos.terminar();
  }
}
const RESTOS = [0x0d0a18, CORES.erro, 0x07060d, CORES.abaixar, 0x100c1c].map((c) => new THREE.Color(c));
