import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import arquivoBonecos from '../modelos/personagens.glb.gz?url';
import arquivoCenario from '../modelos/cenario.glb.gz?url';

/** Clipes de animação que vêm no arquivo (ver blender/exportar.py). */
export type Clipe = 'correr' | 'pular' | 'mortal' | 'deslizar' | 'levar' | 'mirar' | 'atirar' | 'pilotar' | 'encostar' | 'falar' | 'susto' | 'recuar' | 'socorro' | 'cair' | 'festa';

interface Modelos { cena: THREE.Object3D; clipes: Map<Clipe, THREE.AnimationClip>; soltos: Map<string, THREE.BufferGeometry> }
let modelos: Modelos | null = null;

/** Na versão de um arquivo só, o modelo vem escrito dentro da própria página. */
async function baixar(url: string): Promise<Uint8Array<ArrayBuffer>> {
  if (!url.startsWith('data:')) return new Uint8Array(await (await fetch(url)).arrayBuffer());
  const texto = atob(url.slice(url.indexOf(',') + 1));
  return Uint8Array.from(texto, (c) => c.charCodeAt(0));
}

async function abrir(url: string): Promise<GLTF> {
  const bytes = await baixar(url);
  // Alguns servidores já entregam o .gz aberto: só descomprime se ainda estiver fechado.
  const fechado = bytes[0] === 0x1f && bytes[1] === 0x8b;
  const aberto = fechado ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : bytes.buffer;
  return new GLTFLoader().parseAsync(aberto, '');
}

/** Peças sem esqueleto, com as medidas já desfeitas da compactação: são montadas e repetidas por fora. */
function separar(cena: THREE.Object3D, soltos: Map<string, THREE.BufferGeometry>): void {
  cena.updateMatrixWorld(true);
  cena.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.SkinnedMesh) return;
    const g = o.geometry.clone() as THREE.BufferGeometry;
    for (const n of ['position', 'normal'] as const) {
      const a = g.attributes[n]!, f = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
      g.setAttribute(n, new THREE.BufferAttribute(f, 3));
    }
    soltos.set(o.name, g.applyMatrix4(o.matrixWorld));
  });
}

export async function carregarModelos(): Promise<void> {
  const [bonecos, cenario] = await Promise.all([abrir(arquivoBonecos), abrir(arquivoCenario)]);
  const soltos = new Map<string, THREE.BufferGeometry>();
  separar(bonecos.scene, soltos);
  separar(cenario.scene, soltos);
  modelos = { cena: bonecos.scene, clipes: new Map(bonecos.animations.map((a) => [a.name as Clipe, a])), soltos };
}

const prontos = (): Modelos => { if (!modelos) throw new Error('Os modelos ainda não foram carregados.'); return modelos; };

/** Uma cópia do esqueleto, com os dois personagens vestidos nele. */
export const copiarBonecos = (): THREE.Object3D => clone(prontos().cena);
export const clipe = (nome: Clipe): THREE.AnimationClip => prontos().clipes.get(nome)!;
export const peca = (nome: string): THREE.BufferGeometry => prontos().soltos.get(nome)!;
