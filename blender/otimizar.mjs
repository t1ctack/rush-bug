// Deixa o GLB leve: tira o que não anima, quantiza e comprime com gzip (o navegador já sabe abrir).
// Uso: node otimizar.mjs <cru.glb> <saída.glb.gz>
import fs from 'node:fs';
import zlib from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, resample, weld } from '@gltf-transform/functions';

const [de, para] = process.argv.slice(2);
// Bonecos guardam a posição em metros: o desenho do tecido e o rosto dependem dela.
const boneco = process.argv.includes('--boneco');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const d = await io.read(de);
for (const a of d.getRoot().listAnimations()) for (const c of a.listChannels()) {
  const alvo = c.getTargetNode()?.getName() ?? '';
  // Só o quadril muda de lugar; os outros ossos só giram.
  const fica = !alvo.includes('leaf') && (c.getTargetPath() === 'rotation' || (c.getTargetPath() === 'translation' && alvo === 'pelvis'));
  if (!fica) c.dispose();
}
await d.transform(resample({ tolerance: 2e-3 }), weld(), dedup(), quantize({ ...(boneco ? { pattern: /^(NORMAL|COLOR_0|WEIGHTS_0|JOINTS_0)$/ } : {}), quantizePosition: 13, quantizeNormal: 8, quantizeColor: 8, quantizeWeight: 8 }), prune({ keepLeaves: true, keepAttributes: true }));
if (boneco) for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  // Décimos de milímetro bastam, e números redondos comprimem melhor.
  const a = p.getAttribute('POSITION').getArray();
  for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * 8192) / 8192;
}
// Tons quase iguais viram o mesmo número: o olho não vê, e o arquivo comprime bem mais.
else for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  const c = p.getAttribute('COLOR_0')?.getArray(), n = p.getAttribute('NORMAL')?.getArray();
  if (c) for (let i = 0; i < c.length; i++) if (i % 4 !== 3) c[i] = Math.min(255, Math.round(c[i] / 5) * 5);
  if (n) for (let i = 0; i < n.length; i++) n[i] = Math.round(n[i] / 6) * 6;
}
const glb = await io.writeBinary(d);
fs.writeFileSync(para, zlib.gzipSync(glb, { level: 9 }));
const r = d.getRoot();
console.log(r.listMeshes().map((m) => `${m.getName()} ${m.listPrimitives()[0].getAttribute('POSITION').getCount()}`).join(', '));
console.log(r.listAnimations().map((a) => a.getName()).join(', '));
console.log(`${(glb.length / 1024).toFixed(0)} KB, com gzip ${(fs.statSync(para).size / 1024).toFixed(0)} KB`);
