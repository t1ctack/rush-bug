import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Caixa colorida: [largura, altura, fundura, x, y, z, cor, inclinação em Z, giro em Y]. */
export type Caixa = [number, number, number, number, number, number, number, number?, number?];

/** Junta várias caixas numa geometria só, com a cor gravada nos vértices. */
export function montar(caixas: Caixa[]): THREE.BufferGeometry {
  const partes = caixas.map(([l, a, f, x, y, z, cor, incl = 0, giro = 0]) => {
    const g = new THREE.BoxGeometry(l, a, f);
    g.rotateZ(incl);
    g.rotateY(giro);
    g.translate(x, y, z);
    const c = new THREE.Color(cor);
    const n = g.attributes.position!.count;
    const cores = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(cores, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
    g.deleteAttribute('uv');
    return g;
  });
  const junta = mergeGeometries(partes);
  partes.forEach((p) => p.dispose());
  return junta;
}

const matriz = new THREE.Matrix4();
const posicao = new THREE.Vector3();
const giro = new THREE.Quaternion();
const euler = new THREE.Euler();
const escala = new THREE.Vector3();

/** Lista de cópias de uma mesma peça, redesenhada a cada quadro sem criar objetos. */
export class Copias {
  readonly malha: THREE.InstancedMesh;
  private n = 0;

  constructor(geometria: THREE.BufferGeometry, material: THREE.Material, private readonly maximo: number) {
    this.malha = new THREE.InstancedMesh(geometria, material, maximo);
    this.malha.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.malha.frustumCulled = false;
    this.malha.count = 0;
  }

  comecar(): void { this.n = 0; }

  por(x: number, y: number, z: number, ex = 1, ey = 1, ez = 1, rx = 0, ry = 0, rz = 0): number {
    if (this.n >= this.maximo) return -1;
    posicao.set(x, y, z);
    giro.setFromEuler(euler.set(rx, ry, rz));
    escala.set(ex, ey, ez);
    this.malha.setMatrixAt(this.n, matriz.compose(posicao, giro, escala));
    return this.n++;
  }

  /** Cor da última cópia colocada. Branco deixa a peça como ela é. */
  tingir(n: number, cor: THREE.Color): void {
    if (n >= 0) this.malha.setColorAt(n, cor);
  }

  terminar(): void {
    this.malha.count = this.n;
    this.malha.instanceMatrix.needsUpdate = true;
    if (this.malha.instanceColor) this.malha.instanceColor.needsUpdate = true;
  }
}

/** Junta geometrias quaisquer, cada uma com a sua cor. */
export function juntar(partes: [THREE.BufferGeometry, number][]): THREE.BufferGeometry {
  const prontas = partes.map(([g0, cor]) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    const c = new THREE.Color(cor), n = g.attributes.position!.count;
    const cores = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(cores, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
    g.deleteAttribute('uv');
    return g;
  });
  return mergeGeometries(prontas);
}

/** Atalhos para criar formas já no lugar. */
export const caixa = (l: number, a: number, f: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => por(new THREE.BoxGeometry(l, a, f), x, y, z, rx, ry, rz);
export const bola = (r: number, x = 0, y = 0, z = 0, ex = 1, ey = 1, ez = 1, d = 14) => new THREE.SphereGeometry(r, d, Math.round(d * 0.75)).scale(ex, ey, ez).translate(x, y, z);
export const capsula = (r: number, c: number, x = 0, y = 0, z = 0) => new THREE.CapsuleGeometry(r, c, 4, 12).translate(x, y, z);
export const cilindro = (r1: number, r2: number, a: number, x = 0, y = 0, z = 0, rx = 0, rz = 0, d = 12) => por(new THREE.CylinderGeometry(r1, r2, a, d), x, y, z, rx, 0, rz);
export const aro = (r: number, t: number, x = 0, y = 0, z = 0, ry = 0, arco = Math.PI * 2, rz = 0) => por(new THREE.TorusGeometry(r, t, 6, 18, arco), x, y, z, 0, ry, rz);
function por(g: THREE.BufferGeometry, x: number, y: number, z: number, rx: number, ry: number, rz: number): THREE.BufferGeometry {
  return g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
}

const degraus = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat);
degraus.minFilter = degraus.magFilter = THREE.NearestFilter;
degraus.needsUpdate = true;

/** Luz em três degraus, como desenho. */
export const materialDesenho = () => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: degraus });

/** Contorno escuro em volta da peça. */
export function materialContorno(espessura: number, cor = 0x120f2b): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: cor, side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${espessura.toFixed(4)};`); };
  m.customProgramCacheKey = () => `contorno${espessura}`;
  return m;
}

const degrausMacios = new THREE.DataTexture(new Uint8Array([128, 150, 205, 238, 255]), 5, 1, THREE.RedFormat);
degrausMacios.minFilter = degrausMacios.magFilter = THREE.LinearFilter;
degrausMacios.needsUpdate = true;

/** Modelos do Blender: a cor e a sombra dos cantos já vêm pintadas nos vértices. */
export const materialPintado = () => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: degrausMacios });

/** Contorno dos modelos do Blender: na própria cor, mais escura. O canal alfa diz a grossura em cada ponto. */
export function materialTraco(espessura: number, rosto?: Rosto): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true });
  m.onBeforeCompile = (s) => {
    if (rosto) {
      Object.assign(s.uniforms, rosto);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 _feito; uniform float uPisca, uBoca, uRedonda, uEspanto;').replace('#include <begin_vertex>', `#include <begin_vertex>\n ${MEXE_ROSTO}`);
    }
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifndef USE_SKINNING
        transformed += normalize(normal) * ${espessura.toFixed(4)} * color.a;
      #endif`).replace('#include <skinning_vertex>', `#include <skinning_vertex>
      #ifdef USE_SKINNING
        transformed += normalize(objectNormal) * ${espessura.toFixed(4)} * color.a;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vColor.rgb * .16 + vec3(.012, .006, .02);');
  };
  m.customProgramCacheKey = () => `traco${espessura}${!!rosto}`;
  return m;
}

/** Rosto vivo: cada valor vai de 0 a 1. */
export interface Rosto { uPisca: { value: number }; uBoca: { value: number }; uRedonda: { value: number }; uEspanto: { value: number }; uBorda: { value: THREE.Color } }
export const novoRosto = (): Rosto => ({ uPisca: { value: 0 }, uBoca: { value: 0 }, uRedonda: { value: 0 }, uEspanto: { value: 0 }, uBorda: { value: new THREE.Color(0xbfd4ff) } });

/** Pisca e fala direto nos pontos do rosto. O número de cada parte vem do Blender (blender/personagens.py). */
const MEXE_ROSTO = `
  float parte = _feito.x;
  if (parte > 9.5) {
    if (parte < 10.5) { transformed.y = mix(_feito.y + (transformed.y - _feito.y) * (1. + uEspanto * .3), _feito.y + (transformed.y - _feito.y) * .06, uPisca); transformed.z += .007 * uPisca; }
    else if (parte < 11.5) { transformed.y += uEspanto * .026 + uBoca * .004 - uPisca * .006; transformed.z += uEspanto * .004; }
    else { if (parte < 12.5) { transformed.y = mix(_feito.y, transformed.y, uBoca); transformed.z += uBoca * .002; } else transformed.y = mix(transformed.y, _feito.y, uRedonda * uBoca * .7); transformed.x *= 1. - uRedonda * uBoca * .45; }
  }`;

/** Tecido, camuflagem, cabelo e borracha: desenhados no ponto certo da roupa, então acompanham o corpo sem borrar. */
export function materialBoneco(rosto: Rosto): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: degrausMacios });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, rosto);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 _feito; varying float vFeito; varying vec3 vR, vNR; uniform float uPisca, uBoca, uRedonda, uEspanto;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vFeito = _feito.x; vR = position; vNR = normal; ${MEXE_ROSTO}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vFeito; varying vec3 vR, vNR; uniform vec3 uBorda; float lustro = 0.;
      float rSorte(vec3 p){ p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float rNuvem(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(rSorte(i), rSorte(i + vec3(1,0,0)), f.x), mix(rSorte(i + vec3(0,1,0)), rSorte(i + vec3(1,1,0)), f.x), f.y), mix(mix(rSorte(i + vec3(0,0,1)), rSorte(i + vec3(1,0,1)), f.x), mix(rSorte(i + vec3(0,1,1)), rSorte(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float passa(float a, float x){ float w = fwidth(x) * .8 + .004; return smoothstep(a - w, a + w, x); }
      float some(float x){ return 1. - smoothstep(.25, .6, fwidth(x)); }`)
      .replace('#include <color_fragment>', `
      vec3 tom = vColor.rgb; float f = floor(vFeito + .5);
      float lado = abs(vNR.x) > abs(vNR.z) ? vR.z : vR.x;
      if (f == 2.) { float a = lado * 190., b = vR.y * 150.; tom *= 1. + (.10 * sin(a * 6.283) * sin(b * 3.14)) * some(a); }
      else if (f == 3.) {
        // Camuflagem: manchas de contorno firme, deitadas, em quatro tons
        vec3 p = vR + (rNuvem(vR * 30.) - .5) * .02;
        float n1 = rNuvem(p * vec3(12., 21., 12.) + 3.), n2 = rNuvem(p * vec3(14., 24., 14.) + 17.), n3 = rNuvem(p * vec3(17., 29., 17.) + 41.);
        tom = mix(tom, tom * vec3(.68, .7, .66), passa(.57, n1));
        tom = mix(tom, tom * vec3(1.16, 1.2, 1.28), passa(.63, n2) * .85);
        tom = mix(tom, vec3(.2, .125, .065) * (.6 + tom.r), passa(.68, n3));
        float d = (lado + vR.y) * 260.; tom *= 1. + .07 * sin(d * 6.283) * some(d);
      }
      else if (f == 4.) lustro = .5;
      else if (f == 5.) { float a = rNuvem(vec3(vR.x * 60., vR.y * 26., vR.z * 60.)); tom *= .86 + .3 * a; lustro = .3; }
      else if (f == 6.) { float d = (lado * 1.2 + vR.y) * 210.; tom *= 1. + .16 * sin(d * 6.283) * some(d); }
      else if (f == 7.) { float a = lado * 95.; tom *= 1. - .1 * smoothstep(.3, -.9, sin(a * 6.283)) * some(a); }
      diffuseColor.rgb *= tom; diffuseColor.a = 1.;`)
      .replace('#include <opaque_fragment>', `
      { vec3 v = normalize(vViewPosition); float b = pow(1. - clamp(dot(normalize(normal), v), 0., 1.), 2.6);
        float cima = .45 + .55 * clamp(normal.y * .6 + .5, 0., 1.);
        if (vFeito < 9.5) outgoingLight += uBorda * b * cima * (.1 + .16 * lustro) + uBorda * lustro * .22 * pow(clamp(dot(normalize(normal), normalize(v + vec3(-.3, .9, .35))), 0., 1.), 26.); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'boneco';
  return m;
}

/** Número fixo de 0 a 1 para um índice: o cenário é igual sempre que se passa por ele. */
export function fixo(a: number, b = 0): number {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const limitar = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
/** Aproxima suavemente, igual em qualquer taxa de quadros. */
export const amortecer = (de: number, para: number, forca: number, dt: number) => para + (de - para) * Math.exp(-forca * dt);
