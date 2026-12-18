// Gölge (çocuğun ayrılabilen gölgesi), toplayıcı avcılar, mürekkep köpekleri, gri işçiler, projektör.
import * as THREE from 'three';
import { Actor } from './actor.js';
import { BreathRig } from './breathing.js';
import { moveBody, boxFree, bodyBox, overlap, segmentBlocked } from '../engine/physics.js';
import { makeInkMaterial, applyMaterial } from '../engine/fx.js';
import { instance } from '../engine/assets.js';
import { softDot } from '../engine/textures.js';

// Bir noktanın hemen altındaki katı: NPC adım sesleri kendi zeminlerini sorsun (bölümün varsayılan yüzeyi değil)
export function groundUnder(w, x, y) {
  let best = null, bd = 0.25;
  for (const s of w.solids) {
    if (s.enabled === false || x < s.x || x > s.x + s.w) continue;
    const d = Math.abs(s.y + s.h - y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

const GRAV = 19;
const _hp = new THREE.Vector3();

// El feneri: gövde + kafa + parlayan cam (yerel +x yönüne bakar; tutma noktası orijin)
let _torchMats = null;
function makeFlashlight() {
  // karanlıkta da okunsun: açık renkli fırçalanmış metal gövde, tırtıklı sap, parlak reflektör ağzı
  _torchMats ||= {
    body: new THREE.MeshStandardMaterial({ color: 0x5a5f66, roughness: 0.38, metalness: 0.75, emissive: 0x1c1f24, emissiveIntensity: 1 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.8, metalness: 0.2 }),
    ring: new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.22, metalness: 0.95, emissive: 0x3a3c40, emissiveIntensity: 1 }),
    refl: new THREE.MeshBasicMaterial({ color: 0xffe7b8, toneMapped: false, side: THREE.DoubleSide }),
  };
  const M = _torchMats, g = new THREE.Group(), cyl = (r0, r1, len, x, m, seg = 14) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, seg), m); c.rotation.z = -Math.PI / 2; c.position.x = x; g.add(c); return c; };
  cyl(0.03, 0.03, 0.2, 0.02, M.body);                       // gövde (pil yuvası)
  for (let i = 0; i < 4; i++) cyl(0.033, 0.033, 0.018, -0.05 + i * 0.034, M.grip); // lastik tutma halkaları
  cyl(0.026, 0.03, 0.03, -0.095, M.ring);                  // arka kapak
  cyl(0.06, 0.032, 0.1, 0.17, M.body);                      // kafa (konik)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.008, 8, 20), M.ring);
  ring.rotation.y = Math.PI / 2; ring.position.x = 0.222; g.add(ring);
  // reflektör çanağı: içe doğru parlayan koni + ortada ampul
  const refl = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.03, 18, 1, true), M.refl);
  refl.rotation.z = Math.PI / 2; refl.position.x = 0.207; g.add(refl);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.054, 18), new THREE.MeshBasicMaterial({ color: 0xfff4dc, toneMapped: false, transparent: true, opacity: 0.9 }));
  lens.rotation.y = Math.PI / 2; lens.position.x = 0.223; g.add(lens);
  g.userData.lens = lens; g.userData.refl = refl;
  g.traverse(o => { if (o.isMesh) o.castShadow = o !== lens && o !== refl; });
  return g;
}

// =============== GÖLGE ===============
export class ShadowSelf extends Actor {
  constructor(boy) {
    super('boy', { x: boy.x + boy.facing * 0.35, y: boy.y, height: 1.34, facing: boy.facing, w: 0.36, h: 1.15 });
    this.kindName = 'shadow';
    this.boy = boy; this.vy = 0; this.onGround = true; this.returning = false; this.tether = 11; this.heavy = false;
    this.mat = makeInkMaterial({ opacity: 0.93, wobble: 0.025 });
    applyMaterial(this.holder, this.mat);
    this.holder.userData.model.scale.z *= 0.35;
    this._makeRim();
    this.possessing = null;
    this.climbing = false;
  }
  // Karanlık sokakta seçilsin: ince, soğuk renkli bir kenar çizgisi (geri yüzleri biraz şişirilmiş kabuk) ve
  // ayaklarının altında küçük, yumuşak bir leke. Yana dönünce ince bir direk gibi kayboluyordu.
  _makeRim() {
    const m = this.rimMat = new THREE.MeshBasicMaterial({ color: 0x8ea3c6, transparent: true, opacity: 0.2, side: THREE.BackSide, depthWrite: false, fog: false });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `
        #ifdef USE_SKINNING
          vec3 rimN = normalize(objectNormal);
        #else
          vec3 rimN = normalize(normal);
        #endif
        transformed += rimN * 0.034 / max(0.001, length(modelMatrix[0].xyz));
        #include <project_vertex>`);
    };
    const meshes = []; this.holder.traverse(o => { if (o.isMesh) meshes.push(o); });
    // kabuk gövdeden ÖNCE çizilir: gövde (neredeyse opak) içini örter, yalnızca dış kenar halkası kalır
    for (const o of meshes) { const r = o.clone(false); r.material = m; r.renderOrder = -1; r.castShadow = false; o.parent.add(r); }
  }
  init(w) {
    super.init(w); this.world = w;
    this.foot = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.3), new THREE.MeshBasicMaterial({ map: softDot(64), color: 0x9fb4d8, transparent: true, opacity: 0.0, depthWrite: false, fog: false }));
    this.foot.rotation.x = -Math.PI / 2; w.scene.add(this.foot);
    // yüzü duvara dönükken ayrılırsa gölge duvarın içinde doğmasın: boş olan yana/çocuğun yerine al
    const fits = x => boxFree({ x: x - this.w / 2, y: this.y + 0.02, w: this.w, h: this.h }, w.solids, s => !s.oneWay && !s.grate);
    if (!fits(this.x)) { const alt = [this.boy.x - this.boy.facing * 0.35, this.boy.x].find(fits); if (alt !== undefined) this.x = alt; }
    this.mat.userData.u.dissolve.value = 1;
    w.tween(this.mat.userData.u.dissolve, 'value', 0, 0.45, 'out');
    this._whisper = w.audio.loop('whisper', { x: this.x, y: this.y });
    w.burst.emit(this.boy.x, this.boy.y + 0.6, 0.1, 40, { color: 0x000000, speed: 2.5, up: 0.8, life: 0.9, gravity: 1 });
  }
  dispose() { super.dispose(); this._whisper?.stop(0.4); this.foot?.parent?.remove(this.foot); }
  _rimSync(dt) {
    const vis = this.holder.visible && !this.returning, k = 1 - Math.min(1, this.mat.userData.u.dissolve.value);
    this.rimMat.opacity = 0.2 * k;
    if (this.foot) { const t = vis && this.onGround ? 0.3 * k : 0; const fm = this.foot.material; fm.opacity += (t - fm.opacity) * Math.min(1, dt * 10); this.foot.position.set(this.x, this.y + 0.015, 0.05); this.foot.visible = fm.opacity > 0.01; }
  }

  burn() {
    if (this.returning) return;
    const w = this.world;
    w.audio.sfx('shadow_burn', { x: this.x, y: this.y });
    w.burst.emit(this.x, this.y + 0.6, 0.1, 60, { color: 0x000000, speed: 3, up: 1, life: 1.1, gravity: 1.5 });
    w.camera.shake(0.15, 0.3);
    this.mat.userData.u.flicker.value = 1;
    this.returnToBoy(true);
  }

  returnToBoy(fast = false) {
    if (this.returning) return;
    if (this.possessing) this.unpossess();
    this.returning = true; this.rt = 0; this.rx0 = this.x; this.ry0 = this.y;
    this.rdur = fast ? 0.35 : Math.min(0.9, 0.25 + Math.hypot(this.x - this.boy.x, this.y - this.boy.y) * 0.06);
    this.world.audio.sfx('shadow_return', { x: this.x, y: this.y });
  }

  possess(worker) {
    const w = this.world;
    this.possessing = worker; worker.possessed = true; this.holder.visible = false;
    w.controlled = worker; w.camera.target = worker;
    w.audio.sfx('possess', { x: worker.x, y: worker.y });
    w.burst.emit(worker.x, worker.y + 1, 0.1, 30, { color: 0x000000, speed: 1.5, up: 1, life: 0.8, gravity: 0.5 });
    worker.onPossess && worker.onPossess();
  }
  unpossess() {
    const wk = this.possessing; if (!wk) return;
    const w = this.world;
    this.possessing = null; wk.possessed = false; wk.onRelease && wk.onRelease();
    this.x = wk.x + wk.facing * 0.4; this.y = wk.y; this.holder.visible = true;
    w.controlled = this; w.camera.target = this;
    w.audio.sfx('unpossess', { x: wk.x, y: wk.y });
  }

  update(dt, w) {
    if (this.returning) {
      this.rt += dt;
      const k = Math.min(1, this.rt / this.rdur), e = k * k;
      this.x = this.rx0 + (this.boy.x - this.rx0) * e; this.y = this.ry0 + (this.boy.y - this.ry0) * e;
      this.mat.userData.u.dissolve.value = e * 0.9;
      if (Math.random() < 0.6) w.burst.emit(this.x, this.y + 0.6, 0.1, 2, { color: 0x000000, speed: 0.6, life: 0.5, gravity: 0 });
      if (k >= 1) { w.game.shadowReturned(); return; }
      this.anim.update(dt); this._sync(dt); this._whisper?.setPos(this.x, this.y); this._rimSync(dt);
      return;
    }
    this._rimSync(dt);
    this.mat.userData.u.flicker.value = Math.max(0, this.mat.userData.u.flicker.value - dt * 2);
    if (this.possessing) { this.x = this.possessing.x; this.y = this.possessing.y; this._whisper?.setPos(this.x, this.y);
      if (w.input.shadowPressed) this.unpossess();
      return; }
    const inp = w.input;
    if (inp.shadowPressed) { this.returnToBoy(); return; }
    const ax = inp.axisX, ay = inp.axisY;
    const solids = w.solids;
    const filt = s => !s.grate;
    // yatay
    const target = ax * 2.9;
    this.vx += (target - this.vx) * Math.min(1, 16 * dt);
    if (Math.abs(ax) > 0.1) this.face(Math.sign(ax));
    // tasma: çocuktan uzaklaşamaz
    const dist = this.x - this.boy.x;
    if (Math.abs(dist) > this.tether && Math.sign(dist) === Math.sign(this.vx)) this.vx *= 0.1;
    // duvara tırmanma (gölge duvarda kayar)
    const wallBox = bodyBox(this); wallBox.x += this.facing * 0.05;
    const touchingWall = !boxFree(wallBox, solids, filt);
    this.climbing = touchingWall && (ay > 0.4 || (Math.abs(ax) > 0.4 && inp.jumpHeld));
    if (this.climbing) { this.vy = 2.2; this.play('climb', { timeScale: 1.5 }); }
    else {
      if (inp.jumpPressed && this.onGround) { this.vy = 6.4; this.onGround = false; this.play('jump', { loop: false, timeScale: 1.3, startAt: 0.12 }); w.audio.sfx('whoosh', { x: this.x, y: this.y, gain: 0.25 }); }
      this.vy = Math.max(-14, this.vy - GRAV * dt);
    }
    const rx = moveBody(this, this.vx * dt, 0, solids, filt);
    if (rx.hitX) this.vx = 0;
    const wasClimb = this.climbing;
    const ry = moveBody(this, 0, this.vy * dt, solids, filt);
    if (ry.ground) { this.onGround = true; this.vy = 0; } else { this.onGround = false; if (ry.ceiling) this.vy = 0; }
    // tırmanırken duvarın üstüne çık
    if (wasClimb && boxFree({ ...wallBox, y: this.y + 0.3 }, solids, filt)) { this.x += this.facing * 0.3; this.vy = 1.5; }
    if (this.y < (w.killY ?? -30)) { this.returnToBoy(true); }
    // ışık yakar
    const L = !this.immune && w.litBy(this.x, this.y + 0.7, l => l.burnShadow);
    if (L) { this.burn(); return; }
    // ele geçirme
    if (inp.grabPressed) {
      const wk = w.entities.find(e => e.kindName === 'worker' && e.possessable && !e.removed && Math.abs(e.x - this.x) < 0.8 && Math.abs(e.y - this.y) < 1.2);
      if (wk) { this.possess(wk); return; }
      const it = w.entities.find(e => e.interact && !e.removed && Math.abs(e.x - this.x) < (e.reach ?? 0.9) && Math.abs((e.y ?? this.y) - this.y) < 1.6 && (!e.canInteract || e.canInteract(this)));
      if (it) it.interact(this, w);
    }
    if (this._actLock > 0) { this._actLock -= dt; if (Math.abs(this.vx) > 0.3) this._actLock = 0; }
    if (this._actLock > 0) { /* kol çekme animasyonu sürüyor */ }
    else if (!this.climbing && this.onGround) this.play(Math.abs(this.vx) > 0.2 ? 'run' : 'idle', { timeScale: Math.abs(this.vx) > 0.2 ? 0.85 : 1 });
    else if (!this.climbing && this.vy < -2) this.play('fall', { fade: 0.3 });
    this.anim.update(dt); this._sync(dt);
    this._whisper?.setPos(this.x, this.y);
    if (Math.random() < 0.15) w.burst.emit(this.x, this.y + 0.3 + Math.random(), 0.1, 1, { color: 0x000000, speed: 0.3, up: 0.6, life: 0.8, gravity: 0.6 });
  }
}

// =============== TOPLAYICI (AVCI) ===============
export class Hunter extends Actor {
  constructor(x, y, { path = null, facing = 1, speed = 1.0, model = 'hunter', lamp = true, ai = true, range = 8.5, angle = 0.33, wait = 2.5 } = {}) {
    super(model, { x, y, height: 1.85, facing, w: 0.5 });
    this.kindName = 'hunter';
    this.path = path; this.pi = 0; this.waitT = 0; this.speed = speed; this.ai = ai; this.lampOn = lamp; this.range = range; this.angle = angle; this.waitDur = wait;
    this.mode = 'patrol'; this.suspicion = 0; this.lostT = 0; this.stepD = 0; this.sway = Math.random() * 6;
    this.tilt = -0.22;
  }
  init(w) {
    super.init(w); this.world = w;
    if (this.lampOn) {
      this.lamp = w.light({ x: this.x, y: this.y + 1.35, kind: 'hunter', range: this.range, angle: this.angle, color: 0xfff1d6, intensity: 40, volume: 0.2, glowSize: 0.12 });
      this.lamp.owner = this;
      this.lamp.coneIntensity = 0.12;
      this.torch = makeFlashlight(); w.scene.add(this.torch);
    }
    this.play(this.path ? 'walk' : 'idle');
  }
  setLamp(on) { if (this.lamp) { this.lamp.on = on; this.world.audio.sfx('flashlight_click', { x: this.x, y: this.y }); } }
  dispose() { super.dispose(); if (this.lamp) this.lamp.on = false; this.torch?.parent?.remove(this.torch); }

  update(dt, w) {
    const boy = w.boy;
    if (!this.script && this.ai && !w.cutscene) this._think(dt, w, boy);
    super.update(dt);
    if (this.lamp) {
      this.sway += dt;
      const sw = Math.sin(this.sway * 0.9) * 0.08 + Math.sin(this.sway * 2.3) * 0.03;
      // yön, gövdenin YUMUŞAK dönüşünden: avcı dönerken fener ani 180° sıçramaz, aşağıdan (yerden) süpürerek döner
      const tilt = this.lampTilt ?? this.tilt, lt = tilt + sw, c = Math.sin(this.yaw);
      const want = Math.atan2(Math.sin(lt) - (1 - Math.abs(c)) * 0.9, c * Math.cos(lt));
      // fener gövdeden bağımsız ve hız sınırlı döner (en çok ~4 rad/sn): gövde bir karede dönse de huzme odanın bir
      // ucundan öbürüne fırlamaz. Işınlanma/ilk kare: doğrudan oturur.
      if (this._ldir === undefined || Math.hypot(this.x - (this._lx ?? this.x), this.y - (this._ly ?? this.y)) > 1.5) this._ldir = want;
      else { let d = want - this._ldir; d = Math.atan2(Math.sin(d), Math.cos(d)); const mx = 4 * dt; this._ldir += Math.max(-mx, Math.min(mx, d)); this._ldir = Math.atan2(Math.sin(this._ldir), Math.cos(this._ldir)); }
      this._lx = this.x; this._ly = this.y;
      const dir = this.lamp.dir = this._ldir;
      // fener sağ elde: kol öne uzanır, el göğüs hizasında; ışık fenerin ağzından çıkar
      const run = this.mode === 'chase' || this.anim.currentName === 'run';
      const bob = run ? Math.sin(w.time * 11) * 0.05 : Math.sin(w.time * 3.2) * 0.012;
      // kameraya bakan el tutar (sağa giderken sağ el, sola giderken sol el)
      const hand = this.facing > 0 ? 'Right' : 'Left';
      const hx = this.x + Math.sin(this.yaw) * 0.4, hy = this.y + 1.16 + Math.max(-0.12, Math.min(0.12, Math.sin(tilt) * 0.2)) + bob;
      this.reachHand(hand, hx, hy, null, 1);
      const hp = this.handPos(hand, _hp);
      const t = this.torch;
      t.position.copy(hp); t.rotation.set(0, 0, dir);
      const L = 0.23; // ışık tam fenerin camından çıkar
      this.lamp.x = hp.x + Math.cos(dir) * L; this.lamp.y = hp.y + Math.sin(dir) * L; this.lamp.z = hp.z;
      t.userData.lens.material.color.setScalar(this.lamp.on ? 1 : 0.15); t.userData.refl.visible = this.lamp.on;
    }
    // adım sesi gerçek yer değiştirmeden ve avcının kendi zemininden
    const mv = Math.abs(this.x - (this._sx ?? this.x)); this._sx = this.x;
    if (mv > 1e-4 && mv < 0.5) {
      this.stepD += mv;
      if (this.stepD > (this.mode === 'chase' ? 1.2 : 0.8)) { this.stepD = 0; w.audio.footstep(w.surfaceAt(this.x, this.y, groundUnder(w, this.x, this.y)), this.x, this.y, this.mode === 'chase' ? 1 : 0.7); }
    }
  }

  _think(dt, w, boy) {
    // yakaladıktan sonra iş bitti: şüphe yeniden kovalamayı tetiklemesin (her karede telsiz cızırtısı + titreme)
    if (this.mode === 'done') { this.vx = 0; return; }
    const L = this.lamp;
    const seen = boy && !boy.dead && L && L.on && (w.isLitBy(L, boy.x, boy.y + (boy.h * 0.85)) || w.isLitBy(L, boy.x, boy.y + boy.h * 0.4));
    if (seen) { this.suspicion += dt * (Math.abs(boy.x - this.x) < 4 ? 4 : 2.6); boy.fear = Math.min(1, boy.fear + dt * 2); }
    else this.suspicion = Math.max(0, this.suspicion - dt * 0.8);
    // gölge ışığa girerse zaten yanar
    if (this.mode !== 'chase' && this.suspicion > 0.45) {
      this.mode = 'chase'; this.lostT = 0;
      w.audio.sfx('radio_chatter', { x: this.x, y: this.y }); w.audio.stinger('shock');
      this.play('run'); w.game.onSpotted && w.game.onSpotted(this);
    }
    if (this.mode === 'chase') {
      const d = boy.x - this.x;
      this.face(Math.sign(d) || this.facing);
      if (Math.abs(d) < 0.9 && Math.abs(boy.y - this.y) < 1.4) { this.vx = 0; this.play('idle'); this.mode = 'done'; this.suspicion = 0; boy.kill('catch'); return; }
      const sp = 3.5;
      const body = { x: this.x, y: this.y, w: this.w, h: 1.7 };
      const r = moveBody(body, Math.sign(d) * sp * dt, 0, w.solids, s => s.h > 1.3 && s.enabled !== false);
      this.vx = (body.x - this.x) / dt; this.x = body.x;
      this.play('run');
      if (!seen) this.lostT += dt; else this.lostT = 0;
      if (this.lostT > 3 || Math.abs(d) > 16 || r.hitX) { this.mode = 'patrol'; this.suspicion = 0; this.play('search'); this.waitT = 2.5; }
      return;
    }
    // devriye
    if (!this.path) { this.vx = 0; return; }
    if (this.waitT > 0) { this.waitT -= dt; this.vx = 0; if (this.anim.currentName !== 'search') this.play('search', { timeScale: 0.8 }); return; }
    const tx = this.path[this.pi];
    const d = tx - this.x;
    if (Math.abs(d) < 0.05) { this.pi = (this.pi + 1) % this.path.length; this.waitT = this.waitDur; return; }
    this.face(Math.sign(d));
    const step = Math.sign(d) * Math.min(Math.abs(d), this.speed * dt);
    this.x += step; this.vx = step / dt;
    this.play('walk', { timeScale: this.speed / 1.1 });
  }
}

// =============== MÜREKKEP KÖPEĞİ ===============
// Prosedürel iskelet: gövde, boyun, kafa, 4 bacak (2 parça), kuyruk. Mürekkep malzemesiyle "dikilmiş gölge" görünümü.
class InkHoundRig {
  // Alçak, ağır, kısa bacaklı; kalın boyunlu, başı aşağıda bir köpek (önceki oranlar ince bacaklı bir tay gibiydi).
  constructor(mat) {
    this.group = new THREE.Group();
    const G = (geo, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    this.root = new THREE.Group(); this.group.add(this.root);
    this.body = G(new THREE.SphereGeometry(0.24, 12, 8), this.root, -0.08, 0.5, 0); this.body.scale.set(1.65, 0.85, 0.85);
    G(new THREE.SphereGeometry(0.17, 10, 8), this.root, -0.32, 0.5, 0).scale.set(1.1, 1.05, 1.1);           // kalça (göğüsten dar)
    this.chest = G(new THREE.SphereGeometry(0.26, 10, 8), this.root, 0.22, 0.49, 0); this.chest.scale.set(1.0, 1.2, 1.05); // derin göğüs
    G(new THREE.SphereGeometry(0.16, 10, 8), this.root, 0.22, 0.66, 0).scale.set(1.25, 0.75, 1.2);         // omuz kamburu
    this.neck = new THREE.Group(); this.neck.position.set(0.38, 0.56, 0); this.root.add(this.neck);
    G(new THREE.CylinderGeometry(0.115, 0.15, 0.26, 10), this.neck, 0.09, -0.03, 0).rotation.z = -1.25; // kalın, öne-aşağı uzanan boyun
    this.head = new THREE.Group(); this.head.position.set(0.23, -0.1, 0); this.neck.add(this.head);
    const skull = G(new THREE.SphereGeometry(0.135, 12, 9), this.head, 0.02, 0.01, 0); skull.scale.set(1.25, 0.95, 1.0);
    const muzzle = G(new THREE.CylinderGeometry(0.07, 0.085, 0.2, 10), this.head, 0.2, -0.035, 0); muzzle.rotation.z = Math.PI / 2 + 0.1; muzzle.scale.set(1, 1, 0.9); // kalın burun
    G(new THREE.SphereGeometry(0.035, 8, 6), this.head, 0.31, -0.02, 0); // burun ucu
    this.jaw = G(new THREE.BoxGeometry(0.2, 0.04, 0.1), this.head, 0.15, -0.1, 0);
    for (const sz of [-0.07, 0.07]) { const e = G(new THREE.ConeGeometry(0.04, 0.11, 6), this.head, -0.07, 0.1, sz); e.rotation.z = 1.0; } // geriye yatık kulaklar
    this.legs = [];
    for (const [lx, lz, front] of [[0.26, 0.13, 1], [0.26, -0.13, 1], [-0.33, 0.12, 0], [-0.33, -0.12, 0]]) {
      const hip = new THREE.Group(); hip.position.set(lx, 0.44, lz); this.root.add(hip);
      G(new THREE.CylinderGeometry(0.05, front ? 0.07 : 0.075, 0.24, 7), hip, 0, -0.11, 0);
      const knee = new THREE.Group(); knee.position.set(0, -0.22, 0); hip.add(knee);
      G(new THREE.CylinderGeometry(0.032, 0.042, 0.2, 7), knee, 0, -0.1, 0);
      G(new THREE.SphereGeometry(0.05, 8, 6), knee, 0.025, -0.2, 0).scale.set(1.4, 0.6, 1); // pençe
      this.legs.push({ hip, knee, front, phase: front ? 0 : Math.PI, side: lz > 0 ? 0 : 0.5 });
    }
    this.tail = new THREE.Group(); this.tail.position.set(-0.44, 0.56, 0); this.root.add(this.tail);
    G(new THREE.ConeGeometry(0.045, 0.34, 6), this.tail, -0.15, 0, 0).rotation.z = Math.PI / 2 + 0.3;
    this.t = 0;
  }
  pose(dt, mode, speed) {
    this.t += dt;
    const t = this.t;
    const run = mode === 'run', walk = mode === 'walk', lunge = mode === 'lunge';
    const freq = run ? 10.5 : walk ? 5 : 0;
    const amp = run ? 0.75 : walk ? 0.4 : 0;
    for (const L of this.legs) {
      const ph = t * freq + L.phase + L.side * (run ? 0.6 : Math.PI);
      if (lunge) { L.hip.rotation.z = L.front ? 0.95 : -0.55; L.knee.rotation.z = L.front ? -0.5 : 0.35; continue; }
      L.hip.rotation.z = Math.sin(ph) * amp;
      L.knee.rotation.z = (L.front ? -1 : 1) * Math.max(0, Math.sin(ph + 1.2)) * amp * 1.1;
    }
    const breathe = Math.sin(t * (mode === 'alert' ? 9 : 2.2)) * (mode === 'alert' ? 0.025 : 0.01);
    this.root.position.y = run ? Math.abs(Math.sin(t * freq)) * 0.05 : lunge ? 0.08 : breathe;
    this.root.rotation.z = run ? Math.sin(t * freq) * 0.06 : lunge ? 0.22 : mode === 'alert' ? -0.05 : 0;
    this.root.position.x = lunge ? 0.08 : 0;
    this.body.scale.x = 1.9 + (run ? Math.sin(t * freq * 2) * 0.1 : 0);
    // baş aşağıda: uyarıda biraz kalkar ama hep omuz hizasının altında kalır
    this.neck.rotation.z = lunge ? 0.12 : mode === 'alert' ? 0.12 + Math.sin(t * 7) * 0.04 : mode === 'sleep' ? -0.55 : run ? -0.08 : -0.12 + Math.sin(t * 0.8) * 0.06;
    this.jaw.rotation.z = lunge ? -0.65 : mode === 'alert' || mode === 'bark' ? -0.35 - Math.abs(Math.sin(t * 14)) * 0.25 : -0.02;
    this.tail.rotation.z = mode === 'sleep' ? -0.6 : run || lunge ? -0.1 + Math.sin(t * (freq || 6)) * 0.15 : Math.sin(t * 1.3) * 0.12 - 0.5;
    this.root.scale.y = mode === 'sleep' ? 0.62 : 1;
  }
}

export class Hound {
  constructor(x, y, { facing = 1, sleeping = false, path = null, radius = 7 } = {}) {
    this.x = x; this.y = y; this.facing = facing; this.w = 0.9; this.h = 0.75; this.vx = 0;
    this.kindName = 'hound';
    this.mode = sleeping ? 'sleep' : 'idle'; this.radius = radius; this.path = path; this.pi = 0;
    this.vy = 0; this.onGround = true; this.alertT = 0; this.stepD = 0; this.poseName = sleeping ? 'sleep' : 'idle';
    this.mat = makeInkMaterial({ opacity: 0.97, wobble: 0.015, glow: 0x101828, glowAmt: 0.3 });
    this.rig = new InkHoundRig(this.mat);
    this.holder = this.rig.group;
    this.yaw = facing > 0 ? 0 : Math.PI;
  }
  play(name) { this.poseName = name; }
  init(w) { w.scene.add(this.holder); this.world = w; this._growl = w.audio.loop('hound_growl', { x: this.x, y: this.y }); this._growl.setGain(this.mode === 'sleep' ? 0.12 : 0.35); this._sync(0); }
  dispose() { this.holder.parent?.remove(this.holder); this._growl?.stop(0.3); this.removed = true; }
  face(d) { this.facing = d; }
  calmDown(w) {
    this.mode = 'idle'; this.giveUp = 0; this._stuckT = 0; this._ax = undefined; this._jumps = 0; this.vx = 0;
    this._calm = (this._calm || 0) + 1; this._noWakeT = 6 + this._calm * 4; // her vazgeçişte daha uzun süre sakin kalır
    this._growl.setGain(0.3, 1); this.play('idle');
  }
  wake() { if ((this._noWakeT || 0) > 0) return; if (this.mode === 'sleep' || this.mode === 'idle' || this.mode === 'patrol') { this.mode = 'alert'; this.alertT = 0.7; this.world.audio.sfx('hound_snarl', { x: this.x, y: this.y }); this.play('alert'); this._growl.setGain(0.9, 0.3); } }
  _sync(dt) {
    const ty = this.facing > 0 ? 0 : Math.PI;
    let d = ty - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 10);
    this.holder.position.set(this.x, this.y, 0); this.holder.rotation.y = this.yaw;
  }
  walkTo(x, { speed = 1.2, anim = 'walk' } = {}) {
    return new Promise(res => { this.face(x > this.x ? 1 : -1); this.script = { x, speed, res }; this.play(anim); });
  }

  update(dt, w) {
    if (this.script) {
      const s = this.script, d = s.x - this.x, st = Math.sign(d) * Math.min(Math.abs(d), s.speed * dt);
      this.x += st; this.vx = st / dt;
      if (Math.abs(s.x - this.x) < 0.01) { this.script = null; this.play('idle'); s.res(); }
      this.rig.pose(dt, this.poseName, Math.abs(this.vx)); this._sync(dt); return;
    }
    const boy = w.boy;
    const u = this.mat.userData.u;
    if (this._noWakeT > 0) this._noWakeT -= dt;
    if (this.mode === 'done' && !this.onGround) { this.vy = Math.max(-15, this.vy - GRAV * dt); const ry = moveBody(this, 0, this.vy * dt, w.solids); if (ry.ground) { this.onGround = true; this.vy = 0; } }
    const inLight = !!w.litBy(this.x, this.y + 0.4, l => l.scareHound || l.kind === 'hunter');
    u.flicker.value += ((inLight ? 1 : 0) - u.flicker.value) * Math.min(1, dt * 8);
    if (boy && !boy.dead && !w.cutscene && this.mode !== 'done' && this.mode !== 'scripted') {
      const dx = boy.x - this.x, dy = boy.y - this.y, d = Math.hypot(dx, dy);
      let r = this.radius; if (boy.crouched) r *= 0.45; if (Math.abs(boy.vx) > 2.6) r *= 1.6;
      // uyurken duyar (görüş gerekmez); uyanıkken görür
      if (this.mode === 'sleep' && d < r * 0.5) this.wake();
      else if ((this.mode === 'idle' || this.mode === 'patrol') && d < r && !segmentBlocked(this.x, this.y + 0.5, boy.x, boy.y + 0.5, w.solids)) this.wake();
      if (this.mode === 'alert') { this.alertT -= dt; this.face(Math.sign(dx) || 1); if (this.alertT <= 0) { this.mode = 'chase'; w.game.onChase && w.game.onChase(this); } }
      if (this.mode === 'chase') {
        this.face(Math.sign(dx) || this.facing);
        const sp = this.speed || 5.4;
        const nx = this.x + Math.sign(dx) * sp * dt;
        const blockedByLight = !!w.litBy(nx + Math.sign(dx) * 0.5, this.y + 0.4, l => l.scareHound);
        let move = blockedByLight ? 0 : Math.sign(dx) * sp * dt;
        // yakalama: burnu çocuğa değdiği mesafede durur ve atılır (gövdesi çocuğun içine girmez). Yakalama mesafesi durma
        // mesafesinden (0.95) büyük olmalı: yoksa kıpırdamadan duran çocuğun 0.94 m önünde durup sonsuza dek havlar
        if (Math.abs(dx) < 0.96 && dy < 0.9 && dy > -0.6) { this.mode = 'done'; this.vx = 0; this.play('lunge'); w.audio.sfx('hound_bark', { x: this.x, y: this.y }); boy.kill('catch'); }
        else {
          if (Math.abs(dx) < 0.95) move = 0;
          const x0 = this.x;
          const rx = moveBody(this, move, 0, w.solids);
          if (rx.hitX && this.onGround && rx.hitX.top - this.y < 1.15) { this.vy = this.jumpV ?? 6.2; this.onGround = false; this._jumps = (this._jumps || 0) + 1; } // çukurdaki köpek 1.1 m'lik kenardan çıkabilsin
          this.vy = Math.max(-15, this.vy - GRAV * dt);
          const ry = moveBody(this, 0, this.vy * dt, w.solids);
          if (ry.ground) { this.onGround = true; this.vy = 0; this._gnd = ry.ground; } else this.onGround = false;
          const real = this.x - x0, moved = Math.abs(real) > 1e-4 && !(rx.hitX && this.onGround);
          this.vx = moved ? real / dt : 0;
          if (!moved) move = 0; // duvara dayanınca yerinde koşmasın: havlasın
          if (move === 0) { this.play('bark'); if (Math.random() < dt * 0.4) w.audio.sfx(Math.random() < 0.6 ? 'hound_bark' : 'hound_snarl', { x: this.x, y: this.y, gain: 0.65 }); }
          else this.play('run');
          // takıldıysa vazgeçer: üstteki çocuğa ulaşamıyor ya da birkaç saniyedir ilerleyemiyor (çukur duvarında zıplayıp durma)
          // (ışık yüzünden bekleyen köpek vazgeçmez: o bir bulmaca; yalnızca katı engelde ilerleyemeyen ya da çocuğun tam altında/üstünde ulaşamadan bekleyen)
          if (blockedByLight || (Math.abs(dx) < 0.95 && dy < 0.9 && dy > -0.6) || this._ax === undefined || Math.abs(this.x - this._ax) > 0.5) { this._ax = this.x; this._stuckT = 0; }
          else this._stuckT = (this._stuckT || 0) + dt;
          if (dy > 1.5 && Math.abs(dx) < 2.5) this.giveUp = (this.giveUp || 0) + dt;
          if ((this.giveUp || 0) > 6 || this._stuckT > 4) this.calmDown(w);
          boy.fear = Math.min(1, boy.fear + dt * 1.5);
          // adım sesi: gerçekten yerde koşarak aldığı yol, kendi zemininden
          if (this.onGround && moved) {
            this.stepD += Math.abs(real);
            if (this.stepD > 0.7) { this.stepD = 0; w.audio.footstep(w.surfaceAt(this.x, this.y, this._gnd || groundUnder(w, this.x, this.y)), this.x, this.y, 0.5); }
          }
        }
      } else if (this.mode === 'patrol' && this.path) {
        const tx = this.path[this.pi], d2 = tx - this.x;
        if (Math.abs(d2) < 0.1) this.pi = (this.pi + 1) % this.path.length;
        this.face(Math.sign(d2) || 1); this.x += Math.sign(d2) * Math.min(Math.abs(d2), 1.2 * dt); this.vx = Math.sign(d2) * 1.2; this.play('walk');
      } else if (this.mode === 'idle' || this.mode === 'sleep') { this.vx = 0; this.play(this.mode); }
    }
    this.rig.pose(dt, this.poseName, Math.abs(this.vx));
    this._sync(dt);
    this._growl?.setPos(this.x, this.y);
  }
}

// =============== GRİ İŞÇİ ===============
export class Worker extends Actor {
  constructor(x, y, { facing = 1, possessable = false, path = null, speed = 0.9, idle = 'idle', hat = false, father = false } = {}) {
    super(father ? 'father' : 'worker', { x, y, height: father ? 1.82 : 1.72, facing, w: 0.48 });
    this.kindName = father ? 'father' : 'worker';
    this.possessable = possessable; this.possessed = false; this.path = path; this.pi = 0; this.speed = speed; this.idleAnim = idle;
    this.vy = 0; this.stepD = 0; this.heavy = true;
  }
  init(w) {
    super.init(w); this.world = w;
    if (this.kindName === 'worker') this.setDrain(0.85);
    if (this.kindName === 'father') this.breathRig = new BreathRig(this, { amp: 0.9, rate: 0.8, relaxArms: 0.3 });
    this.play(this.path ? 'walk' : this.idleAnim, { timeScale: 0.9 + Math.random() * 0.2, startAt: Math.random() });
    if (this.possessable) {
      this.aura = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
      this.aura.rotation.x = -Math.PI / 2; w.scene.add(this.aura);
    }
  }
  onPossess() { this.setDrain(0.45); this.play('idle'); }
  onRelease() { this.setDrain(0.85); this.vx = 0; this.play(this.idleAnim); }
  dispose() { super.dispose(); this.aura?.parent?.remove(this.aura); }

  update(dt, w) {
    if (this.aura) {
      const sh = w.shadow; const near = sh && !sh.possessing && Math.abs(sh.x - this.x) < 1.2;
      this.aura.material.opacity += ((near ? 0.6 : 0) - this.aura.material.opacity) * Math.min(1, dt * 6);
      this.aura.position.set(this.x, this.y + 0.02, 0.1);
    }
    if (this.script) { super.update(dt); this._steps(dt, w); return; }
    if (this.possessed) {
      const inp = w.input;
      const target = inp.axisX * 1.4;
      this.vx += (target - this.vx) * Math.min(1, 10 * dt);
      if (Math.abs(inp.axisX) > 0.1) this.face(Math.sign(inp.axisX));
      let dx = this.vx * dt;
      // önündeki kutuyu it
      const crate = w.entities.find(e => e.isCrate && Math.abs(e.solid.y - this.y) < 0.3 && ((this.vx > 0 && e.solid.x - (this.x + this.w / 2) < 0.08 && e.solid.x - (this.x + this.w / 2) > -0.1) || (this.vx < 0 && (this.x - this.w / 2) - e.solid.right < 0.08 && (this.x - this.w / 2) - e.solid.right > -0.1)));
      if (crate && Math.abs(dx) > 0) dx = crate.tryMove(dx * 0.8);
      moveBody(this, dx, 0, w.solids, s => s !== crate?.solid);
      this.vy = Math.max(-15, this.vy - GRAV * dt);
      const ry = moveBody(this, 0, this.vy * dt, w.solids);
      if (ry.ground) this.vy = 0;
      if (inp.grabPressed) {
        const it = w.entities.find(e => e.interact && !e.removed && Math.abs(e.x - this.x) < (e.reach ?? 0.9) && Math.abs((e.y ?? this.y) - this.y) < 1.6 && (!e.canInteract || e.canInteract(this)));
        if (it) it.interact(this, w);
      }
      this.play(Math.abs(this.vx) > 0.15 ? 'walk' : 'idle', { timeScale: 0.9 });
      this._steps(dt, w);
      this.anim.update(dt); this._sync(dt);
      return;
    }
    if (this.path) {
      const tx = this.path[this.pi], d = tx - this.x;
      if (Math.abs(d) < 0.05) { this.pi++; if (this.pi >= this.path.length) { this.path = null; this.play(this.idleAnim); this.vx = 0; } }
      else { this.face(Math.sign(d)); const st = Math.sign(d) * Math.min(Math.abs(d), this.speed * dt); this.x += st; this.vx = st / dt; }
    }
    this._steps(dt, w);
    this.anim.update(dt); this._sync(dt);
  }
  _steps(dt, w) {
    if (Math.abs(this.vx) < 0.1) return;
    this.stepD += Math.abs(this.vx) * dt;
    if (this.stepD > 0.75) { this.stepD = 0; w.audio.footstep(w.surfaceAt(this.x, this.y, groundUnder(w, this.x, this.y)), this.x, this.y, 0.45); } // kendi zemini
  }
}

// =============== PROJEKTÖR (süpüren ışık) ===============
export class Searchlight {
  constructor(x, y, { a0 = -2.2, a1 = -0.9, period = 7, range = 22, angle = 0.12, z = -1.5, model = true, lethal = true, height = 2.2 } = {}) {
    this.x = x; this.y = y; this.a0 = a0; this.a1 = a1; this.period = period; this.range = range; this.angle = angle; this.z = z; this.useModel = model; this.lethal = lethal; this.height = height;
    this.t = Math.random() * 10; this.lockT = 0; this.locked = false; this.manual = null; this.speed = 1;
  }
  init(w) {
    this.world = w;
    if (this.useModel) { this.mesh = instance('searchlight', { height: this.height }); this.mesh.position.set(this.x, this.y - this.height * 0.8, this.z); w.scene.add(this.mesh); }
    this.light = w.light({ x: this.x, y: this.y, z: this.z + 0.3, kind: 'search', range: this.range, angle: this.angle, color: 0xf2f6ff, intensity: 120, volume: 0.3, glowSize: 0.55, harmBoy: this.lethal });
    this.light.coneIntensity = 0.17;
    this._motor = w.audio.loop('searchlight_motor', { x: this.x, y: this.y });
  }
  dispose() { this._motor?.stop(0.5); this.light.on = false; }
  update(dt, w) {
    this.t += dt * this.speed;
    const L = this.light;
    if (this.manual != null) L.dir += (this.manual - L.dir) * Math.min(1, dt * 2.5);
    else if (!this.locked) { const k = 0.5 - 0.5 * Math.cos((this.t / this.period) * Math.PI * 2); L.dir = this.a0 + (this.a1 - this.a0) * k; }
    const boy = w.boy;
    if (this.lethal && boy && !boy.dead && !w.cutscene && L.on) {
      const hit = w.isLitBy(L, boy.x, boy.y + boy.h * 0.8) || w.isLitBy(L, boy.x, boy.y + 0.3);
      if (hit) { this.lockT += dt; boy.fear = Math.min(1, boy.fear + dt * 3); } else this.lockT = Math.max(0, this.lockT - dt * 2);
      if (this.lockT > 0.45 && !this.locked) {
        this.locked = true; w.audio.stinger('shock');
        const target = Math.atan2(boy.y + 0.8 - this.y, boy.x - this.x);
        L.dir = target;
        this._killIn = 0.7; // oyun zamanı: duraklatma/sinematik sırasında gerçek zamanlı zamanlayıcı ölüm tetiklemesin
      }
      if (this.locked && !boy.dead) L.dir = Math.atan2(boy.y + 0.8 - this.y, boy.x - this.x);
    }
    if (this._killIn != null && boy && !boy.dead && !w.cutscene) { this._killIn -= dt; if (this._killIn <= 0) { this._killIn = null; boy.kill('catch'); } }
    if (this.mesh) { const m = this.mesh.userData.model; m.rotation.y = 0; this.mesh.rotation.z = 0; }
    this._motor?.setPos(this.x, this.y);
  }
}
