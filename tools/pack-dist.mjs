// Yayın için: dist/assets/*.glb → glTF JSON (buffer + görseller data URI olarak gömülü).
// Artifact sunucusu .glb sunmuyor; glTF'in JSON biçimi ise .json olarak sunulabiliyor.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const dir = path.resolve('dist/assets');
const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2' };
let before = 0, after = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.glb'))) {
  const src = path.join(dir, f);
  const doc = await io.read(src);
  const { json, resources } = await io.writeJSON(doc, { basename: f.replace(/\.glb$/, '') });
  const toURI = (uri, type) => `data:${type};base64,${Buffer.from(resources[uri]).toString('base64')}`;
  for (const b of json.buffers || []) if (b.uri && resources[b.uri]) b.uri = toURI(b.uri, 'application/octet-stream');
  for (const im of json.images || []) if (im.uri && resources[im.uri]) im.uri = toURI(im.uri, im.mimeType || mime[path.extname(im.uri)] || 'application/octet-stream');
  const out = src.replace(/\.glb$/, '.json');
  fs.writeFileSync(out, JSON.stringify(json));
  before += fs.statSync(src).size; after += fs.statSync(out).size;
  fs.unlinkSync(src);
}
console.log(`glb → json: ${(before / 1e6).toFixed(2)} MB → ${(after / 1e6).toFixed(2)} MB`);
