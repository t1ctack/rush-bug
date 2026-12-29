import * as THREE from 'three';
import type { IdArma } from '../config/armas';
import type { IdPersonagem } from '../config/personagens';
import type { Estado, Evento } from '../sim/corrida';
import type { Efeito, Partida, Ponto } from '../sim/partida';
import { progresso, velocidadeEm } from '../sim/velocidade';
import { Cidade } from './cidade';
import { Combate } from './combate';
import { CORES } from './cores';
import { Estrada } from './estrada';
import { Fragmentos } from './fragmentos';
import { BossVisual, Inimigos } from './inimigos';
import { Obstaculos } from './obstaculos';
import { amortecer, Copias, fixo, limitar } from './pecas';
import { Personagem } from './personagem';

const FAIXA_NEVOA = new THREE.Vector2(70, 178);

/** Desenha o estado da corrida. Nunca muda as regras. */
export class Cena {
  readonly renderer: THREE.WebGLRenderer;
  private readonly cena = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  private readonly boneco = new Personagem();
  private readonly inimigos = new Inimigos();
  private readonly boss = new BossVisual();
  private readonly combate = new Combate();
  private readonly estrada = new Estrada();
  private readonly obstaculos = new Obstaculos();
  private readonly cidade: Cidade;
  private readonly fragmentos = new Fragmentos();
  private readonly riscos: Copias;
  private readonly sombra: THREE.Mesh;
  private readonly sol = new THREE.DirectionalLight(0xffe2d2, 2.3);
  private tempo = 0;
  private camX = 0;
  private treme = 0;
  private mergulho = 0;
  private abertura = 1;
  private retrato = 0;
  private escala: number;
  private piso = 0;
  private golpe = 0;
  private lento = 0;
  private rapido = 0;
  calmo = false;
  /** Metros já corridos antes desta corrida: o cenário continua de onde estava ao recomeçar. */
  base = 0;

  constructor(canvas: HTMLCanvasElement, private readonly celular: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.escala = Math.min(window.devicePixelRatio, celular ? 1.5 : 1.75);
    const nevoa = new THREE.Color(CORES.nevoa);
    this.cena.fog = new THREE.Fog(nevoa, FAIXA_NEVOA.x, FAIXA_NEVOA.y);
    this.cidade = new Cidade(nevoa, FAIXA_NEVOA);

    this.cena.add(new THREE.HemisphereLight(0xb9b4ff, 0x4a3570, 2.1), this.sol, this.sol.target);
    this.sol.position.set(-7, 15, 6);
    this.sol.target.position.set(0, 0, -7);
    if (!celular) {
      this.renderer.shadowMap.enabled = true;
      this.sol.castShadow = true;
      this.sol.shadow.mapSize.set(2048, 2048);
      Object.assign(this.sol.shadow.camera, { near: 1, far: 60, left: -20, right: 20, top: 30, bottom: -16 });
      this.sol.shadow.bias = -0.0008;
      this.sol.shadow.normalBias = 0.03;
    }

    // Mancha no chão: mostra onde o boneco vai pousar.
    this.sombra = new THREE.Mesh(new THREE.CircleGeometry(0.46, 24), new THREE.MeshBasicMaterial({ color: 0x0d0b22, transparent: true, opacity: 0.5, depthWrite: false }));
    this.sombra.rotation.x = -Math.PI / 2;
    this.riscos = new Copias(new THREE.BoxGeometry(0.035, 0.035, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, fog: false }), 40);
    this.cena.add(this.ceu(), this.cidade.grupo, this.estrada.grupo, this.obstaculos.grupo, this.boneco.grupo, this.inimigos.grupo, this.boss.grupo, this.combate.grupo, this.sombra, this.fragmentos.malha, this.riscos.malha);
  }

  private ceu(): THREE.Mesh {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: new THREE.Color(CORES.ceuAlto) }, b: { value: new THREE.Color(CORES.ceuMeio) }, c: { value: new THREE.Color(CORES.ceuBaixo) }, n: { value: new THREE.Color(CORES.nevoa) } },
      vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 v; uniform vec3 a, b, c, n;
        void main(){ float h = normalize(v).y;
          // Degraus: o céu também é de videogame antigo.
          h = floor(h * 44.) / 44.;
          vec3 k = mix(n, c, smoothstep(-.02, .07, h)); k = mix(k, vec3(.022, .018, .075), smoothstep(.0, -.2, h)); k = mix(k, b, smoothstep(.07, .28, h)); k = mix(k, a, smoothstep(.28, .7, h));
          gl_FragColor = vec4(k, 1.);
          #include <colorspace_fragment>
        }`,
    });
    const malha = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 24), m);
    malha.renderOrder = -1;
    return malha;
  }

  redimensionar(largura: number, altura: number): void {
    const proporcao = largura / Math.max(1, altura);
    this.retrato = limitar((1.25 - proporcao) / 0.7);
    this.camera.aspect = proporcao;
    this.renderer.setPixelRatio(this.escala);
    this.renderer.setSize(largura, altura, false);
  }

  reiniciar(): void {
    this.boneco.reiniciar();
    this.fragmentos.limpar();
    this.treme = this.mergulho = this.camX = this.golpe = this.piso = 0;
  }

  vestir(quem: IdPersonagem, arma: IdArma): void { this.boneco.vestir(quem, arma); }

  efeito(f: Efeito): void {
    switch (f.tipo) {
      case 'disparo': this.boneco.disparar(); this.golpe = Math.max(this.golpe, 0.35); break;
      case 'acerto': this.fragmentos.faiscas(f.ponto.x, f.ponto.y, -f.ponto.z + 0.5); break;
      case 'explosao': this.fragmentos.faiscas(f.ponto.x, f.ponto.y, -f.ponto.z, 26, 11); this.treme = Math.max(this.treme, 0.35); break;
      case 'morte': this.fragmentos.explodir(f.ponto.x, f.ponto.y - 0.6, 34, -f.ponto.z, 1.25); this.treme = Math.max(this.treme, 0.3); break;
      case 'boss-morreu': for (let i = -2; i <= 2; i++) this.fragmentos.explodir(f.ponto.x + i * 0.9, f.ponto.y - 2 + Math.abs(i), 55, -f.ponto.z, 2.4); this.treme = 1.25; break;
      default:
    }
  }

  /**
   * Traduz um ponto da tela em tiro. Se houver alguém perto do ponto, o tiro vai nele:
   * é a mira assistida, mais generosa no toque que no mouse.
   */
  mirar(px: number, py: number, folga: number, p: Partida): { alvo: number | null; direcao: Ponto; dentro: boolean } {
    const t = this.renderer.getSize(this.tamanho);
    let alvo: number | null = null, melhor = Infinity;
    for (const a of p.alvos()) {
      this.v.set(a.x, a.y, -a.z).project(this.camera);
      const sx = (this.v.x + 1) * 0.5 * t.x, sy = (1 - this.v.y) * 0.5 * t.y;
      const raio = (a.raio / (a.z + this.camera.position.z)) * (t.y / (2 * Math.tan((this.camera.fov * Math.PI) / 360)));
      const d = Math.hypot(sx - px, sy - py) - raio;
      if (d < folga && d < melhor) { melhor = d; alvo = a.id; }
    }
    this.v.set((px / t.x) * 2 - 1, 1 - (py / t.y) * 2, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    // Ponto de mira a uns 30 m, visto da mão do jogador e não da câmera.
    const k = 36, e = p.estado;
    const ponto = { x: this.camera.position.x + this.v.x * k, y: this.camera.position.y + this.v.y * k, z: -(this.camera.position.z + this.v.z * k) };
    return { alvo, dentro: alvo !== null, direcao: { x: ponto.x - e.x, y: ponto.y - e.y - 1.3, z: Math.max(2, ponto.z) } };
  }
  private readonly v = new THREE.Vector3();
  private readonly tamanho = new THREE.Vector2();

  evento(ev: Evento, e: Estado): void {
    switch (ev) {
      case 'pousou': this.boneco.pousar(); this.mergulho = 1; this.fragmentos.poeira(e.x, 9, e.y); break;
      case 'pulou': this.fragmentos.poeira(e.x, 5); break;
      case 'deslizou': this.mergulho = 0.7; this.fragmentos.poeira(e.x, 6); break;
      case 'tropecou': this.boneco.tropecar(); this.treme = 0.6; this.fragmentos.explodir(e.x, e.y, 22); break;
      case 'borda': this.treme = Math.max(this.treme, 0.16); break;
      case 'raspou': this.treme = Math.max(this.treme, 0.2); this.fragmentos.poeira(e.x, 4); break;
      case 'escudo':
      case 'renasceu': this.treme = 0.8; this.fragmentos.explodir(e.x, e.y, 40); break;
      case 'morreu': this.treme = 1; this.fragmentos.explodir(e.x, e.y); break;
    }
  }

  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();

  /** x, y e distância já vêm suavizados entre dois passos da simulação. */
  desenhar(partida: Partida, x: number, y: number, distancia: number, dt: number, andando: boolean, menu: boolean): void {
    this.tempo += dt;
    const e = partida.estado;
    const p = progresso(distancia);
    const v = andando ? velocidadeEm(distancia) : 0;

    this.estrada.atualizar(this.base + distancia, this.calmo ? 0 : this.tempo);
    this.obstaculos.grupo.visible = this.combate.grupo.visible = !menu;
    this.obstaculos.atualizar(partida.pista, e.indice, distancia);
    this.piso = amortecer(this.piso, e.piso, 16, dt);
    this.combate.atualizar(partida, distancia, this.tempo, this.piso);
    this.inimigos.atualizar(partida, this.tempo);
    this.boss.atualizar(partida.boss, partida, this.tempo, dt);
    this.cidade.atualizar(this.base + distancia, this.tempo, this.calmo);
    this.fragmentos.atualizar(dt, v);
    this.boneco.atualizar(e, x, y, dt, menu);
    this.sombra.position.set(x, e.piso + 0.03, 0);
    this.sombra.scale.setScalar(1 - limitar((y - e.piso) / 1.75) * 0.45);

    this.riscos.comecar();
    const forca = limitar((p - 0.25) / 0.6);
    if (v > 0 && !this.calmo) for (let i = 0; i < Math.round(forca * 34); i++) {
      const ciclo = 70;
      const s = ((distancia * 1.7 + fixo(i, 3) * ciclo) % ciclo) - 60;
      const lado = i & 1 ? 1 : -1;
      this.riscos.por(lado * (4.9 + fixo(i, 1) * 5), 0.7 + fixo(i, 2) * 6, s, 1, 1, 2 + forca * 5);
    }
    this.riscos.terminar();

    // Câmera
    this.camX = amortecer(this.camX, x * 0.66, 13, dt);
    this.mergulho = amortecer(this.mergulho, 0, 11, dt);
    this.treme = amortecer(this.treme, 0, 6, dt);
    this.abertura = amortecer(this.abertura, menu ? 1 : 0, 3.2, dt);
    const r = this.retrato, m = this.abertura;
    const t = this.calmo ? 0 : this.treme * this.treme * 0.4;
    const w = this.tempo * 34;
    const s = m * m * (3 - 2 * m);
    this.golpe = amortecer(this.golpe, 0, 16, dt);
    const alto = this.piso * 0.55 + (y - this.piso) * 0.2;
    // Correndo: atrás e acima. No menu: de perto, com o personagem ao lado do texto.
    const corrida = this.a.set(this.camX + Math.sin(w * 1.7) * t, 3.95 + r * 1.1 + alto - this.mergulho * 0.1 + Math.sin(w * 2.3) * t, 6.4 + r * 1.5 - this.golpe * 0.12);
    const vitrine = this.b.set(-0.95 + r * 0.95, 1.35 + r * 0.05, 3.7 + r * 1.75);
    this.camera.position.copy(corrida).lerp(vitrine, s);
    const olharCorrida = this.a.set(this.camX * 0.8, 0.95 - r * 0.2 + alto * 0.8, -7);
    const olharVitrine = this.b.set(-0.8 + r * 0.8, 1.08 - r * 0.2, 0);
    this.camera.lookAt(olharCorrida.lerp(olharVitrine, s));
    this.camera.rotation.z += (-(x - this.camX / 0.66) * 0.012 + Math.sin(w * 1.1) * t * 0.05) * (1 - s);
    this.camera.fov = (58 + r * 10 + p * 13) * (1 - s) + (40 + r * 8) * s;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.cena, this.camera);
  }

  /** Aparelho lento? Desenha com menos pixels em vez de travar. */
  medir(dt: number): void {
    if (dt > 0.1) return;
    this.lento = dt > 1 / 48 ? this.lento + 1 : Math.max(0, this.lento - 1);
    this.rapido = dt < 1 / 57 ? this.rapido + 1 : 0;
    const maximo = Math.min(window.devicePixelRatio, this.celular ? 1.5 : 1.75);
    if (this.lento > 40 && this.escala > 0.75) this.mudarEscala(this.escala - 0.25);
    else if (this.rapido > 1200 && this.escala < maximo) this.mudarEscala(Math.min(maximo, this.escala + 0.25));
  }

  private mudarEscala(nova: number): void {
    this.escala = nova;
    this.lento = this.rapido = 0;
    const t = this.renderer.getSize(new THREE.Vector2());
    this.redimensionar(t.x, t.y);
  }

  get escalaAtual(): number { return this.escala; }
}
