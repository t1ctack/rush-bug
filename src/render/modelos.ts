import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import arquivo from '../modelos/personagens.glb.gz?url';

/** Clipes de animação que vêm no arquivo (ver blender/exportar.py). */
export type Clipe = 'correr' | 'pular' | 'mortal' | 'deslizar' | 'levar' | 'mirar' | 'atirar' | 'pilotar' | 'encostar' | 'falar' | 'susto' | 'socorro' | 'cair' | 'festa';

interface Modelos { cena: THREE.Object3D; clipes: Map<Clipe, THREE.AnimationClip>; soltos: Map<string, THREE.BufferGeometry> }
let modelos: Modelos | null = null;

/** Na versão de um arquivo só, o modelo vem escrito dentro da própria página. */
async function baixar(url: string): Promise<Uint8Array<ArrayBuffer>> {
  if (!url.startsWith('data:')) return new Uint8Array(await (await fetch(url)).arrayBuffer());
  const texto = atob(url.slice(url.indexOf(',') + 1));
  return Uint8Array.from(texto, (c) => c.charCodeAt(0));
}

export async function carregarModelos(): Promise<void> {
  const bytes = await baixar(arquivo);
  // Alguns servidores já entregam o .gz aberto: só descomprime se ainda estiver fechado.
  const fechado = bytes[0] === 0x1f && bytes[1] === 0x8b;
  const aberto = fechado ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : bytes.buffer;
  const gltf = await new GLTFLoader().parseAsync(aberto, '');
  const soltos = new Map<string, THREE.BufferGeometry>();
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.SkinnedMesh) return;
    // Desfaz a compactação: as armas são montadas e giradas por fora.
    const g = o.geometry.clone() as THREE.BufferGeometry;
    for (const n of ['position', 'normal'] as const) {
      const a = g.attributes[n]!, f = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
      g.setAttribute(n, new THREE.BufferAttribute(f, 3));
    }
    o.updateWorldMatrix(true, false);
    soltos.set(o.name, g.applyMatrix4(o.matrixWorld));
  });
  modelos = { cena: gltf.scene, clipes: new Map(gltf.animations.map((a) => [a.name as Clipe, a])), soltos };
}

const prontos = (): Modelos => { if (!modelos) throw new Error('Os modelos ainda não foram carregados.'); return modelos; };

/** Uma cópia do esqueleto, com os dois personagens vestidos nele. */
export const copiarBonecos = (): THREE.Object3D => clone(prontos().cena);
export const clipe = (nome: Clipe): THREE.AnimationClip => prontos().clipes.get(nome)!;
export const peca = (nome: string): THREE.BufferGeometry => prontos().soltos.get(nome)!;
