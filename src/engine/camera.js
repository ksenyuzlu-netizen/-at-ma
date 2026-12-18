// Sinematik kamera: hedefi yumuşak takip, ileriye bakış, sınırlar, sarsıntı, el kamerası titremesi,
// sinematik geçişler (tween) ve dolly.
import * as THREE from 'three';

const smooth = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class CameraRig {
  constructor(aspect) {
    this.cam = new THREE.PerspectiveCamera(32, aspect, 0.1, 400);
    this.focus = new THREE.Vector3(0, 1.2, 0);   // bakılan nokta
    this.dist = 11;                               // kameranın odaktan uzaklığı (z)
    this.height = 1.6;                            // odak üstü yükseklik
    this.pitch = -0.035;
    this.yaw = 0;
    this.target = null;                           // {x, y} takip hedefi
    this.lookAhead = 1.6;
    this.offset = new THREE.Vector2(0, 0.9);
    this.bounds = { minX: -1e9, maxX: 1e9, minY: -1e9, maxY: 1e9 };
    this._shake = 0; this._shakeT = 0;
    this.handheld = 0.6;
    this.override = null;                         // {focus, dist, height, yaw} sinematik
    this._ov = 0;
    this._vel = 0;
    this.distTarget = 11; this.heightTarget = 1.6; this.yawTarget = 0;
    this.zoomK = 1.5;
    this.fovTarget = 32;
  }

  setAspect(a) { this.cam.aspect = a; this.cam.updateProjectionMatrix(); }

  snap() {
    if (!this.target) return;
    this.focus.set(this.target.x + this.offset.x, this.target.y + this.offset.y, 0);
    this.dist = this.distTarget; this.height = this.heightTarget; this.yaw = this.yawTarget;
  }

  shake(amount, dur = 0.4) { this._shake = Math.max(this._shake, amount); this._shakeT = Math.max(this._shakeT, dur); }

  // Sinematik: belirli bir noktaya kamera; null verilirse oyuncuya döner.
  // o.cut (ya da k >= 30): sert kesme — konum, hedef ve görüş açısı aynı karede yerine oturur, ara kare olmaz.
  setOverride(o) {
    this.override = o;
    if (o && (o.cut || (o.k ?? 0) >= 30)) this.cut(o);
  }

  // Kamerayı anında yerleştir (o: {x, y, z, dist, height, yaw, fov}); o verilmezse geçerli override/hedef
  cut(o = this.override) {
    if (o) {
      this.focus.set(o.x ?? this.focus.x, o.y ?? this.focus.y, o.z || 0);
      this.dist = o.dist ?? this.distTarget; this.height = o.height ?? this.heightTarget; this.yaw = o.yaw ?? 0;
    } else this.snap();
    const fov = o?.fov ?? this.fovTarget;
    if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    this._place(0);
  }

  update(dt, t) {
    let fx, fy, fz = 0;
    if (this.override) {
      const o = this.override;
      fx = o.x; fy = o.y; fz = o.z || 0;
      const k = o.k ?? 1.2;
      this.focus.x = smooth(this.focus.x, fx, k, dt);
      this.focus.y = smooth(this.focus.y, fy, k, dt);
      this.focus.z = smooth(this.focus.z, fz, k, dt);
      this.dist = smooth(this.dist, o.dist ?? this.distTarget, k, dt);
      this.height = smooth(this.height, o.height ?? this.heightTarget, k, dt);
      this.yaw = smooth(this.yaw, o.yaw ?? 0, k, dt);
    } else if (this.target) {
      const tg = this.target;
      const vx = tg.vx || 0;
      this._vel = smooth(this._vel, Math.max(-1, Math.min(1, vx / 3.5)), 1.2, dt);
      fx = tg.x + this.offset.x + this._vel * this.lookAhead;
      fy = tg.y + this.offset.y;
      fx = Math.max(this.bounds.minX, Math.min(this.bounds.maxX, fx));
      fy = Math.max(this.bounds.minY, Math.min(this.bounds.maxY, fy));
      this.focus.x = smooth(this.focus.x, fx, 3.2, dt);
      // dikey takip: düşerken / hedef kadrajın çok altına inince hızlanır (çocuk ekranın altında kalmasın)
      // (normal zıplamada değil: yalnızca gerçek düşüşte, ~1.2 m'den fazla)
      const below = this.focus.y - fy, falling = (tg.vy || 0) < -2.5 && (tg.fallStart ?? tg.y) - tg.y > 1.2;
      const kyWant = falling || below > 0.8 ? Math.min(9, 3.5 + Math.max(0, below - 0.5) * 3 + (falling ? 2.5 : 0)) : 2.2;
      this._ky = smooth(this._ky ?? 2.2, kyWant, 8, dt);
      this.focus.y = smooth(this.focus.y, fy, this._ky, dt);
      this.focus.z = smooth(this.focus.z, 0, 2, dt);
      this.dist = smooth(this.dist, this.distTarget, this.zoomK, dt);
      this.height = smooth(this.height, this.heightTarget, this.zoomK, dt);
      this.yaw = smooth(this.yaw, this.yawTarget, 1, dt);
    }
    // El kamerası (yavaş Perlin benzeri titreme)
    const hh = this.handheld * 0.02;
    const nx = Math.sin(t * 0.7) * 0.6 + Math.sin(t * 1.9 + 1.3) * 0.3 + Math.sin(t * 3.1 + 0.2) * 0.1;
    const ny = Math.sin(t * 0.53 + 2) * 0.6 + Math.sin(t * 1.7 + 0.7) * 0.4;
    // sarsıntı
    let sx = 0, sy = 0;
    if (this._shakeT > 0) {
      this._shakeT -= dt;
      const a = this._shake * Math.max(0, this._shakeT) * 2;
      sx = (Math.random() - 0.5) * a; sy = (Math.random() - 0.5) * a;
      if (this._shakeT <= 0) this._shake = 0;
    }
    const c = this.cam;
    // görüş açısı geçişi kamera hareketiyle aynı hızda (hızlı geçişte hızlı); sert kesmede zaten yerinde
    const fovK = Math.max(1.5, this.override?.k ?? 1.5);
    const fov = smooth(c.fov, this.override?.fov ?? this.fovTarget, fovK, dt);
    if (Math.abs(fov - c.fov) > 0.001) { c.fov = fov; c.updateProjectionMatrix(); }
    this._hh = [nx * hh * 4, ny * hh * 4]; this._sh = [sx, sy];
    this._place();
  }

  _place(useShake = 1) {
    const c = this.cam, [hx, hy] = this._hh || [0, 0], [sx, sy] = useShake ? this._sh || [0, 0] : [0, 0];
    c.position.set(
      this.focus.x + Math.sin(this.yaw) * this.dist + sx,
      this.focus.y + this.height + sy,
      this.focus.z + Math.cos(this.yaw) * this.dist,
    );
    c.lookAt(this.focus.x + hx, this.focus.y + this.pitch * this.dist + hy, this.focus.z);
  }
}
