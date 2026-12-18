// Animasyonlu karakter tabanı: model, animatör, yön, betikli yürüme.
import * as THREE from 'three';
import { instance, Animator } from '../engine/assets.js';

const _v0 = new THREE.Vector3(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

export class Actor {
  constructor(model, { x = 0, y = 0, z = 0, height = 1.7, facing = 1, w = 0.5, h } = {}) {
    this.modelName = model;
    this.x = x; this.y = y; this.z = z; this.vx = 0; this.vy = 0;
    this.w = w; this.h = h ?? height * 0.95;
    this.facing = facing; this.yaw = facing * Math.PI / 2; this.yawOffset = 0;
    this.holder = instance(model, { height });
    this.anim = new Animator(this.holder, model);
    this.script = null; // betikli hareket
    this.removed = false;
  }
  init(world) { world.scene.add(this.holder); this.anim.play('idle'); this._sync(0); }
  dispose() { this.holder.parent?.remove(this.holder); this.removed = true; }

  face(dir) { this.facing = dir; }
  play(name, o) { return this.anim.play(name, o); }
  // diz çöküp o pozda kal (Meshy klibi sonunda tekrar kalkıyor)
  kneelHold(fade = 0.5) { return this.anim.play('kneel', { loop: false, clamp: true, startAt: 0.38, timeScale: 0, fade }); }

  // Betikli yürüyüş (sinematikler): Promise döner
  walkTo(x, { speed = 1.4, anim = 'walk', timeScale = 1, stopAnim = 'idle' } = {}) {
    return new Promise(res => {
      this.face(x > this.x ? 1 : -1);
      this.play(anim, { timeScale });
      this.script = { kind: 'walk', x, speed, res, stopAnim };
    });
  }

  updateScript(dt) {
    const s = this.script;
    if (!s) return false;
    if (s.kind === 'walk') {
      const d = s.x - this.x;
      const step = Math.sign(d) * Math.min(Math.abs(d), s.speed * dt);
      this.x += step; this.vx = step / Math.max(dt, 1e-4);
      if (Math.abs(s.x - this.x) < 0.01) { this.script = null; this.vx = 0; if (s.stopAnim) this.play(s.stopAnim); s.res(); }
    }
    return true;
  }

  _sync(dt) {
    const targetYaw = this.facing * Math.PI / 2 + this.yawOffset;
    let d = targetYaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * 12);
    this.holder.position.set(this.x, this.y, this.z);
    this.holder.rotation.y = this.yaw;
  }

  update(dt) {
    this.updateScript(dt);
    this.anim.update(dt);
    this._sync(dt);
  }

  // Rengini soldur (gölgesi alınınca), 0..1
  get _dr() { return this._drK ?? 0; }
  set _dr(v) { this.setDrain(v); }
  setDrain(k) {
    this._drK = k;
    if (!this._mats) {
      this._mats = [];
      this.holder.traverse(o => { if (o.isMesh && !o.userData.noDrain) { o.material = o.material.clone(); this._mats.push({ m: o.material, c: o.material.color.clone() }); } });
    }
    for (const { m, c } of this._mats) {
      const g = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
      // kısmi soldurma: rengin bir kısmı kalır (kil manken gibi tek düze gri olmasın)
      const kc = k * 0.8;
      m.color.setRGB(c.r + (g * 0.8 - c.r) * kc, c.g + (g * 0.82 - c.g) * kc, c.b + (g * 0.86 - c.b) * kc);
      if (m.map) m.userData.drain = k;
    }
    if (!this._drainPatched) {
      this._drainPatched = true;
      for (const { m } of this._mats) {
        m.onBeforeCompile = sh => {
          sh.uniforms.drain = { get value() { return m.userData.drain || 0; } };
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float drain;')
            // doku: renk %70'e kadar solar ama kumaş/yüz ayrıntısının kontrastı korunur, hatta artar; biraz da kararır
            .replace('#include <map_fragment>', `#include <map_fragment>
{ float gg = dot(diffuseColor.rgb, vec3(0.3,0.59,0.11));
  vec3 c = mix(diffuseColor.rgb, vec3(gg) * vec3(0.86,0.89,0.93), drain * 0.7);
  c = max(vec3(0.0), (c - 0.16) * (1.0 + 0.55 * drain) + 0.16);
  diffuseColor.rgb = c * (1.0 - 0.14 * drain); }`);
        };
        m.needsUpdate = true;
      }
    }
  }

  bone(n) {
    const B = (this._bones ||= {});
    if (!(n in B)) { let b = null; this.holder.traverse(o => { if (!b && o.isBone && o.name === n) b = o; }); B[n] = b; }
    return B[n];
  }

  // İki kemikli kol IK'sı (CCD): eli dünya uzayındaki bir noktaya uzatır. side: 'Left' | 'Right'.
  // tx/ty hedef; z verilmezse elin kendi z'si korunur. wgt 0..1 karışım.
  reachHand(side, tx, ty, tz = null, wgt = 1) {
    const hand = this.bone(side + 'Hand'), fore = this.bone(side + 'ForeArm'), arm = this.bone(side + 'Arm');
    if (!hand || !fore || !arm || wgt <= 0) return;
    this.holder.updateMatrixWorld(true);
    const T = hand.getWorldPosition(_v0); if (tz != null) T.z = tz;
    const cur = _v3.copy(T);
    T.set(cur.x + (tx - cur.x) * wgt, cur.y + (ty - cur.y) * wgt, T.z);
    for (let it = 0; it < 4; it++) for (const j of [fore, arm]) {
      const jp = j.getWorldPosition(_v1), hp = hand.getWorldPosition(_v2);
      const a = hp.sub(jp), b = _v4.copy(T).sub(jp);
      if (a.lengthSq() < 1e-8 || b.lengthSq() < 1e-8) continue;
      _q0.setFromUnitVectors(a.normalize(), b.normalize());
      j.getWorldQuaternion(_q1); j.parent.getWorldQuaternion(_q2).invert();
      j.quaternion.copy(_q2.multiply(_q0).multiply(_q1));
      j.updateMatrixWorld(true);
    }
  }
  handPos(side, out = new THREE.Vector3()) { const h = this.bone(side + 'Hand'); this.holder.updateMatrixWorld(true); return h ? h.getWorldPosition(out) : out.set(this.x, this.y + 1, this.z); }

  // Bir kemiğe nesne bağla (atkı gibi)
  attach(boneName, obj) {
    let bone = null;
    this.holder.traverse(o => { if (!bone && o.isBone && o.name.toLowerCase() === boneName.toLowerCase()) bone = o; });
    if (!bone) return false;
    this.holder.updateWorldMatrix(true, true);
    const ws = new THREE.Vector3(); bone.getWorldScale(ws);
    obj.scale.set(obj.scale.x / ws.x, obj.scale.y / ws.y, obj.scale.z / ws.z);
    bone.add(obj);
    return true;
  }
}

// Atkı: kehribar renkli, kemiğe bağlanan basit örgü + sarkan uçlar
export function makeScarf(scaleInv = 1) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xd27a1c, roughness: 0.95, emissive: 0x3a1400, emissiveIntensity: 0.35 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.035, 8, 16), mat);
  ring.rotation.x = Math.PI / 2; g.add(ring);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.02), mat);
  tail.position.set(0.05, -0.1, 0.08); tail.rotation.z = 0.15; g.add(tail);
  const tail2 = tail.clone(); tail2.position.set(-0.02, -0.13, 0.085); tail2.rotation.z = -0.1; g.add(tail2);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.noDrain = true; } });
  g.scale.setScalar(scaleInv);
  g.userData.tails = [tail, tail2];
  return g;
}
