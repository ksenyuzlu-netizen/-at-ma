// Meshy varlık üretim hattı.
// Kullanım: NODE_USE_ENV_PROXY=1 node tools/meshy/generate.mjs [id ...] [--dry]
// assets.json içindeki tanımları sırayla üretir; her görevi assets.lock.json'a yazar,
// böylece yeniden çalıştırıldığında hiçbir şey iki kez ödenmez.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const RAW = path.join(DIR, 'raw');
const LOCK = path.join(DIR, 'assets.lock.json');
const API = 'https://api.meshy.ai/openapi';
// Proxy gerçek anahtarı ekler; buradaki değer yer tutucudur.
const AUTH = { Authorization: 'Bearer msy_proxy_injected', 'Content-Type': 'application/json' };

const spec = JSON.parse(fs.readFileSync(path.join(DIR, 'assets.json'), 'utf8'));
const lock = fs.existsSync(LOCK) ? JSON.parse(fs.readFileSync(LOCK, 'utf8')) : {};
const saveLock = () => fs.writeFileSync(LOCK, JSON.stringify(lock, null, 2));
const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const only = args.filter(a => !a.startsWith('--'));

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function api(method, p, body) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(API + p, { method, headers: AUTH, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    if (res.status === 429 || res.status >= 500) { await sleep(3000 * (attempt + 1)); continue; }
    if (!res.ok) throw new Error(`${method} ${p} -> ${res.status} ${text}`);
    return JSON.parse(text);
  }
  throw new Error(`${method} ${p} tekrar denemelerden sonra başarısız`);
}

async function create(endpoint, body, key) {
  if (lock[key]?.task) return lock[key].task;
  if (DRY) { console.log('[dry] POST', endpoint, JSON.stringify(body).slice(0, 200)); return null; }
  const r = await api('POST', endpoint, body);
  const task = r.result;
  lock[key] = { task, endpoint, created: Date.now() };
  saveLock();
  console.log(`  + ${key}: ${endpoint} -> ${task}`);
  return task;
}

async function wait(endpoint, task, key) {
  if (!task) return null;
  if (lock[key]?.done) return lock[key].done;
  for (;;) {
    const t = await api('GET', `${endpoint}/${task}`);
    if (t.status === 'SUCCEEDED') {
      lock[key].done = t; lock[key].credits = t.consumed_credits; saveLock();
      console.log(`  ✓ ${key} (${t.consumed_credits ?? '?'} kredi)`);
      return t;
    }
    if (t.status === 'FAILED' || t.status === 'CANCELED' || t.status === 'EXPIRED') {
      delete lock[key]; saveLock();
      throw new Error(`${key} başarısız: ${JSON.stringify(t.task_error)}`);
    }
    process.stdout.write(`  … ${key} ${t.status} ${t.progress ?? 0}%\r`);
    await sleep(5000);
  }
}

async function download(url, file) {
  if (!url) return;
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`indirme ${res.status} ${file}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  console.log(`  ↓ ${path.relative(DIR, file)}`);
}

const STYLE = spec.style || '';

async function runImage(a) {
  const key = `${a.id}:image`;
  const task = await create('/v1/text-to-image', {
    ai_model: a.ai_model || 'nano-banana-pro',
    prompt: `${a.prompt} ${a.noStyle ? '' : STYLE}`.trim(),
    ...(a.aspect_ratio ? { aspect_ratio: a.aspect_ratio } : {}),
  }, key);
  const t = await wait('/v1/text-to-image', task, key);
  if (t) for (const [i, u] of (t.image_urls || []).entries()) await download(u, path.join(RAW, a.id, `image_${i}.png`));
  return t;
}

async function runModel(a) {
  let modelTask, modelEndpoint;
  if (a.kind === 'i3d') {
    // Önce konsept görseli, sonra görselden 3D.
    const img = await runImage({ ...a, prompt: a.image_prompt, id: a.id });
    const imgFile = path.join(RAW, a.id, 'image_0.png');
    const image_url = DRY ? 'data:' : `data:image/png;base64,${fs.readFileSync(imgFile).toString('base64')}`;
    const key = `${a.id}:i3d`;
    modelEndpoint = '/v1/image-to-3d';
    const body = {
      image_url,
      ai_model: 'latest',
      topology: 'triangle',
      target_polycount: a.polycount || 12000,
      should_remesh: true,
      should_texture: a.texture !== false,
      enable_pbr: false,
      ...(a.pose ? { pose_mode: a.pose } : {}),
      ...(a.texture_prompt ? { texture_prompt: a.texture_prompt } : {}),
    };
    modelTask = await create(modelEndpoint, body, key);
    const t = await wait(modelEndpoint, modelTask, key);
    if (t) await download(t.model_urls?.glb, path.join(RAW, a.id, 'model.glb'));
    void img;
  } else {
    const pkey = `${a.id}:preview`;
    modelEndpoint = '/v2/text-to-3d';
    const ptask = await create(modelEndpoint, {
      mode: 'preview',
      prompt: `${a.prompt} ${STYLE}`.trim().slice(0, 800),
      ai_model: 'latest',
      topology: 'triangle',
      target_polycount: a.polycount || 6000,
      should_remesh: true,
      origin_at: 'bottom',
      ...(a.pose ? { pose_mode: a.pose } : {}),
    }, pkey);
    const pt = await wait(modelEndpoint, ptask, pkey);
    modelTask = ptask;
    if (pt) await download(pt.model_urls?.glb, path.join(RAW, a.id, 'preview.glb'));
    if (a.refine) {
      const rkey = `${a.id}:refine`;
      const rtask = await create(modelEndpoint, {
        mode: 'refine', preview_task_id: ptask, enable_pbr: false,
        ...(a.texture_prompt ? { texture_prompt: a.texture_prompt.slice(0, 600) } : {}),
      }, rkey);
      const rt = await wait(modelEndpoint, rtask, rkey);
      modelTask = rtask;
      if (rt) await download(rt.model_urls?.glb, path.join(RAW, a.id, 'model.glb'));
    }
  }

  if (a.rig) {
    const key = `${a.id}:rig`;
    const task = await create('/v1/rigging', { input_task_id: modelTask, height_meters: a.rig.height || 1.7 }, key);
    const t = await wait('/v1/rigging', task, key);
    if (t) await download(t.result?.rigged_character_glb_url, path.join(RAW, a.id, 'rigged.glb'));
    for (const [name, action_id] of Object.entries(a.anims || {})) {
      const akey = `${a.id}:anim:${name}`;
      const at = await create('/v1/animations', { rig_task_id: task, action_id }, akey);
      const att = await wait('/v1/animations', at, akey);
      if (att) await download(att.result?.animation_glb_url, path.join(RAW, a.id, `anim_${name}.glb`));
    }
  }
}

let spent = 0;
// --par=N: N varlık aynı anda (tek süreç → kilit dosyası tutarlı kalır)
const PAR = +(args.find(a => a.startsWith('--par='))?.slice(6) || 1);
const queue = spec.assets.filter(a => (!only.length || only.includes(a.id)) && !a.skip);
await Promise.all(Array.from({ length: PAR }, async () => {
  for (let a; (a = queue.shift());) {
    console.log(`▶ ${a.id} (${a.kind})`);
    try {
      if (a.kind === 'img') await runImage(a); else await runModel(a);
    } catch (e) {
      console.error(`✗ ${a.id}: ${e.message}`);
    }
  }
}));
for (const v of Object.values(lock)) spent += v.credits || 0;
console.log(`Toplam harcanan (kilit dosyasına göre): ${spent} kredi`);
