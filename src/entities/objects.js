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
  constructor(x, y, { w = 1.0, h = 0.95, model = 'crate', mat = 'wood', fill } = {}) {
    this.isCrate = true; this.fill = fill; // fill: { color, intensity } ortam dolgusu; verilmezse üstünde durduğu bloğunkine uyar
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
    this._applyFill(world);
    world.scene.add(this.mesh);
    this.sync();
  }
  // Çevresi kendi kendine aydınlanan bloklarla kurulmuşsa (kasaba çatıları) kutu da aynı ortam dolgusunu alsın:
  // yoksa iyi aydınlanmış tuğlaların yanında özelliksiz kara bir küp (görüntüde bir delik) gibi duruyordu.
  _applyFill(world) {
    let f = this.fill;
    if (f === undefined) {
      const s = this.solid, base = world.solids.find(o => o !== s && o.mesh?.material?.emissive && o.x < s.x + s.w && o.x + o.w > s.x && Math.abs(o.y + o.h - s.y) < 0.12);
      const m = base?.mesh.material;
      if (m && m.emissiveIntensity > 0.3 && m.emissive.getHex() !== 0) f = { color: m.emissive.getHex(), intensity: m.emissiveIntensity };
    }
    if (!f) return;
    const done = new Map();
    this.mesh.traverse(o => {
      if (!o.isMesh || !o.material?.emissive) return;
      let c = done.get(o.material);
      if (!c) { c = o.material.clone(); c.emissive = new THREE.Color(f.color); c.emissiveMap = c.map || null; c.emissiveIntensity = (f.intensity ?? 1) * 0.85; done.set(o.material, c); }
      o.material = c;
    });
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
      if (!this._scrape) { w.audio.sfx('crate_push_start', { x: this.x, y: this.y, gain: 0.8 }); this._scrape = w.audio.loop('crate_scrape', { x: this.x, y: this.y }); }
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
    // koyu metal duvar plakası (vidalı), ortada pim yuvası ve yay biçimli kanal; çelik sap, ucunda siyah topuz.
    // Önceden yeşil bir pano üstünde kırmızı çapraz çubuk "girilmez" levhası gibi okunuyordu.
    const M = w._leverMats ||= {
      plate: new THREE.MeshStandardMaterial({ color: 0x34373a, roughness: 0.5, metalness: 0.75, emissive: 0x15171a, emissiveIntensity: 1 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x0e0f10, roughness: 0.8, metalness: 0.3 }),
      steel: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.3, metalness: 0.9, emissive: 0x2a2d30, emissiveIntensity: 1 }),
      knob: new THREE.MeshStandardMaterial({ color: 0x1b1a19, roughness: 0.35, metalness: 0.2, emissive: 0x0c0b0a, emissiveIntensity: 1 }),
    };
    const g = new THREE.Group();
    const plate = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.6, 0.05, 2, 0.02), M.plate); plate.position.y = 0.42; g.add(plate);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 8), M.steel); b.rotation.x = Math.PI / 2; b.position.set(sx * 0.13, 0.42 + sy * 0.25, 0.03); g.add(b); }
    const slot = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.016, 4, 20, 1.5), M.dark); slot.rotation.z = Math.PI / 2 - 0.75; slot.position.set(0, 0.32, 0.027); g.add(slot);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.05, 14), M.steel); hub.rotation.x = Math.PI / 2; hub.position.set(0, 0.32, 0.05); g.add(hub);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.mesh = g; this.mesh.position.set(this.x, this.y, -0.25);
    w.scene.add(this.mesh);
    // sap: pim noktasında döner (tween rotation.z), ucunda topuz
    this.handle = new THREE.Group();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.42, 10), M.steel); rod.position.y = 0.21; this.handle.add(rod);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), M.knob); knob.position.y = 0.44; knob.scale.set(1, 1.15, 1); this.handle.add(knob);
    this.handle.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.handle.position.set(this.x, this.y + 0.32, -0.17); this.handle.rotation.z = 0.6;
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
    // okunur bir basınç plakası: zemine oturan sarı-siyah uyarı çerçevesi, içinde hafif yükseltilmiş, pahlı, açık renkli
    // tırtıllı çelik plaka; ön kenarında parlak bir vurgu. Önceden 8 cm'lik koyu kahve bir kutuydu: loşta kara bir çukur gibi.
    const M = w._plateMats ||= {
      frame: new THREE.MeshStandardMaterial({ color: 0x8c6a1e, roughness: 0.6, metalness: 0.4, emissive: 0x2a1e08, emissiveIntensity: 1 }),
      stripe: new THREE.MeshStandardMaterial({ color: 0x141312, roughness: 0.7, metalness: 0.3 }),
      plate: new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 0.35, metalness: 0.7, emissive: 0x2e2c28, emissiveIntensity: 1 }),
      ridge: new THREE.MeshStandardMaterial({ color: 0xb8b4aa, roughness: 0.3, metalness: 0.8, emissive: 0x34322e, emissiveIntensity: 1 }),
      hi: new THREE.MeshBasicMaterial({ color: 0xd8d4c8, transparent: true, opacity: 0.55, fog: true }),
    };
    const W = this.w, D = 1.1;
    this.base = new THREE.Group();
    const frame = new THREE.Mesh(new RoundedBoxGeometry(W + 0.2, 0.05, D + 0.12, 2, 0.015), M.frame); frame.position.y = 0.025; this.base.add(frame);
    for (let i = 0; i < 5; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.052, 0.035), M.stripe); st.position.set(-W / 2 + (i + 0.5) * W / 5, 0.026, D / 2 + 0.035); st.rotation.y = 0.6; this.base.add(st); }
    this.base.position.set(this.x, this.y, 0); this.base.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); w.scene.add(this.base);
    this.mesh = new THREE.Group();
    const top = new THREE.Mesh(new RoundedBoxGeometry(W, 0.07, D, 3, 0.025), M.plate); top.position.y = 0.035; top.receiveShadow = true; this.mesh.add(top);
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(W * 0.8, 0.012, 0.035), M.ridge); r.position.set(0, 0.073, -D * 0.36 + i * D * 0.24); this.mesh.add(r); }
    const hi = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, 0.008, 0.012), M.hi); hi.position.set(0, 0.068, D / 2 - 0.015); this.mesh.add(hi);
    this.mesh.position.set(this.x, this.y + 0.04, 0); w.scene.add(this.mesh);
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
      this.mesh.position.y = this.y + (pressed ? 0.0 : 0.04); // basılınca çerçeveyle aynı hizaya iner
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
// Cam gibi okunsun: neredeyse saydam gövde, kenarlarda (fresnel) ince parıltı, önde iki dikey cam yansıması, metal
// kapak. İçteki ışık çevreye taşmaz: camın arka iç yüzünde loş, sıcak bir parıltı (iç zemin) yanar; koyu mürekkep figürü
// onun önünde siluet olarak okunur (fener / sarkan lamba gibi değil). Kurdeleli kavanozda (kız kardeş) figür camı
// elleriyle iten, iki yandan örgülü saçlı küçük bir kız; boynunda kırmızı kurdele ve kâğıt etiket.
// glowing: false ise hiç ışık/parıltı yok. Mürekkep çözülünce (dissolve) ya da figür gizlenince parıltı da söner.
// inner: iç parıltı gücü, rim: kenar parıltısı, shine: ön cam yansıması (uzak kadrajda camın şekli okunsun diye artırılır).
function jarMats(w) {
  return w._jarMats ||= { // bölüm başına (World.dispose eski bölümün malzemelerini serbest bırakır)
    glass: new THREE.MeshStandardMaterial({ color: 0x5c6a76, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false }), // koyu cam: içteki ışık camı fener gibi aydınlatmasın
    // cam kenarı: bakış açısına göre (fresnel) parlayan ince çizgi; camın silueti okunur, gövdesi saydam kalır
    rim: new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(0xcfe0ee) }, k: { value: 0.32 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 c; uniform float k; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0); gl_FragColor = vec4(c * f * k, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }),
    // camın arka iç yüzündeki loş parıltı: ortada en parlak, kenarlara ve uçlara doğru söner (toplamalı, derinlik yazmaz)
    inner: new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(0xffa040) }, k: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 c; uniform float k; varying vec2 vUv; void main(){ float v = smoothstep(0.0, 0.3, vUv.y) * (1.0 - smoothstep(0.6, 1.0, vUv.y)); float h = sin(vUv.x * 3.14159); gl_FragColor = vec4(c * k * v * (0.35 + 0.65 * h * h), 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }),
    // ön camdaki dikey yansıma şeridi: ortada dolgun, uçlara doğru incelip söner
    shine: new THREE.ShaderMaterial({
      uniforms: { k: { value: 0.35 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float k; varying vec2 vUv; void main(){ float v = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y)); float h = 1.0 - abs(vUv.x * 2.0 - 1.0); gl_FragColor = vec4(vec3(0.85, 0.92, 1.0) * k * v * h, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }),
    lid: new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: 0.45, metalness: 0.75, emissive: 0x15130f, emissiveIntensity: 1 }),
    ribbon: new THREE.MeshStandardMaterial({ color: 0xb0281f, roughness: 0.7, emissive: 0x3c0705, emissiveIntensity: 1 }),
    label: new THREE.MeshStandardMaterial({ color: 0xe2d6b8, roughness: 0.9, emissive: 0x2c261a, emissiveIntensity: 1, side: THREE.DoubleSide }),
  };
}
// kavanozdaki kız kardeşin gölgesi: kameraya dönük ayakta duran küçük bir kız. Önden siluet okunsun diye: iri baş, iki
// yana çıkan örgülü saç (kuyruklar), saç tokası, omuzdan genişleyen elbise, ince bacaklar; avuçları ön cama bastırılmış
// (dirsekler aşağıda, eller omuz hizasında). Ölçüler cam yarıçapı R'ye göre: dar kavanoza sığar, camdan taşmaz.
function girlShadow(ink, H, R) {
  const g = new THREE.Group(), u = R; // u: ölçü birimi (dar kavanoz: H ≈ 6R)
  const geo = new THREE.IcosahedronGeometry(1, 3), cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  const ball = (x, y, z, r, sx = 1, sy = 1, sz = 1, par = g) => { const m = new THREE.Mesh(geo, ink); m.position.set(x, y, z); m.scale.set(r * sx, r * sy, r * sz); par.add(m); return m; };
  const limb = (a, b, r, par = g) => { // a→b arası silindir (kol/bacak)
    const m = new THREE.Mesh(cyl, ink), d = new THREE.Vector3().subVectors(b, a), L = d.length();
    m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(r, L, r); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); par.add(m); return m;
  };
  const top = Math.min(H * 0.67, u * 4.0); // başın tepesi kurdelenin ve etiketin altında kalır
  const hr = u * 0.41, yh = top - hr, yS = yh - hr * 1.3; // baş yarıçapı, baş merkezi, omuz hizası
  ball(0, yh, 0, hr, 1, 1.04, 0.95);                                   // baş
  ball(0, yh + hr * 0.08, -hr * 0.1, hr * 1.07, 1.02, 1, 0.95);        // saç (başın üstünü ve arkasını örter)
  for (const sd of [-1, 1]) {                                          // iki yana yukarı çıkıp aşağı kıvrılan örgüler (kuyruklar)
    ball(sd * hr * 0.95, yh + hr * 0.45, -hr * 0.1, hr * 0.27);
    ball(sd * hr * 1.28, yh + hr * 0.55, -hr * 0.1, hr * 0.26, 1.1, 0.95, 0.9);
    ball(sd * hr * 1.55, yh + hr * 0.38, -hr * 0.1, hr * 0.22, 1, 1.1, 0.9);
    ball(sd * hr * 1.66, yh + hr * 0.08, -hr * 0.1, hr * 0.16, 0.9, 1.3, 0.9);
  }
  ball(hr * 0.45, yh + hr * 0.92, 0, hr * 0.2, 1.5, 0.8, 0.6);          // saç tokası (fiyonk)
  limb(new THREE.Vector3(0, yS - hr * 0.1, 0), new THREE.Vector3(0, yh - hr * 0.7, 0), hr * 0.26); // boyun
  // elbise: omuzdan eteğe genişleyen koni + kabarık kollar
  const dressTop = yS + hr * 0.1, dressBot = u * 1.55;
  const dress = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.62, u * 0.74, dressTop - dressBot, 14), ink); dress.position.y = (dressTop + dressBot) / 2; dress.scale.z = 0.7; g.add(dress);
  ball(0, dressBot + hr * 0.05, 0, u * 0.74, 1, 0.12, 0.7);              // etek ucu yuvarlak
  const hands = [];
  for (const sd of [-1, 1]) {
    ball(sd * hr * 0.7, yS, 0, hr * 0.33, 1, 0.9, 0.9);                  // kabarık kol
    limb(new THREE.Vector3(sd * u * 0.22, u * 0.42, 0), new THREE.Vector3(sd * u * 0.2, dressBot + hr * 0.2, 0), u * 0.085); // bacak
    ball(sd * u * 0.26, u * 0.45, u * 0.06, u * 0.13, 1.25, 0.7, 1.4);   // ayakkabı
    // kol: omuzdan aşağı-dışa dirseğe, oradan yukarı ön cama; avuç camda düz (parmaklar açık)
    const sh = new THREE.Vector3(sd * hr * 0.78, yS - hr * 0.1, 0), el = new THREE.Vector3(sd * u * 0.66, yS - hr * 1.5, u * 0.3);
    const hand = new THREE.Group(); hand.position.set(sd * u * 0.64, yS - hr * 0.45, u * 0.74); g.add(hand);
    limb(sh, el, u * 0.075); limb(el, hand.position.clone().add(new THREE.Vector3(0, -hr * 0.2, -u * 0.05)), u * 0.07);
    ball(0, 0, 0, hr * 0.3, 0.95, 1.05, 0.35, hand);                      // avuç
    for (let i = 0; i < 4; i++) { const a = sd * (-0.5 + i * 0.32); const f = ball(Math.sin(a) * hr * 0.34, Math.cos(a) * hr * 0.36, 0, hr * 0.085, 1, 2.0, 0.7, hand); f.rotation.z = -a; } // parmaklar
    ball(-sd * hr * 0.3, -hr * 0.12, 0, hr * 0.09, 1, 1.8, 0.7, hand).rotation.z = sd * 1.0; // başparmak
    hands.push(hand);
  }
  g.userData.hands = hands;
  return g;
}
export class Jar {
  constructor(x, y, z = 0, { ribbon = false, height = 0.55, glow = 0x4a7cff, light = true, glowing = true, inner = 0.4, rim = 0.32, shine = 0.3 } = {}) {
    this.x = x; this.y = y; this.z = z; this.ribbon = ribbon; this.height = height; this.glowColor = glow; this.glowing = glowing; this.useLight = light && glowing;
    this.inner = glowing ? inner : 0; this.rimK = rim; this.shineK = shine;
  }
  init(w) {
    const H = this.height, M = jarMats(w);
    this.group = new THREE.Group();
    const shell = instance('jar', { height: H });
    shell.traverse(o => { if (o.isMesh) { o.material = M.glass; o.castShadow = false; o.renderOrder = 6; } });
    this.group.add(shell);
    const sz = shell.userData.size || new THREE.Vector3(H * 0.5, H, H * 0.5);
    const R = Math.min(sz.x, sz.z) / 2; this.R = R;
    // cam kenar parıltısı (fresnel) + metal kapak
    const rimM = M.rim.clone(); rimM.uniforms.k.value = this.rimK; this.rimMat = rimM;
    const rims = []; shell.traverse(o => { if (o.isMesh) rims.push(o); });
    for (const o of rims) { const m = new THREE.Mesh(o.geometry, rimM); m.renderOrder = 7; o.add(m); }
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.78, R * 0.8, H * 0.07, 18), M.lid); lid.position.y = H * 0.965; this.group.add(lid);
    // camın arka iç yüzünde loş parıltı (figür önünde siluet okunur; çevreyi aydınlatmaz)
    if (this.inner > 0) {
      const im = M.inner.clone(); im.uniforms.c.value = new THREE.Color(this.glowColor); this.innerMat = im;
      const back = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.88, R * 0.88, H * 0.86, 20, 1, true, Math.PI / 2, Math.PI), im);
      back.position.y = H * 0.46; back.renderOrder = 5; this.group.add(back);
    }
    // ön camda iki dikey yansıma şeridi (camın yüzeyi okunsun)
    if (this.shineK > 0) {
      const sm = M.shine.clone(); sm.uniforms.k.value = this.shineK; this.shineMat = sm;
      for (const [ax, wd, hh] of [[-0.55, 0.16, 0.7], [0.62, 0.08, 0.45]]) {
        const st = new THREE.Mesh(new THREE.PlaneGeometry(R * wd * 2, H * hh), sm);
        st.position.set(R * ax, H * (ax < 0 ? 0.47 : 0.55), Math.sqrt(1 - ax * ax) * R * 1.01); st.rotation.y = Math.asin(ax); st.renderOrder = 8; this.group.add(st);
      }
    }
    // içteki mürekkep figürü
    const ink = makeInkMaterial({ opacity: 0.97, wobble: this.ribbon ? 0.006 : 0.03, glow: this.glowColor, glowAmt: this.glowing ? 0.02 : 0 });
    this.inkMat = ink; this._glowAmt = this.glowing ? 0.02 : 0;
    const fig = new THREE.Group(), r = R * 0.8;
    const part = (rad, x, y, z, sx, sy, sz2, par = fig) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 2), ink); m.position.set(x, y, z); m.scale.set(sx, sy, sz2); par.add(m); return m; };
    if (this.ribbon) {
      // kurdeleli kavanozda kız kardeşin gölgesi: avuçlarını cama dayamış küçük bir kız
      const girl = girlShadow(ink, H, R); fig.add(girl); this.hands = girl.userData.hands; this.sisFig = true;
    } else {
      // iki büklüm oturan gövde, eğik baş, dizler; camı iten iki el
      part(r * 0.8, -r * 0.05, H * 0.3, -r * 0.05, 1, 1.55, 0.9);          // sırt / gövde
      part(r * 0.55, r * 0.15, H * 0.56, r * 0.08, 1, 1.0, 1);              // öne eğik baş
      part(r * 0.5, r * 0.3, H * 0.16, r * 0.25, 1.1, 0.95, 0.9);          // dizler
    }
    this.blob = fig; this.group.add(fig);
    const hands = new THREE.Group();
    if (!this.sisFig) for (const sd of [-1, 1]) part(r * 0.2, sd * r * 0.5, H * 0.52 + sd * H * 0.02, R * 0.62, 0.8, 1.5, 0.5, hands); // cama bastırılan avuçlar
    this.blob2 = hands; this.group.add(hands);
    if (this.ribbon) {
      // boyunda kurdele + fiyonk + kâğıt etiket
      const rb = new THREE.Group(); rb.position.y = H * 0.86;
      const band = new THREE.Mesh(new THREE.TorusGeometry(R * 0.86, H * 0.018, 6, 28), M.ribbon); band.rotation.x = Math.PI / 2; band.scale.z = 1.6; rb.add(band);
      for (const sd of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(H * 0.045, H * 0.014, 6, 12), M.ribbon); loop.scale.set(1.25, 0.75, 1);
        loop.position.set(sd * H * 0.05, 0, R * 0.9); loop.rotation.z = sd * 0.35; rb.add(loop);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(H * 0.026, H * 0.13, H * 0.008), M.ribbon);
        tail.position.set(sd * H * 0.03, -H * 0.07, R * 0.92); tail.rotation.z = sd * 0.28; rb.add(tail);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(H * 0.022, 8, 6), M.ribbon); knot.position.set(0, 0, R * 0.92); rb.add(knot);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(H * 0.13, H * 0.085), M.label); tag.position.set(R * 0.55, -H * 0.12, R * 0.95); tag.rotation.z = -0.18; rb.add(tag); // yanda: içteki kızın başını örtmez
      const str = new THREE.Mesh(new THREE.BoxGeometry(H * 0.004, H * 0.09, H * 0.004), M.lid); str.position.set(R * 0.3, -H * 0.06, R * 0.94); str.rotation.z = 0.6; rb.add(str);
      this.ribbonMesh = rb; this.group.add(rb);
    }
    if (this.useLight) this.glowL = w.light({ x: this.x, y: this.y + this.height * 0.5, z: this.z, point: true, kind: 'soft', color: this.glowColor, intensity: 0.6, range: 1.2, glow: false, volume: false, burnShadow: false, scareHound: false }); // ışık kavanozun İÇİNDE: ön camı fener gibi aydınlatmaz, çevreye taşar
    this.group.position.set(this.x, this.y, this.z);
    w.scene.add(this.group);
  }
  // içteki mürekkep ne kadar "canlı": çözülünce ya da figür gizlenince 0 (parıltı onunla söner)
  get alive() { return this.blob.visible ? 1 - Math.min(1, this.inkMat.userData.u.dissolve.value) : 0; }
  update(dt, w) {
    const t = w.time + this.x * 3, H = this.height;
    const sway = this.sisFig ? 0.3 : 1; // kız: avuçları camda kalır, yalnız hafifçe kıpırdar
    this.blob.rotation.y = Math.sin(t * 1.3) * 0.18 * sway;
    this.blob.position.x = Math.sin(t * 2.1) * this.R * 0.05 * sway;
    this.blob.scale.y = 1 + Math.sin(t * 2.6) * 0.03 * sway; // nefes gibi
    if (this.hands) this.hands.forEach((h, i) => { h.userData.z0 ??= h.position.z; h.position.z = h.userData.z0 - Math.max(0, Math.sin(t * 3.1 + i * 1.7)) * this.R * 0.07; }); // avuçlar cama vurur
    this.blob2.position.z = Math.max(0, Math.sin(t * 3.1)) * -this.R * 0.06; // eller cama vurur
    this.blob2.position.y = Math.sin(t * 1.7) * H * 0.01;
    this.group.position.set(this.x, this.y, this.z);
    const k = this.alive;
    this.inkMat.userData.u.glowAmt.value = this._glowAmt * k;
    if (this.innerMat) { this._kI = this._kI === undefined ? k : this._kI + (k - this._kI) * Math.min(1, dt * 3); this.innerMat.uniforms.k.value = this.inner * this._kI; }
    if (this.glowL) {
      this._glowI ??= this.glowL.intensity; // bölüm kendi şiddetini vermiş olabilir (ilk karede yakalanır)
      if (this._kPrev !== undefined && Math.abs(this.glowL.intensity - this._glowI * this._kPrev) > 1e-3) this._glowI = this.glowL.intensity; // sonradan elle değişirse yeni taban
      this._kS = this._kS === undefined ? k : this._kS + (k - this._kS) * Math.min(1, dt * 3);
      this.glowL.intensity = this._glowI * this._kS; this._kPrev = this._kS;
      this.glowL.x = this.x; this.glowL.y = this.y + this.height * 0.5; this.glowL.z = this.z; this.glowL.on = this.group.visible && this._kS > 0.02;
    }
  }
  dispose() { this.group?.parent?.remove(this.group); if (this.glowL) this.glowL.on = false; }
}
