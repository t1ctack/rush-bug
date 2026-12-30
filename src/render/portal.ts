import * as THREE from 'three';
import { materialGosma } from './gosma';

/** Arco de gosma entre dois mapas. Alto o bastante para passar voando, e aberto: o que vem depois sempre se vê. */
export class Portal {
  readonly grupo = new THREE.Group();
  private readonly uTempo = { value: 0 };

  constructor(leve: boolean) {
    const p = (x: number, y: number) => new THREE.Vector3(x, y, 0);
    const caminho = [p(-9.6, -1), p(-9.3, 7), p(-8.9, 14), p(-6.6, 20.6), p(0, 23.6), p(6.6, 20.6), p(8.9, 14), p(9.3, 7), p(9.6, -1)];
    const arco = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(caminho), leve ? 60 : 110, 1.35, leve ? 10 : 16), materialGosma(leve, this.uTempo, 1.1, 1.5));
    const pele = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(new THREE.CatmullRomCurve3(caminho).getPoints(40).map((v) => new THREE.Vector2(v.x, v.y)))), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTempo: this.uTempo },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // Película de imagem com defeito: linhas de varredura e blocos coloridos nas beiradas.
      fragmentShader: `varying vec2 vP; uniform float uTempo;
        float s(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        void main(){
          float beira = smoothstep(4.5, 9., abs(vP.x)) + smoothstep(14., 22., vP.y);
          float linha = step(.5, fract(vP.y * 1.6 - uTempo * .8)) * .05;
          vec2 b = floor(vec2(vP.x * .9 + floor(uTempo * 9.) * 3.1, vP.y * 2.2)); float q = step(.965 - beira * .09, s(b));
          vec3 c = s(b + 9.) > .5 ? vec3(.1, .85, .95) : vec3(.95, .14, .82);
          gl_FragColor = vec4(mix(vec3(.55, .45, .9), c, q), linha + q * .55 + beira * .1);
          #include <colorspace_fragment>
        }`,
    }));
    pele.renderOrder = 12;
    this.grupo.add(arco, pele);
    this.grupo.visible = false;
  }

  /** falta: metros até o portal, ou nada se nenhum está à vista. */
  atualizar(falta: number | undefined, tempo: number): void {
    this.grupo.visible = falta !== undefined && falta > -9;
    if (falta === undefined) return;
    this.uTempo.value = tempo;
    this.grupo.position.z = -falta;
  }
}
