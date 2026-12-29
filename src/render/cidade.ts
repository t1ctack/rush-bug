import * as THREE from 'three';
import { CORES } from './cores';
import { Copias, fixo, limitar } from './pecas';

const ATRAS = 16;
const FRENTE = 190;
const PASSO = 11;

const vertice = /* glsl */ `
attribute vec4 aDados; // semente, corrupção, largura, altura
varying vec3 vLocal; varying vec3 vNormal2; flat varying vec4 vDados; varying float vNevoa;
uniform float uTempo;
float sorteio(float n){ return fract(sin(n * 91.345) * 47453.5453); }
void main(){
  vec3 p = position;
  vLocal = vec3(p.x, p.y + .5, p.z);
  vNormal2 = normal; vDados = aDados;
  vec4 m = instanceMatrix * vec4(p, 1.);
  // Corrupção: andares inteiros escorregam para o lado, em saltos.
  float andar = floor(vLocal.y * 9. + .01);
  float pulso = floor(uTempo * 9.);
  float solto = step(1. - aDados.y * .75, sorteio(andar + aDados.x * 17. + pulso * .37));
  m.x += solto * (sorteio(andar * 3.1 + pulso + aDados.x) - .5) * 5. * aDados.y;
  vec4 mv = modelViewMatrix * m;
  vNevoa = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const fragmento = /* glsl */ `
varying vec3 vLocal; varying vec3 vNormal2; flat varying vec4 vDados; varying float vNevoa;
uniform vec3 uBase; uniform vec3 uNevoa; uniform vec2 uFaixaNevoa; uniform float uTempo;
float sorteio(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float lado = abs(vNormal2.x) > .5 ? 1. : 0.;
  vec3 cor = uBase * (.3 + .75 * vLocal.y) * (lado > .5 ? 1. : .72);
  if (vNormal2.y < .5) {
    vec2 uv = vec2((lado > .5 ? vLocal.z : vLocal.x) + .5, vLocal.y);
    vec2 grade = uv * vec2(floor(vDados.z / 1.5), floor(vDados.w / 1.9));
    vec2 cel = floor(grade), f = fract(grade);
    float janela = step(.2, f.x) * step(f.x, .8) * step(.3, f.y) * step(f.y, .76);
    float r = sorteio(cel + vDados.x * 53.);
    float acesa = step(.7, r);
    vec3 luz = mix(vec3(1., .74, .42), vec3(.42, .78, 1.), step(.5, fract(vDados.x * 7.3)));
    cor = mix(cor, mix(cor * .7, luz * (.45 + .6 * fract(r * 9.)), acesa), janela);
  }
  // Partes corrompidas perdem a textura e viram quadriculado de erro.
  vec2 metro = vec2((abs(vNormal2.x) > .5 ? vLocal.z : vLocal.x) * vDados.z, vLocal.y * vDados.w);
  float r1 = sorteio(floor(metro / vec2(2.6, 1.3)) + floor(uTempo * 4.) * .13 + vDados.x);
  // A maior parte some no escuro; só uns poucos pedaços acendem a cor de erro.
  cor = mix(cor, vec3(.035, .03, .11), step(1. - vDados.y * .62, r1));
  float xadrez = mod(floor(metro.x / .65) + floor(metro.y / .65), 2.);
  cor = mix(cor, mix(vec3(.035, .03, .11), vec3(.62, .13, .6), xadrez), step(1. - vDados.y * .13, r1));
  cor = mix(cor, uNevoa, smoothstep(uFaixaNevoa.x, uFaixaNevoa.y, vNevoa));
  gl_FragColor = vec4(cor, 1.);
  #include <colorspace_fragment>
}`;

/** Prédios dos dois lados. Perto do jogador e atrás dele, o sistema os apaga. */
export class Cidade {
  readonly grupo = new THREE.Group();
  private readonly predios: Copias;
  private readonly dados: THREE.InstancedBufferAttribute;
  private readonly material: THREE.ShaderMaterial;

  constructor(nevoa: THREE.Color, faixaNevoa: THREE.Vector2) {
    const g = new THREE.BoxGeometry(1, 1, 1, 1, 9, 1);
    const maximo = Math.ceil((ATRAS + FRENTE) / PASSO + 2) * 4;
    this.dados = new THREE.InstancedBufferAttribute(new Float32Array(maximo * 4), 4);
    this.dados.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aDados', this.dados);
    this.material = new THREE.ShaderMaterial({
      vertexShader: vertice, fragmentShader: fragmento,
      uniforms: {
        uTempo: { value: 0 }, uBase: { value: new THREE.Color(CORES.predio) },
        uNevoa: { value: nevoa }, uFaixaNevoa: { value: faixaNevoa },
      },
    });
    this.predios = new Copias(g, this.material, maximo);
    this.grupo.add(this.predios.malha);
  }

  atualizar(distancia: number, tempo: number, calmo: boolean): void {
    this.material.uniforms.uTempo!.value = calmo ? 0 : tempo;
    this.predios.comecar();
    const primeiro = Math.floor((distancia - ATRAS) / PASSO);
    const ultimo = Math.floor((distancia + FRENTE) / PASSO);
    for (let i = primeiro; i <= ultimo; i++) {
      for (let k = 0; k < 4; k++) {
        const lado = k % 2 ? 1 : -1;
        const fundo = k > 1;
        const a = fixo(i, k), b = fixo(i, k + 10), c = fixo(i, k + 20);
        const s = i * PASSO + a * 3;
        const larg = fundo ? 12 + a * 8 : 6 + a * 4;
        const alt = fundo ? 26 + b * b * 46 : 7 + b * 17;
        const prof = 7 + c * 3.4;
        const falta = s - distancia;
        // De 26 m à frente até passar pelo jogador, o prédio vai se perdendo.
        const some = limitar((10 - falta) / 24);
        const corrupcao = Math.max(fixo(i, k + 30) > 0.86 ? 0.3 : 0, limitar((34 - falta) / 40)) * (fundo ? 0.5 : 1);
        const x = lado * ((fundo ? 27 : 11.5) + larg / 2 + c * 3);
        const y = alt / 2 - 7 - some * some * alt * (fundo ? 0.25 : 0.9);
        const n = this.predios.por(x, y, -falta, larg, alt, prof);
        if (n >= 0) this.dados.setXYZW(n, a + k * 0.21, corrupcao, prof, alt);
      }
    }
    this.predios.terminar();
    this.dados.needsUpdate = true;
  }
}
