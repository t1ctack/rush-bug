// Descomprime os clipes do Mesh2Motion (meshopt), que o Blender sem interface não abre.
// Uso: node abrir-clipes.mjs <pasta dos .glb> <pasta de saída>
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';

const [de, para] = process.argv.slice(2);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
fs.mkdirSync(para, { recursive: true });
for (const f of fs.readdirSync(de).filter((n) => n.endsWith('.glb'))) {
  const d = await io.read(`${de}/${f}`);
  await d.transform(dequantize());
  d.getRoot().listExtensionsUsed().forEach((e) => e.dispose());
  await io.write(`${para}/${f}`, d);
}
