import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import type { IdArma } from '../config/armas';
import type { IdPersonagem } from '../config/personagens';
import type { Estado } from '../sim/corrida';
import { velocidadeEm } from '../sim/velocidade';
import { clipe, copiarBonecos, peca, type Clipe } from './modelos';
import { amortecer, limitar, materialBoneco, materialPintado, materialTraco, novoRosto } from './pecas';

const TAU = Math.PI * 2;
/** Ossos que a mira assume enquanto as pernas continuam correndo. */
const MIRA = ['upperarm_r', 'lowerarm_r', 'hand_r'];
type Acoes = Record<Clipe, THREE.AnimationAction>;

export class Personagem {
  readonly grupo = new THREE.Group();
  private readonly corpo = new THREE.Group();
  private readonly boneco: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly acoes: Acoes;
  private readonly pesos = new Map<Clipe, number>();
  private readonly ossos = new Map<string, THREE.Object3D>();
  private readonly mao = new THREE.Group();
  private readonly armas = new Map<IdArma, THREE.Object3D>();
  private readonly bolha: THREE.Mesh;
  private readonly mira = new Map<string, THREE.Quaternion>();
  private readonly tracos: THREE.Object3D[] = [];
  private readonly rosto = novoRosto();
  private piscada = 1.5; private voz = 0; private medo = 0;
  private readonly guardados = new Map<THREE.Object3D, THREE.Quaternion>();
  private inclina = 0; private amassa = 0; private tranco = 0; private apontando = 0; private recuo = 0;
  private virado = 1; private relogio = 0; private olha = 0; private queda = 0; private festa = 0;
  /** Quanto está encostado no poste. */
  private encosta = 0;
  private salto: Clipe = 'pular'; private saltos = 0; private estavaNoAr = false;
  /** Na esquina: de que lado está o poste, se está falando, assustado ou sendo puxado (0 a 1). */
  cena: { lado: 1 | -1; fala: boolean; susto: number; pego: number } | null = null;
  /** Inclinação lateral atual, para o veículo acompanhar. */
  get inclinacao(): number { return this.inclina; }

  constructor() {
    this.boneco = copiarBonecos();
    this.boneco.rotation.y = Math.PI;
    const pintura = materialPintado(), pele = materialBoneco(this.rosto), traco = materialTraco(0.0095, this.rosto);
    const malhas: THREE.Mesh[] = [];
    this.boneco.traverse((o) => { if (o instanceof THREE.Mesh) malhas.push(o); if (o instanceof THREE.Bone) this.ossos.set(o.name, o); });
    for (const m of malhas) {
      if (!(m instanceof THREE.SkinnedMesh)) { m.removeFromParent(); continue; }
      m.material = pele;
      m.castShadow = true;
      m.frustumCulled = false;
      const c = new THREE.SkinnedMesh(m.geometry, traco);
      c.bind(m.skeleton, m.bindMatrix);
      c.frustumCulled = false;
      c.name = m.name;
      this.tracos.push(c);
      m.parent!.add(c);
      c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale);
    }
    this.mixer = new THREE.AnimationMixer(this.boneco);
    const nomes: Clipe[] = ['correr', 'pular', 'mortal', 'deslizar', 'levar', 'mirar', 'atirar', 'pilotar', 'encostar', 'falar', 'susto', 'recuar', 'socorro', 'cair', 'festa'];
    this.acoes = Object.fromEntries(nomes.map((n) => [n, this.mixer.clipAction(clipe(n))])) as Acoes;

    this.acoes.recuar.setLoop(THREE.LoopPingPong, Infinity);

    // Guarda a pose de mira uma vez: braço esticado para a frente, seja qual for a passada.
    this.acoes.mirar.play();
    this.mixer.update(0.05);
    this.boneco.updateMatrixWorld(true);
    const raiz = new THREE.Quaternion(), q = new THREE.Quaternion();
    this.boneco.getWorldQuaternion(raiz).invert();
    for (const n of MIRA) this.mira.set(n, this.ossos.get(n)!.getWorldQuaternion(q).premultiply(raiz).clone());
    const mao = this.ossos.get('hand_r')!;
    this.mao.quaternion.copy(this.mira.get('hand_r')!).invert();
    this.mao.position.set(0, 0.085, 0);
    this.mao.scale.setScalar(1.55);
    mao.add(this.mao);
    this.acoes.mirar.stop();
    for (const n of nomes) { const a = this.acoes[n]; a.play(); a.setEffectiveWeight(0); this.pesos.set(n, 0); if (this.conduzido(n)) a.timeScale = 0; }

    for (const id of ['pistola', 'rajada', 'canhao'] as const) {
      const g = new THREE.Group(), forma = peca(id);
      const m = new THREE.Mesh(forma, pintura);
      m.castShadow = true;
      g.add(m, new THREE.Mesh(forma, materialTraco(0.007)));
      this.armas.set(id, g);
      this.mao.add(g);
    }
    this.bolha = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 2), new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.2, depthWrite: false, wireframe: true }));
    this.bolha.position.y = 1;
    this.bolha.visible = false;
    this.corpo.add(this.boneco);
    this.grupo.add(this.corpo, this.bolha);
  }

  /** Clipes que o jogo conduz por conta própria: o tempo vem do pulo, da queda, do tropeço. */
  private conduzido(n: Clipe): boolean { return n === 'pular' || n === 'mortal' || n === 'cair' || n === 'susto' || n === 'levar'; }

  /** O contorno desenha o boneco duas vezes: no gráfico baixo ele sai. */
  contornar(sim: boolean): void { this.comTraco = sim; this.vestir(this.quem, this.arma); }
  private comTraco = true;
  private quem: IdPersonagem = 'menino';
  private arma: IdArma = 'pistola';

  vestir(quem: IdPersonagem, arma: IdArma): void {
    this.quem = quem; this.arma = arma;
    this.boneco.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.visible = o.name === quem && (this.comTraco || !this.tracos.includes(o)); });
    this.armas.forEach((g, id) => { g.visible = id === arma; });
  }

  reiniciar(): void {
    this.inclina = this.amassa = this.tranco = this.apontando = this.recuo = this.queda = this.festa = 0;
    this.estavaNoAr = false;
    this.pesos.forEach((_, n) => this.pesos.set(n, n === 'correr' ? 1 : 0));
  }
  pousar(): void { this.amassa = 1; }
  tropecar(): void { this.tranco = 1; this.acoes.levar.time = 0; }
  disparar(): void { this.apontando = 1.6; this.recuo = 1; }
  comemorar(): void { this.festa = 1.6; }

  atualizar(e: Estado, x: number, y: number, dt: number, parado: boolean): void {
    this.relogio += dt;
    this.virado = amortecer(this.virado, parado ? 1 : 0, 9, dt);
    this.amassa = amortecer(this.amassa, 0, 13, dt);
    this.tranco = Math.max(0, this.tranco - dt * 2.4);
    this.recuo = amortecer(this.recuo, 0, 15, dt);
    this.festa = Math.max(0, this.festa - dt);
    this.apontando = Math.max(0, this.apontando - dt * 3.4);
    this.inclina = amortecer(this.inclina, parado ? 0 : limitar((e.faixa * 2.3 - x) * 0.32, -0.42, 0.42), 24, dt);
    this.queda = e.vivo ? 0 : this.queda + dt;
    const k = this.cena, m = this.virado, moto = e.moto && !e.voando && e.vivo && !parado;
    this.olha = amortecer(this.olha, k ? k.lado * (0.3 + k.susto * 0.3) : -0.12, 9, dt);
    this.mao.visible = !parado && e.vivo;

    this.escolher(e, dt, parado);
    this.guardados.forEach((q, o) => o.quaternion.copy(q));
    this.guardados.clear();
    this.mixer.update(dt);

    this.grupo.position.set(x, y, 0);
    this.grupo.rotation.y = m * (Math.PI + this.olha);
    this.corpo.visible = !e.vivo || e.protegido <= 0 || parado || Math.floor(e.protegido * 12) % 2 === 0 || e.protegido > 90;
    this.encosta = amortecer(this.encosta, k && parado && k.susto === 0 ? k.lado * (k.fala ? 0.05 : 0.15) : 0, 7, dt);
    const s = this.amassa * 0.16, pego = k?.pego ?? 0;
    // Susto: um salto para trás e o corpo tremendo.
    this.medo = k && parado && k.susto > 0 && !pego ? this.medo + dt : 0;
    const salto = this.medo > 0 ? Math.sin(Math.min(1, this.medo / 0.42) * Math.PI) * 0.3 : 0, treme = this.medo > 0.3 ? Math.sin(this.relogio * 47) * 0.012 : 0;
    this.corpo.position.set(0, moto ? 0.24 : salto - pego * pego * 2.4, moto ? 0.12 : 0);
    this.corpo.position.x = treme;
    this.corpo.rotation.set(moto ? -0.12 : e.voando ? -0.55 : this.medo > 0 ? 0.13 * limitar(this.medo * 5) : 0, -this.inclina * 0.7, this.encosta - this.inclina * (moto || e.voando ? 1.1 : 0.85) + this.deitado * 1.05 + Math.sin(this.relogio * 30) * this.tranco * 0.05 + Math.sin(this.relogio * 26) * pego * 0.1);
    this.corpo.scale.set(1 + s, 1 - s, 1 + s);
    this.boneco.updateMatrixWorld(true);
    this.mirarBraco(e.vivo && !parado ? limitar(this.apontando) : 0);
    this.olhar(m);
    this.mexerRosto(dt, parado);
    this.balancarCabelo(e, x, y, dt, parado);
    this.bolha.visible = e.escudos > 0 && !parado;
    this.bolha.rotation.y = this.relogio;
  }

  /** Decide o quanto de cada animação aparece neste quadro. */
  private escolher(e: Estado, dt: number, parado: boolean): void {
    const k = this.cena, a = this.acoes, corrida: Clipe = 'correr';
    const moto = e.moto && !e.voando, noAr = !e.noChao && !e.voando && !moto && e.vivo && !parado;
    if (noAr && !this.estavaNoAr) {
      // De vez em quando o pulo vira um mortal, só pela graça.
      this.saltos++;
      this.salto = e.vy > 1 && this.saltos % 3 === 0 ? 'mortal' : 'pular';
      a[this.salto].time = 0;
    }
    this.estavaNoAr = noAr;
    let alvo: Clipe, pressa = 20;
    if (!e.vivo) { alvo = 'cair'; pressa = 26; } else if (parado && k && k.pego > 0) alvo = 'socorro';
    else if (parado && k && k.susto > 0) { alvo = this.medo < 0.34 ? 'susto' : 'recuar'; pressa = 16; }
    else if (parado) { alvo = k?.fala ? 'falar' : 'encostar'; pressa = 5; } else if (moto) alvo = 'pilotar'; else if (e.voando) alvo = 'pular';
    else if (e.deslize > 0) { alvo = 'deslizar'; pressa = 30; } else if (noAr) alvo = this.salto;
    else alvo = corrida;

    // O pulo segue a física: começo, meio e fim batem com a altura real.
    const d = AJUSTES.pulo.duracaoNoInicio, v0 = (4 * AJUSTES.pulo.altura) / d;
    if (noAr) { const p = limitar((v0 - e.vy) / (2 * v0)); for (const n of ['pular', 'mortal'] as const) a[n].time = a[n].getClip().duration * (n === 'mortal' ? limitar(p * 1.05, 0, 0.999) : 0.08 + p * 0.84); }
    // No jetpack, o corpo fica parado no meio do pulo.
    else if (e.voando) a.pular.time = a.pular.getClip().duration * (0.5 + Math.sin(this.relogio * 2.2) * 0.03);
    if (alvo === 'cair') a.cair.time = Math.min(a.cair.getClip().duration * 0.98, 0.2 + this.queda * 1.25); else a.cair.time = 0.2;
    if (alvo === 'susto') a.susto.time = Math.min(a.susto.getClip().duration * 0.98, a.susto.time + dt * 1.6); else a.susto.time = 0;
    a.levar.time = Math.min(a.levar.getClip().duration * 0.98, a.levar.time + dt);
    a[corrida].timeScale = ((7 + velocidadeEm(e.distancia) * 0.36) * a[corrida].getClip().duration) / TAU;
    a.socorro.timeScale = 2.4;
    a.falar.timeScale = 1.15;

    let soma = 0;
    this.pesos.forEach((p, n) => { const novo = amortecer(p, n === alvo ? 1 : 0, pressa, dt); this.pesos.set(n, novo < 0.002 ? 0 : novo); soma += novo; });
    const levou = alvo === corrida ? Math.sin(Math.min(1, this.tranco) * Math.PI) * 0.55 : 0;
    this.pesos.forEach((p, n) => a[n].setEffectiveWeight((p / (soma || 1)) * (1 - levou) + (n === 'levar' ? levou : 0)));
  }

  /** Só vive enquanto alguém está olhando de frente: conversa, pisca e leva susto. */
  private mexerRosto(dt: number, parado: boolean): void {
    const r = this.rosto, k = this.cena, conversa = parado && k;
    this.piscada -= dt;
    // Piscadas de tempo irregular; às vezes, duas seguidas.
    if (this.piscada < -0.15) this.piscada = Math.random() < 0.18 ? 0.09 : 1.6 + Math.random() * 3.2;
    const fecha = this.piscada < 0 ? Math.sin((-this.piscada / 0.15) * Math.PI) : 0;
    const susto = conversa ? (k.pego > 0 ? 1 : k.susto) : 0;
    r.uPisca.value = conversa && susto < 0.5 ? Math.min(1, fecha * 1.5) : 0;
    r.uEspanto.value = amortecer(r.uEspanto.value, susto, 26, dt);
    const t = this.relogio;
    // Sílabas: abre e fecha em ritmo de fala, com respiro entre as frases.
    const frase = Math.sin(t * 1.9) + Math.sin(t * 0.83 + 1) > -0.7 ? 1 : 0;
    const silaba = Math.max(0, 0.42 + 0.5 * Math.sin(t * 15.5) + 0.32 * Math.sin(t * 9.1 + 2) + 0.16 * Math.sin(t * 23));
    this.voz = amortecer(this.voz, conversa && k.fala && susto === 0 ? frase * Math.min(1, silaba) * 0.72 : 0, 30, dt);
    r.uBoca.value = Math.max(this.voz, r.uEspanto.value * (0.95 + 0.05 * Math.sin(t * 31)));
    r.uRedonda.value = Math.max(0.5 + 0.5 * Math.sin(t * 6.7), r.uEspanto.value);
  }

  /** Troca a rotação de um osso só neste quadro, sem atrapalhar a mistura do próximo. */
  private ajustar(osso: THREE.Object3D, fn: () => void): void {
    if (!this.guardados.has(osso)) this.guardados.set(osso, osso.quaternion.clone());
    fn();
    osso.updateMatrixWorld(true);
  }

  private mirarBraco(peso: number): void {
    if (peso <= 0.01) return;
    this.boneco.getWorldQuaternion(this.q1);
    if (this.recuo > 0.02) this.q1.multiply(this.q3.setFromAxisAngle(this.eixoX, -this.recuo * 0.4));
    for (const n of MIRA) {
      const o = this.ossos.get(n)!;
      o.parent!.getWorldQuaternion(this.q2).invert();
      this.q2.multiply(this.q1).multiply(this.mira.get(n)!);
      this.ajustar(o, () => o.quaternion.slerp(this.q2, peso));
    }
  }

  /** Cabeça erguida na corrida: o rosto e o cabelo aparecem, em vez do cocuruto. */
  private olhar(menu: number): void {
    const c = this.ossos.get('head')!, k = this.cena;
    c.getWorldQuaternion(this.q1); this.boneco.getWorldQuaternion(this.q2);
    // Quanto a cabeça já está torta em relação ao corpo de pé; devolve uma parte.
    const alvo = this.q2, forca = menu > 0.5 ? (k?.fala ? 0.25 : 0.55) : 0.45;
    c.parent!.getWorldQuaternion(this.q3).invert();
    this.q3.multiply(alvo).multiply(this.repouso);
    this.ajustar(c, () => c.quaternion.slerp(this.q3, forca * (this.queda > 0 ? 0 : 1)));
  }

  private deitado = 0;
  /** Acompanha a moto quando ela deita para passar por baixo. */
  deitar(quanto: number): void { this.deitado = quanto; }
  /** Encaixa um objeto nas costas, na pose deste quadro. */
  nasCostas(o: THREE.Object3D): void {
    this.grupo.updateMatrixWorld(true);
    const espinha = this.ossos.get('spine_03')!;
    espinha.getWorldQuaternion(o.quaternion).multiply(this.q6.copy(this.reto('spine_03')).invert());
    o.position.setFromMatrixPosition(espinha.matrixWorld).add(this.v1.set(0, 0.02, -0.2).applyQuaternion(o.quaternion));
  }

  private readonly q1 = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly q3 = new THREE.Quaternion();
  private readonly eixoX = new THREE.Vector3(1, 0, 0);
  private readonly retas = new Map<string, THREE.Quaternion>();
  private get repouso(): THREE.Quaternion { return this.reto('head'); }
  /** Rotação do osso com o corpo na pose de modelagem, vinda da matriz de encaixe. */
  private reto(nome: string): THREE.Quaternion {
    let q = this.retas.get(nome);
    if (q) return q;
    q = new THREE.Quaternion();
    this.boneco.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      const i = o.skeleton.bones.findIndex((b) => b.name === nome);
      if (i >= 0) o.skeleton.boneInverses[i]!.clone().invert().decompose(new THREE.Vector3(), q!, new THREE.Vector3());
    });
    this.retas.set(nome, q);
    return q;
  }

  /** Cabelo comprido: uma mola para a frente e outra para o lado. Cai reto e atrasa quando o corpo muda de rumo. */
  private balancarCabelo(e: Estado, x: number, y: number, dt: number, parado: boolean): void {
    if (dt <= 0) return;
    const t = Math.min(dt, 0.033), m = this.mola;
    const vx = limitar((x - m.x) / dt, -14, 14), vy = limitar((y - m.y) / dt, -9, 9);
    m.x = x; m.y = y;
    const passo = parado ? 0 : Math.sin(this.acoes.correr.time / this.acoes.correr.getClip().duration * TAU * 2);
    // Só balança para fora: para dentro estão as costas.
    const alvoF = parado ? 0.02 : limitar(0.16 - vy * 0.075 + passo * 0.06 + (e.voando ? 0.08 + Math.sin(this.relogio * 11) * 0.05 : 0), 0.05, e.voando ? 0.3 : 0.85);
    const alvoL = limitar(-vx * 0.05, -0.55, 0.55) + (parado ? Math.sin(this.relogio * 1.3) * 0.02 : passo * 0.03);
    m.vf += ((alvoF - m.f) * 170 - m.vf * 15) * t; m.f += m.vf * t;
    m.vl += ((alvoL - m.l) * 170 - m.vl * 13) * t; m.l += m.vl * t;
    this.boneco.getWorldQuaternion(this.q1);
    // Eixos do mundo do personagem: para trás e para o lado.
    this.eixo.set(1, 0, 0).applyQuaternion(this.q1); this.q2.setFromAxisAngle(this.eixo, Math.max(0.02, m.f) * 0.55);
    this.eixo.set(0, 0, 1).applyQuaternion(this.q1); this.q2.premultiply(this.q4.setFromAxisAngle(this.eixo, m.l * 0.55));
    // O cabelo pende das costas, não da cabeça: assim nunca atravessa o corpo quando ele se inclina.
    const costas = this.ossos.get('spine_03')!.getWorldQuaternion(this.q5).multiply(this.q6.copy(this.reto('spine_03')).invert());
    // Cabeça baixou? A raiz do cabelo foi para a frente: ele abre o quanto precisar para não entrar nas costas.
    const espinha = this.ossos.get('spine_03')!, raiz = this.ossos.get('cabelo_1')!;
    this.v1.setFromMatrixPosition(raiz.matrixWorld).sub(this.v2.setFromMatrixPosition(espinha.matrixWorld));
    this.v1.applyQuaternion(this.q6.copy(costas).invert());
    this.folga ??= this.medirFolga();
    const avancou = limitar((this.v1.z - this.folga) / 0.3, 0, 0.8);
    this.eixo.set(1, 0, 0).applyQuaternion(this.q1);
    this.q2.premultiply(this.q6.setFromAxisAngle(this.eixo, avancou));
    for (const n of ['cabelo_1', 'cabelo_2']) {
      const o = this.ossos.get(n)!;
      this.q3.copy(costas).multiply(this.reto(n)).premultiply(this.q2);
      o.parent!.getWorldQuaternion(this.q4).invert();
      this.ajustar(o, () => o.quaternion.copy(this.q4).multiply(this.q3));
    }
  }
  /** Distância normal, para a frente, entre a raiz do cabelo e as costas. */
  private medirFolga(): number {
    let z = 0;
    this.boneco.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      const onde = (n: string) => new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[o.skeleton.bones.findIndex((b) => b.name === n)]!.clone().invert());
      z = onde('cabelo_1').sub(onde('spine_03')).z;
    });
    return z;
  }
  private folga: number | null = null;
  private readonly v1 = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();
  private readonly mola = { x: 0, y: 0, f: 0, vf: 0, l: 0, vl: 0 };
  private readonly q4 = new THREE.Quaternion();
  private readonly q5 = new THREE.Quaternion();
  private readonly q6 = new THREE.Quaternion();
  private readonly eixo = new THREE.Vector3();
}
