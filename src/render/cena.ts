import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import type { IdArma } from '../config/armas';
import { graficoDe, type Grafico, type Qualidade } from '../config/graficos';
import type { IdPersonagem } from '../config/personagens';
import { estadoInicial, ritmoDoMundo, velocidadeDe, type Estado, type Evento } from '../sim/corrida';
import type { Efeito, Partida, Ponto } from '../sim/partida';
import { progresso } from '../sim/velocidade';
import { ABERTURA, ESQUINA, Esquina, falando, LUGAR } from './abertura';
import { LOTE } from './cidade';
import { Combate } from './combate';
import { Fragmentos } from './fragmentos';
import { GLSL_GOSMA, Gosma } from './gosma';
import { BossVisual, Inimigos } from './inimigos';
import { amortecer, Copias, fixo, limitar } from './pecas';
import { Personagem } from './personagem';
import { criarMapa, LUZES, type Mapa } from './mapas';
import { Portal } from './portal';
import { MAPAS, Roteiro, type IdMapa } from './roteiro';
import { Vazio } from './vazio';
import { Ceu, Itens, Jetpack, Onda, Veiculo } from './voo';

const FAIXA_NEVOA = new THREE.Vector2(70, 178);

/** No menu, o personagem fica no meio da quadra, longe do cruzamento. */
export const MEIO_DA_QUADRA = 35;

/** Desenha o estado da corrida. Nunca muda as regras. */
export class Cena {
  readonly renderer: THREE.WebGLRenderer;
  private readonly cena = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  private readonly boneco = new Personagem();
  /** O outro personagem: conversa no menu e é pego na abertura. */
  private readonly amigo = new Personagem();
  private readonly parado = estadoInicial();
  private esquina!: Esquina;
  private escolhido: IdPersonagem = 'menino';
  /** Tempo da abertura; -1 fora dela. */
  private abre = -1;
  /** 1 na calçada, 0 já correndo na rua. */
  private naCalcada = 1;
  private readonly inimigos = new Inimigos();
  private readonly boss = new BossVisual();
  private readonly combate = new Combate();
  private mapas!: Record<IdMapa, Mapa>;
  private portal!: Portal;
  private vazio!: Vazio;
  private readonly roteiro = new Roteiro();
  private grafico: Grafico;
  /** Avisa quem cuida do som que um portal foi atravessado. */
  aoTrocarDeMapa: (() => void) | null = null;
  private readonly nevoa = new THREE.Color();
  private readonly ambiente = new THREE.HemisphereLight();
  private readonly coresDoCeu = { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, n: { value: this.nevoa }, uTempo: { value: 0 }, uNuvens: { value: 0 } };
  private readonly fragmentos = new Fragmentos();
  private gosma!: Gosma;
  private readonly veiculo = new Veiculo();
  private readonly jetpack = new Jetpack();
  private readonly itens = new Itens();
  private readonly ceuObstaculos = new Ceu();
  private readonly onda = new Onda();
  private deitada = 0;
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
  /** 0 na rua, 1 no céu. */
  private voo = 0;
  private anterior = 0;
  private foco = 0;
  /** 1 no menu, com a cidade limpa. */
  private calma = 1;
  private lento = 0;
  private rapido = 0;
  calmo = false;
  /** Metros já corridos antes desta corrida: o cenário continua de onde estava ao recomeçar. */
  base = MEIO_DA_QUADRA;

  constructor(canvas: HTMLCanvasElement, private readonly celular: boolean) {
    this.grafico = graficoDe('medio', celular);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.escala = Math.min(window.devicePixelRatio, this.grafico.escala);
    const fog = new THREE.Fog(0, FAIXA_NEVOA.x, FAIXA_NEVOA.y);
    fog.color = this.nevoa;
    this.cena.fog = fog;
    this.cena.add(this.ambiente, this.sol, this.sol.target);
    this.sol.target.position.set(0, 0, -7);
    Object.assign(this.sol.shadow.camera, { near: 1, far: 60, left: -20, right: 20, top: 30, bottom: -16 });
    this.sol.shadow.bias = -0.0008;
    this.sol.shadow.normalBias = 0.03;

    // Mancha no chão: mostra onde o boneco vai pousar.
    this.sombra = new THREE.Mesh(new THREE.CircleGeometry(0.46, 24), new THREE.MeshBasicMaterial({ color: 0x0d0b22, transparent: true, opacity: 0.5, depthWrite: false }));
    this.sombra.rotation.x = -Math.PI / 2;
    this.riscos = new Copias(new THREE.BoxGeometry(0.035, 0.035, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, fog: false }), 40);
    this.cena.add(this.ceu(), this.boneco.grupo, this.amigo.grupo, this.inimigos.grupo, this.boss.grupo, this.combate.grupo, this.sombra, this.veiculo.grupo, this.jetpack.grupo, this.itens.grupo, this.ceuObstaculos.grupo, this.onda.malha, this.fragmentos.malha, this.riscos.malha);
    this.montar();
  }

  /** Cria tudo que depende do nível de gráfico. */
  private montar(): void {
    const g = this.grafico;
    this.mapas = Object.fromEntries(MAPAS.map((id) => [id, criarMapa(id, g, this.nevoa, FAIXA_NEVOA)])) as Record<IdMapa, Mapa>;
    this.portal = new Portal(g.leve);
    this.vazio = new Vazio(g, this.nevoa, FAIXA_NEVOA);
    this.gosma = new Gosma(g.leve);
    this.esquina = new Esquina(g.leve);
    this.cena.add(...Object.values(this.mapas).map((m) => m.grupo), this.portal.grupo, this.vazio.grupo, this.gosma.malha, this.esquina.grupo);
    this.esquina.mudarMapa(this.roteiro.mapaNoLote(this.lote));
    const sombra = g.sombra > 0;
    this.renderer.shadowMap.enabled = sombra;
    this.sol.castShadow = sombra;
    if (sombra) { this.sol.shadow.mapSize.set(g.sombra, g.sombra); this.sol.shadow.map?.dispose(); this.sol.shadow.map = null; }
    this.boneco.contornar(g.traco); this.amigo.contornar(g.traco);
    // Ligar ou desligar a sombra muda todos os materiais.
    this.cena.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat() as THREE.Material[]) m.needsUpdate = true; });
  }

  definirQualidade(q: Qualidade): void {
    this.grafico = graficoDe(q, this.celular);
    for (const o of [...Object.values(this.mapas).map((m) => m.grupo), this.portal.grupo, this.vazio.grupo, this.gosma.malha, this.esquina.grupo]) {
      o.removeFromParent();
      o.traverse((x) => { if (x instanceof THREE.Mesh) { [x.material].flat().forEach((m: THREE.Material) => m.dispose()); if (x instanceof THREE.InstancedMesh) { x.geometry.dispose(); x.dispose(); } } });
    }
    this.montar();
    this.mudarEscala(Math.min(window.devicePixelRatio, this.grafico.escala));
  }

  private get lote(): number { return Math.floor(this.base / LOTE); }
  /** Um mapa ao acaso para começar; os próximos também são sorteados. */
  sortearMapa(qual?: IdMapa): void {
    this.roteiro.reiniciar(this.base, qual);
    this.esquina.mudarMapa(this.roteiro.mapaNoLote(this.lote));
  }

  private readonly corA = new THREE.Color();
  private readonly corB = new THREE.Color();
  /** Mistura luz, céu e névoa dos dois mapas perto do portal. Devolve quanto cada um pesa. */
  private iluminar(distancia: number): (m: IdMapa) => number {
    const { de, para, quanto: t } = this.roteiro.luzEm(distancia), a = LUZES[de], b = LUZES[para];
    const cor = (alvo: THREE.Color, x: number, y: number) => alvo.copy(this.corA.set(x)).lerp(this.corB.set(y), t);
    const n = (x: number, y: number) => x + (y - x) * t;
    const c = this.coresDoCeu;
    cor(this.vazio.corDoChao, a.terreno, b.terreno);
    cor(this.nevoa, a.nevoa, b.nevoa); cor(c.a.value, a.ceuAlto, b.ceuAlto); cor(c.b.value, a.ceuMeio, b.ceuMeio); cor(c.c.value, a.ceuBaixo, b.ceuBaixo);
    c.uNuvens.value = n(a.nuvens, b.nuvens);
    cor(this.ambiente.color, a.ceu, b.ceu); cor(this.ambiente.groundColor, a.chao, b.chao); this.ambiente.intensity = n(a.ambiente, b.ambiente);
    cor(this.sol.color, a.sol, b.sol); this.sol.intensity = n(a.solForca, b.solForca);
    this.sol.position.set(n(a.solDe[0], b.solDe[0]), n(a.solDe[1], b.solDe[1]), n(a.solDe[2], b.solDe[2]));
    return (m) => (de === m ? 1 - t : 0) + (para === m ? t : 0);
  }

  private ceu(): THREE.Mesh {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: this.coresDoCeu,
      vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `${GLSL_GOSMA} varying vec3 v; uniform vec3 a, b, c, n; uniform float uNuvens, uTempo;
        void main(){ vec3 d = normalize(v); float h = d.y;
          // Degraus: o céu também é de videogame antigo.
          if (uNuvens < .5) h = floor(h * 44.) / 44.;
          vec3 k = mix(n, c, smoothstep(-.02, .07, h)); k = mix(k, mix(vec3(.022, .018, .075), n * .6, uNuvens), smoothstep(.0, -.2, h)); k = mix(k, b, smoothstep(.07, .28, h)); k = mix(k, a, smoothstep(.28, .7, h));
          if (uNuvens > .02 && h > .02) {
            // Nuvens de pincel: sombra lilás embaixo, sol em cima.
            vec2 p = vec2(atan(d.x, -d.z) * 5., h * 13.) + vec2(uTempo * .006, 0.);
            float f = gBolhas(p * vec2(.8, 1.)) + .35 * gRuido(p * 3.3) - .17, f2 = gBolhas(p * vec2(.8, 1.) + vec2(.12, .22)) + .35 * gRuido((p + vec2(.12, .22)) * 3.3) - .17;
            float tem = smoothstep(.56, .62, f) * smoothstep(.02, .12, h) * smoothstep(.75, .35, h);
            k = mix(k, mix(vec3(.93, .56, .47), vec3(1., .9, .74), smoothstep(-.05, .09, f - f2)), tem * .9 * uNuvens);
          }
          gl_FragColor = vec4(k, 1.);
          #include <colorspace_fragment>
        }`,
    });
    const malha = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 24), m);
    // Por último: o céu só é calculado onde nada o cobre.
    malha.renderOrder = 9;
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
    this.treme = this.mergulho = this.camX = this.golpe = this.piso = this.voo = 0;
    this.gosma.recuar();
  }

  vestir(quem: IdPersonagem, arma: IdArma): void {
    this.escolhido = quem;
    this.boneco.vestir(quem, arma);
    this.amigo.vestir(quem === 'menino' ? 'menina' : 'menino', 'pistola');
  }

  /** Volta para a conversa no poste. */
  irParaEsquina(): void { this.abre = -1; this.naCalcada = 1; this.base = MEIO_DA_QUADRA; this.sortearMapa(); }
  /** A gosma ataca. Devolve quantos segundos a cena dura. */
  comecarAbertura(): number { this.abre = 0; return ABERTURA.corre; }
  /** Já na rua, sem passar pela calçada (ao recomeçar depois de uma queda). */
  semAbertura(): void { this.abre = -1; this.naCalcada = 0; }

  efeito(f: Efeito): void {
    switch (f.tipo) {
      case 'disparo': this.boneco.disparar(); this.golpe = Math.max(this.golpe, 0.35); break;
      case 'acerto': this.fragmentos.faiscas(f.ponto.x, f.ponto.y, -f.ponto.z + 0.5); break;
      case 'explosao': this.fragmentos.faiscas(f.ponto.x, f.ponto.y, -f.ponto.z, 26, 11); this.treme = Math.max(this.treme, 0.35); break;
      case 'morte': this.fragmentos.explodir(f.ponto.x, f.ponto.y - 0.6, 34, -f.ponto.z, 1.25); this.treme = Math.max(this.treme, 0.3); break;
      case 'decolou': this.treme = 0.5; break;
      case 'pegou': if (f.item === 'pulso') { this.onda.soltar(); this.treme = Math.max(this.treme, 1); } break;
      case 'montou': this.treme = 0.3; break;
      case 'boss-morreu': this.boneco.comemorar(); for (let i = -2; i <= 2; i++) this.fragmentos.explodir(f.ponto.x + i * 0.9, f.ponto.y - 2 + Math.abs(i), 55, -f.ponto.z, 2.4); this.treme = 1.25; break;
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
      case 'moto-quebrou': this.treme = 1.1; this.fragmentos.explodir(e.x, e.y + 0.5, 80, 0, 1.4); break;
      case 'caiu': this.treme = 1.1; this.fragmentos.explodir(e.x, e.y + 0.5, 80, 0, 1.4); break;
      case 'escudo':
      case 'renasceu': this.treme = 0.8; this.fragmentos.explodir(e.x, e.y, 40); break;
      case 'morreu': this.treme = 1; this.fragmentos.explodir(e.x, e.y); break;
    }
  }

  /** Cuida dos dois na calçada e devolve onde o escolhido está de verdade. */
  private atuarNaEsquina(x: number, distancia: number, dt: number, menu: boolean): number {
    if (this.abre >= 0) this.abre += dt;
    const t = this.abre;
    if (!menu) this.naCalcada = Math.max(0, this.naCalcada - dt / 0.8);
    const perto = this.naCalcada > 0 || distancia < 14 && t >= 0;
    this.esquina.grupo.visible = this.amigo.grupo.visible = perto && this.abre > -2;
    if (!perto) { this.boneco.cena = null; return x; }
    const meu = LUGAR[this.escolhido], dele = LUGAR[this.escolhido === 'menino' ? 'menina' : 'menino'];
    const vez = t < 0 ? falando(this.tempo) : null;
    const susto = t < 0 ? 0 : limitar((t - ABERTURA.susto) / 0.14);
    const pego = limitar((t - ABERTURA.agarra) / 0.95);
    if (t >= ABERTURA.susto && t < ABERTURA.puxa + 0.3 && menu) this.treme = Math.max(this.treme, 0.42);
    this.boneco.cena = menu ? { lado: meu.lado, fala: vez === this.escolhido, susto, pego: 0 } : null;
    this.amigo.cena = { lado: dele.lado, fala: vez !== null && vez !== this.escolhido, susto, pego };
    this.amigo.atualizar(this.parado, ESQUINA.x + dele.x, ESQUINA.y, dt, true);
    this.amigo.grupo.position.z = distancia;
    if (pego >= 1) this.amigo.grupo.visible = false;
    this.esquina.atualizar(this.escolhido, t, this.tempo, distancia, this.retrato);
    // O escolhido recua um passo no susto e depois dispara para a rua.
    const s = this.naCalcada * this.naCalcada * (3 - 2 * this.naCalcada);
    return x + (ESQUINA.x + meu.x - meu.lado * susto * 0.4) * s;
  }

  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();

  /** x, y e distância já vêm suavizados entre dois passos da simulação. */
  desenhar(partida: Partida, x: number, y: number, distancia: number, dt: number, andando: boolean, menu: boolean): void {
    this.tempo += dt;
    x = this.atuarNaEsquina(x, distancia, dt, menu);
    const e = partida.estado;
    this.coresDoCeu.uTempo.value = this.tempo;
    const p = progresso(distancia);
    const v = andando ? velocidadeDe(e) * ritmoDoMundo(e) : 0;

    const tempo = this.calmo ? this.tempo * 0.25 : this.tempo;
    this.voo = amortecer(this.voo, e.voando ? 1 : 0, e.voando ? 3.6 : 4.2, dt);
    this.gosma.atualizar(this.base + distancia, tempo, dt, limitar(e.tropeco / 1.5), !e.vivo, this.voo < 0.85 && !menu);
    this.itens.grupo.visible = !menu;
    this.itens.atualizar(partida.pista.itens, distancia, this.tempo);
    this.ceuObstaculos.grupo.visible = !menu;
    this.ceuObstaculos.atualizar(partida.pista.ceu, distancia, this.tempo);
    this.onda.atualizar(x, y, dt);
    this.combate.grupo.visible = !menu;
    this.piso = amortecer(this.piso, e.voando ? 0 : e.piso, 16, dt);
    this.combate.atualizar(partida, distancia, this.tempo, this.piso);
    this.inimigos.atualizar(partida, this.tempo);
    this.boss.atualizar(partida.boss, partida, this.tempo, dt);
    // Enquanto os dois conversam, a rua ainda está inteira; a gosma chega junto com o susto.
    this.calma = amortecer(this.calma, menu && this.abre < 0 ? 1 : 0, menu && this.abre < 0 ? 30 : 1.6, dt);
    const mundo = this.base + distancia, peso = this.iluminar(mundo);
    this.vazio.atualizar(mundo, tempo, this.calma);
    for (const id of MAPAS) {
      const m = this.mapas[id];
      m.atualizar(mundo, tempo, this.calma, (i) => this.roteiro.mapaNoLote(i) === id, peso(id));
      m.desviar(partida.pista, e.indice, distancia, (d) => this.roteiro.mapaNoLote(Math.floor((this.base + d) / LOTE)) === id, !menu);
    }
    const [divisa] = this.roteiro.divisas(mundo - 9, mundo + this.grafico.frente - 15);
    this.portal.atualizar(divisa === undefined ? undefined : divisa - mundo, this.tempo);
    // Atravessou: a imagem falha por um instante.
    if (divisa !== undefined && andando && this.anterior < divisa && mundo >= divisa) {
      this.treme = Math.max(this.treme, 0.75);
      this.fragmentos.explodir(x, y + 1, 60, -1, 2);
      this.aoTrocarDeMapa?.();
    }
    this.anterior = mundo;
    this.fragmentos.atualizar(dt, this.voo > 0.5 ? 0 : v);
    this.boneco.atualizar(e, x, y, dt, menu);
    this.boneco.grupo.position.y += ESQUINA.y * limitar((x - 3.6) / 0.3);
    const naMoto = e.moto && !e.voando && e.vivo && !menu;
    this.deitada = amortecer(this.deitada, naMoto && e.deslize > 0 ? 1 : 0, 22, dt);
    this.boneco.deitar(this.deitada);
    this.veiculo.atualizar(naMoto, x, y, this.boneco.inclinacao, this.deitada, e.noChao ? 0 : limitar(e.vy / 12, -0.35, 0.35), partida.bateria, this.tempo);
    this.jetpack.grupo.visible = e.voando && !menu;
    if (e.voando) { this.boneco.nasCostas(this.jetpack.grupo); this.jetpack.atualizar(partida.restoDoVoo, this.tempo); }
    const pisoReal = e.voando ? 0 : e.piso;
    this.sombra.position.set(x, Math.max(pisoReal, this.boneco.grupo.position.y - y) + 0.03, 0);
    this.sombra.scale.setScalar(1 - limitar((y - pisoReal) / 1.75) * 0.45);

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
    // No céu a câmera acompanha o veículo; na rua, quase não sobe com o pulo.
    const alto = (this.piso * 0.55 + Math.min(3, y - this.piso) * 0.2 + Math.max(0, y - this.piso - 3) * 0.85) * (1 - this.voo) + (AJUSTES.voo.altitude + (y - AJUSTES.voo.altitude) * 0.62 + 0.6) * this.voo;
    // Correndo: atrás e acima. No menu: de perto, com o personagem ao lado do texto.
    const corrida = this.a.set(this.camX + Math.sin(w * 1.7) * t, 4.35 + r * 0.9 + alto - this.mergulho * 0.1 + Math.sin(w * 2.3) * t, 7.1 + r * 1.2 - this.golpe * 0.12 - this.voo * 1.5);
    // Na abertura o texto sai, e o quadro centraliza em quem vai correr.
    this.foco = amortecer(this.foco, this.abre >= 0 ? 1 : 0, 4, dt);
    const meio = LUGAR[this.escolhido].x * 0.62;
    const vitrine = this.b.set(ESQUINA.x + (-1.35 + r * 1.35) * (1 - this.foco) + meio * this.foco + Math.sin(w * 1.7) * t * 0.5, 1.62 + Math.sin(w * 2.3) * t * 0.5, 4.1 + r * 2);
    this.camera.position.copy(corrida).lerp(vitrine, s);
    const olharCorrida = this.a.set(this.camX * 0.8, 0.95 - r * 0.2 + alto * (0.8 + this.voo * 0.2) + this.voo * 0.5, -7);
    const olharVitrine = this.b.set(ESQUINA.x + (-1.15 + r * 1.15) * (1 - this.foco) + meio * this.foco, 1.3 - r * 0.26, 0);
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
    const maximo = Math.min(window.devicePixelRatio, this.grafico.escala);
    if (this.lento > 40 && this.escala > 0.75) this.mudarEscala(this.escala - 0.25);
    else if (this.rapido > 1200 && this.escala < maximo) this.mudarEscala(Math.min(maximo, this.escala + 0.25));
  }

  private mudarEscala(nova: number): void {
    this.escala = nova;
    this.lento = this.rapido = 0;
    const t = this.renderer.getSize(new THREE.Vector2());
    this.redimensionar(t.x, t.y);
  }

  /** Já está no mínimo e ainda engasga: hora de descer o nível de gráfico. */
  get sufocado(): boolean { return this.escala <= 0.75 && this.lento > 60; }
  /** Nome da placa de vídeo, quando o navegador conta. */
  get placa(): string {
    const gl = this.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  }
  get escalaAtual(): number { return this.escala; }
}
