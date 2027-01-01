import * as THREE from 'three';
import type { Grafico } from '../config/graficos';
import { FACHADA, LOTE, LOTES_POR_QUADRA, materialDePredio } from './cidade';
import { GLSL_GOSMA } from './gosma';
import { Copias, fixo } from './pecas';

const LARGURA = 260, ATRAS = 40, FRENTE = 200;

/**
 * O que existe além da primeira fileira de prédios: nada. Essa parte da cidade já foi apagada,
 * e no lugar dela ficou um mar de gosma com restos de prédios derretendo. Serve para qualquer mapa.
 */
export class Vazio {
  readonly grupo = new THREE.Group();
  private readonly u: Record<'uTempo' | 'uAnda' | 'uCalma' | 'uChao' | 'uNevoa' | 'uFaixaNevoa', { value: unknown }>;
  private readonly restos: Copias;
  private readonly dados: THREE.InstancedBufferAttribute;
  private readonly predios: THREE.ShaderMaterial;
  readonly corDoChao = new THREE.Color();

  constructor(private readonly grafico: Grafico, nevoa: THREE.Color, faixaNevoa: THREE.Vector2) {
    this.u = { uTempo: { value: 0 }, uAnda: { value: 0 }, uCalma: { value: 1 }, uChao: { value: this.corDoChao }, uNevoa: { value: nevoa }, uFaixaNevoa: { value: faixaNevoa } };
    const g = new THREE.PlaneGeometry(LARGURA, ATRAS + FRENTE, grafico.leve ? 52 : 86, grafico.leve ? 48 : 80).rotateX(-Math.PI / 2).translate(0, 0, (ATRAS - FRENTE) / 2);
    const mar = new THREE.Mesh(g, new THREE.ShaderMaterial({
      defines: grafico.leve ? { LEVE: 1 } : {},
      uniforms: this.u as Record<string, THREE.IUniform>,
      vertexShader: `${GLSL_GOSMA}
        uniform float uTempo, uAnda; varying vec2 vP; varying float vAlto, vLonge;
        void main(){
          vec3 p = position; vec2 q = vec2(p.x, p.z - uAnda);
          float a = gBolhas(q * .09 + vec2(0., uTempo * .05));
          // Perto da rua fica rente ao chão; longe, ondula.
          p.y = -.14 + smoothstep(${(FACHADA + 9).toFixed(1)}, 34., abs(p.x)) * a * 4.5;
          vP = q; vAlto = a;
          vec4 mv = modelViewMatrix * vec4(p, 1.); vLonge = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `${GLSL_GOSMA}
        uniform float uTempo, uCalma; uniform vec3 uChao, uNevoa; uniform vec2 uFaixaNevoa; varying vec2 vP; varying float vAlto, vLonge;
        void main(){
          // A beira entra e sai por baixo dos prédios: nunca é uma linha reta.
          float b = abs(vP.x) - ${(FACHADA + 5.5).toFixed(1)} - (gBolhas(vP * .22 + vec2(0., uTempo * .12)) - .5) * 7. - uCalma * 120.;
          vec3 cor = uChao;
          if (b > 0.) {
            vec2 t = vec2(0., uTempo * .22); float e = .42, c = gBolhas(vP * e + t);
            vec2 inc = vec2(gBolhas((vP + vec2(.4, 0.)) * e + t) - c, gBolhas((vP + vec2(0., .4)) * e + t) - c) * 7.;
            cor = gCor(vP * .42, b * .22, c * .7 + vAlto * .5, inc, uTempo);
            // Ilhas: o que ainda resta do chão, com a beira acesa.
            float ilha = gBolhas(vP * .13 + 31.) - .7;
            if (ilha > 0.) cor = mix(gCor(vP * .42, .02, c, inc, uTempo), uChao * .55, smoothstep(.0, .03, ilha));
          }
          gl_FragColor = vec4(mix(cor, uNevoa, smoothstep(uFaixaNevoa.x, uFaixaNevoa.y, vLonge)), 1.);
          #include <colorspace_fragment>
        }`,
    }));
    mar.frustumCulled = false;
    // Depois dos prédios da frente: só se calcula o que aparece.
    mar.renderOrder = 8;

    // Restos de prédio, quase só gosma. Com as torres de fundo desligadas, eles vêm para perto.
    const caixa = new THREE.BoxGeometry(1, 1, 1, 3, 10, 3), n = Math.ceil((ATRAS + FRENTE) / LOTE + 2) * 4;
    this.dados = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    this.dados.setUsage(THREE.DynamicDrawUsage);
    caixa.setAttribute('aDados', this.dados);
    this.predios = materialDePredio(nevoa, faixaNevoa, grafico.leve);
    this.predios.uniforms.uBase!.value = this.corDoChao;
    this.restos = new Copias(caixa, this.predios, n);
    this.restos.malha.renderOrder = 7;
    this.grupo.add(mar, this.restos.malha);
  }

  /** `calma`: 1 enquanto a cidade está inteira, antes de a gosma atacar. */
  atualizar(distancia: number, tempo: number, calma: number): void {
    this.u.uCalma.value = calma;
    this.restos.malha.visible = calma < 0.5;
    this.u.uTempo.value = this.predios.uniforms.uTempo!.value = tempo;
    this.u.uAnda.value = distancia % 4096;
    this.restos.comecar();
    const perto = this.grafico.fundo ? 42 : 25;
    for (let i = Math.floor((distancia - 18) / LOTE); i <= Math.floor((distancia + this.grafico.frente) / LOTE); i++) {
      // A travessa continua aberta: por ali se vê o mar inteiro.
      if (((i % LOTES_POR_QUADRA) + LOTES_POR_QUADRA) % LOTES_POR_QUADRA === 0) continue;
      for (let k = 0; k < 4; k++) {
        const a = fixo(i, k + 300), b = fixo(i, k + 310), c = fixo(i, k + 320), fila = k >> 1;
        if (a < 0.22) continue;
        const larg = 6 + b * 5, alt = 6 + c * c * 22 + fila * 5, prof = LOTE * (0.55 + 0.35 * b);
        const n = this.restos.por((k % 2 ? 1 : -1) * (perto + fila * 15 + a * 7), alt / 2 - 0.6, distancia - (i + 0.5) * LOTE, larg, alt, prof, 0, 0, (a - 0.6) * 0.22);
        if (n >= 0) this.dados.setXYZW(n, a + k * 0.17, 0.6 + 0.34 * b, prof, alt);
      }
    }
    this.restos.terminar();
    this.dados.needsUpdate = true;
  }
}
