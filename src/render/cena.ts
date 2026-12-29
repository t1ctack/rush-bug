import * as THREE from 'three';
import type { Estado, Evento } from '../sim/corrida';
import type { Pista } from '../sim/pista';
import { progresso, velocidadeEm } from '../sim/velocidade';
import { Boneco } from './boneco';
import { Cidade } from './cidade';
import { CORES } from './cores';
import { Estrada } from './estrada';
import { Fragmentos } from './fragmentos';
import { Obstaculos } from './obstaculos';
import { amortecer, Copias, fixo, limitar } from './pecas';

const FAIXA_NEVOA = new THREE.Vector2(70, 178);

/** Desenha o estado da corrida. Nunca muda as regras. */
export class Cena {
  readonly renderer: THREE.WebGLRenderer;
  private readonly cena = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  private readonly boneco = new Boneco();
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
    this.cena.add(this.ceu(), this.cidade.grupo, this.estrada.grupo, this.obstaculos.grupo, this.boneco.grupo, this.sombra, this.fragmentos.malha, this.riscos.malha);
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
    this.boneco.grupo.visible = true;
    this.fragmentos.limpar();
    this.treme = this.mergulho = this.camX = 0;
  }

  evento(ev: Evento, e: Estado): void {
    switch (ev) {
      case 'pousou': this.boneco.pousar(); this.mergulho = 1; this.fragmentos.poeira(e.x); break;
      case 'pulou': this.fragmentos.poeira(e.x, 5); break;
      case 'deslizou': this.mergulho = 0.7; this.fragmentos.poeira(e.x, 6); break;
      case 'tropecou': this.boneco.tropecar(); this.treme = 0.6; this.fragmentos.explodir(e.x, e.y, 22); break;
      case 'borda': this.treme = Math.max(this.treme, 0.16); break;
      case 'raspou': this.treme = Math.max(this.treme, 0.2); this.fragmentos.poeira(e.x, 4); break;
      case 'morreu': this.treme = 1; this.fragmentos.explodir(e.x, e.y); break;
    }
  }

  /** x, y e distância já vêm suavizados entre dois passos da simulação. */
  desenhar(e: Estado, pista: Pista, x: number, y: number, distancia: number, dt: number, andando: boolean, menu: boolean): void {
    this.tempo += dt;
    const p = progresso(distancia);
    const v = andando ? velocidadeEm(distancia) : 0;

    this.estrada.atualizar(this.base + distancia, this.calmo ? 0 : this.tempo);
    this.obstaculos.atualizar(pista, e.indice, distancia);
    this.cidade.atualizar(this.base + distancia, this.tempo, this.calmo);
    this.fragmentos.atualizar(dt, v);
    this.boneco.atualizar(e, x, y, dt);
    this.sombra.position.set(x, 0.02, 0);
    this.sombra.scale.setScalar(1 - limitar(y / 1.75) * 0.45);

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
    const suave = m * m * (3 - 2 * m);
    this.camera.position.set(
      this.camX + Math.sin(w * 1.7) * t + suave * 2.6,
      3.95 + r * 1.1 + y * 0.2 - this.mergulho * 0.1 + Math.sin(w * 2.3) * t - suave * 2,
      6.4 + r * 1.5 - suave * (1.2 + r * 1.2),
    );
    this.camera.lookAt(this.camX * 0.8 - suave * (0.9 - r * 0.8), 0.75 - r * 0.2 + y * 0.12 + suave * (0.85 - r * 0.9), -7 + suave * 5.5);
    this.camera.rotation.z += -(x - this.camX / 0.66) * 0.012 + Math.sin(w * 1.1) * t * 0.05;
    this.camera.fov = 58 + r * 10 + p * 13;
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
