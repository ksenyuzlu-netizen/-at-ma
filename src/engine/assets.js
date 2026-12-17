// GLB yükleme, önbellek, iskeletli modellerin klonlanması ve animasyon temizliği.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { pbrJobs, loadPBR } from './pbr.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
// Dokular <img> üzerinden yüklensin: artifact sayfasının güvenlik kuralı fetch'i data:/blob: adreslere kapatıyor,
// ImageBitmapLoader ise fetch kullanıyor. GLTFLoader yine de flipY=false ayarlıyor.
loader.register(parser => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'img_textures' }; });

// Yayın sürümünde modeller .json içinde base64 GLB olarak gelir (tools/pack-dist.mjs): kendi dosyamızı fetch edip çözeriz.
async function loadModel(n) {
  if (!import.meta.env.PROD) return loader.loadAsync(BASE + n + '.glb');
  const res = await fetch(BASE + n + '.json');
  if (!res.ok) throw new Error(n + ': ' + res.status);
  const s = atob((await res.json()).glb);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return loader.parseAsync(bytes.buffer, BASE);
}
const texLoader = new THREE.TextureLoader();

const store = new Map();
const imgStore = new Map();
const BASE = './assets/';

export const MODELS = ['boy', 'sister', 'hunter', 'father', 'worker', 'mother',
  'jar', 'searchlight', 'candle', 'table', 'chair', 'bed', 'cupboard', 'truck', 'deadtree', 'deadtree2', 'stump', 'fence', 'rock',
  'house', 'house2', 'streetlamp', 'kiosk', 'conveyor', 'stitcher', 'pipes', 'gate', 'lever', 'crate', 'projector', 'core', 'hook', 'cabinet'];
export const IMAGES = ['photo', 'poster1', 'poster2', 'poster3', 'film1', 'film2', 'film3', 'film4', 'boardphoto', 'boyphoto', 'photofull'];

// Dokusuz (önizleme) modeller için palet: soğuk, kirli tonlar
const PROP_TINT = {
  table: '#5b4838', chair: '#5b4838', bed: '#6d7076', cupboard: '#4d3d2f', candle: '#d9cbb0', stump: '#3d352c', fence: '#4e4438',
  rock: '#5a5c5e', house: '#5f5b55', house2: '#52504b', streetlamp: '#2c2e31', kiosk: '#4b4d4a', gate: '#3b3e42',
  conveyor: '#3e4145', pipes: '#4c4642', lever: '#3b3d40', crate: '#5c4b36', core: '#6c7076', cabinet: '#3f4347',
  deadtree: '#3a342e', deadtree2: '#3a342e', hook: '#2b2723', searchlight: '#3a3d41', jar: '#8fa6b8', projector: '#2f3134', stitcher: '#2b2c2e',
};

// Kök hareketini (root motion) kaldırır: kalça kemiğinin x/z yer değiştirmesi sabitlenir.
function stripRootMotion(clip, keepY = true) {
  for (const tr of clip.tracks) {
    if (!tr.name.endsWith('.position')) continue;
    const bone = tr.name.split('.')[0].toLowerCase();
    if (!bone.includes('hip') && !bone.includes('pelvis') && !bone.includes('root')) continue;
    const v = tr.values;
    const x0 = v[0], y0 = v[1], z0 = v[2];
    for (let i = 0; i < v.length; i += 3) { v[i] = x0; if (!keepY) v[i + 1] = y0; v[i + 2] = z0; }
  }
  return clip;
}

export async function loadAll(onProgress) {
  const jobs = [...MODELS.map(n => ['m', n]), ...IMAGES.map(n => ['i', n]), ...pbrJobs().map(n => ['p', n])];
  let done = 0;
  const tick = () => onProgress && onProgress(++done / jobs.length);
  await Promise.all(jobs.map(async ([k, n]) => {
    try {
      if (k === 'm') {
        const g = await loadModel(n);
        g.scene.updateMatrixWorld(true);
        g.scene.traverse(o => {
          if (o.isMesh) {
            o.castShadow = true; o.receiveShadow = true;
            const m = o.material;
            if (m) {
              m.roughness = Math.max(m.roughness ?? 1, 0.8); m.metalness = Math.min(m.metalness ?? 0, 0.2);
              if (!m.map && PROP_TINT[n]) m.color.set(PROP_TINT[n]);
            }
            if (o.isSkinnedMesh) {
              // bind-pozu küresi, animasyon (tırmanma/düşme) için genişletilmiş: ekran dışı karakterler çizilmesin
              // geometri kemik uzayında (ör. 0.01 ölçekli armatür): küre pozlanmış köşelerden hesaplanmalı,
              // yoksa dünyada ~2 cm'lik bir küre kalır ve yakın planda ayaklar kadraj dışına çıkınca gövde kaybolur
              o.computeBoundingSphere(); o.boundingSphere.radius *= 1.7;
            }
            o.frustumCulled = true;
          }
        });
        // dikey kök hareketi korunur: yığılma/ölüm gövdeyi gerçekten yere indirir (havada yatmaz).
        // 'kneel' istisna: kneelHold() pozu, kalça diz çökme yüksekliğine (ilk kare) sabitlenerek ayarlandı.
        for (const c of g.animations) stripRootMotion(c, c.name !== 'kneel');
        // modelin taban/yükseklik bilgisi
        const box = new THREE.Box3().setFromObject(g.scene);
        store.set(n, { scene: g.scene, clips: g.animations, box, skinned: g.animations.length > 0 });
      } else if (k === 'p') {
        await loadPBR(n);
      } else {
        const t = await texLoader.loadAsync(BASE + 'img/' + n + '.jpg');
        t.colorSpace = THREE.SRGBColorSpace;
        imgStore.set(n, t);
      }
    } catch (e) {
      console.warn('Varlık yüklenemedi:', n, e?.message || e);
    }
    tick();
  }));
}

export function hasModel(n) { return store.has(n); }
export function image(n) { return imgStore.get(n) || null; }

// Modelin bir kopyası. opts.height ile ölçeklenir (metre), taban y=0'a oturur.
export function instance(n, opts = {}) {
  const a = store.get(n);
  if (!a) return placeholder(n, opts);
  const obj = a.skinned ? skeletonClone(a.scene) : a.scene.clone(true);
  const size = a.box.getSize(new THREE.Vector3());
  let s = 1;
  if (opts.height) s = opts.height / size.y;
  else if (opts.width) s = opts.width / Math.max(size.x, size.z);
  else if (opts.scale) s = opts.scale;
  const holder = new THREE.Group();
  obj.scale.setScalar(s);
  obj.position.y = -a.box.min.y * s;
  obj.position.x = -((a.box.min.x + a.box.max.x) / 2) * s;
  obj.position.z = -((a.box.min.z + a.box.max.z) / 2) * s;
  holder.add(obj);
  holder.userData.model = obj;
  holder.userData.size = size.clone().multiplyScalar(s);
  if (opts.tint || opts.dark != null || opts.glow) {
    obj.traverse(o => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      if (opts.tint) o.material.color = new THREE.Color(opts.tint);
      if (opts.dark != null) o.material.color.multiplyScalar(opts.dark);
      if (opts.noMap) o.material.map = null;
      // karanlık sahnede dokusu okunsun diye hafif kendi-ışığı (ay ışığı gibi soğuk)
      if (opts.glow && o.material.emissive) { o.material.emissive = new THREE.Color(opts.glow); o.material.emissiveMap = o.material.map || null; o.material.emissiveIntensity = opts.glowI ?? 0.4; }
    });
  }
  if (opts.shadow === false) obj.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return holder;
}

export function clips(n) { return store.get(n)?.clips || []; }

function placeholder(n, opts) {
  const h = opts.height || 1;
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(h * 0.4, h, h * 0.4), new THREE.MeshStandardMaterial({ color: 0x444a50 }));
  m.position.y = h / 2; m.castShadow = true; g.add(m);
  g.userData.model = m; g.userData.size = new THREE.Vector3(h * 0.4, h, h * 0.4);
  return g;
}

// Animasyon denetleyicisi: yumuşak geçişli klip oynatma
export class Animator {
  constructor(holder, name) {
    this.mixer = new THREE.AnimationMixer(holder.userData.model);
    this.actions = new Map();
    for (const c of clips(name)) this.actions.set(c.name, this.mixer.clipAction(c));
    this.current = null; this.currentName = '';
    this.speed = 1;
  }
  has(n) { return this.actions.has(n); }
  play(name, { fade = 0.2, loop = true, timeScale = 1, clamp = false, reverse = false, startAt = 0 } = {}) {
    const a = this.actions.get(name);
    if (!a) return null;
    if (this.currentName === name && this.current === a && !clamp) { a.timeScale = reverse ? -timeScale : timeScale; return a; }
    a.reset();
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    a.clampWhenFinished = clamp || !loop;
    a.timeScale = reverse ? -timeScale : timeScale;
    if (reverse) a.time = a.getClip().duration;
    if (startAt) a.time = startAt * a.getClip().duration;
    a.enabled = true;
    a.setEffectiveWeight(1);
    a.play();
    if (this.current && this.current !== a) this.current.crossFadeTo(a, fade, false);
    this.current = a; this.currentName = name;
    return a;
  }
  progress() { const a = this.current; return a ? a.time / a.getClip().duration : 0; }
  update(dt) { this.mixer.update(dt * this.speed); }
}
