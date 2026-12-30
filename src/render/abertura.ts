import * as THREE from 'three';
import type { IdPersonagem } from '../config/personagens';
import { GLSL_GOSMA } from './gosma';
import { peca } from './modelos';
import { materialCenario } from './quebrada';
import { bola, caixa, cilindro, juntar, limitar, materialContorno, materialDesenho } from './pecas';

/** Onde fica o poste da conversa, na calçada da direita. */
export const ESQUINA = { x: 5.35, y: 0.19 };
/** Lugar de cada um em relação ao poste. */
export const LUGAR: Record<IdPersonagem, { x: number; lado: 1 | -1 }> = { menino: { x: -0.6, lado: 1 }, menina: { x: 0.66, lado: -1 } };

/** Tempos da abertura, em segundos. */
export const ABERTURA = { susto: 0.12, agarra: 0.45, puxa: 0.95, corre: 1.75 };

/** O poste, os balões de conversa e a gosma que sai do chão. */
export class Esquina {
  readonly grupo = new THREE.Group();
  private readonly baloes: THREE.Group[] = [];
  private readonly antigo: THREE.Object3D[];
  private readonly novo: THREE.Mesh;
  private readonly anel: THREE.Mesh;
  private readonly bolha: THREE.Mesh;
  private readonly bracos: THREE.Mesh[] = [];
  private readonly u = { uTempo: { value: 0 }, uSobe: { value: 0 } };

  constructor(celular: boolean) {
    const poste = juntar([[cilindro(0.075, 0.09, 5.2, 0, 2.6, 0), 0x2c2956], [cilindro(0.17, 0.21, 0.4, 0, 0.2, 0), 0x3b3767], [cilindro(0.11, 0.11, 0.08, 0, 1.5, 0), 0x8d86bd], [caixa(0.12, 0.1, 1.5, 0, 5.15, 0.6), 0x2c2956]]);
    const malha = new THREE.Mesh(poste, materialDesenho());
    malha.castShadow = true;
    const contorno = new THREE.Mesh(poste, materialContorno(0.014));
    // Um pouco atrás dos dois, para não tapar o rosto de ninguém
    malha.position.z = contorno.position.z = -0.42;
    this.grupo.add(malha, contorno);
    const lampada = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.8), new THREE.MeshBasicMaterial({ color: 0xfff3d6 }));
    lampada.position.set(0, 5.07, 0.58);
    this.antigo = [malha, contorno, lampada];
    this.novo = new THREE.Mesh(peca('poste'), materialCenario({ celular }));
    this.novo.position.z = -0.48; this.novo.rotation.y = Math.PI;
    this.novo.castShadow = true;
    this.grupo.add(this.novo);
    this.anel = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.52, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a3d }));
    this.anel.position.y = 0.025;
    this.grupo.add(lampada, this.anel);

    // Balão com três pontinhos: dá para ver quem está falando sem inventar falas.
    const forma = juntar([[caixa(0.5, 0.26, 0.05), 0xf6f2ff], [caixa(0.58, 0.18, 0.05), 0xf6f2ff], [caixa(0.1, 0.1, 0.05, 0, -0.16, 0, 0, 0, 0.78), 0xf6f2ff]]);
    for (let i = 0; i < 2; i++) {
      const b = new THREE.Group();
      b.add(new THREE.Mesh(forma, new THREE.MeshBasicMaterial({ vertexColors: true })));
      for (let k = -1; k <= 1; k++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.03), new THREE.MeshBasicMaterial({ color: 0x1b1846 })); p.position.set(k * 0.14, 0, 0.035); b.add(p); }
      this.baloes.push(b);
      this.grupo.add(b);
    }

    const gosma = (escorre: number) => new THREE.ShaderMaterial({
      defines: celular ? { LEVE: 1 } : {},
      uniforms: this.u,
      vertexShader: `${GLSL_GOSMA} uniform float uTempo; varying vec2 vP; varying vec3 vN; varying float vR;
        void main(){ vec3 p = position; vec2 q = vec2(atan(p.z, p.x) * 1.3, p.y * 1.4 - uTempo * ${escorre.toFixed(1)}); float n = gBolhas(q * 1.7);
          p += normal * (n - .4) * .34 * smoothstep(0., .2, p.y + .1); vR = n; vP = q; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: `${GLSL_GOSMA} uniform float uTempo; varying vec2 vP; varying vec3 vN; varying float vR;
        void main(){ float beira = abs(vN.z); gl_FragColor = vec4(gCor(vP * 1.3, .012 + beira * .3, vR, vN.xy * .55 + (vR - .5), uTempo), 1.);
          #include <colorspace_fragment>
        }`,
    });
    this.bolha = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32, 0, Math.PI * 2, 0, Math.PI / 2), gosma(0.9));
    this.grupo.add(this.bolha);
    const braco = bola(1, 0, 0, 0, 1, 1, 1, 14);
    const pos = braco.attributes.position!;
    for (let i = 0; i < pos.count; i++) {
      // De esfera para um tentáculo: base larga, ponta fina e curvada para dentro.
      const h = (pos.getY(i) + 1) / 2, fino = 0.19 * (1 - h) ** 0.7 + 0.035;
      pos.setXYZ(i, pos.getX(i) * fino - Math.sin(h * 1.9) * 0.34, h * 1.9, pos.getZ(i) * fino);
    }
    braco.computeVertexNormals();
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(braco, gosma(1.6));
      this.bracos.push(m);
      this.grupo.add(m);
    }
  }

  /** O poste acompanha o cenário escolhido. */
  mudarEstilo(quebrada: boolean): void { this.novo.visible = quebrada; this.antigo.forEach((o) => { o.visible = !quebrada; }); }

  /** `t` é o tempo da abertura; negativo enquanto os dois só conversam. */
  atualizar(escolhido: IdPersonagem, t: number, tempo: number, distancia: number, retrato = 0): void {
    this.grupo.visible = distancia < 14;
    if (!this.grupo.visible) return;
    this.grupo.position.set(ESQUINA.x, ESQUINA.y, distancia);
    this.u.uTempo.value = tempo;
    const conversando = t < 0;
    const vez = falando(tempo);
    (['menino', 'menina'] as const).forEach((id, i) => {
      const b = this.baloes[i]!, l = LUGAR[id];
      const susto = t >= ABERTURA.susto && t < ABERTURA.puxa;
      b.visible = conversando && vez === id && !susto && retrato < 0.5;
      if (!b.visible) return;
      b.scale.setScalar(0.72);
      b.position.set(l.x * 0.62, 2.3 + Math.sin(tempo * 3) * 0.015, 0.28);
      b.children.slice(1).forEach((p, k) => { p.position.y = Math.max(0, Math.sin(tempo * 7 - k * 0.9)) * 0.05; });
    });
    this.anel.visible = conversando;
    this.anel.position.x = LUGAR[escolhido].x;
    this.anel.scale.setScalar(1 + Math.sin(tempo * 3) * 0.04);

    const outro = LUGAR[escolhido === 'menino' ? 'menina' : 'menino'];
    const cresce = limitar((t - ABERTURA.susto) / 0.4), some = limitar((t - ABERTURA.puxa - 0.55) / 0.5);
    const engole = limitar((t - ABERTURA.agarra) / 0.75);
    this.bolha.visible = t > ABERTURA.susto;
    this.bolha.position.set(outro.x, 0.01, 0);
    const raio = 0.95 * cresce * (1 + engole * 0.15);
    this.bolha.scale.set(raio, 0.05 + Math.sin(engole * Math.PI) * 1.15 + cresce * 0.1, raio);
    this.bracos.forEach((m, i) => {
      const a = (i / 6) * Math.PI * 2 + 0.4, sobe = limitar((t - ABERTURA.susto - 0.08 - i * 0.05) / 0.28) * (1 - some) * (1 - engole * 0.35);
      m.visible = sobe > 0.01;
      const r = 0.74 - engole * 0.34;
      m.position.set(outro.x + Math.cos(a) * r, 0, Math.sin(a) * r);
      m.rotation.set(0, -a + Math.sin(tempo * 9 + i) * 0.35, 0);
      m.scale.set(1.15, sobe * (0.92 + Math.sin(tempo * 11 + i * 2) * 0.08), 1.15);
    });
  }
}

/** Os dois se revezam na conversa. */
export function falando(tempo: number): IdPersonagem | null {
  const c = tempo % 7.2;
  return c < 2.6 ? 'menina' : c < 3.2 ? null : c < 6.2 ? 'menino' : null;
}
