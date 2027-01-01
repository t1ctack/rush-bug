import * as THREE from 'three';
import type { Grafico } from '../config/graficos';
import { CORES } from './cores';
import { GLSL_GOSMA } from './gosma';
import { Copias, fixo, limitar } from './pecas';

const ATRAS = 18;
const FRENTE = 190;
/** Cada prédio ocupa um lote. De tantos em tantos lotes, uma rua cruza a nossa. */
export const LOTE = 11;
export const LOTES_POR_QUADRA = 7;
/** Onde a calçada termina e as fachadas começam. */
export const FACHADA = 8.7;

const vertice = /* glsl */ `${GLSL_GOSMA}
attribute vec4 aDados; // semente, corrupção, fundura, altura
varying vec3 vLocal; varying vec3 vNormal2; flat varying vec4 vDados; varying float vNevoa;
uniform float uTempo;
void main(){
  vec3 p = position;
  vLocal = vec3(p.x, p.y + .5, p.z);
  vNormal2 = normal; vDados = aDados;
  vec4 m = instanceMatrix * vec4(p, 1.);
  // Corroído, o prédio amolece: entorta e escorre a partir do topo.
  float c = aDados.y * aDados.y, h = vLocal.y;
  m.x += (gRuido(vec2(h * 3. + aDados.x * 9., uTempo * .7)) - .5) * 3.2 * c * h;
  m.y -= c * h * aDados.w * (.1 + .3 * gRuido(vec2(p.x * 2. + p.z * 3. + aDados.x * 30., uTempo * .25)));
  vec4 mv = modelViewMatrix * m;
  vNevoa = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const fragmento = /* glsl */ `${GLSL_GOSMA}
varying vec3 vLocal; varying vec3 vNormal2; flat varying vec4 vDados; varying float vNevoa;
uniform vec3 uBase; uniform vec3 uNevoa; uniform vec2 uFaixaNevoa; uniform float uTempo;
void main(){
  float lado = abs(vNormal2.x) > .5 ? 1. : 0.;
  float sem = vDados.x;
  float altura = vLocal.y * vDados.w;
  vec2 metro = vec2((lado > .5 ? vLocal.z + .5 : vLocal.x + .5) * vDados.z, altura);
  vec3 tom = mix(uBase, uBase * vec3(1.35, .95, 1.15), fract(sem * 5.7));
  vec3 cor = tom * (.5 + .55 * vLocal.y) * (lado > .5 ? 1. : .72);
  if (vNormal2.y < .5) {
    vec3 luz = mix(vec3(1., .74, .42), vec3(.42, .78, 1.), step(.5, fract(sem * 7.3)));
    if (altura > 4.2) {
      vec2 grade = vec2(metro.x / 1.55, (altura - 4.2) / 2.);
      vec2 cel = floor(grade), f = fract(grade);
      float janela = step(.2, f.x) * step(f.x, .8) * step(.28, f.y) * step(f.y, .76);
      float r = gSorteio(cel + sem * 53.);
      cor = mix(cor, mix(cor * .6, luz * (.45 + .6 * fract(r * 9.)), step(.68, r)), janela);
      cor *= 1. - .35 * step(.93, f.y);
    } else {
      // Térreo: vitrine acesa, porta, toldo e letreiro
      float loja = floor(metro.x / 3.6), fx = fract(metro.x / 3.6), s = gSorteio(vec2(loja, sem * 71.));
      vec3 neon = s < .33 ? vec3(1., .32, .5) : s < .66 ? vec3(.2, .88, .93) : vec3(1., .77, .25);
      float aberta = step(.22, gSorteio(vec2(loja + 9., sem * 31.)));
      cor = uBase * .55;
      float vidro = step(.07, fx) * step(fx, .93) * step(.45, altura) * step(altura, 2.5);
      float porta = step(.62, fx) * step(fx, .84) * step(altura, 2.35);
      vec3 dentro = mix(luz * vec3(.95, .9, .85), neon, .22) * (.5 + .4 * smoothstep(0., 2.5, altura)) * (.72 + .28 * step(.3, fract(metro.x * 1.9)));
      cor = mix(cor, mix(uBase * .3, dentro, aberta), vidro);
      cor = mix(cor, mix(uBase * .25, dentro * .62, aberta), porta);
      cor = mix(cor, mix(neon * .75, vec3(.96, .94, 1.) * .8, step(.5, fract(metro.x * 1.4))), step(2.6, altura) * step(altura, 3.));
      cor = mix(cor, neon * (.9 + .25 * aberta), step(3.25, altura) * step(altura, 3.75) * step(.16, fx) * step(fx, .84) * aberta);
    }
  } else cor = tom * .8;

  if (vDados.y > .02) {
    // Gosma: desce do alto em fios e sobe do chão, até cobrir tudo.
    vec2 g = metro + sem * 40.;
    float escorre = gBolhas(vec2(g.x * .62, g.y * .17 + uTempo * .16));
    float mancha = gBolhas(g * .3 + vec2(0., uTempo * .05));
    float cobre = vDados.y * 1.28 - .5 + escorre * .42 + mancha * .5 + (vLocal.y - .55) * .5 * (1. - vDados.y) - .3;
    if (cobre > 0.) {
      vec2 t = vec2(0., uTempo * .35);
      float c = gBolhas(g * .9 + t);
      vec2 inc = vec2(gBolhas((g + vec2(.2, 0.)) * .9 + t) - c, gBolhas((g + vec2(0., .2)) * .9 + t) - c) * 5.;
      cor = gCor(g * .55, cobre * 1.1, c * .8, inc, uTempo);
    }
  }
  cor = mix(cor, uNevoa, smoothstep(uFaixaNevoa.x, uFaixaNevoa.y, vNevoa));
  gl_FragColor = vec4(cor, 1.);
  #include <colorspace_fragment>
}`;

/** Prédio que amolece conforme a corrupção. Cada cópia leva em `aDados`: semente, corrupção, fundura e altura. */
export const materialDePredio = (nevoa: THREE.Color, faixaNevoa: THREE.Vector2, leve: boolean) => new THREE.ShaderMaterial({
  defines: leve ? { LEVE: 1 } : {},
  vertexShader: vertice, fragmentShader: fragmento,
  uniforms: { uTempo: { value: 0 }, uBase: { value: new THREE.Color(CORES.predio) }, uNevoa: { value: nevoa }, uFaixaNevoa: { value: faixaNevoa } },
});

/** Duas fileiras de prédios de cada lado, encostadas na calçada. */
export class Cidade {
  readonly grupo = new THREE.Group();
  private readonly predios: Copias;
  private readonly dados: THREE.InstancedBufferAttribute;
  private readonly material: THREE.ShaderMaterial;
  private readonly frente: number;
  private readonly fundo: boolean;

  constructor(nevoa: THREE.Color, faixaNevoa: THREE.Vector2, grafico: Grafico) {
    this.frente = grafico.frente;
    this.fundo = grafico.fundo;
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 10, 3);
    const maximo = Math.ceil((ATRAS + FRENTE) / LOTE + 2) * 4;
    this.dados = new THREE.InstancedBufferAttribute(new Float32Array(maximo * 4), 4);
    this.dados.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aDados', this.dados);
    this.material = materialDePredio(nevoa, faixaNevoa, grafico.leve);
    this.predios = new Copias(g, this.material, maximo);
    this.grupo.add(this.predios.malha);
  }

  atualizar(distancia: number, tempo: number, calma: number, meu: (lote: number) => boolean): void {
    this.material.uniforms.uTempo!.value = tempo;
    this.predios.comecar();
    const primeiro = Math.floor((distancia - ATRAS) / LOTE);
    const ultimo = Math.floor((distancia + this.frente) / LOTE);
    for (let i = primeiro; i <= ultimo; i++) {
      if (!meu(i)) continue;
      const cruzamento = ((i % LOTES_POR_QUADRA) + LOTES_POR_QUADRA) % LOTES_POR_QUADRA === 0;
      for (let k = 0; k < 4; k++) {
        const lado = k % 2 ? 1 : -1, fundo = k > 1;
        if (cruzamento && !fundo) continue;
        if (fundo && !this.fundo && !cruzamento) continue;
        const a = fixo(i, k), b = fixo(i, k + 10), c = fixo(i, k + 20);
        const falta = (i + 0.5) * LOTE - distancia;
        const larg = fundo ? 13 + a * 7 : 9 + a * 3;
        const alt = fundo ? 28 + b * b * 46 : 10 + b * 15;
        const prof = fundo ? LOTE * 0.86 : LOTE - 0.12;
        // A gosma já aparece em manchas lá na frente e toma o prédio quando o jogador passa.
        const mancha = fixo(i, k + 30) > 0.62 ? 0.26 + fixo(i, k + 40) * 0.24 : 0.06;
        const corrupcao = Math.max(mancha, limitar((13 - falta) / 24)) * (1 - calma) * (fundo ? 0.62 : 1);
        const x = lado * ((fundo ? 25 + c * 4 : FACHADA + c * 0.5) + larg / 2);
        const n = this.predios.por(x, alt / 2 - 0.05, -falta, larg, alt, prof);
        if (n >= 0) this.dados.setXYZW(n, a + k * 0.21, corrupcao, prof, alt);
      }
    }
    this.predios.terminar();
    this.dados.needsUpdate = true;
  }
}
