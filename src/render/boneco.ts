import * as THREE from 'three';
import type { Estado } from '../sim/corrida';
import { velocidadeEm } from '../sim/velocidade';
import { CORES } from './cores';
import { amortecer, limitar } from './pecas';

interface Membro { raiz: THREE.Group; dobra: THREE.Group }

/** Boneco neutro, animado por código. Só serve para sentir o movimento. */
export class Boneco {
  readonly grupo = new THREE.Group();
  private readonly corpo = new THREE.Group();
  private readonly tronco = new THREE.Group();
  private readonly cabeca: THREE.Mesh;
  private readonly pernas: Membro[];
  private readonly bracos: Membro[];
  private fase = 0;
  private inclina = 0;
  private abaixado = 0;
  private noAr = 0;
  private amassa = 0;
  private queda = 0;
  private tranco = 0;

  constructor() {
    const claro = new THREE.MeshLambertMaterial({ color: CORES.boneco });
    const detalhe = new THREE.MeshLambertMaterial({ color: CORES.bonecoDetalhe });
    const capsula = (r: number, c: number, m: THREE.Material) => {
      const malha = new THREE.Mesh(new THREE.CapsuleGeometry(r, c, 4, 10), m);
      malha.castShadow = true;
      return malha;
    };
    const membro = (r: number, c1: number, c2: number, ponta: THREE.Mesh): Membro => {
      const raiz = new THREE.Group(), dobra = new THREE.Group();
      const a = capsula(r, c1, claro), b = capsula(r * 0.86, c2, claro);
      a.position.y = -c1 / 2 - r * 0.4;
      dobra.position.y = -c1 - r;
      b.position.y = -c2 / 2 - r * 0.4;
      ponta.position.y = -c2 - r * 1.2;
      ponta.castShadow = true;
      dobra.add(b, ponta);
      raiz.add(a, dobra);
      return { raiz, dobra };
    };
    const pe = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.34), detalhe); m.geometry.translate(0, 0, -0.07); return m; };
    const mao = () => new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), detalhe);

    const peito = capsula(0.21, 0.26, claro);
    peito.position.y = 0.34;
    peito.scale.set(1.2, 1, 0.8);
    const faixa = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.05), detalhe);
    faixa.position.set(0, 0.42, 0.18);
    this.cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), claro);
    this.cabeca.position.y = 0.86;
    this.cabeca.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.1), detalhe);
    visor.position.set(0, 0.02, -0.16);
    this.cabeca.add(visor);
    this.pernas = [membro(0.105, 0.24, 0.25, pe()), membro(0.105, 0.24, 0.25, pe())];
    this.bracos = [membro(0.075, 0.2, 0.18, mao()), membro(0.075, 0.2, 0.18, mao())];
    this.pernas.forEach((p, i) => { p.raiz.position.set(i ? 0.12 : -0.12, 0, 0); this.corpo.add(p.raiz); });
    this.bracos.forEach((b, i) => { b.raiz.position.set(i ? 0.285 : -0.285, 0.56, 0); this.tronco.add(b.raiz); });
    this.tronco.add(peito, faixa, this.cabeca);
    this.corpo.add(this.tronco);
    this.grupo.add(this.corpo);
  }

  reiniciar(): void {
    this.queda = this.amassa = this.inclina = this.abaixado = this.noAr = this.tranco = 0;
    this.fase = 0;
  }

  pousar(): void { this.amassa = 1; }
  tropecar(): void { this.tranco = 1; }

  atualizar(e: Estado, x: number, y: number, dt: number): void {
    const v = velocidadeEm(e.distancia);
    if (e.vivo) this.fase += dt * (6.2 + v * 0.36);
    this.abaixado = amortecer(this.abaixado, e.deslize > 0 ? 1 : 0, 26, dt);
    this.noAr = amortecer(this.noAr, e.noChao ? 0 : 1, 20, dt);
    this.amassa = amortecer(this.amassa, 0, 13, dt);
    this.tranco = amortecer(this.tranco, 0, 4, dt);
    const alvo = e.faixa * 2.3;
    this.inclina = amortecer(this.inclina, limitar((alvo - x) * 0.32, -0.42, 0.42), 24, dt);
    if (!e.vivo) this.queda = amortecer(this.queda, 1, 9, dt);

    const f = this.fase, a = this.abaixado, ar = this.noAr;
    const corre = (1 - a) * (1 - ar);
    const balanco = Math.abs(Math.sin(f)) * 0.075 * corre;

    this.grupo.position.set(x, y, 0);
    const alturaQuadril = 0.82 * (1 - a) + 0.27 * a;
    this.corpo.position.set(0, alturaQuadril + balanco - this.amassa * 0.16 + this.queda * 0.1, this.queda * 0.9);
    this.corpo.rotation.set(
      -0.16 * corre + a * 1.05 - ar * 0.1 + this.queda * 1.75 - this.tranco * 0.5 * Math.cos(f),
      -this.inclina * 0.5,
      -this.inclina + this.tranco * Math.sin(f * 0.8) * 0.3,
    );
    const s = this.amassa * 0.2;
    this.corpo.scale.set(1 + s, 1 - s, 1 + s);
    this.tronco.rotation.set(-a * 0.35, Math.sin(f) * 0.16 * corre, 0);
    this.cabeca.rotation.set(0.12 * corre - a * 0.6 + this.queda * 0.4, -Math.sin(f) * 0.1 * corre, this.inclina * 0.5);

    this.pernas.forEach((p, i) => {
      const o = f + i * Math.PI;
      const passo = Math.sin(o);
      p.raiz.rotation.x = passo * 0.98 * corre + ar * (i ? 1.15 : -0.25) + a * (i ? 0.5 : 0.15) + this.queda * (i ? 0.5 : -0.4);
      p.dobra.rotation.x = -(0.35 + Math.max(0, Math.cos(o + 2.6)) * 1.5) * corre - ar * (i ? 1.5 : 0.9) - a * (i ? 0.75 : 0.1);
    });
    this.bracos.forEach((b, i) => {
      const passo = Math.sin(f + (i ? 0 : Math.PI));
      const lado = i ? 1 : -1;
      b.raiz.rotation.x = passo * 0.95 * corre + ar * 0.5 - a * (i ? 0.9 : -0.3) + this.queda * 1.6;
      b.raiz.rotation.z = lado * (0.12 + ar * 0.85 + a * 0.35 + this.tranco * 1.1 + this.queda * 0.5);
      b.dobra.rotation.x = 1.45 * corre + ar * 0.5 + a * 0.4;
    });
  }
}
