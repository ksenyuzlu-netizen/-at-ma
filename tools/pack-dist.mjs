// Yayın için: dist/assets/*.glb → <ad>.json = { "glb": "<base64>" }.
// Artifact sunucusu .glb sunmuyor ve sayfa data: adreslerini fetch edemiyor; bu yüzden GLB baytlarını
// JSON içinde taşıyıp tarayıcıda çözüyoruz (src/engine/assets.js → loadModel).
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('dist/assets');
let before = 0, after = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.glb'))) {
  const src = path.join(dir, f), out = src.replace(/\.glb$/, '.json');
  const buf = fs.readFileSync(src);
  fs.writeFileSync(out, JSON.stringify({ glb: buf.toString('base64') }));
  before += buf.length; after += fs.statSync(out).size;
  fs.unlinkSync(src);
}
console.log(`glb → json: ${(before / 1e6).toFixed(2)} MB → ${(after / 1e6).toFixed(2)} MB`);
