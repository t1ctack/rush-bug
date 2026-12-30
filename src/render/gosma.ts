import * as THREE from 'three';

/**
 * A corrupção: gosma preta e brilhante, com restos coloridos do sistema dentro.
 * O mesmo trecho de shader serve para os prédios e para a rua, então tudo parece a mesma coisa.
 */
export const GLSL_GOSMA = /* glsl */ `
float gSorteio(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float gRuido(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(gSorteio(i), gSorteio(i + vec2(1., 0.)), f.x), mix(gSorteio(i + vec2(0., 1.)), gSorteio(i + vec2(1., 1.)), f.x), f.y);
}
#ifdef LEVE
float gBolhas(vec2 p){ return gRuido(p * 1.25); }
#else
float gBolhas(vec2 p){ return gRuido(p) * .62 + gRuido(p * 2.3 + 7.1) * .38; }
#endif
/** borda: distância até a beira da gosma (0 = beira). relevo: altura para o brilho. */
vec3 gCor(vec2 p, float borda, float relevo, vec2 inclina, float tempo){
  vec3 cor = vec3(.006, .005, .012) + vec3(.022, .015, .045) * relevo;
  // Brilho molhado
  float luz = clamp(dot(normalize(vec3(-inclina * 2.4, 1.)), normalize(vec3(-.45, .75, .55))), 0., 1.);
  cor += vec3(.62, .56, .95) * pow(luz, 60.) * .7 + vec3(.16, .08, .32) * pow(luz, 9.) * .1;
  // Pixels coloridos presos dentro, piscando
  vec2 cel = floor(p * 4.);
  float s = gSorteio(cel + 3.7), pisca = step(.45, gSorteio(cel + floor(tempo * 5. + s * 9.)));
  vec3 viva = s > .985 ? vec3(1., .16, .33) : s > .965 ? vec3(.12, .85, .92) : vec3(.95, .16, .82);
  cor = mix(cor, viva, step(.962, s) * pisca);
  // Contorno: onde ela corrói, a cor escapa
  vec3 fio = mix(vec3(.95, .14, .82), vec3(.1, .85, .95), smoothstep(.35, .65, gRuido(p * .5 + tempo * .3)));
  return mix(fio, cor, smoothstep(.0, .055, borda));
}`;

/** Gosma sobre qualquer malha: tentáculo, bolha ou portal. */
export function materialGosma(leve: boolean, uTempo: { value: number }, escorre: number, volume = 0.34): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: leve ? { LEVE: 1 } : {},
    uniforms: { uTempo },
    vertexShader: `${GLSL_GOSMA} uniform float uTempo; varying vec2 vP; varying vec3 vN; varying float vR;
      void main(){ vec3 p = position; vec2 q = vec2(atan(p.z, p.x) * 1.3, p.y * 1.4 - uTempo * ${escorre.toFixed(1)}); float n = gBolhas(q * 1.7);
        p += normal * (n - .4) * ${volume.toFixed(2)} * smoothstep(0., .2, p.y + .1); vR = n; vP = q; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `${GLSL_GOSMA} uniform float uTempo; varying vec2 vP; varying vec3 vN; varying float vR;
      void main(){ float beira = abs(vN.z); gl_FragColor = vec4(gCor(vP * 1.3, .012 + beira * .3, vR, vN.xy * .55 + (vR - .5), uTempo), 1.);
        #include <colorspace_fragment>
      }`,
  });
}

const LARGURA = 34, FUNDO = 17;

/** A onda que persegue o jogador pela rua. */
export class Gosma {
  readonly malha: THREE.Mesh;
  private readonly u = { uTempo: { value: 0 }, uAnda: { value: 0 }, uFrente: { value: 1.2 }, uForca: { value: 0 } };
  private frente = 1.2;

  constructor(celular: boolean) {
    const g = new THREE.PlaneGeometry(LARGURA, FUNDO, celular ? 54 : 90, celular ? 30 : 50).rotateX(-Math.PI / 2).translate(0, 0, FUNDO / 2);
    const m = new THREE.ShaderMaterial({
      defines: celular ? { LEVE: 1 } : {},
      uniforms: this.u,
      vertexShader: `${GLSL_GOSMA}
        uniform float uTempo, uAnda, uFrente, uForca; varying vec2 vP; varying float vBorda, vAlto;
        float beira(vec2 p){
          // Avança em línguas, mais rápida pelas calçadas do que no meio da rua.
          float lado = smoothstep(2.6, 7.5, abs(p.x));
          return uFrente - lado * 4.6 - (gBolhas(vec2(p.x * .85, uTempo * .55)) - .5) * (1.7 + lado * 3.) - pow(gRuido(vec2(p.x * 1.9, uTempo * .8 + 4.)), 3.) * 1.4;
        }
        void main(){
          vec3 p = position; p.z += -9.;
          vec2 q = vec2(p.x, p.z - uAnda);
          float b = p.z - beira(p.xz);
          vBorda = b;
          float a = smoothstep(0., 3.4, b);
          float bolha = gBolhas(q * .7 + vec2(0., uTempo * .5));
          vAlto = bolha * a;
          float calcada = smoothstep(3.4, 3.8, abs(p.x)) * .22;
          p.y = .035 + calcada + a * (.16 + bolha * .75 + smoothstep(3., 9., abs(p.x)) * 1.5) + smoothstep(0., .35, b) * .1;
          vP = q;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `${GLSL_GOSMA}
        uniform float uTempo; varying vec2 vP; varying float vBorda, vAlto;
        void main(){
          if (vBorda < 0.) discard;
          vec2 t = vec2(0., uTempo * .5);
          float c = gBolhas(vP * 1.4 + t);
          vec2 inc = vec2(gBolhas((vP + vec2(.12, 0.)) * 1.4 + t) - c, gBolhas((vP + vec2(0., .12)) * 1.4 + t) - c) * 7.;
          gl_FragColor = vec4(gCor(vP, vBorda * .32, vAlto, inc, uTempo), 1.);
          #include <colorspace_fragment>
        }`,
    });
    this.malha = new THREE.Mesh(g, m);
    this.malha.frustumCulled = false;
  }

  /** perigo: 0 correndo bem, 1 tropeçou e ela está nos calcanhares. engoliu: fim da corrida. */
  atualizar(distancia: number, tempo: number, dt: number, perigo: number, engoliu: boolean, visivel: boolean): void {
    this.malha.visible = visivel;
    const alvo = engoliu ? -5.5 : 1.75 - perigo * 1.05;
    this.frente += (alvo - this.frente) * (1 - Math.exp(-(engoliu ? 2.2 : 5) * dt));
    this.u.uTempo.value = tempo;
    this.u.uAnda.value = distancia % 4096;
    this.u.uFrente.value = this.frente;
  }
  recuar(): void { this.frente = 5; }
}
