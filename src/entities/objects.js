// Etkileşimli nesneler: kutu, kol, kapı, basınç plakası, fotoğraf parçası, kavanoz.
import * as THREE from 'three';
import { Solid, moveBody, boxFree, overlap } from '../engine/physics.js';
import { instance } from '../engine/assets.js';
import { makeInkMaterial } from '../engine/fx.js';
import { pbrMaterial, worldUV, hasPBR } from '../engine/pbr.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Gerçek ahşap sandık: tahta gövde, koyu çıta çerçeve, ön/arka çapraz destek, demir köşe sacları.
// Taban ortası orijinde. Dokular yerel UV ile (sandık hareket ettikçe doku kaymaz).
let _crateMats = null;
function makeWoodCrate(w, h, d = 1.0) {
  _crateMats ||= {
    body: pbrMaterial('crate', '#6a5538'), frame: pbrMaterial('wood', '#4a3a29'), iron: pbrMaterial('metal', '#2e2c2a'),
  };
  for (const m of Object.values(_crateMats)) { m.emissive = new THREE.Color(0x3a2e22); m.emissiveMap = m.map; m.emissiveIntensity = 0.35; }
  const M = _crateMats, g = new THREE.Group(), t = Math.min(0.085, w * 0.1, h * 0.1);
  const add = (geo, mat, x, y, z, tile, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.z = rz; worldUV(geo, tile, { x: x * 3.1, y: y * 2.3, z: 0 }); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const rb = (a, b, c, r = 0.012) => new RoundedBoxGeometry(a, b, c, 2, Math.min(r, a / 3, b / 3, c / 3));
  // gövde: yatay tahtalar (doku dikey tahtalı → UV döndürülür)
  const body = rb(w - t * 0.6, h - t * 0.6, d - t * 0.6, 0.01);
  add(body, M.body, 0, h / 2, 0, 0.9);
  { const uv = body.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, v, u); } }
  // 12 kenar çıtası
  for (const sy of [t / 2, h - t / 2]) for (const sz of [-d / 2 + t / 2, d / 2 - t / 2]) add(rb(w, t, t), M.frame, 0, sy, sz, 1.4);
  for (const sx of [-w / 2 + t / 2, w / 2 - t / 2]) for (const sz of [-d / 2 + t / 2, d / 2 - t / 2]) add(rb(t, h - 2 * t, t), M.frame, sx, h / 2, sz, 1.4);
  for (const sx of [-w / 2 + t / 2, w / 2 - t / 2]) for (const sy of [t / 2, h - t / 2]) add(rb(t, t, d - 2 * t), M.frame, sx, sy, 0, 1.4);
  // ön ve arka yüzde çapraz destek
  const iw = w - 2 * t, ih = h - 2 * t, L = Math.hypot(iw, ih), ang = Math.atan2(ih, iw);
  for (const sz of [d / 2 - t * 0.35, -d / 2 + t * 0.35]) add(rb(L - t * 0.5, t * 0.85, t * 0.5), M.frame, 0, h / 2, sz, 1.4, sz > 0 ? ang : -ang);
  // demir köşe sacları (8 köşe, öne/yana bakan L parçalar)
  const c = t * 1.9, th = 0.012;
  for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - c / 2 + th), y = sy ? h - c / 2 + th : c / 2 - th, z = sz * (d / 2 + th / 2);
    add(new THREE.BoxGeometry(c, c, th), M.iron, x, y, z, 0.6);
    add(new THREE.BoxGeometry(th, c, c), M.iron, sx * (w / 2 + th / 2), y, sz * (d / 2 - c / 2 + th), 0.6);
  }
  g.userData.size = new THREE.Vector3(w, h, d);
  return g;
}

// ---- İtilebilir kutu (ışığı engeller) ----
export class Crate {
  constructor(x, y, { w = 1.0, h = 0.95, model = 'crate', mat = 'wood' } = {}) {
    this.isCrate = true;
    this.solid = new Solid(x - w / 2, y, w, h, { mat, dynamic: true, climb: true });
    this.vy = 0; this.w = w; this.h = h; this.model = model;
    this._scrapeT = 0;
  }
  get x() { return this.solid.x + this.w / 2; }
  get y() { return this.solid.y; }
  init(world) {
    world.solids.push(this.solid);
    if (this.model === 'crate' && hasPBR('crate')) this.mesh = makeWoodCrate(this.w, this.h, 1.0);
    else {
      this.mesh = instance(this.model, { height: this.h, glow: 0x8a7458, glowI: 0.3 }); // itilebilir kutu karanlıkta seçilsin
      const sz = this.mesh.userData.size;
      this.mesh.scale.x = this.w / Math.max(0.01, sz.x);
      this.mesh.scale.z = 1.0 / Math.max(0.01, sz.z);
    }
    world.scene.add(this.mesh);
    this.sync();
  }
  sync() { this.mesh.position.set(this.x, this.y, 0); }
  // Sürüklenen mesafe kadar taşı; gerçekten hareket edilen mesafeyi döndürür
  tryMove(dx) {
    const w = this.world;
    const s = this.solid;
    const body = { x: this.x, y: this.y, w: this.w, h: this.h - 0.02 };
    const others = w.solids.filter(o => o !== s);
    const before = body.x;
    moveBody(body, dx, 0, others);
    const moved = body.x - before;
    s.x = body.x - this.w / 2;
    if (Math.abs(moved) > 0.001) {
      this._scrapeT = 0.15;
      if (!this._scrape) this._scrape = w.audio.loop('crate_scrape', { x: this.x, y: this.y });
    }
    return moved;
  }
  update(dt, w) {
    const s = this.solid;
    // yerçekimi
    this.vy = Math.max(-15, this.vy - 19 * dt);
    const body = { x: this.x, y: s.y, w: this.w, h: this.h };
    const r = moveBody(body, 0, this.vy * dt, w.solids.filter(o => o !== s));
    if (r.ground) { if (this.vy < -4) { w.audio.sfx('thud', { x: this.x, y: body.y, gain: Math.min(1, -this.vy / 10) }); w.camera.shake(0.08, 0.2); } this.vy = 0; }
    s.y = body.y;
    if (this._scrape) {
      this._scrapeT -= dt;
      this._scrape.setPos(this.x, this.y); this._scrape.setParam('speed', this._scrapeT > 0 ? 1 : 0);
      if (this._scrapeT < -0.5) { this._scrape.stop(0.3); this._scrape = null; }
    }
    this.sync();
  }
  dispose() { this._scrape?.stop(0.1); }
}

// ---- Kol: çocuk, gölge veya ele geçirilmiş işçi çekebilir ----
export class Lever {
  constructor(x, y, { onPull, once = true, by = ['boy', 'shadow', 'worker'], wall = true } = {}) {
    this.x = x; this.y = y; this.onPull = onPull; this.once = once; this.by = by; this.on = false;
    this.reach = 0.8; this.wall = wall;
  }
  init(w) {
    this.mesh = instance('lever', { height: 0.8 });
    this.mesh.position.set(this.x, this.y + 0.4, -0.25);
    w.scene.add(this.mesh);
    this.handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), new THREE.MeshStandardMaterial({ color: 0x6b1a12, roughness: 0.5 }));
    this.handle.geometry.translate(0, 0.25, 0);
    this.handle.position.set(this.x, this.y + 0.75, -0.05); this.handle.rotation.z = 0.6;
    w.scene.add(this.handle);
  }
  canInteract(who) { return !(this.once && this.on) && this.by.includes(who.kindName || 'boy'); }
  interact(who, w) {
    if (this.once && this.on) return;
    this.on = !this.on;
    w.audio.sfx('lever', { x: this.x, y: this.y });
    who.play && who.play('pull', { loop: false, fade: 0.1, timeScale: 2.5, startAt: 0.3 }); who._actLock = 0.6;
    w.tween(this.handle.rotation, 'z', this.on ? -0.6 : 0.6, 0.35, 'out');
    this.onPull && this.onPull(this.on, w, who);
  }
}

// ---- Kapı (yukarı kayan) ----
export class Door {
  constructor(x, y, { w = 0.35, h = 2.6, mat = 'metal', open = false, heavy = false, model = null, sound = null } = {}) {
    this.solid = new Solid(x - w / 2, y, w, h, { mat, climb: false });
    this.x = x; this.y = y; this.w = w; this.h = h; this.isOpen = open; this.heavy = heavy; this.modelName = model;
    this.sound = sound || (heavy ? 'gate_heavy' : 'door_open');
  }
  init(w) {
    w.solids.push(this.solid);
    if (this.modelName === 'gate') {
      // demir parmaklık kapı: yolu ENİNE keser (çubuklar z boyunca dizili). Kameradan bakınca perspektifle açılan
      // gerçek bir parmaklık okunur; eski model kameraya dönük 3 m'lik kara bir pano gibi duruyordu.
      const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.55, metalness: 0.7 });
      const bar = new THREE.CylinderGeometry(0.022, 0.022, this.h - 0.1, 6); bar.translate(0, (this.h - 0.1) / 2 + 0.05, 0);
      for (let z = -1.6; z <= 1.21; z += 0.16) { const b = new THREE.Mesh(bar, m); b.position.z = z; b.castShadow = true; g.add(b); }
      for (const y of [0.12, this.h * 0.55, this.h - 0.08]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 2.9), m); r.position.set(0, y, -0.2); r.castShadow = true; g.add(r); }
      for (const z of [-1.7, 1.3]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, this.h + 0.1, 0.12), m); p.position.set(0, (this.h + 0.1) / 2, z); g.add(p); }
      this.mesh = g; this.mesh.position.set(this.x, this.y, 0);
    } else if (this.modelName) { this.mesh = instance(this.modelName, { height: this.h }); this.mesh.position.set(this.x, this.y, -0.2); }
    else {
      this.mesh = new THREE.Mesh(new THREE.BoxGeometry(this.w, this.h, 2.5), w.mat('metal', '#3d4248', [1, 2]));
      this.mesh.geometry.translate(0, this.h / 2, 0);
      this.mesh.position.set(this.x, this.y, -0.4); this.mesh.castShadow = true;
    }
    w.scene.add(this.mesh);
    this.offset = this.isOpen ? this.h - 0.2 : 0;
    this.solid.enabled = !this.isOpen;
    this.sync();
  }
  sync() { this.mesh.position.y = this.y + this.offset; }
  open(w, instant = false) {
    if (this.isOpen) return; this.isOpen = true;
    if (instant) { this.offset = this.h - 0.2; this.solid.enabled = false; this.sync(); return; }
    w.audio.sfx(this.sound, { x: this.x, y: this.y, gain: this.sound === 'gate_heavy' && !this.heavy ? 0.6 : 1 });
    w.tween(this, 'offset', this.h - 0.2, this.heavy ? 2.2 : 1.0);
  }
  close(w, instant = false) {
    if (!this.isOpen) return; this.isOpen = false;
    this.solid.enabled = true;
    if (instant) { this.offset = 0; this.sync(); return; }
    w.audio.sfx('door_slam', { x: this.x, y: this.y });
    w.tween(this, 'offset', 0, 0.25, 'in').then(() => { w.camera.shake(0.25, 0.3); });
  }
  update() {
    // açılırken gövde yeterince kalkınca geçilebilir (dünya zamanı ile)
    if (this.isOpen && this.solid.enabled && this.offset > Math.min(1.6, this.h * 0.45)) this.solid.enabled = false;
    this.sync();
  }
}

// ---- Basınç plakası ----
export class Plate {
  constructor(x, y, { w = 1.0, onChange } = {}) { this.x = x; this.y = y; this.w = w; this.onChange = onChange; this.down = false; }
  init(w) {
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(this.w, 0.08, 1.2), new THREE.MeshStandardMaterial({ color: 0x5a4a32, roughness: 0.6, metalness: 0.5 }));
    this.mesh.position.set(this.x, this.y + 0.04, 0); this.mesh.receiveShadow = true; w.scene.add(this.mesh);
  }
  update(dt, w) {
    const zone = { x: this.x - this.w / 2, y: this.y, w: this.w, h: 0.3 };
    let pressed = false;
    for (const e of w.entities) {
      if (e.removed || e.dead) continue;
      if (e.isCrate) { if (overlap(zone, e.solid)) pressed = true; continue; }
      if (e.heavy === false) continue;
      if (e.kindName === 'boy' || e.kindName === 'worker') {
        if (overlap(zone, { x: e.x - e.w / 2, y: e.y, w: e.w, h: 0.4 })) pressed = true;
      }
    }
    if (pressed !== this.down) {
      this.down = pressed;
      w.audio.sfx('metal_clank', { x: this.x, y: this.y, gain: 0.7 });
      this.mesh.position.y = this.y + (pressed ? 0.0 : 0.04);
      this.onChange && this.onChange(pressed, w);
    }
  }
}

// ---- Fotoğraf parçası (gizli toplanabilir) ----
export class PhotoPiece {
  constructor(x, y, index) { this.x = x; this.y = y; this.index = index; this.reach = 0.8; }
  init(w) {
    if (w.game.save.photos.includes(this.index)) { this.removed = true; return; }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.16), new THREE.MeshStandardMaterial({ color: 0xc9b48a, emissive: 0x5a3a10, emissiveIntensity: 0.5, roughness: 0.9, side: THREE.DoubleSide }));
    m.position.set(this.x, this.y + 0.06, 0.15); m.rotation.x = -1.2; m.rotation.z = this.index;
    this.mesh = m; w.scene.add(m);
    this.glow = w.light({ x: this.x, y: this.y + 0.3, kind: 'soft', point: true, color: 0xffb060, intensity: 0.35, range: 0.9, glow: false, volume: false });
  }
  canInteract(who) { return (who.kindName || 'boy') === 'boy'; }
  interact(who, w) {
    if (this.removed) return;
    this.removed = true;
    who.play('pickup', { loop: false, fade: 0.1, timeScale: 2.2, startAt: 0.3 }); who._actLock = 0.6;
    w.audio.sfx('photo_piece', { x: this.x, y: this.y });
    w.burst.emit(this.x, this.y + 0.2, 0.2, 20, { color: 0xffc070, speed: 0.8, up: 1.5, life: 1.2, gravity: 0.4 });
    w.scene.remove(this.mesh); this.glow.on = false;
    w.game.collectPhoto(this.index);
  }
  update(dt, w) { if (this.mesh && !this.removed) this.mesh.position.y = this.y + 0.06 + Math.sin(w.time * 2 + this.index) * 0.01; }
}

// ---- Cam kavanoz (içinde gölge çırpınan) ----
export class Jar {
  constructor(x, y, z = 0, { ribbon = false, height = 0.55, glow = 0x4a7cff, light = true } = {}) { this.x = x; this.y = y; this.z = z; this.ribbon = ribbon; this.height = height; this.glowColor = glow; this.useLight = light; }
  init(w) {
    this.group = new THREE.Group();
    const shell = instance('jar', { height: this.height });
    shell.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshStandardMaterial({ color: 0x8fa6b8, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.35, depthWrite: false }); o.castShadow = false; o.renderOrder = 6; } });
    this.group.add(shell);
    // içte çırpınan mürekkep
    const ink = makeInkMaterial({ opacity: 0.95, wobble: 0.06, glow: this.glowColor, glowAmt: 0.25 });
    this.inkMat = ink;
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(this.height * 0.2, 2), ink);
    blob.position.y = this.height * 0.45; blob.scale.set(1, 1.6, 0.7);
    this.blob = blob; this.group.add(blob);
    if (this.ribbon) {
      const rb = new THREE.Mesh(new THREE.TorusGeometry(this.height * 0.06, this.height * 0.02, 6, 12), ink);
      rb.position.set(this.height * 0.08, this.height * 0.68, 0); this.blob2 = rb; this.group.add(rb);
    }
    if (this.useLight) this.glowL = w.light({ x: this.x, y: this.y + this.height * 0.5, z: this.z + 0.2, point: true, kind: 'soft', color: this.glowColor, intensity: 0.6, range: 1.2, glow: false, volume: false, burnShadow: false, scareHound: false });
    this.group.position.set(this.x, this.y, this.z);
    w.scene.add(this.group);
  }
  update(dt, w) {
    const t = w.time + this.x * 3;
    this.blob.rotation.y = Math.sin(t * 2) * 0.6;
    this.blob.position.x = Math.sin(t * 5.3) * this.height * 0.04;
    this.blob.scale.y = 1.6 + Math.sin(t * 7) * 0.15;
    if (this.blob2) { this.blob2.position.x = this.height * 0.08 + Math.sin(t * 5.3) * this.height * 0.04; }
    this.group.position.set(this.x, this.y, this.z);
    if (this.glowL) { this.glowL.x = this.x; this.glowL.y = this.y + this.height * 0.5; this.glowL.z = this.z + 0.2; this.glowL.on = this.group.visible; }
  }
  dispose() { this.group?.parent?.remove(this.group); if (this.glowL) this.glowL.on = false; }
}
