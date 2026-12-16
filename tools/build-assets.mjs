// Meshy ham çıktılarını oyuna hazır, sıkıştırılmış dosyalara dönüştürür.
// - Karakterler: rigged.glb + anim_*.glb animasyonları tek GLB'de birleştirilir.
// - Dokular WebP'ye küçültülür, geometri meshopt ile sıkıştırılır.
// - Görseller JPEG'e dönüştürülür.
// Kullanım: node tools/build-assets.mjs [id ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, textureCompress, meshopt, weld, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'tools/meshy/raw');
const OUT = path.join(ROOT, 'public/assets');
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/meshy/assets.json'), 'utf8'));
const only = process.argv.slice(2);

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});

function mergeAnimation(base, animDoc, clipName) {
  const nodesByName = new Map(base.getRoot().listNodes().map(n => [n.getName(), n]));
  const buffer = base.getRoot().listBuffers()[0];
  for (const src of animDoc.getRoot().listAnimations()) {
    const anim = base.createAnimation(clipName);
    for (const ch of src.listChannels()) {
      const target = ch.getTargetNode();
      const node = target && nodesByName.get(target.getName());
      if (!node) continue;
      const s = ch.getSampler();
      const input = base.createAccessor().setType(s.getInput().getType()).setArray(s.getInput().getArray().slice()).setBuffer(buffer);
      const output = base.createAccessor().setType(s.getOutput().getType()).setArray(s.getOutput().getArray().slice()).setBuffer(buffer);
      const sampler = base.createAnimationSampler().setInput(input).setOutput(output).setInterpolation(s.getInterpolation());
      anim.addSampler(sampler);
      anim.addChannel(base.createAnimationChannel().setTargetNode(node).setTargetPath(ch.getTargetPath()).setSampler(sampler));
    }
    break; // her dosyada tek klip
  }
}

fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });
for (const a of spec.assets) {
  if (only.length && !only.includes(a.id)) continue;
  const dir = path.join(RAW, a.id);
  if (!fs.existsSync(dir)) continue;

  if (a.kind === 'img') {
    const src = path.join(dir, 'image_0.png');
    if (!fs.existsSync(src)) continue;
    // film kareleri: dış kenar boşluklarını kırp (1024 ölçeğinde l,t,r,b)
    const CROP = { film2: [141, 102, 883, 670], film3: [200, 154, 824, 614], film4: [192, 128, 845, 627] };
    let buf = await sharp(src).resize({ width: 1024, height: 1024, fit: 'inside' }).toBuffer();
    const c = CROP[a.id];
    if (c) buf = await sharp(buf).extract({ left: c[0], top: c[1], width: c[2] - c[0], height: c[3] - c[1] }).toBuffer();
    await sharp(buf).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(OUT, 'img', `${a.id}.jpg`));
    console.log('img', a.id);
    continue;
  }

  const srcFile = ['rigged.glb', 'model.glb', 'preview.glb'].map(f => path.join(dir, f)).find(f => fs.existsSync(f));
  if (!srcFile) continue;
  const doc = await io.read(srcFile);
  // Rig çıktısında gelen hazır animasyonları at, kendi isimlendirilmiş kliplerimizi ekle.
  for (const an of doc.getRoot().listAnimations()) an.dispose();
  for (const [name] of Object.entries(a.anims || {})) {
    const f = path.join(dir, `anim_${name}.glb`);
    if (!fs.existsSync(f)) continue;
    mergeAnimation(doc, await io.read(f), name);
  }
  const isChar = !!a.rig;
  await doc.transform(
    dedup(), weld(), resample(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: isChar ? [1024, 1024] : [512, 512], quality: 80 }),
    quantize(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const out = path.join(OUT, `${a.id}.glb`);
  await io.write(out, doc);
  console.log('glb', a.id, (fs.statSync(out).size / 1024).toFixed(0) + ' KB', 'anims:', doc.getRoot().listAnimations().map(x => x.getName()).join(','));
}
