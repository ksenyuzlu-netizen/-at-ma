// Görünür nefes: göğüs/omuz hareketi ve soğukta ağızdan buhar.
// Çocukta ritmi ses motoru belirler (duyulan nefes evresi = görülen nefes);
// ses yoksa ya da başka karakterlerde aynı ritim tablosuyla yerel saat çalışır.
import * as THREE from 'three';
import { softDot } from '../engine/textures.js';

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const _ax = new THREE.Vector3(), _fw = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Vector3();
const _qp = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _qi = new THREE.Quaternion();

// ses motorundaki BSTATE ile aynı ortalama süreler: [al, ver, ara], evre kazancı
const PER = {
  calm: [1.12, 1.48, 0.8, 0.07], fear: [0.68, 0.8, 0.45, 0.12],
  exert: [0.43, 0.51, 0.09, 0.23], panic: [0.27, 0.32, 0.03, 0.3],
};
// durum başına göğüs açısı (radyan) ve omuz kalkışı
const AMP = { calm: 0.028, fear: 0.045, exert: 0.075, panic: 0.085, hold: 0, none: 0 };
// o anki klip nefesi ne kadar gösterebilir
const CLIP_K = { run: 0.3, walk: 0.65, jump: 0, fall: 0, climb: 0.35, hang: 0.5, crawl: 0.45, crouch: 0.8, push: 0.7, pull: 0.7, die: 0, breath: 1.7, kneel: 1.1 };

// Dokunulan kemikler: klip kemiği bu karede yeniden yazmadıysa önceki değere dönülür (birikme olmasın)
let _touched = null;
function rotWorld(bone, axis, ang) {
  if (!bone || !ang) return;
  if (_touched && !_touched.has(bone)) _touched.set(bone, bone.quaternion.clone());
  bone.parent.getWorldQuaternion(_qp);
  _qr.setFromAxisAngle(axis, ang);
  _qi.copy(_qp).invert();
  bone.quaternion.premultiply(_qp).premultiply(_qr).premultiply(_qi);
}

export class BreathRig {
  /**
   * @param actor Actor
   * @param o.source 'audio' (çocuk) | 'local'
   * @param o.state yerel saat için durum ('calm')
   * @param o.amp genlik çarpanı
   * @param o.relaxArms beklerken kolları gövdeye yaklaştır (0..1)
   * @param o.vapor soğukta buhar çıkar
   */
  constructor(actor, { source = 'local', state = 'calm', amp = 1, relaxArms = 0, vapor = false, rate = 1 } = {}) {
    this.a = actor; this.source = source; this.state = state; this.ampK = amp; this.relax = relaxArms; this.vapor = vapor; this.rate = rate;
    this.saved = new Map(); this.applied = new Map();
    this.v = 0.4; this.armK = 0; this.k = 1; this.enabled = true;
    this._mt = -1; this._ft = Math.random() * 2; this._fk = 'in'; this._fid = 1; this._vid = 0; this._vt = 0; this._ve = 0; this._vs = 1;
    this.t = Math.random() * 10;
  }

  _local(dt, state) {
    if (state === 'hold' || state === 'none') return { kind: state, p: 1, dur: 1, g: 0, id: this._fid };
    const T = PER[state] || PER.calm;
    const durs = { in: T[0] / this.rate, out: T[1] / this.rate, pause: T[2] / this.rate };
    this._ft += dt;
    if (this._ft >= durs[this._fk]) { this._ft = 0; this._fk = this._fk === 'in' ? 'out' : this._fk === 'out' ? 'pause' : 'in'; this._fid++; }
    return { kind: this._fk, p: Math.min(1, this._ft / durs[this._fk]), dur: durs[this._fk], g: T[3], id: this._fid };
  }

  update(dt, w) {
    const A = this.a;
    if (!this.enabled || A.removed || !A.holder.visible) return;
    // önceki karenin eklemeleri: klip üzerine yazmadıysa geri al
    for (const [b, q] of this.applied) if (b.quaternion.equals(q)) b.quaternion.copy(this.saved.get(b));
    this.saved.clear(); this.applied.clear();
    this.t += dt;
    let sig = null, state = this.state;
    if (this.source === 'audio') { sig = w.audio.breathSignal?.() || null; state = sig?.state || w.audio.breathState?.() || 'calm'; }
    if (!sig) sig = this._local(dt, state);
    const p = sig.p;
    let tv = this.v;
    if (sig.kind === 'in') tv = Math.sin(Math.PI / 2 * Math.min(1, p / 0.85));
    else if (sig.kind === 'out') tv = 1 - Math.sin(Math.PI / 2 * Math.min(1, p / 0.9));
    else if (sig.kind === 'pause') tv = 0;
    else if (sig.kind === 'none') tv = 0.4;
    this.v += (tv - this.v) * Math.min(1, dt * 14);

    const clip = A.anim.currentName;
    const ck = A.dead ? 0 : (CLIP_K[clip] ?? 1);
    this.k += (ck - this.k) * Math.min(1, dt * 4);
    let amp = (AMP[state] ?? AMP.calm) * this.ampK * this.k;
    const hold = state === 'hold';

    _touched = this.saved;
    A.holder.updateMatrixWorld(true);
    const yaw = A.holder.rotation.y;
    _fw.set(Math.sin(yaw), 0, Math.cos(yaw));
    _ax.crossVectors(_fw, UP).normalize(); // + açı: gövde geriye (göğüs açılır)

    // beklerken kollar gövdeye insin (Meshy "A" duruşu)
    const armT = this.relax && clip === 'idle' && !A.dead ? this.relax : 0;
    this.armK += (armT - this.armK) * Math.min(1, dt * 3);
    if (this.armK > 0.002) for (const side of ['Left', 'Right']) {
      const arm = A.bone(side + 'Arm'), fore = A.bone(side + 'ForeArm');
      if (!arm || !fore) continue;
      arm.getWorldPosition(_a); fore.getWorldPosition(_b);
      _b.sub(_a).normalize();
      const ang = Math.acos(Math.max(-1, Math.min(1, _b.dot(DOWN))));
      if (ang < 0.02) continue;
      _m.crossVectors(_b, DOWN).normalize();
      rotWorld(arm, _m, ang * this.armK);
    }

    if (amp > 0 || hold) {
      let th = (this.v - 0.5) * 2 * amp;
      if (hold) th = 0.012 + Math.sin(this.t * 47) * 0.0035 + Math.sin(this.t * 31) * 0.002; // nefes tutarken titreme
      rotWorld(A.bone('Spine01'), _ax, th * 0.35);
      rotWorld(A.bone('Spine02'), _ax, th * 0.65);
      rotWorld(A.bone('Head'), _ax, -th * 0.55);
      // omuzlar nefes alırken kalkar
      const sh = (hold ? 0.6 : this.v - 0.3) * amp * 1.3;
      for (const side of ['Left', 'Right']) {
        const s = A.bone(side + 'Shoulder'), arm = A.bone(side + 'Arm');
        if (!s || !arm) continue;
        s.getWorldPosition(_a); arm.getWorldPosition(_b);
        _b.sub(_a).normalize();
        _m.crossVectors(_b, UP); if (_m.lengthSq() < 1e-6) continue;
        rotWorld(s, _m.normalize(), sh);
      }
    }

    _touched = null;
    for (const b of this.saved.keys()) this.applied.set(b, b.quaternion.clone());

    // buhar: her nefes verişin başında, evre boyunca küçük bulutlar
    const fx = w.vapor;
    if (this.vapor && fx && !A.dead) {
      if (sig.kind === 'out' && sig.id !== this._vid) {
        this._vid = sig.id;
        this._vt = sig.dur * 0.75; this._ve = 0;
        this._vs = Math.max(0.35, Math.min(1.4, (sig.g || 0.07) / 0.12)) * Math.max(0.4, Math.min(1, this.k));
      }
      if (this._vt > 0) {
        this._vt -= dt; this._ve -= dt;
        if (this._ve <= 0) {
          this._ve = 0.07;
          const head = A.bone('Head');
          if (head) {
            head.getWorldPosition(_a);
            _a.addScaledVector(_fw, 0.11).y += 0.07;
            const s = this._vs * Math.max(0.12, Math.abs(_fw.x)); // kameraya dönükken yüzü örtmesin
            fx.emit(_a.x, _a.y, _a.z, _fw.x * (0.3 + 0.22 * s), 0.05 + 0.05 * Math.random(), 0.035 + 0.05 * s, 0.035 + 0.025 * s);
          }
        }
      }
    }
  }
}

/** Soğuk havada nefes buharı: yumuşak, büyüyen, sönen bulutçuklar. */
export class BreathVapor {
  constructor(scene, { n = 36, color = 0x9aa6b2, wind = 0 } = {}) {
    this.ps = []; this.i = 0; this.wind = wind;
    const tex = softDot(64);
    for (let k = 0; k < n; k++) {
      const m = new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: 0, depthWrite: false, fog: true });
      const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 6; scene.add(s);
      this.ps.push({ s, age: 0, life: 1, vx: 0, vy: 0, a: 0, s0: 0.1 });
    }
  }
  emit(x, y, z, vx, vy, a, s0) {
    const p = this.ps[this.i++ % this.ps.length];
    p.s.position.set(x, y, z); p.vx = vx; p.vy = vy; p.a = a; p.s0 = s0;
    p.age = 0; p.life = 1.1 + Math.random() * 0.5; p.s.visible = true;
  }
  update(dt) {
    for (const p of this.ps) {
      if (!p.s.visible) continue;
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) { p.s.visible = false; continue; }
      p.vx *= 1 - Math.min(1, dt * 2.2); p.vy += dt * 0.05;
      p.s.position.x += (p.vx + this.wind * k) * dt; p.s.position.y += p.vy * dt;
      p.s.scale.setScalar(p.s0 + k * 0.26);
      p.s.material.opacity = p.a * Math.min(1, p.age / 0.12) * Math.pow(1 - k, 1.6);
    }
  }
}
