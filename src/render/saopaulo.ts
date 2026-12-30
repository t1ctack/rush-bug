import * as THREE from 'three';
import { AJUSTES } from '../config/ajustes';
import type { Grafico } from '../config/graficos';
import type { Pista } from '../sim/pista';
import { FACHADA, LOTE, LOTES_POR_QUADRA } from './cidade';
import { GLSL_GOSMA } from './gosma';
import { peca } from './modelos';
import { Copias, fixo, limitar } from './pecas';

/** Mapa São Paulo, modelado no Blender (blender/cenario.py): centro, bairro e avenida no fim da tarde. */
const ATRAS = 20;
const POSTE_DA_CONVERSA = 3;
const L = AJUSTES.faixa.largura, MEIA = L * 1.5;
/** Daqui em diante entra a versão simples de cada prédio. */
const LONGE = 58;
const LOTES = ['lote_padaria', 'lote_sobrado', 'lote_empena', 'lote_vidro', 'lote_mercado', 'lote_galeria', 'lote_obra'] as const;
const TORRES = ['torre_1', 'torre_2', 'torre_3', 'torre_4'] as const;

interface Opcoes { casas?: boolean; leve: boolean; tempo?: { value: number } }

/**
 * Luz comum do jogo mais os desenhos de cada superfície, que o canal alfa da cor escolhe: liso, pastilha,
 * tijolo, chapa, fachada de janelas, vidro, aceso, espelhado, gosma e pedra da calçada (ver blender/cenario.py).
 */
export function materialCenario({ casas = false, leve, tempo = { value: 0 } }: Opcoes): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, });
  m.defines = { ...(leve ? { LEVE: 1 } : {}), ...(casas ? { CASAS: 1 } : {}) };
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
        float c = aDados.y * aDados.y, h = min(position.y, 16.) / 14.;
        transformed.x += (gRuido(vec2(h * 3. + aDados.x * 9., uTempo * .7)) - .5) * 3. * c * h;
        transformed.y -= c * min(position.y, 14.) * (.1 + .32 * gRuido(vec2(position.z * .4 + aDados.x * 30., uTempo * .25)));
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
      if (feito > .94) tom *= .9 + .18 * sujo;
      else if (feito > .81) {
        // Pastilha: quadradinhos de tons quase iguais
        vec2 b = uv / .11; float q = gSorteio(floor(b) + 3.), r = max(linha(b.x, .06), linha(b.y, .06)), longe = smoothstep(.3, .8, fwidth(b.y));
        tom *= mix(.9 + .2 * q, 1., longe) * (.93 + .12 * sujo); tom *= 1. - r * .16;
      } else if (feito > .69) {
        // Tijolo aparente, assentado meio torto
        vec2 b = uv / vec2(.42, .21); b.x += .5 * mod(floor(b.y), 2.);
        float q = gSorteio(floor(b) + 7.), rejunte = max(linha(b.y, .055), linha(b.x, .03));
        tom *= .84 + .34 * mix(q, .5, smoothstep(.3, .9, fwidth(b.y)));
        tom = mix(tom, vec3(.6, .5, .42) * (.75 + .3 * sujo), rejunte * .72);
      } else if (feito > .56) { float o = uv.y / .115; tom *= mix(.8 + .32 * smoothstep(.0, .8, fract(o)), .96, smoothstep(.3, .8, fwidth(o))) * (.92 + .14 * sujo); }
      else if (feito > .44) {
        // Fachada de prédio: janela por janela, uma ou outra acesa
        vec2 g = uv / vec2(1.75, 1.55), c = floor(g), k = fract(g), w = fwidth(g) + .001; float s = gSorteio(c + 11.);
        float jan = smoothstep(.16 - w.x, .16 + w.x, k.x) * smoothstep(.84 + w.x, .84 - w.x, k.x) * smoothstep(.24 - w.y, .24 + w.y, k.y) * smoothstep(.8 + w.y, .8 - w.y, k.y);
        float meio = smoothstep(.03 + w.x, .03, abs(k.x - .5));
        vec3 vidro = mix(vec3(.1, .15, .2), vec3(.42, .5, .55), smoothstep(.3, .9, k.y) * .55 + .25 * s);
        float aceso = step(.8, s); vidro = mix(vidro, vec3(1., .74, .4), aceso * .85);
        vec3 parede = tom * (.92 + .12 * sujo) * (1. - .12 * smoothstep(.1, .0, k.y));
        tom = mix(parede, mix(vidro, parede * .7, meio), jan * smoothstep(1.6, .7, w.x)); tom = mix(tom, parede * .74, smoothstep(.7, 1.6, w.x)); brilho = aceso * jan * .45;
      } else if (feito > .31) { float r = smoothstep(.42, .5, fract((uv.x + uv.y) * .55)) * smoothstep(.78, .7, fract((uv.x + uv.y) * .55)); tom = mix(tom, vec3(.62, .8, .85), .22 + .4 * r); }
      else if (feito > .19) brilho = 1.;
      else if (feito > .06) {
        // Vidro espelhado: cada placa devolve um pedaço do céu
        vec2 g = uv / vec2(1.25, 1.8), c = floor(g), w = fwidth(g); float s = gSorteio(c + 5.), t = clamp(vL.y / 34. + (s - .5) * .34 + .1 * sin(uv.x * .5 + uv.y * .16), 0., 1.);
        tom = mix(vec3(.93, .6, .42), mix(vec3(.36, .5, .62), vec3(.13, .26, .42), smoothstep(.35, 1., t)), smoothstep(.0, .42, t));
        tom *= 1. - .5 * max(linha(g.x, .025), linha(g.y, .02)) * smoothstep(.8, .3, w.x); brilho = .16;
      } else if (feito > .03) tom = vec3(.01); // gosma: a cor dela entra no fim, já com o brilho molhado
      else {
        // Calçada de pedra preta e branca, em ziguezague
        vec2 p = uv * vec2(1.05, .72), c = floor(uv * 13.); float faixa = step(.5, fract(p.y + abs(fract(p.x) - .5) * .9)), longe = smoothstep(.2, .7, fwidth(p.y) * 2.4);
        float s = gSorteio(c + 2.); vec3 pedra = mix(vec3(.16, .15, .17), vec3(.72, .67, .6), faixa) * (.84 + .3 * s * (1. - longe));
        tom = mix(pedra, vec3(.44, .41, .39), longe);
      }
      #ifdef CASAS
        // A parede escurece perto do chão e onde a chuva escorre
        if (feito > .5 && !deCima) tom *= mix(.72, 1., smoothstep(.0, 1.1, vL.y + sujo * .5)) * (.92 + .1 * sujo);
      #endif
      diffuseColor.rgb *= tom; diffuseColor.a = 1.;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += tom * brilho * .75; diffuseColor.rgb *= 1. - brilho * .7;')
      .replace('#include <opaque_fragment>', `
      if (vColor.a > .03 && vColor.a < .06) {
        vec2 g = vec2(vL.x + vL.z * .6, vL.y - vL.z * .3 + uTempo * .22); vec3 n = normalize(normal); float c = gBolhas(g * 2.2), beira = abs(n.z);
        n = normalize(n + vec3(c - .5, .5 - c, 0.) * .5);
        outgoingLight = (gCor(g * 1.6, .008 + beira * .26, c * .8, n.xy * .6, uTempo) + vec3(.6, .55, .95) * (.55 * pow(max(dot(n, normalize(vec3(-.35, .75, .55))), 0.), 30.) + .08 * pow(1. - beira, 3.))) * clamp(vColor.rgb * diffuse, .55, 2.) + max(vColor.rgb * diffuse - 1.2, 0.) * .3;
      }
      #ifdef CASAS
        if (vDados.y > .02) {
          vec2 g = uv + vDados.x * 40.; float alto = min(1.2, vL.y / 15.);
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
  m.customProgramCacheKey = () => `cenario${casas}${leve}`;
  return m;
}

interface Casa { copias: Copias; dados: THREE.InstancedBufferAttribute }
type Meu = (lote: number) => boolean;
const quadra = (i: number) => ((i % LOTES_POR_QUADRA) + LOTES_POR_QUADRA) % LOTES_POR_QUADRA;

/** Uma fileira de prédios em cada calçada e as torres logo atrás. */
export class CidadePaulistana {
  readonly grupo = new THREE.Group();
  private readonly casas: Casa[];
  private readonly tempo = { value: 0 };
  /** Prédios, antenas e ponte ao longe. */
  private readonly horizonte: THREE.Mesh;
  private readonly some = { value: 1 };
  private readonly museu: Copias;

  constructor(private readonly grafico: Grafico, nevoa: THREE.Color) {
    const material = materialCenario({ casas: true, leve: grafico.leve, tempo: this.tempo });
    this.casas = [...LOTES, ...LOTES.map((l) => `${l}_longe`), ...TORRES].map((nome) => {
      const g = peca(nome).clone(), n = 30;
      const dados = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
      dados.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aDados', dados);
      const copias = new Copias(g, material, n);
      copias.malha.receiveShadow = !nome.startsWith('torre');
      this.grupo.add(copias.malha);
      return { copias, dados };
    });
    this.museu = new Copias(peca('museu'), materialCenario({ leve: grafico.leve }), 3);
    this.grupo.add(this.museu.malha);
    const longe = materialCenario({ leve: true });
    longe.fog = false;
    const base = longe.onBeforeCompile;
    longe.onBeforeCompile = (s, r) => {
      base.call(longe, s, r);
      s.uniforms.uNevoa = { value: nevoa }; s.uniforms.uSome = this.some;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uNevoa; uniform float uSome;')
        .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uNevoa, max(uSome, .5 - .16 * smoothstep(5., 60., vL.y)));\n#include <opaque_fragment>');
    };
    longe.customProgramCacheKey = () => 'horizonte';
    this.horizonte = new THREE.Mesh(peca('horizonte'), longe);
    this.horizonte.position.set(0, -2, -215);
    this.horizonte.scale.set(1.25, 1.15, 1);
    this.grupo.add(this.horizonte);
  }

  /** presenca: quanto deste mapa vale agora, para o fundo surgir e sumir na névoa. */
  atualizar(distancia: number, tempo: number, calma: number, meu: Meu, presenca: number): void {
    this.tempo.value = tempo;
    this.horizonte.visible = presenca > 0.02;
    this.some.value = 1 - presenca;
    this.casas.forEach((c) => c.copias.comecar());
    this.museu.comecar();
    const por = (tipo: number, x: number, y: number, z: number, ry: number, sem: number, corr: number, alto = 1) => {
      const c = this.casas[tipo]!, n = c.copias.por(x, y, z, 1, alto, 1, 0, ry, 0);
      if (n >= 0) c.dados.setXY(n, sem, corr);
    };
    const torre = LOTES.length * 2;
    const ultimo = Math.floor((distancia + this.grafico.frente) / LOTE);
    for (let i = Math.floor((distancia - ATRAS) / LOTE); i <= ultimo; i++) {
      if (!meu(i)) continue;
      const q = quadra(i), falta = (i + 0.5) * LOTE - distancia;
      for (const l of [-1, 1]) {
        const s = l > 0 ? 0 : 1, ry = l > 0 ? Math.PI : 0;
        const mancha = fixo(i, s + 30) > 0.7 ? 0.22 + fixo(i, s + 40) * 0.2 : 0;
        const corr = Math.max(mancha, limitar((5 - falta) / 17)) * (1 - calma);
        if (q === 0) {
          // No fim da travessa: às vezes o prédio suspenso, às vezes só torres.
          if (l < 0 && fixo(i, 91) > 0.45) this.museu.por(-30, 0, -falta); else por(torre + Math.floor(fixo(i, s + 8) * 4), l * 30, 0, -falta, ry, 0, 0, 0.8);
          continue;
        }
        // Vizinhos nunca repetem o mesmo prédio.
        const tipo = (i * (l > 0 ? 3 : 1) + (l > 0 ? 2 : 0) + Math.floor(i / LOTES_POR_QUADRA) * 2 + 700) % LOTES.length;
        por(tipo + (falta > (this.grafico.fundo ? LONGE : LONGE / 2) ? LOTES.length : 0), l * FACHADA, 0.19, -falta, ry, fixo(i, s), corr);
        if (this.grafico.fundo && falta > -4) por(torre + Math.floor(fixo(i, s + 7) * 4), l * (FACHADA + 11 + fixo(i, s + 5) * 5), 0, -falta + (fixo(i, s + 9) - 0.5) * 3, ry, fixo(i, s + 7), corr * 0.5, 0.75 + fixo(i, s + 6) * 0.95);
      }
    }
    this.museu.terminar();
    this.casas.forEach((c) => { c.copias.terminar(); c.dados.needsUpdate = true; });
  }
}

const PECAS_DA_RUA = { trecho: 22, cruzamento: 5, poste: 24, fios: 22, viaduto: 4, trem: 4, semaforo_sp: 10, mesa: 10, caramelo: 8, caixotes: 10, ipe: 16, ponto: 8, banca: 8, barraca: 8 };

/** Rua, calçada de pedra, postes com fiação, viaduto e a vida na porta dos prédios. */
export class EstradaPaulistana {
  readonly grupo = new THREE.Group();
  readonly chao: THREE.Mesh;
  private readonly p: Record<keyof typeof PECAS_DA_RUA, Copias>;

  constructor(private readonly grafico: Grafico) {
    const m = materialCenario({ leve: grafico.leve });
    this.chao = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2).translate(0, -0.12, -120), new THREE.MeshLambertMaterial({ color: 0x8d8580 }));
    this.grupo.add(this.chao);
    this.p = Object.fromEntries(Object.entries(PECAS_DA_RUA).map(([nome, n]) => {
      const c = new Copias(peca(nome), m, n);
      c.malha.receiveShadow = true;
      c.malha.castShadow = nome !== 'trecho' && nome !== 'cruzamento';
      this.grupo.add(c.malha);
      return [nome, c];
    })) as Record<keyof typeof PECAS_DA_RUA, Copias>;
  }

  atualizar(distancia: number, meu: Meu, tempo: number): void {
    const p = this.p, todas = Object.values(p);
    todas.forEach((c) => c.comecar());
    const ultimo = Math.floor((distancia + this.grafico.frente) / LOTE);
    for (let i = Math.floor((distancia - ATRAS) / LOTE); i <= ultimo; i++) {
      if (!meu(i)) continue;
      const z = distancia - (i + 0.5) * LOTE, q = quadra(i);
      const viaduto = q === 4 && fixo(i, 77) > 0.35;
      if (q === 0) p.cruzamento.por(0, 0, z); else p.trecho.por(0, 0, z);
      if (viaduto) {
        p.viaduto.por(0, 0, z);
        // O trem passa de tempos em tempos, cada vez de um lado.
        if (fixo(i, 78) > 0.4) { const v = fixo(i, 79) > 0.5 ? 1 : -1; p.trem.por(v * (((tempo * 15 + fixo(i, 80) * 150) % 150) - 75), 8.2, z); }
      } else if (z < 6) p.fios.por(MEIA + 0.95, 0.19, z, 1, 1, 1, 0, Math.PI, 0);
      if (z > 2) continue;
      // Este é o poste da conversa: quem desenha é a Esquina.
      if (i !== POSTE_DA_CONVERSA) p.poste.por(MEIA + 0.95, 0.19, z + LOTE / 2, 1, 1, 1, 0, Math.PI, 0);
      if (q % 3 === 1) p.poste.por(-MEIA - 0.95, 0.19, z + LOTE / 2);
      if (q === 0) { p.semaforo_sp.por(-MEIA - 0.8, 0.19, z - LOTE / 2 - 0.5); p.semaforo_sp.por(MEIA + 0.8, 0.19, z - LOTE / 2 - 0.5, -1, 1, 1); continue; }
      for (const l of [-1, 1]) {
        const s = l > 0 ? 50 : 60, a = fixo(i, s), b = fixo(i, s + 1), ry = l > 0 ? Math.PI : 0;
        const guia = l * (MEIA + 1.35), parede = l * (FACHADA - 1.3);
        if (viaduto) continue;
        if (a < 0.26) p.ipe.por(guia, 0.19, z - 1.5 + b * 3, 1, 1, 1, 0, b * 6);
        else if (a < 0.36) p.ponto.por(guia + l * 0.35, 0.19, z, 1, 1, 1, 0, ry + Math.PI);
        else if (a < 0.47) p.banca.por(parede, 0.19, z + 1.5, 1, 1, 1, 0, ry);
        else if (a < 0.58) p.barraca.por(parede, 0.19, z, 1, 1, 1, 0, ry);
        else if (a < 0.72) p.mesa.por(parede, 0.19, z - 2 + b * 4, 1, 1, 1, 0, b * 6);
        else if (a < 0.8) p.caixotes.por(l * (FACHADA - 0.9), 0.19, z - 2 + b * 4, 1, 1, 1, 0, b - 0.5);
        if (fixo(i, s + 2) < 0.12) p.caramelo.por(l * (MEIA + 2.4), 0.19, z + 3 - b * 6, 1, 1, 1, 0, Math.PI * (1.5 + l * 0.25));
      }
    }
    todas.forEach((c) => c.terminar());
  }
}

const VISAO = 150, MODULO = AJUSTES.obstaculo.bloco.comprimento;

/** Mesmas medidas e mesmas cores de aviso dos obstáculos de sempre; só o objeto é outro. */
export class ObstaculosPaulistanos {
  readonly grupo = new THREE.Group();
  private readonly p: Record<'baixo' | 'alto' | 'bloco' | 'plataforma' | 'roda' | 'frente' | 'rampa', Copias>;

  constructor(leve: boolean) {
    const m = materialCenario({ leve });
    const criar = (nome: string, n: number) => { const c = new Copias(peca('obs_' + nome), m, n); c.malha.castShadow = c.malha.receiveShadow = true; this.grupo.add(c.malha); return c; };
    this.p = { baixo: criar('baixo', 60), alto: criar('alto', 60), bloco: criar('bloco', 240), plataforma: criar('plataforma', 40), roda: criar('roda', 160), frente: criar('frente', 40), rampa: criar('rampa', 20) };
  }

  atualizar(pista: Pista, indice: number, distancia: number, meu: (metro: number) => boolean): void {
    const p = this.p, todas = Object.values(p);
    todas.forEach((c) => c.comecar());
    for (let i = indice; i < pista.obstaculos.length; i++) {
      const o = pista.obstaculos[i]!;
      if (o.inicio > distancia + VISAO) break;
      if (o.fim < distancia - 9 || !meu(o.inicio)) continue;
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
