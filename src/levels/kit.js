// Bölümler için ortak yapı taşları: tohumlu rastgele, saçma (scatter), kontrol noktası tetikleri,
// duvar gölgeleri, mürekkep figürleri, kamyon, fabrika ufuk silueti, kız kardeş, odalar.
import * as THREE from 'three';
import { instance, Animator, hasModel, image } from '../engine/assets.js';
import { makeInkMaterial, applyMaterial, makeShaft } from '../engine/fx.js';
import { Actor, makeScarf } from '../entities/actor.js';
import { PhotoPiece } from '../entities/objects.js';
import { BreathRig } from '../entities/breathing.js';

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
    super.update(dt);
    if (this.scarf) { const t = w.time; for (const [i, tl] of this.scarf.userData.tails.entries()) tl.rotation.x = 0.35 + Math.sin(t * 2.4 + i) * 0.08; }
  }
}

// Bir nesneyi başka bir karaktere aktar (atkı)
export function giveScarf(from, boy) {
  if (from.scarf) { from.scarf.parent?.remove(from.scarf); from.scarf = null; }
  boy.addScarf();
}

// ---------------- Duvar gölgesi: bir aktörün duvara düşen mürekkep kopyası ----------------
// Mum/ışık konumuna göre büyür ve kayar. Kopartılıp (detach) bir kavanoza çekilebilir.
export class WallShadow {
  constructor(src, { z = -2.0, lightX = 0, lightY = 1, scale = 1.35, opacity = 0.8, spread = 0.45, clip = null } = {}) {
    this.src = src; this.z = z; this.lightX = lightX; this.lightY = lightY; this.scale = scale; this.spread = spread;
    this.mat = makeInkMaterial({ color: 0x050505, opacity, wobble: 0.01 });
    this.mat.depthWrite = false;
    if (clip) this.mat.userData.u.clipX.value.set(clip[0], clip[1]); // gölge duvarın bittiği yerde kesilsin (boşluğa taşmasın)
    this.outer = new THREE.Group();
    this.inner = instance(src.modelName, { height: (src.holder.userData.size?.y || 1.2) * scale });
    applyMaterial(this.inner, this.mat);
    this.outer.add(this.inner);
    this.outer.scale.z = 0.02;
    this.anim = new Animator(this.inner, src.modelName);
    this.detached = false; this.visible = true;
  }
  init(w) { w.scene.add(this.outer); this.world = w; }
  dispose() { this.outer.parent?.remove(this.outer); }
  update(dt) {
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
export function puppetShape(type) {
  const s = new THREE.Shape();
  if (type === 'bird') {
    s.moveTo(0, 0); s.quadraticCurveTo(0.35, 0.12, 0.62, 0.05); s.lineTo(0.75, 0.1); s.lineTo(0.64, -0.02);
    s.quadraticCurveTo(0.3, -0.14, -0.05, -0.08); s.lineTo(-0.35, -0.2); s.lineTo(-0.3, -0.05); s.lineTo(-0.38, 0.06); s.lineTo(0, 0);
  } else if (type === 'rabbit') {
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
export function makePuppet(type, { opacity = 0.85, scale = 1 } = {}) {
  const mat = makeInkMaterial({ color: 0x060505, opacity, wobble: 0.004 });
  mat.depthWrite = false;
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.ShapeGeometry(puppetShape(type), 12), mat);
  g.add(body); g.userData.mat = mat; g.userData.body = body;
  if (type === 'bird') {
    const wingS = new THREE.Shape(); wingS.moveTo(0, 0); wingS.quadraticCurveTo(0.1, 0.4, -0.2, 0.55); wingS.quadraticCurveTo(-0.15, 0.25, -0.2, 0.02); wingS.lineTo(0, 0);
    const wing = new THREE.Mesh(new THREE.ShapeGeometry(wingS, 8), mat); wing.position.set(0.15, 0.02, 0.001);
    g.add(wing); g.userData.wing = wing;
  }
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
      // gerçek kamyon gibi: kabinin iki köşesinde iki küçük far camı (yalnızca önden parlar), ortadan tek ışık huzmesi;
      // arkada iki küçük stop. Önceden tamponun önünde yüzen 1.1 m'lik beyaz disk ve gövdenin içinde kırmızı top vardı.
      const wid = Math.min(sz.x, sz.z);
      this.head = w.light({ x: this.x, y: this.y + 0.95, z: this.z, kind: this.kind, range: 14, angle: 0.24, color: 0xfff0c8, intensity: 60, volume: 0.1, glow: false, harmBoy: false, burnShadow: false, scareHound: false });
      const tex = w._glowTex || (w._glowTex = glowTex());
      const mk = (c, sc, op) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op, fog: false })); s.scale.setScalar(sc); w.scene.add(s); return s; };
      this.lamps = [-1, 1].map(sd => ({ dz: sd * wid * 0.36, core: mk(0xfff6e0, 0.16, 1), halo: mk(0xffe6b8, 0.55, 0.35) }));
      this.stops = [-1, 1].map(sd => ({ dz: sd * wid * 0.38, s: mk(0xff2a10, 0.2, 0.75) }));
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
      const half = this.len * 0.5;
      this.head.x = this.x + this.facing * (half + 0.02); this.head.y = this.y + 0.95; this.head.z = this.z + Math.abs(this.lamps[1].dz); // huzme kameraya yakın farın camından çıkar
      this.head.dir = this.facing > 0 ? -0.06 : Math.PI + 0.06;
      const on = this.head.on ? 1 : 0;
      for (const l of this.lamps) {
        for (const s of [l.core, l.halo]) s.position.set(this.x + this.facing * (half + 0.03), this.y + 0.95, this.z + l.dz);
        l.core.material.opacity = on; l.halo.material.opacity = 0.35 * on;
      }
      for (const t of this.stops) { t.s.position.set(this.x - this.facing * (half + 0.03), this.y + 0.85, this.z + t.dz); t.s.material.opacity = 0.75 * on; }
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
  dispose() { this._eng?.stop(0.5); if (this.head) { this.head.on = false; for (const l of this.lamps) { l.core.parent?.remove(l.core); l.halo.parent?.remove(l.halo); } for (const t of this.stops) t.s.parent?.remove(t.s); } this.mesh.parent?.remove(this.mesh); }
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
    this.scarf = makeScarf(1.25);
    this.scarf.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive.set(0xff7a18); o.material.emissiveIntensity = 1.4; o.castShadow = false; } });
    if (!this.attach('neck', this.scarf)) this.scarf = null;
    this.play('idle', { timeScale: 0.6 });
  }
  set fade(v) { this.mat.userData.u.dissolve.value = v; if (this.scarf) this.scarf.visible = v < 0.85; }
  get fade() { return this.mat.userData.u.dissolve.value; }
  update(dt, w) {
    super.update(dt);
    if (this.scarf) { const t = w.time; for (const [i, tl] of this.scarf.userData.tails.entries()) tl.rotation.x = 0.4 + Math.sin(t * 1.7 + i) * 0.18; }
  }
}

// Film perdesi: görüntüyü değiştirilebilir, titreyen ışıklı düzlem
export function filmScreen(w, x, y, z, wd, ht) {
  const m = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), m);
  mesh.position.set(x, y, z); w.scene.add(mesh);
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(wd + 0.16, ht + 0.16), new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 0.9 }));
  frame.position.set(x, y, z - 0.02); w.scene.add(frame);
  const S = { mesh, on: false, k: 1, blankV: 0.5 };
  S.show = (name) => { const t = image(name); m.map = t; m.needsUpdate = true; m.color.setScalar(t ? 0.9 : 0.1); };
  S.blank = (v = 0.5) => { m.map = null; m.needsUpdate = true; S.blankV = v; m.color.setScalar(v); };
  w.updaters.push((dt, ww) => { if (!S.on) return; const t = ww.time, f = 0.86 + 0.05 * Math.sin(t * 23) * Math.sin(t * 7.1) - 0.2 * Math.max(0, Math.sin(t * 0.9) * Math.sin(t * 3.7) - 0.75) * 4;  /* projektör titremesi: zamana bağlı, kare hızından bağımsız */ m.color.setScalar((m.map ? 0.78 : S.blankV) * f * S.k); });
  return S;
}
