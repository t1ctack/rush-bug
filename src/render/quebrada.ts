import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import type { Pista } from '../sim/pista';
import { FACHADA, LOTE, LOTES_POR_QUADRA } from './cidade';
import { GLSL_GOSMA } from './gosma';
import { peca } from './modelos';
import { Copias, fixo, limitar } from './pecas';

/** Cenário modelado no Blender (blender/cenario.py): uma quebrada futurista no fim de tarde. */
const ATRAS = 20;
const POSTE_DA_CONVERSA = 3;
const L = AJUSTES.faixa.largura, MEIA = L * 1.5;
/** Daqui em diante entra a versão simples de cada casa. */
const LONGE = 62;
const LOTES = ['lote_bar', 'lote_mercado', 'lote_mural', 'lote_vila', 'lote_barbearia', 'lote_obra'] as const;

export const LUZ_QUEBRADA = {
  nevoa: 0xf6c6a0, ceuAlto: 0x2f7fb8, ceuMeio: 0x86c5c4, ceuBaixo: 0xffd49a,
  sol: 0xffd0a0, solForca: 3.1, solDe: [-8, 11, 10] as const, ceu: 0xcfe2ff, chao: 0xd98f6c, ambiente: 1.75,
};

interface Opcoes { casas?: boolean; celular: boolean; tempo?: { value: number } }

/**
 * Luz comum do jogo mais os desenhos de cada superfície, que o canal alfa da cor escolhe:
 * 1 liso, .8 tijolo, .6 chapa ondulada, .4 vidro, .2 aceso, 0 caco de cerâmica.
 */
export function materialCenario({ casas = false, celular, tempo = { value: 0 } }: Opcoes): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, });
  m.defines = { ...(celular ? { LEVE: 1 } : {}), ...(casas ? { CASAS: 1 } : {}) };
  m.onBeforeCompile = (s) => {
    s.uniforms.uTempo = tempo;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${GLSL_GOSMA}
      varying vec3 vL; varying vec3 vN2; uniform float uTempo;
      #ifdef CASAS
        attribute vec2 aDados; varying vec2 vDados;
      #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vL = position; vN2 = normal;
      #ifdef CASAS
        vDados = aDados;
        float c = aDados.y * aDados.y, h = position.y / 11.;
        transformed.x += (gRuido(vec2(h * 3. + aDados.x * 9., uTempo * .7)) - .5) * 3. * c * h;
        transformed.y -= c * position.y * (.1 + .32 * gRuido(vec2(position.z * .4 + aDados.x * 30., uTempo * .25)));
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${GLSL_GOSMA}
      varying vec3 vL; varying vec3 vN2; uniform float uTempo; float brilho = 0.;
      #ifdef CASAS
        varying vec2 vDados;
      #endif
      float linha(float x, float grossura){ float a = fwidth(x), f = abs(fract(x - .5) - .5); return mix(1. - smoothstep(grossura, grossura + a * 1.5, f), grossura * 2., smoothstep(.25, .6, a)); }`)
      .replace('#include <color_fragment>', `
      float feito = vColor.a; vec3 tom = vColor.rgb; float perto = 1. - smoothstep(.02, .07, max(fwidth(vL.x) + fwidth(vL.z), fwidth(vL.y)));
      bool deLado = abs(vN2.x) > .5, deCima = abs(vN2.y) > .6;
      vec2 uv = deCima ? vL.xz : vec2(deLado ? vL.z : vL.x, vL.y);
      float sujo = perto > 0. ? mix(.5, gRuido(uv * vec2(1.6, .5) + 3.), perto) : .5;
      if (feito > .9) tom *= .9 + .18 * sujo;
      else if (feito > .7) {
        // Tijolo baiano, assentado meio torto
        vec2 b = uv / vec2(.42, .21); b.x += .5 * mod(floor(b.y), 2.);
        float q = gSorteio(floor(b) + 7.), rejunte = max(linha(b.y, .055), linha(b.x, .03));
        tom *= .84 + .34 * mix(q, .5, smoothstep(.3, .9, fwidth(b.y)));
        tom = mix(tom, vec3(.6, .5, .42) * (.75 + .3 * sujo), rejunte * .72);
        tom = mix(tom, vec3(.58, .49, .42), smoothstep(.6, .85, sujo) * .35);
      } else if (feito > .5) { float o = uv.y / .115; tom *= mix(.8 + .32 * smoothstep(.0, .8, fract(o)), .96, smoothstep(.3, .8, fwidth(o))) * (.92 + .14 * sujo); }
      else if (feito > .3) { float r = smoothstep(.42, .5, fract((uv.x + uv.y) * .55)) * smoothstep(.78, .7, fract((uv.x + uv.y) * .55)); tom = mix(tom, vec3(.62, .8, .85), .22 + .4 * r); }
      else if (feito > .1) brilho = 1.;
      else {
        // Caco de cerâmica, o piso de todo quintal
        vec2 p = uv * 3.6, c = floor(p); float d1 = 9., d2 = 9., s = 0.;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 o = vec2(gSorteio(c + g), gSorteio(c + g + 31.)) * .85; float d = length(g + o - fract(p)); if (d < d1) { d2 = d1; d1 = d; s = gSorteio(c + g + 5.); } else d2 = min(d2, d); }
        float longe = smoothstep(.35, 1.1, fwidth(p.x) + fwidth(p.y));
        vec3 caco = s < .72 ? vec3(.55, .13, .08) * (.8 + s * .5) : s < .88 ? vec3(.8, .5, .16) : vec3(.12, .09, .1);
        caco = mix(vec3(.62, .52, .44), caco, smoothstep(.04, .09, d2 - d1));
        tom = mix(caco, vec3(.5, .22, .15), longe);
      }
      #ifdef CASAS
        // A parede escurece perto do chão e onde a chuva escorre
        if (feito > .5 && !deCima) tom *= mix(.72, 1., smoothstep(.0, 1.1, vL.y + sujo * .5)) * (.92 + .1 * sujo);
      #endif
      diffuseColor.rgb *= tom; diffuseColor.a = 1.;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += tom * brilho * .75; diffuseColor.rgb *= 1. - brilho * .7;')
      .replace('#include <opaque_fragment>', `
      #ifdef CASAS
        if (vDados.y > .02) {
          vec2 g = uv + vDados.x * 40.; float alto = vL.y / 11.;
          float escorre = gBolhas(vec2(g.x * .62, g.y * .17 + uTempo * .16)), mancha = gBolhas(g * .3 + vec2(0., uTempo * .05));
          float cobre = vDados.y * 1.28 - .5 + escorre * .42 + mancha * .5 + (alto - .55) * .5 * (1. - vDados.y) - .3;
          if (cobre > 0.) {
            vec2 t = vec2(0., uTempo * .35); float c = gBolhas(g * .9 + t);
            vec2 inc = vec2(gBolhas((g + vec2(.2, 0.)) * .9 + t) - c, gBolhas((g + vec2(0., .2)) * .9 + t) - c) * 5.;
            outgoingLight = gCor(g * .55, cobre * 1.1, c * .8, inc, uTempo);
          }
        }
      #endif
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `cenario${casas}${celular}`;
  return m;
}

interface Casa { copias: Copias; dados: THREE.InstancedBufferAttribute }

/** Fileiras de casas; a de trás fica mais alta, como quem sobe o morro. */
export class CidadeQuebrada {
  readonly grupo = new THREE.Group();
  private readonly casas: Casa[];
  private readonly tempo = { value: 0 };
  private readonly fundo: THREE.Group;
  private readonly pipas: THREE.Mesh[] = [];
  private readonly frente: number;

  constructor(private readonly celular: boolean) {
    this.frente = celular ? 140 : 175;
    const material = materialCenario({ casas: true, celular, tempo: this.tempo });
    this.casas = [...LOTES, ...LOTES.map((l) => `${l}_longe`)].map((nome) => {
      const g = peca(nome).clone(), n = 34;
      const dados = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
      dados.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aDados', dados);
      const copias = new Copias(g, material, n);
      copias.malha.receiveShadow = true;
      this.grupo.add(copias.malha);
      return { copias, dados };
    });
    // O morro ao longe: sem névoa comum, com a cor já misturada ao ar.
    const longe = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
    longe.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a = 1.; outgoingLight = mix(outgoingLight, vec3(.93, .55, .35), .5);\n#include <opaque_fragment>'); };
    this.fundo = new THREE.Group();
    const morro = new THREE.Mesh(peca('morro'), longe);
    morro.position.set(-6, -2, -205);
    morro.scale.set(1.35, 1.5, 1);
    this.fundo.add(morro);
    const pano = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    for (const [x, y, z, e] of [[-13, 27, -90, 1.5], [17, 33, -120, 1.7], [4, 41, -150, 2]] as const) {
      const p = new THREE.Mesh(peca('pipa'), pano);
      p.position.set(x, y, z); p.scale.setScalar(e);
      this.pipas.push(p); this.fundo.add(p);
    }
    this.grupo.add(this.fundo);
  }

  atualizar(distancia: number, tempo: number, calma: number): void {
    this.tempo.value = tempo;
    this.casas.forEach((c) => c.copias.comecar());
    this.pipas.forEach((p, i) => { p.rotation.z = Math.sin(tempo * 1.1 + i * 2) * 0.3; p.position.x += Math.sin(tempo * 0.7 + i) * 0.012; });
    const primeiro = Math.floor((distancia - ATRAS) / LOTE), ultimo = Math.floor((distancia + this.frente) / LOTE);
    const por = (tipo: number, x: number, y: number, z: number, ry: number, sem: number, corr: number) => {
      const c = this.casas[tipo + (z < -LONGE ? LOTES.length : 0)]!, n = c.copias.por(x, y, z, 1, 1, 1, 0, ry, 0);
      if (n >= 0) c.dados.setXY(n, sem, corr);
    };
    for (let i = primeiro; i <= ultimo; i++) {
      const q = ((i % LOTES_POR_QUADRA) + LOTES_POR_QUADRA) % LOTES_POR_QUADRA;
      const falta = (i + 0.5) * LOTE - distancia;
      for (const l of [-1, 1]) {
        const s = l > 0 ? 0 : 1, ry = l > 0 ? Math.PI : 0;
        const mancha = fixo(i, s + 30) > 0.7 ? 0.22 + fixo(i, s + 40) * 0.2 : 0;
        const corr = Math.max(mancha, limitar((5 - falta) / 17)) * (1 - calma);
        // Vizinhos nunca repetem a mesma casa.
        const tipo = (i * (l > 0 ? 5 : 1) + (l > 0 ? 2 : 0) + Math.floor(i / LOTES_POR_QUADRA) + 600) % LOTES.length;
        por(tipo, l * (q === 0 ? FACHADA + 22 : FACHADA), q === 0 ? 0 : 0.19, -falta, ry, fixo(i, s), q === 0 ? 0 : corr);
        if (!this.celular && q > 1 && q < 6 && falta > -4) por((tipo + 3) % LOTES.length, l * (FACHADA + 6.6 + fixo(i, s + 5) * 1.5), 5.2 + fixo(i, s + 6) * 2.4, -falta, ry, fixo(i, s + 7), corr * 0.6);
      }
    }
    this.casas.forEach((c) => { c.copias.terminar(); c.dados.needsUpdate = true; });
  }
}

/** Rua, calçada, postes com fiação e a vida na porta das casas. */
export class EstradaQuebrada {
  readonly grupo = new THREE.Group();
  private readonly p: Record<'trecho' | 'cruzamento' | 'poste' | 'fios' | 'bandeirinhas' | 'passarela' | 'mesa' | 'caramelo' | 'caixotes' | 'pneus', Copias>;

  constructor(private readonly celular: boolean) {
    const m = materialCenario({ celular });
    const criar = (nome: string, n: number, sombra = true) => { const c = new Copias(peca(nome), m, n); c.malha.receiveShadow = true; c.malha.castShadow = sombra; this.grupo.add(c.malha); return c; };
    this.grupo.add(new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2).translate(0, -0.12, -120), new THREE.MeshLambertMaterial({ color: 0x9c8a80 })));
    this.p = { trecho: criar('trecho', 22, false), cruzamento: criar('cruzamento', 5, false), poste: criar('poste', 24), fios: criar('fios', 22), bandeirinhas: criar('bandeirinhas', 8), passarela: criar('passarela', 4), mesa: criar('mesa', 12), caramelo: criar('caramelo', 8), caixotes: criar('caixotes', 12), pneus: criar('pneus', 12) };
  }

  atualizar(distancia: number): void {
    const p = this.p, todas = Object.values(p);
    todas.forEach((c) => c.comecar());
    const primeiro = Math.floor((distancia - ATRAS) / LOTE), ultimo = Math.floor((distancia + (this.celular ? 140 : 175)) / LOTE);
    for (let i = primeiro; i <= ultimo; i++) {
      const z = distancia - (i + 0.5) * LOTE;
      const q = ((i % LOTES_POR_QUADRA) + LOTES_POR_QUADRA) % LOTES_POR_QUADRA;
      if (q === 0) p.cruzamento.por(0, 0, z); else p.trecho.por(0, 0, z);
      if (z < 6) p.fios.por(MEIA + 0.95, 0.19, z, 1, 1, 1, 0, Math.PI, 0);
      if (q === 4 && fixo(i, 77) > 0.4) p.passarela.por(0, 0, z); else if (q === 2 || q === 4 || q === 6) p.bandeirinhas.por(0, 0, z + 2);
      if (z > 2) continue;
      // Este é o poste da conversa: quem desenha é a Esquina.
      if (i !== POSTE_DA_CONVERSA) p.poste.por(MEIA + 0.95, 0.19, z + LOTE / 2, 1, 1, 1, 0, Math.PI, 0);
      if (q % 3 === 1) p.poste.por(-MEIA - 0.95, 0.19, z + LOTE / 2);
      if (q === 0) continue;
      for (const l of [-1, 1]) {
        const s = l > 0 ? 50 : 60, a = fixo(i, s), b = fixo(i, s + 1);
        const x = l * (FACHADA - 1.55), zz = z - 3 + b * 5;
        if (a < 0.2) p.mesa.por(x, 0.19, zz, 1, 1, 1, 0, b * 6);
        else if (a < 0.38) p.pneus.por(l * (FACHADA - 1), 0.19, zz, 1, 1, 1, 0, 0);
        else if (a < 0.56) p.caixotes.por(l * (FACHADA - 1), 0.19, zz, 1, 1, 1, 0, b - 0.5);
        else if (a < 0.68) p.caramelo.por(l * (MEIA + 1.7), 0.19, zz, 1, 1, 1, 0, Math.PI * (1.5 + l * 0.25));
      }
    }
    todas.forEach((c) => c.terminar());
  }
}

const VISAO = 150, MODULO = AJUSTES.obstaculo.bloco.comprimento;

/** Mesmas medidas e mesmas cores de aviso dos obstáculos de sempre; só o objeto é outro. */
export class ObstaculosQuebrada {
  readonly grupo = new THREE.Group();
  private readonly p: Record<'baixo' | 'alto' | 'bloco' | 'plataforma' | 'roda' | 'frente' | 'rampa', Copias>;

  constructor(celular: boolean) {
    const m = materialCenario({ celular });
    const criar = (nome: string, n: number) => { const c = new Copias(peca('obs_' + nome), m, n); c.malha.castShadow = c.malha.receiveShadow = true; this.grupo.add(c.malha); return c; };
    this.p = { baixo: criar('baixo', 60), alto: criar('alto', 60), bloco: criar('bloco', 240), plataforma: criar('plataforma', 40), roda: criar('roda', 160), frente: criar('frente', 40), rampa: criar('rampa', 20) };
  }

  atualizar(pista: Pista, indice: number, distancia: number): void {
    const p = this.p, todas = Object.values(p);
    todas.forEach((c) => c.comecar());
    for (let i = indice; i < pista.obstaculos.length; i++) {
      const o = pista.obstaculos[i]!;
      if (o.inicio > distancia + VISAO) break;
      if (o.fim < distancia - 9) continue;
      const x = o.faixa * L, comprimento = o.fim - o.inicio, meio = distancia - o.inicio - comprimento / 2;
      if (o.tipo === 'plataforma' || o.tipo === 'rampa') {
        const q = Math.max(0, distancia - o.fim - 1.5), y = -q * q * 0.3;
        if (o.tipo === 'rampa') { p.rampa.por(x, y, meio, 1, 1, 1, 0, 0, q * 0.03); continue; }
        p.plataforma.por(x, y, meio, 1, 1, comprimento, 0, 0, q * 0.03);
        p.frente.por(x, y, distancia - o.inicio);
        for (const f of [1.1, 2.0, comprimento - 2.0, comprimento - 1.1]) p.roda.por(x, y, distancia - o.inicio - f);
        continue;
      }
      const partes = o.tipo === 'bloco' ? Math.max(1, Math.round(comprimento / MODULO)) : 1, cada = comprimento / partes;
      for (let k = 0; k < partes; k++) {
        const z = distancia - o.inicio - (k + 0.5) * cada, q = Math.max(0, z - 2.4);
        p[o.tipo].por(x, -q * q * 0.3, z, 1, 1, o.tipo === 'bloco' ? cada / MODULO : 1, 0, 0, q * 0.05);
      }
    }
    todas.forEach((c) => c.terminar());
  }
}
