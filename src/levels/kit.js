// Bölümler için ortak yapı taşları: tohumlu rastgele, saçma (scatter), kontrol noktası tetikleri,
// duvar gölgeleri, mürekkep figürleri, kamyon, fabrika ufuk silueti, kız kardeş, odalar.
import * as THREE from 'three';
import { instance, Animator, hasModel, image } from '../engine/assets.js';
import { makeInkMaterial, applyMaterial, makeShaft } from '../engine/fx.js';
import { Actor, makeScarf } from '../entities/actor.js';
import { PhotoPiece } from '../entities/objects.js';
import { BreathRig } from '../entities/breathing.js';
import { groundUnder } from '../entities/creatures.js';

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Arka/ön planda prop serpiştir (çarpışmasız)
export function scatter(w, names, x0, x1, { step = 4, jitter = 0.6, z = [-8, -3], h = [3, 6], seed = 7, rot = true, dark, tint, skip, ground, sink = 0.25 } = {}) {
  const r = rng(seed); const out = [];
  for (let x = x0; x < x1; x += step * (0.6 + r() * jitter * 1.4)) {
    if (skip && skip(x)) continue;
    const n = names[Math.floor(r() * names.length)];
    const zz = z[0] + r() * (z[1] - z[0]);
    // ground(x,z) verilirse ağaç araziye oturur (kökler havada kalmaz), biraz gömülür
    const gy = ground ? Math.min(ground(x - 0.6, zz), ground(x + 0.6, zz), ground(x, zz - 0.6), ground(x, zz + 0.6)) - sink : 0;
    const p = w.prop(n, x, gy, zz, { height: h[0] + r() * (h[1] - h[0]), rotY: rot ? r() * Math.PI * 2 : 0, dark, tint });
    p.userData.baseY = gy; out.push(p);
  }
  return out;
}

// Dünya zamanına bağlı gecikme (duraklatma/ağır çekimle uyumlu)
export function after(w, sec, fn) {
  let t = 0; const f = (dt) => { t += dt; if (t >= sec) { w.updaters.splice(w.updaters.indexOf(f), 1); fn(); } };
  w.updaters.push(f);
}
// Koşul sağlanınca bir kez çalıştır
export function when(w, cond, fn) {
  const f = () => { if (cond()) { w.updaters.splice(w.updaters.indexOf(f), 1); fn(); } };
  w.updaters.push(f);
}

// Kontrol noktası tetikleyicisi
export function cpTrigger(w, i, x, y = -5, h = 30) {
  w.trigger(x, y, 0.6, h, () => w.game.checkpoint(i));
}

export function photo(w, x, y, idx) { return w.add(new PhotoPiece(x, y, idx)); }

// Sessizlik → stinger: şok anları için
export async function shockBeat(c, kind = 'shock', silence = 1.2) {
  c.audio.silence?.(silence + 0.5);
  await c.wait(silence);
  c.stinger(kind);
}

// ---------------- Kız kardeş ----------------
export class Sister extends Actor {
  constructor(x, y, { facing = 1, anim = 'idle', scarf = true } = {}) {
    super('sister', { x, y, height: 1.12, facing, w: 0.36 });
    this.kindName = 'sister'; this.startAnim = anim; this.wantScarf = scarf;
  }
  init(w) {
    super.init(w); this.world = w;
    this.play(this.startAnim, { fade: 0 });
    this.breathRig = new BreathRig(this, { amp: 1.25, rate: 0.85 }); // uyurken de göğsü inip kalkar
    if (this.wantScarf) { this.scarf = makeScarf(1); if (!this.attach('neck', this.scarf)) { this.scarf = null; } }
  }
  update(dt, w) {
    const x0 = this.x;
    super.update(dt);
    if (this.scarf) { const t = w.time; for (const [i, tl] of this.scarf.userData.tails.entries()) tl.rotation.x = 0.35 + Math.sin(t * 2.4 + i) * 0.08; }
    // adım sesi: gerçekten yürüdüğü mesafeye göre (küçük, hafif adımlar)
    const moved = Math.abs(this.x - x0);
    if (moved > 1e-4 && moved < 0.5 && this.holder.visible !== false) {
      this._stepD = (this._stepD || 0) + moved;
      if (this._stepD > 0.42) { this._stepD = 0; w.audio.footstep(w.surfaceAt(this.x, this.y, groundUnder(w, this.x, this.y)), this.x, this.y, 0.3); }
    }
  }
}

// ---------------- Mürekkep malzemesine ek: delikler (pencere) ve ışığa bağlı saydamlık ----------------
// holes: [[x0,y0,x1,y1], ...] dünya koordinatında, bu dikdörtgenlerde mürekkep çizilmez (cam/boşluk).
// u.inkAlphaK: rengin saydamlığını çarpar (ışık sönünce gölge de solar). Malzemenin kendi opacity'si ayrı kalır.
function inkExtras(mat, holes = []) {
  const u = mat.userData.u;
  u.inkHoles = { value: [0, 1, 2, 3].map(i => { const h = holes[i]; return h ? new THREE.Vector4(h[0], h[1], h[2], h[3]) : new THREE.Vector4(1, 1, -1, -1); }) };
  u.inkAlphaK = { value: 1 };
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    base(sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('uniform vec2 clipX;', 'uniform vec2 clipX; uniform vec4 inkHoles[4]; uniform float inkAlphaK;')
      .replace('if (inkD < dissolve', 'for (int hi = 0; hi < 4; hi++) { vec4 hr = inkHoles[hi]; if (vInkP.x > hr.x && vInkP.x < hr.z && vInkP.y > hr.y && vInkP.y < hr.w) discard; }\n        if (inkD < dissolve')
      .replace('gl_FragColor.rgb += glow * glowAmt', 'gl_FragColor.a *= inkAlphaK;\n        gl_FragColor.rgb += glow * glowAmt');
  };
  return mat;
}

// Saydam bir modeli TEK KATMAN olarak çiz: önce yalnızca derinlik (en öndeki yüzey), sonra renk yalnızca o yüzeyde.
// Saydam iskeletli modelin kolları/elleri/kıvrımları üst üste binip ayrıntı (dokulu, katmanlı bir kadın) gibi
// okunmasın; duvardaki gölge ya da hayalet düz bir siluet olsun. Aynı geometri iki grupla iki malzemeyle çizilir.
export function singleLayer(root, mat, renderOrder) {
  const pre = new THREE.MeshBasicMaterial({ color: mat.color, transparent: true, opacity: mat.opacity, colorWrite: false, depthWrite: true, fog: mat.fog });
  pre.onBeforeCompile = mat.onBeforeCompile; // aynı tepe noktası kayması/kesme: derinlik birebir aynı
  mat.depthWrite = false;
  root.traverse(o => {
    if (!o.isMesh || o.material !== mat) return;
    const g = o.geometry;
    if (!g.userData.dualPass) { if (g.groups.length) return; g.addGroup(0, Infinity, 0); g.addGroup(0, Infinity, 1); g.userData.dualPass = true; }
    o.material = [pre, mat];
    if (renderOrder !== undefined) o.renderOrder = renderOrder;
  });
  return pre;
}

// Bir nesneyi başka bir karaktere aktar (atkı)
export function giveScarf(from, boy) {
  if (from.scarf) { from.scarf.parent?.remove(from.scarf); from.scarf = null; }
  boy.addScarf();
}

// ---------------- Duvar gölgesi: bir aktörün duvara düşen mürekkep kopyası ----------------
// Mum/ışık konumuna göre büyür ve kayar. Kopartılıp (detach) bir kavanoza çekilebilir.
export class WallShadow {
  constructor(src, { z = -2.0, lightX = 0, lightY = 1, scale = 1.35, opacity = 0.8, spread = 0.45, clip = null, holes = null, light } = {}) {
    this.src = src; this.z = z; this.lightX = lightX; this.lightY = lightY; this.scale = scale; this.spread = spread;
    this.holes = holes; this.lightRef = light; // light: gölgeyi düşüren ışık (verilmezse lightX/lightY'deki nokta ışık aranır)
    this.mat = makeInkMaterial({ color: 0x050505, opacity, wobble: 0.01 });
    this.mat.depthWrite = false;
    if (clip) this.mat.userData.u.clipX.value.set(clip[0], clip[1]); // gölge duvarın bittiği yerde kesilsin (boşluğa taşmasın)
    inkExtras(this.mat);
    this.outer = new THREE.Group();
    this.inner = instance(src.modelName, { height: (src.holder.userData.size?.y || 1.2) * scale });
    applyMaterial(this.inner, this.mat);
    singleLayer(this.inner, this.mat); // tek katmanlı siluet (yarı saydamken kol/el katmanları görünmesin)
    this.outer.add(this.inner);
    this.outer.scale.z = 0.02;
    this.anim = new Animator(this.inner, src.modelName);
    this.detached = false; this.visible = true;
  }
  init(w) {
    w.scene.add(this.outer); this.world = w;
    // pencere boşlukları: gölge camın üstüne düşmesin (aydınlık camda içeri bakan bir yüz gibi okunuyordu)
    const holes = this.holes || (w._wallHoles || []).filter(h => Math.abs(h.z - this.z) < 0.5).map(h => [h.x0, h.y0, h.x1, h.y1]);
    holes.slice(0, 4).forEach((h, i) => this.mat.userData.u.inkHoles.value[i].set(h[0], h[1], h[2], h[3]));
  }
  dispose() { this.outer.parent?.remove(this.outer); }
  // gölgenin koyuluğu onu düşüren ışığa bağlı: mum kısılınca/titreyince gölge de solar
  _lightK(w) {
    if (this.lightRef === undefined) {
      let best = null, bd = 0.8;
      for (const L of w.lights) { if (!L.point) continue; const d = Math.hypot(L.x - this.lightX, L.y - this.lightY); if (d < bd) { bd = d; best = L; } }
      this.lightRef = best;
    }
    const L = this.lightRef; if (!L) return 1;
    if (!L.on) return 0;
    const r = L.baseIntensity > 0 ? Math.max(0, L.intensity) / L.baseIntensity : 1;
    return Math.min(1, L.level * Math.sqrt(Math.min(1, r)) * 1.05);
  }
  update(dt) {
    const w = this.world;
    if (w) { const u = this.mat.userData.u.inkAlphaK, k = this._lightK(w); u.value += (k - u.value) * Math.min(1, dt * 10); }
    if (this.detached) { this.anim.update(dt); return; }
    const s = this.src;
    const dx = s.x - this.lightX;
    this.outer.position.set(s.x + dx * this.spread, s.y + (s.y - this.lightY) * 0.2 - 0.05, this.z);
    this.inner.rotation.y = s.yaw ?? 0;
    const a = s.anim;
    if (a && a.current) {
      if (this.anim.currentName !== a.currentName) this.anim.play(a.currentName, { fade: 0.15, loop: a.current.loop !== THREE.LoopOnce });
      const mine = this.anim.current;
      if (mine) { mine.time = a.current.time; mine.timeScale = 0; }
      this.anim.update(0);
    }
    this.outer.visible = this.visible && !s.removed && s.holder.visible !== false;
  }
}

// ---------------- Mürekkep el gölgesi kuklaları (duvarda) ----------------
// type: 'bird' | 'rabbit' | 'dog' | 'hand'
// Kuş: klasik iki elle yapılan kuş. Kenetli başparmaklar gagalı küçük başı yapar, açılmış dörder parmak iki yana
// tüy tüy kanat olur; kanatlar bilekten (avuç dibinden) yukarı-aşağı çırpar. Kollar aşağıda ince bir ters V olarak
// başlar ve mumun ışık havuzunun kenarına doğru söner: önceden uzun çapraz önkollar dev bir "X" gibi okunuyordu.
function fingerShape(bx, by, ang, len, w0) {
  const c = Math.cos(ang), s = Math.sin(ang), nx = -s, ny = c, w1 = w0 * 0.62;
  const P = (u, v) => [bx + c * u + nx * v, by + s * u + ny * v];
  const sh = new THREE.Shape();
  sh.moveTo(...P(0, -w0 / 2)); sh.lineTo(...P(len * 0.55, -w0 * 0.44)); sh.lineTo(...P(len - w1 / 2, -w1 / 2));
  sh.quadraticCurveTo(...P(len + w1 * 0.3, 0), ...P(len - w1 / 2, w1 / 2)); sh.lineTo(...P(len * 0.55, w0 * 0.44)); sh.lineTo(...P(0, w0 / 2)); sh.lineTo(...P(0, -w0 / 2));
  return sh;
}
function poly(pts) { const sh = new THREE.Shape(); sh.moveTo(...pts[0]); for (const q of pts.slice(1)) sh.lineTo(...q); sh.lineTo(...pts[0]); return sh; }
const BIRD_WRIST = 0.035; // el pivotu: avuç dibi (bilek), ortadan ±x
function birdShapes() {
  // baş: kenetli başparmaklar; ince boyun, yuvarlak baş, sola bakan kısa sivri gaga, ışığın geçtiği küçük göz deliği
  const head = new THREE.Shape();
  head.moveTo(-0.045, -0.02); head.quadraticCurveTo(-0.055, 0.1, -0.04, 0.16);
  head.quadraticCurveTo(-0.08, 0.175, -0.19, 0.19); head.quadraticCurveTo(-0.09, 0.22, -0.065, 0.235);
  head.quadraticCurveTo(-0.045, 0.29, 0.01, 0.288); head.quadraticCurveTo(0.065, 0.28, 0.066, 0.22);
  head.quadraticCurveTo(0.062, 0.17, 0.04, 0.15); head.quadraticCurveTo(0.035, 0.07, 0.05, -0.02); head.lineTo(-0.045, -0.02);
  const eye = new THREE.Path(); eye.absarc(-0.012, 0.232, 0.013, 0, Math.PI * 2, true); head.holes.push(eye);
  // eller (sağ el, pivot bilekte): yuvarlak avuç + dört parmak yelpaze gibi yukarı-dışarı açılır; sol el aynası
  const hand = sd => {
    const X = x => sd * x, out = [];
    const palm = new THREE.Shape();
    palm.moveTo(X(-0.04), -0.05); palm.quadraticCurveTo(X(0.08), -0.075, X(0.175), -0.025);
    palm.quadraticCurveTo(X(0.205), 0.04, X(0.15), 0.085); palm.quadraticCurveTo(X(0.06), 0.11, X(-0.03), 0.06);
    palm.quadraticCurveTo(X(-0.06), 0.0, X(-0.04), -0.05);
    out.push(palm);
    const base = [[0.11, 0.078], [0.145, 0.058], [0.17, 0.03], [0.18, -0.002]], angs = [0.66, 0.46, 0.27, 0.08], lens = [0.27, 0.33, 0.33, 0.27];
    base.forEach(([bx, by], i) => out.push(fingerShape(X(bx), by, sd < 0 ? Math.PI - angs[i] : angs[i], lens[i], 0.074 - i * 0.004)));
    return out;
  };
  return { head, hands: [hand(-1), hand(1)] };
}
// Kollar: bilekten aşağı inen iki ince önkol (hafif açılan ters V), aşağı doğru saydamlaşır (ışık kenarında söner).
function birdArmsGeo(z0) {
  const pos = [], col = [], nor = [], idx = [], N = 10;
  for (const sd of [-1, 1]) {
    const v0 = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const u = i / N, y = -0.045 - u * 0.42, cx = sd * (0.03 + u * 0.05), hw = 0.034 + u * 0.016;
      const a = u < 0.22 ? 1 : Math.max(0, 1 - (u - 0.22) / 0.78) ** 1.4;
      for (const e of [-1, 1]) { pos.push(cx + e * hw, y, z0); col.push(1, 1, 1, a); nor.push(0, 0, 1); }
      if (i < N) { const k = v0 + i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}
export function puppetShape(type) {
  const s = new THREE.Shape();
  if (type === 'bird') return birdShapes().head;
  if (type === 'rabbit') {
    s.moveTo(0, 0); s.quadraticCurveTo(0.3, 0.05, 0.38, -0.12); s.quadraticCurveTo(0.3, -0.3, 0, -0.32); s.quadraticCurveTo(-0.3, -0.3, -0.35, -0.08);
    s.lineTo(-0.2, 0.05); s.quadraticCurveTo(-0.18, 0.45, -0.06, 0.6); s.quadraticCurveTo(0.0, 0.35, -0.02, 0.03);
    s.quadraticCurveTo(0.08, 0.5, 0.2, 0.62); s.quadraticCurveTo(0.2, 0.3, 0.04, 0.02); s.lineTo(0, 0);
  } else if (type === 'dog') {
    s.moveTo(-0.4, -0.25); s.lineTo(-0.35, 0.1); s.lineTo(-0.2, 0.35); s.lineTo(-0.12, 0.18); s.lineTo(0.1, 0.12); s.lineTo(0.45, 0.02);
    s.lineTo(0.5, -0.06); s.lineTo(0.2, -0.08); s.lineTo(0.42, -0.16); s.lineTo(0.12, -0.2); s.lineTo(-0.05, -0.32); s.lineTo(-0.4, -0.25);
  } else {
    s.moveTo(-0.15, -0.5); s.lineTo(-0.2, 0.1); s.lineTo(-0.3, 0.35); s.lineTo(-0.22, 0.38); s.lineTo(-0.1, 0.2); s.lineTo(-0.1, 0.55); s.lineTo(-0.02, 0.56);
    s.lineTo(0.0, 0.25); s.lineTo(0.04, 0.6); s.lineTo(0.12, 0.6); s.lineTo(0.12, 0.25); s.lineTo(0.18, 0.52); s.lineTo(0.26, 0.5); s.lineTo(0.22, 0.12); s.lineTo(0.15, -0.5); s.lineTo(-0.15, -0.5);
  }
  return s;
}
// Birden çok parçalı düz şekil: üst üste binen parçalar (bilek, parmak dipleri) yarı saydam mürekkepte iki kat koyu
// görünmesin diye her parça bir öncekinin çok az arkasında durur; derinlik testi (Less) çakışan yeri ikinci kez çizmez.
function layeredShapeGeo(shapes, z0 = 0) {
  const g = new THREE.ShapeGeometry(shapes, 10);
  const pos = g.attributes.position, idx = g.index;
  g.groups.forEach((gr, i) => { for (let k = gr.start; k < gr.start + gr.count; k++) pos.setZ(idx ? idx.getX(k) : k, z0 - i * 0.0004); });
  g.clearGroups();
  return g;
}
export function makePuppet(type, { opacity = 0.85, scale = 1 } = {}) {
  const mat = makeInkMaterial({ color: 0x060505, opacity, wobble: 0.004 });
  mat.depthWrite = true; mat.depthFunc = THREE.LessDepth; // tek katman: kendi üstüne binen parçalar koyulaşmaz
  const g = new THREE.Group();
  let body;
  if (type === 'bird') {
    // çizim sırası öndekinden arkadakine (renderOrder): baş, eller, kollar. Arkadaki parça öndekinin altında kalan
    // yerde derinlik testinden geçemez, böylece yarı saydam mürekkep çakışmalarda iki kat koyulaşmaz.
    const S = birdShapes();
    body = new THREE.Mesh(new THREE.ShapeGeometry(S.head, 12), mat);
    // eller: bilek pivotundan çırpar (prologue rotation.z ile; sağ el +, sol el −)
    g.userData.wings = S.hands.map((shapes, i) => {
      const sd = i ? 1 : -1, pv = new THREE.Group(); pv.position.set(sd * BIRD_WRIST, -0.03, 0);
      const m = new THREE.Mesh(layeredShapeGeo(shapes, -0.002), mat); m.renderOrder = 1; pv.add(m); g.add(pv); return pv;
    });
    const am = makeInkMaterial({ color: 0x060505, opacity, wobble: 0.004 }); am.depthWrite = true; am.depthFunc = THREE.LessDepth; am.vertexColors = true;
    const arms = new THREE.Mesh(birdArmsGeo(-0.006), am); arms.renderOrder = 2; g.add(arms);
  } else body = new THREE.Mesh(new THREE.ShapeGeometry(puppetShape(type), 12), mat);
  g.add(body); g.userData.mat = mat; g.userData.body = body;
  g.scale.setScalar(scale);
  return g;
}

// ---------------- Kamyon (farlarla) ----------------
export class Truck {
  constructor(x, y, z = -2.5, { facing = 1, height = 2.6, lights = true, kind = 'soft' } = {}) {
    this.x = x; this.y = y; this.z = z; this.facing = facing; this.height = height; this.lightsOn = lights; this.kind = kind; this.vx = 0;
  }
  init(w) {
    this.world = w;
    this.mesh = instance('truck', { height: this.height, dark: 0.75 });
    w.scene.add(this.mesh);
    this.len = Math.max(this.mesh.userData.size.x, this.mesh.userData.size.z);
    const sz = this.mesh.userData.size;
    this.yawBase = sz.z > sz.x ? Math.PI / 2 : 0; // modelin uzun ekseni x'e hizalanır
    this.heads = [];
    if (this.lightsOn) {
      // modelin kendi far yuvaları: çamurluk üstündeki yuvarlak far gövdeleri (ızgaranın iki yanı), cam öne bakar.
      // Ölçüler modelden (2.6 m yükseklik için): yer +1.27 m, burundan 0.11 m geride, ortadan ±0.28×genişlik.
      // Arka: kasanın alt kenarında iki küçük kırmızı dörtgen stop. Haleler küçük, yumuşak ve bakış açısıyla söner.
      const wid = Math.min(sz.x, sz.z), hs = this.height / 2.6;
      this.lampY = 1.27 * hs; this.lampBack = 0.11 * hs; this.stopY = 1.25 * hs;
      this.head = w.light({ x: this.x, y: this.y + this.lampY, z: this.z, kind: this.kind, range: 14, angle: 0.24, color: 0xfff0c8, intensity: 60, volume: 0.1, glow: false, harmBoy: false, burnShadow: false, scareHound: false });
      const tex = w._glowTex || (w._glowTex = glowTex());
      const mk = (c, sc, op) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op, fog: false })); s.scale.setScalar(sc); w.scene.add(s); return s; };
      const lensM = new THREE.MeshBasicMaterial({ color: 0xfff3da, toneMapped: false, fog: false });
      const lensG = new THREE.CircleGeometry(0.105 * hs, 20), stopG = new THREE.PlaneGeometry(0.16 * hs, 0.075 * hs);
      const stopM = new THREE.MeshBasicMaterial({ color: 0xff2410, toneMapped: false, fog: false, side: THREE.DoubleSide });
      const mesh = (geo, m) => { const o = new THREE.Mesh(geo, m); w.scene.add(o); return o; };
      this.lamps = [-1, 1].map(sd => ({ dz: sd * wid * 0.28, lens: mesh(lensG, lensM), core: mk(0xfff6e0, 0.2 * hs, 0.9), halo: mk(0xffe6b8, 0.42 * hs, 0.22) }));
      this.stops = [-1, 1].map(sd => ({ dz: sd * wid * 0.37, q: mesh(stopG, stopM), s: mk(0xff2a10, 0.2 * hs, 0.4) }));
      this._lensM = lensM; this._stopM = stopM;
    }
    this._eng = w.audio.loop('truck_engine', { x: this.x, y: this.y });
    this._eng.setGain(0.5);
    this.sync();
  }
  driveTo(x, speed = 6) { return new Promise(res => { this.target = { x, speed, res }; }); }
  sync() {
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.y = this.yawBase + (this.facing > 0 ? Math.PI : 0); // modelin kabini +x'e (gidiş yönüne) baksın: far kabinden çıksın, kasanın arkasından değil
    if (this.head) {
      const half = this.len * 0.5, fx = this.x + this.facing * (half - this.lampBack + 0.015), rx = this.x - this.facing * (half + 0.012);
      this.head.x = fx + this.facing * 0.04; this.head.y = this.y + this.lampY; this.head.z = this.z + Math.abs(this.lamps[1].dz); // huzme kameraya yakın farın camından çıkar
      this.head.dir = this.facing > 0 ? -0.08 : Math.PI + 0.08;
      const on = this.head.on ? 1 : 0, cp = this.world?.camera?.cam?.position;
      // bakış açısı: far önden parlak, yandan çok az, arkadan hiç görünmez
      const view = (px, py, pz, dirX) => { if (!cp) return 1; const dx = cp.x - px, dy = cp.y - py, dz = cp.z - pz, d = Math.hypot(dx, dy, dz) || 1; const c = dirX * dx / d; const t = Math.min(1, Math.max(0, (c + 0.12) / 0.75)); return t * t * (3 - 2 * t); };
      for (const l of this.lamps) {
        const z = this.z + l.dz, k = on * view(fx, this.y + this.lampY, z, this.facing);
        l.lens.position.set(fx, this.y + this.lampY, z); l.lens.rotation.set(0, this.facing > 0 ? Math.PI / 2 : -Math.PI / 2, 0); l.lens.visible = true;
        for (const s of [l.core, l.halo]) s.position.set(fx + this.facing * 0.03, this.y + this.lampY, z);
        l.core.material.opacity = 0.9 * k; l.halo.material.opacity = 0.22 * k;
      }
      this._lensM.color.setScalar(on ? 1 : 0.12);
      for (const t of this.stops) {
        const z = this.z + t.dz, k = on * view(rx, this.y + this.stopY, z, -this.facing);
        t.q.position.set(rx, this.y + this.stopY, z); t.q.rotation.set(0, Math.PI / 2, 0);
        t.s.position.set(rx - this.facing * 0.02, this.y + this.stopY, z); t.s.material.opacity = 0.4 * k;
      }
      this._stopM.color.setRGB(on ? 0.5 : 0.12, on ? 0.03 : 0.02, on ? 0.012 : 0.01); // çok parlak kırmızı son işlemde beyaza kaçıyordu
    }
  }
  update(dt, w) {
    if (this.target) {
      const t = this.target, d = t.x - this.x;
      const st = Math.sign(d) * Math.min(Math.abs(d), t.speed * dt);
      this.x += st; this.vx = st / dt;
      if (Math.abs(d) < 0.02) { this.target = null; this.vx = 0; t.res(); }
    }
    this._eng?.setPos(this.x, this.y); this._eng?.setParam?.('rpm', Math.min(1, Math.abs(this.vx) / 8));
    this.sync();
  }
  dispose() { this._eng?.stop(0.5); if (this.head) { this.head.on = false; for (const l of this.lamps) for (const o of [l.core, l.halo, l.lens]) o.parent?.remove(o); for (const t of this.stops) for (const o of [t.s, t.q]) o.parent?.remove(o); } this.mesh.parent?.remove(this.mesh); }
}

// ---------------- Tepedeki fabrika silueti (nabız gibi atan ışıkla) ----------------
export function factoryHorizon(w, x, z = -70, { scale = 1, glow = 0xbfd4ff, y = 0, pulse = true } = {}) {
  const col = 0x0a0d12;
  const pts = [[-40, -5], [-30, 2], [-18, 6], [-10, 8], [-8, 16], [-7, 16], [-6, 9], [-2, 9], [-2, 20], [-0.8, 20], [-0.8, 12], [3, 12], [3, 24], [4.2, 24], [4.2, 13], [8, 13], [9, 9], [16, 7], [26, 3], [40, -5]];
  const m = w.silhouette(pts.map(([px, py]) => [x + px * scale, y + py * scale]), z, col, { fog: false });
  // dev lamba (çekirdek) parıltısı
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: w._glowTex || (w._glowTex = glowTex()), color: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  spr.scale.setScalar(6 * scale); spr.position.set(x + 0.5 * scale, y + 15 * scale, z + 0.5); // ufukta küçük, uzak bir lamba (dev ay gibi değil)
  w.scene.add(spr);
  // ışık sütunu
  const beam = makeShaft({ w: 2.2 * scale, h: 60 * scale, color: glow, intensity: 0.35 });
  beam.rotation.z = Math.PI; beam.position.set(x + 0.5 * scale, y + 15 * scale, z + 0.4); w.scene.add(beam);
  if (pulse) w.updaters.push((dt, ww) => {
    const ph = (ww.time * 1.05) % 1; const beat = Math.exp(-ph * 7) + 0.6 * (ph > 0.22 ? Math.exp(-(ph - 0.22) * 9) : 0);
    const k = 0.55 + 0.45 * Math.min(1, beat);
    spr.material.opacity = k; beam.material.uniforms.intensity.value = 0.12 + 0.25 * k;
  });
  return { mesh: m, glow: spr, beam };
}
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

// ---------------- İç mekan odası ----------------
// Arka duvar, zemin, tavan (isteğe bağlı), pencere boşluğu ile.
export function room(w, x0, x1, { y = 0, h = 3.2, wall = 'wallpaper', wallColor = '#38403a', floor = 'wood', floorColor = '#2e241c', ceil = true, back = -2.2, windows = [], frontDark = false } = {}) {
  w.block(x0, y - 1, x1 - x0, 1, { mat: floor, tex: floor === 'carpet' ? 'wallpaper' : floor, color: floorColor, depth: -back + 0.3, front: 3 });
  // arka duvar: pencere boşluklarıyla parçalı
  const holes = [...windows].sort((a, b) => a.x - b.x);
  let cx = x0;
  const wm = w.mat(wall, wallColor, [2, 1.5]);
  const seg = (a, b, yy, hh) => { if (b - a > 0.01 && hh > 0.01) w.deco((a + b) / 2, yy + hh / 2, back, b - a, hh, 0.2, { material: wm }); };
  for (const win of holes) {
    (w._wallHoles ||= []).push({ x0: win.x - win.w / 2, x1: win.x + win.w / 2, y0: win.y, y1: win.y + win.h, z: back + 0.1 }); // duvar gölgeleri camda kesilir
    seg(cx, win.x - win.w / 2, y, h);
    seg(win.x - win.w / 2, win.x + win.w / 2, y, win.y - y);
    seg(win.x - win.w / 2, win.x + win.w / 2, win.y + win.h, y + h - win.y - win.h);
    // pencere çerçevesi + haç
    const fm = new THREE.MeshStandardMaterial({ color: 0x1c1712, roughness: 0.9 });
    for (const [px, py, sw, sh] of [[win.x, win.y + win.h / 2, 0.06, win.h], [win.x, win.y + win.h / 2, win.w, 0.06], [win.x - win.w / 2, win.y + win.h / 2, 0.08, win.h], [win.x + win.w / 2, win.y + win.h / 2, 0.08, win.h], [win.x, win.y, win.w, 0.1], [win.x, win.y + win.h, win.w, 0.08]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.12), fm); m.position.set(px, py, back + 0.05); w.scene.add(m);
    }
    cx = win.x + win.w / 2;
  }
  seg(cx, x1, y, h);
  if (ceil) w.block(x0, y + h, x1 - x0, 0.4, { mat: 'wood', tex: 'wood', color: '#1d1813', depth: -back + 0.3, front: 0.5 });
  return { back };
}

// Görünmez duvar
export function wall(w, x, y0 = -5, h = 40) { return w.block(x - 0.25, y0, 0.5, h, { visual: false, mat: 'concrete' }); }

// Basit ağaç gövdesi (prop yoksa / ek çeşit için)
export function trunk(w, x, z, h = 8, r = 0.25, color = 0x15130f, y = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, h, 7), new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  m.position.set(x, y + h / 2 - 0.2, z); m.castShadow = true; w.scene.add(m); return m;
}

// Ağaçtan sarkan çocuk ayakkabısı
export function hangingShoe(w, x, y, z, color = 0x6a3a22) {
  const g = new THREE.Group();
  const lace = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.6), new THREE.MeshBasicMaterial({ color: 0x777066 }));
  lace.position.y = -0.3; g.add(lace);
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.07), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  shoe.position.set(0.03, -0.62, 0); g.add(shoe);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.065), shoe.material); top.position.set(-0.02, -0.56, 0); g.add(top);
  g.position.set(x, y, z); w.scene.add(g);
  const ph = Math.random() * 6;
  w.updaters.push((dt, ww) => { g.rotation.z = Math.sin(ww.time * 0.9 + ph) * 0.12; g.rotation.y = Math.sin(ww.time * 0.5 + ph) * 0.6; });
  return g;
}

// Kamera merceği (izleyen, kırmızı nokta)
export function watcherCam(w, x, y, z = -0.8) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.2), new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.5, metalness: 0.6 }));
  g.add(body);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 12), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.1, metalness: 0.8 }));
  lens.rotation.z = Math.PI / 2; lens.position.x = 0.2; g.add(lens);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.018), new THREE.MeshBasicMaterial({ color: 0xff2010 })); dot.position.set(0.1, 0.06, 0.1); g.add(dot);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.04), body.material); arm.position.set(-0.1, 0.22, 0); g.add(arm);
  g.position.set(x, y, z); w.scene.add(g);
  w.updaters.push((dt, ww) => {
    const b = ww.controlled || ww.boy; if (!b) return;
    const a = Math.atan2((b.y + 0.8) - y, b.x - x);
    const tz = a <= 0 ? Math.max(-2.8, Math.min(-0.35, a)) : (a > Math.PI / 2 ? -2.8 : -0.35);
    g.rotation.z += (tz - g.rotation.z) * Math.min(1, dt * 3);
    dot.visible = Math.sin(ww.time * 4) > 0;
  });
  return g;
}

export { hasModel };

// ---------------- Anne: mürekkep silüet + parlayan kehribar atkı ----------------
export class MotherShade extends Actor {
  constructor(x, y, { z = 0, height = 2.0, facing = 1, opacity = 0.92 } = {}) {
    super(hasModel('mother') ? 'mother' : 'worker', { x, y, z, height, facing, w: 0.5 });
    this.kindName = 'mother'; this.opacity = opacity;
  }
  init(w) {
    super.init(w); this.world = w;
    this.mat = makeInkMaterial({ opacity: this.opacity, wobble: 0.035, glow: 0x1a2a48, glowAmt: 0.3 });
    applyMaterial(this.holder, this.mat);
    // yarı saydamken tek katmanlı siluet (benekli/katmanlı görünmesin). Saydam ışık hacimlerinden SONRA çizilir:
    // yoksa derinliği arkasındaki parlak huzmeyi keser ve yarı saydam anne yine kapkara görünür.
    singleLayer(this.holder, this.mat, 10);
    this.scarf = makeScarf(1.25);
    this.scarf.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive.set(0xff7a18); o.material.emissiveIntensity = 1.4; o.material.transparent = true; o.material.depthWrite = false; o.renderOrder = 11; o.castShadow = false; } }); // atkı annenin üstüne çizilir
    if (!this.attach('neck', this.scarf)) this.scarf = null;
    this._fade = 0; this._fadePrev = 0;
    this.play('idle', { timeScale: 0.6 });
  }
  // fade 0..1: anne yumuşakça saydamlaşır (gürültüyle delik delik "konfeti" olmaz). Yalnızca en sonda kenarları
  // dumana dönüp dağılır; atkı gövdeyle birlikte söner. Hızla soluyorken yukarı süzülen duman/ışık zerreleri çıkar.
  set fade(v) {
    this._fade = v = Math.max(0, Math.min(1, v));
    const e = v * v * (3 - 2 * v), u = this.mat.userData.u;
    this.mat.opacity = this.opacity * (1 - e);
    u.dissolve.value = Math.max(0, (v - 0.7) / 0.3) * 0.55; // son %30'da kenarlar ince ince dağılır
    u.wobble.value = 0.035 + 0.05 * e;
    this.holder.visible = v < 0.995;
    // atkı: anne yarı solukken de parlak kalır (onu tanıtan tek renk), çözülmenin ikinci yarısında gövdeyle birlikte söner
    const sk = Math.max(0, Math.min(1, (0.95 - v) / 0.45)), se = sk * sk * (3 - 2 * sk);
    if (this.scarf) this.scarf.traverse(o => { if (o.isMesh) { o.material.opacity = se; o.material.emissiveIntensity = 1.4 * se; o.visible = se > 0.01; } });
  }
  get fade() { return this._fade ?? 0; }
  update(dt, w) {
    super.update(dt);
    if (this.scarf) { const t = w.time; for (const [i, tl] of this.scarf.userData.tails.entries()) tl.rotation.x = 0.4 + Math.sin(t * 1.7 + i) * 0.18; }
    const v = this.fade, rate = (v - this._fadePrev) / Math.max(dt, 1e-4); this._fadePrev = v;
    if (rate > 0.05 && v > 0.05 && v < 0.98 && dt > 0) {
      // çözülme: gövdeden yukarı süzülen koyu duman ve sıcak ışık zerreleri
      const h = (this.holder.userData.size?.y || 2) * (1 - 0.2 * v);
      if (Math.random() < dt * 30) w.burst.emit(this.x + (Math.random() - 0.5) * 0.4, this.y + 0.3 + Math.random() * h, this.z, 1, { color: 0x14161c, speed: 0.25, up: 0.5, life: 1.8, gravity: -0.6, spread: 0.6 });
      if (Math.random() < dt * 14) w.burst.emit(this.x + (Math.random() - 0.5) * 0.3, this.y + 0.6 + Math.random() * h * 0.8, this.z + 0.1, 1, { color: 0xffd9a0, speed: 0.2, up: 0.6, life: 2.2, gravity: -0.5, spread: 0.5 });
    }
  }
}

// Film perdesi: görüntüyü değiştirilebilir, titreyen ışıklı düzlem
export function filmScreen(w, x, y, z, wd, ht) {
  const m = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), m);
  mesh.position.set(x, y, z); w.scene.add(mesh);
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(wd + 0.16, ht + 0.16), new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 0.9 }));
  frame.position.set(x, y, z - 0.02); w.scene.add(frame);
  const S = { mesh, k: 1, blankV: 0.5 };
  // projektör kapanınca perde dinlenme değerine döner (önceden son kare parlak gri olarak donup kaynaksız bir ışık gibi kalıyordu)
  let on = false;
  Object.defineProperty(S, 'on', { get: () => on, set: v => { on = !!v; if (!on) { m.map = null; m.needsUpdate = true; m.color.set(0x1a1a1a); } }, enumerable: true });
  S.show = (name) => { const t = image(name); m.map = t; m.needsUpdate = true; m.color.setScalar(t ? 0.9 : 0.1); };
  S.blank = (v = 0.5) => { m.map = null; m.needsUpdate = true; S.blankV = v; m.color.setScalar(v); };
  w.updaters.push((dt, ww) => { if (!on) return; const t = ww.time, f = 0.86 + 0.05 * Math.sin(t * 23) * Math.sin(t * 7.1) - 0.2 * Math.max(0, Math.sin(t * 0.9) * Math.sin(t * 3.7) - 0.75) * 4;  /* projektör titremesi: zamana bağlı, kare hızından bağımsız */ m.color.setScalar((m.map ? 0.78 : S.blankV) * f * S.k); });
  return S;
}
