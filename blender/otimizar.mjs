// Deixa o GLB leve: tira o que não anima, quantiza e comprime com gzip (o navegador já sabe abrir).
// Uso: node otimizar.mjs <cru.glb> <saída.glb.gz>
import fs from 'node:fs';
import zlib from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, resample, weld } from '@gltf-transform/functions';

const [de, para] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const d = await io.read(de);
for (const a of d.getRoot().listAnimations()) for (const c of a.listChannels()) {
  const alvo = c.getTargetNode()?.getName() ?? '';
  // Só o quadril muda de lugar; os outros ossos só giram.
  const fica = !alvo.includes('leaf') && (c.getTargetPath() === 'rotation' || (c.getTargetPath() === 'translation' && alvo === 'pelvis'));
  if (!fica) c.dispose();
}
await d.transform(resample({ tolerance: 2e-3 }), weld(), dedup(), quantize({ quantizePosition: 13, quantizeNormal: 8, quantizeColor: 8, quantizeWeight: 8 }), prune({ keepLeaves: true, keepAttributes: true }));
const glb = await io.writeBinary(d);
fs.writeFileSync(para, zlib.gzipSync(glb, { level: 9 }));
const r = d.getRoot();
console.log(r.listMeshes().map((m) => `${m.getName()} ${m.listPrimitives()[0].getAttribute('POSITION').getCount()}`).join(', '));
console.log(r.listAnimations().map((a) => a.getName()).join(', '));
console.log(`${(glb.length / 1024).toFixed(0)} KB, com gzip ${(fs.statSync(para).size / 1024).toFixed(0)} KB`);
