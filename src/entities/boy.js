// Oyuncu karakteri: koşar, zıplar, kenara tutunup tırmanır, çömelir/sürünür, kutu iter/çeker,
// merdiven çıkar, kol çeker. Ses: adım, iniş, nefes.
import * as THREE from 'three';
import { Actor, makeScarf } from './actor.js';
import { BreathRig } from './breathing.js';
import { moveBody, boxFree, bodyBox, overlap } from '../engine/physics.js';

const WALK = 1.7, RUN = 3.7, CROUCH = 1.1, CRAWL = 0.9, PUSH = 1.25;
// yükselirken daha hafif, düşerken daha ağır yerçekimi: zıplama "ağırlıklı" ve gerçekçi hissettirir (tepe ≈ 1 m, uçuş süresi aynı)
// Konum, adım içindeki ortalama hızla ilerletilir (sabit ivmede kesin): zıplama tepesi kare hızından bağımsız.
// JUMP_V, eski 60 Hz entegrasyonunun tepe yüksekliğini (≈0.94 m) koruyacak şekilde ayarlandı.
const GRAV = 19, GRAV_UP = 17, GRAV_DN = 23.5, JUMP_V = 5.66, MAX_FALL = 16;
const H_STAND = 1.22, H_CROUCH = 0.88, H_CRAWL = 0.55;
const HANG_DX = 0.19, HANG_DY = 1.36, CLIMB_T = 0.85, PUSH_GAP = 0.03;

// Ara sahnede bekleme animasyonunun ezebileceği temel klipler. 'breath' (soluma/eğilme) burada DEĞİL: sahnenin
// istediği soluma pozu bir sonraki karede beklemeyle ezilmesin (serbest oyunda pant() yine kendiliğinden biter).
const BASE_ANIMS = new Set(['idle', 'walk', 'run', 'crouch', 'crawl', 'jump', 'fall', 'push', 'pant', 'land']);
const LOCO = new Set(['idle', 'walk', 'run']);

export class Boy extends Actor {
  constructor(x, y, facing = 1) {
    super('boy', { x, y, height: 1.3, facing, w: 0.42, h: H_STAND });
    this.state = 'ground';
    this.onGround = true; this.ground = null;
    this.coyote = 0; this.jumpBuf = 0;
    this.crouched = false; this.crawling = false;
    this.pushing = null; this.hang = null; this.climbT = 0; this.onLadder = null;
    this.dead = false; this.frozen = false; this.hidden = false;
    this.stepDist = 0; this.fallStart = y; this.exert = 0; this.fear = 0;
    this.controlled = true; // oyuncu mu yönetiyor
    this.kneeling = false;
    this.airTime = 0;
    this.kindName = 'boy';
  }

  init(world) {
    super.init(world);
    this.world = world;
    this.breathRig = new BreathRig(this, { source: 'audio', relaxArms: 0.5, vapor: true });
  }

  // yorgun soluma: öne eğilip ellerini dizlerine koyar (klibin son kısmı), nefes ritmi üstüne eklenir
  pant(fade = 0.45) { if (this.anim.currentName !== 'breath') this.play('breath', { fade, loop: false, clamp: true, startAt: 0.64 }); }

  // Ara sahne devralmadan önce yumuşak duruş: mevcut hızdan ~dur sn'de doğrusal yavaşlar (tek karede durmaz).
  // Betik bu sırada walkTo verirse ya da çocuğu ters yöne çevirirse fren kendiliğinden biter.
  brake(dur = 0.25) {
    if (this.dead || !this.onGround || this.hang || this.onLadder || Math.abs(this.vx) < 0.4) return Promise.resolve();
    return new Promise(res => { this._brk?.res(); this._brk = { v: this.vx, dir: Math.sign(this.vx), t: 0, dur, res, clip: this.anim.currentName }; });
  }
  get braking() { return !!this._brk; }
  _brakeStep(dt) {
    const b = this._brk;
    const end = () => { this._brk = null; b.res(); };
    // betik çocuğu başka yere taşıdıysa (sete ışınlama) fren de biter
    const moved = b.lx != null && Math.abs(this.x - b.lx) > 0.3;
    if (moved || this.script || this.dead || !this.onGround || this.hang || this.onLadder || this.facing !== b.dir) { end(); return false; }
    // betik aynı karede 'idle' istediyse koşu klibini sıfırlamadan geri al (poz sıçramasın); yavaşladıkça kendisi geçer
    if (b.t === 0 && b.clip !== this.anim.currentName && LOCO.has(b.clip) && this.anim.currentName === 'idle') {
      const ra = this.anim.actions.get(b.clip), ia = this.anim.current;
      if (ra && ra.isRunning()) { ra.stopFading(); ra.setEffectiveWeight(1); ia.stopFading(); ia.setEffectiveWeight(0); ia.stop(); this.anim.current = ra; this.anim.currentName = b.clip; }
    }
    b.t += dt;
    const k = Math.max(0, 1 - b.t / b.dur), v = b.v * k;
    const r = moveBody(this, v * dt, 0, this.solids);
    this.vx = r.hitX ? 0 : v; b.lx = this.x;
    // kenardan taştıysa fren biter, normal fizik düşürür
    const probe = { x: this.x - this.w / 2 + 0.04, y: this.y - 0.08, w: this.w - 0.08, h: 0.07 };
    if (!this.solids.some(q => q.enabled && overlap(probe, q))) { this.onGround = false; end(); this.anim.update(dt); this._sync(dt); return true; }
    const sp = Math.abs(this.vx), cur = this.anim.currentName;
    if (LOCO.has(cur)) {
      if (sp > 2.6) this.play('run', { timeScale: sp / RUN * 1.05, fade: 0.18 });
      else if (sp > 0.35) this.play('walk', { timeScale: Math.max(0.6, sp / WALK) * 1.05, fade: 0.2 });
      else this.play('idle', { fade: 0.3 });
    }
    this._footsteps(dt, true);
    if (k <= 0 || r.hitX) { this.vx = 0; if (LOCO.has(this.anim.currentName)) this.play('idle', { fade: 0.3 }); end(); }
    this.anim.update(dt); this._sync(dt);
    return true;
  }

  addScarf() {
    if (this.scarf) return;
    this.scarf = makeScarf(1);
    const ok = this.attach('neck', this.scarf);
    if (ok) { this.scarf.position.set(0, 0.02, 0.0); }
  }

  get solids() { return this.world.solids; }

  kill(kind = 'catch', landed = false) {
    if (this.dead || this.world?.game?.transitioning) return;
    // tutunurken / merdivende / tırmanırken ölürse havada asılı kalmasın: düşsün
    if (this.hang || this.onLadder || this._lex) { this.onGround = false; this.vy = Math.min(this.vy, 0); }
    this._brk?.res();
    this.dead = true; this.pushing = null; this.hang = null; this.onLadder = null; this._lex = null; this._brk = null;
    this.vx = 0;
    const w = this.world;
    w.audio.sfx(landed ? 'impact_big' : kind === 'fall' ? 'death_fall' : 'catch', { x: this.x, y: this.y, gain: landed ? 0.7 : 1 });
    w.audio.breath('none');
    this.play('die', { loop: false, clamp: true, fade: 0.08 });
    w.game.onBoyDeath(kind);
  }

  // Tavan yüksekliği (x aralığında, y üstünde ilk katının altı)
  _headroom(h) { return boxFree({ x: this.x - this.w / 2, y: this.y + 0.02, w: this.w, h }, this.solids, s => !s.oneWay); }

  update(dt) {
    const w = this.world;
    if (this._brk && this._brakeStep(dt)) return;
    if (this.script) { super.update(dt); this._footsteps(dt, true); return; }
    if (this._lex && !this.dead) { this._ladderExit(dt); return; }
    if (this.dead || this.frozen || !this.controlled) {
      // yerçekimi yine de uygula (ölü düşerse)
      if (!this.onGround && !this.hang && !this.frozen) { const v0 = this.vy; this.vy = Math.max(-MAX_FALL, this.vy - GRAV * dt); const r = moveBody(this, 0, (v0 + this.vy) * 0.5 * dt, this.solids); if (r.ground) { this.onGround = true; this.vy = 0; } }
      if (!this.dead && !this.frozen && !this.controlled && this.onGround && !this.kneeling) this.play('idle');
      // ölüm klibi dünyanın yavaş çekiminden bağımsız, kendi hızına yakın oynar (yığılma ekran kararmadan görünsün)
      const ts = this.dead ? Math.min(2.4, 0.85 / Math.max(0.05, w?.timeScale ?? 1)) : 1;
      this.anim.update(dt * ts); this._sync(dt); return;
    }
    const inp = w.input;
    const ax = inp.axisX, ay = inp.axisY;

    // ---- Merdiven ----
    if (this.onLadder) { this._ladder(dt, ax, ay, inp); return; }
    // ---- Tutunma / tırmanma ----
    if (this.hang) { this._hang(dt, ax, ay, inp); return; }

    // ---- Çömelme / sürünme ----
    // yalnızca belirgin aşağı çekişte (çapraz başparmak koşarken çömeltmesin; alçak açıklıklarda zaten kendiliğinden eğilir)
    const wantCrouch = ay < -0.6 && -ay > Math.abs(ax) * 1.4 && this.onGround;
    const forced = !this._headroom(H_STAND);
    const forcedCrawl = !this._headroom(H_CROUCH);
    // Alçak bir açıklığa doğru yürürken kendiliğinden eğil/sürün (dokunmatikte aşağı çekmeyi bilmek gerekmesin).
    // Duvar ya da alçak engel her yükseklikte kapalıdır: o zaman hiçbir şey yapma.
    let autoCrouch = false, autoCrawl = false;
    if (this.onGround && Math.abs(ax) > 0.1 && !this.pushing) {
      const ahead = h => boxFree({ x: this.x - this.w / 2 + Math.sign(ax) * 0.2, y: this.y + 0.02, w: this.w, h }, this.solids, s => !s.oneWay);
      if (!ahead(H_STAND)) { if (ahead(H_CROUCH)) autoCrouch = true; else if (ahead(H_CRAWL)) autoCrawl = true; }
    }
    this.crouched = this.onGround && (wantCrouch || forced || autoCrouch || autoCrawl);
    this.crawling = this.crouched && (forcedCrawl || autoCrawl);
    this.h = this.crawling ? H_CRAWL : this.crouched ? H_CROUCH : H_STAND;

    // ---- İtme/çekme ----
    if (this.pushing && (!inp.grabHeld || !this.onGround || this.pushing.removed)) this.pushing = null;
    if (!this.pushing && inp.grabHeld && this.onGround && !this.crouched) {
      const c = this._adjacentCrate();
      if (c) { this.pushing = c; this.face(c.x > this.x ? 1 : -1); w.audio.sfx('cloth', { x: this.x, y: this.y, gain: 0.4 }); }
    }
    // ---- Kol / etkileşim ----
    if (inp.grabPressed && this.onGround && !this.pushing) {
      const it = w.entities.find(e => e.interact && !e.removed && Math.abs(e.x - this.x) < (e.reach ?? 0.9) && Math.abs((e.y ?? this.y) - this.y) < 1.6 && (!e.canInteract || e.canInteract(this)));
      if (it) { it.interact(this, w); }
    }

    // ---- Yatay hız ----
    let target;
    const mag = Math.abs(ax);
    if (this.pushing) target = ax * PUSH;
    else if (this.crawling) target = ax * CRAWL;
    else if (this.crouched) target = ax * CROUCH;
    else target = Math.sign(ax) * (mag > 0.75 ? RUN : mag > 0.05 ? WALK + (RUN - WALK) * Math.max(0, (mag - 0.4) / 0.35) * (mag > 0.4 ? 1 : 0) : 0);
    const acc = this.onGround ? 20 : 9;
    this.vx += (target - this.vx) * Math.min(1, acc * dt);
    if (Math.abs(this.vx) < 0.02 && target === 0) this.vx = 0;
    if (!this.pushing && Math.abs(ax) > 0.1) this.face(Math.sign(ax));

    // ---- Zıplama ----
    if (inp.jumpPressed) this.jumpBuf = 0.15; else this.jumpBuf -= dt;
    if (this.onGround) this.coyote = 0.1; else this.coyote -= dt;
    // merdivene tutun
    if ((ay > 0.5 || inp.jumpPressed) && !this.pushing) {
      const l = w.ladders.find(l => Math.abs(l.x - this.x) < 0.45 && this.y >= l.y0 - 0.1 && this.y < l.y1 - 0.3);
      if (l && (ay > 0.5)) { this.onLadder = l; this.x = l.x; this.vx = this.vy = 0; this.jumpBuf = 0; this.play('climb', { timeScale: 0 }); return; }
    }
    if (this.jumpBuf > 0 && this.coyote > 0 && !this.pushing && !this.crawling && this._headroom(H_STAND + 0.2)) {
      this.vy = JUMP_V * (this.crouched ? 0.85 : 1); this.onGround = false; this.coyote = 0; this.jumpBuf = 0;
      this.crouched = false; this.h = H_STAND;
      this.play('jump', { loop: false, fade: 0.08, timeScale: 1.25, startAt: 0.12 });
      this._dipV = -0.9; // ayaklar yerden itilirken gövde kısa bir an çöker-açılır
      w.audio.sfx('cloth', { x: this.x, y: this.y, gain: 0.5 });
      this.exert = Math.min(1, this.exert + 0.15);
    }
    if (!inp.jumpHeld && !this.vaulting && this.vy > 2) this.vy -= GRAV_UP * 0.8 * dt; // değişken zıplama yüksekliği

    // ---- Yerçekimi + hareket ----
    const wasGround = this.onGround;
    const vy0 = this.vy;
    this.vy = Math.max(-MAX_FALL, this.vy - (this.vy > 0 ? GRAV_UP : GRAV_DN) * dt);
    const vyStep = (vy0 + this.vy) * 0.5; // adım ortalaması (trapez): yükseklik dt'ye bağlı değil
    let dx = this.vx * dt;
    let rx;
    const pulling = this.pushing && Math.sign(dx) === -Math.sign(this.pushing.x - this.x) && dx !== 0;
    if (pulling) {
      // çekerken önce çocuk yürür; kutu yalnızca çocuğun gerçekten gittiği kadar gelir (sırtı duvara dayanınca kutu içine girmesin)
      const x0 = this.x;
      rx = moveBody(this, dx, 0, this.solids, s => s !== this.pushing.solid);
      this.pushing.tryMove(this.x - x0);
    } else {
      if (this.pushing) dx = this.pushing.tryMove(dx); // iterken kutu önden gider
      rx = moveBody(this, dx, 0, this.solids, s => s !== this.pushing?.solid);
    }
    if (this.pushing) {
      // kutuya yapış: eller yüzeyde, arada boşluk kalmasın
      const c = this.pushing, side = c.x > this.x ? 1 : -1;
      const want = side > 0 ? c.solid.x - this.w / 2 - PUSH_GAP : c.solid.right + this.w / 2 + PUSH_GAP;
      const d = want - this.x;
      if (Math.abs(d) > 0.002) moveBody(this, Math.sign(d) * Math.min(Math.abs(d), Math.max(0.012, Math.abs(d) * Math.min(1, dt * 12))), 0, this.solids, s => s !== c.solid);
    }
    let stepped = false;
    // basamak çıkma
    if (rx.hitX && (this.onGround || this.vy < 1.5) && !this.pushing && rx.hitX.top - this.y < 0.36 && rx.hitX.top - this.y > 0) {
      const box = bodyBox(this); box.y = rx.hitX.top + 0.01; box.x += Math.sign(dx) * 0.05;
      if (boxFree(box, this.solids)) { this.y = rx.hitX.top + 0.01; this.x += Math.sign(dx) * 0.05; stepped = true; }
    }
    // alçak engelin üstünden sekme (koşarken otomatik)
    else if (rx.hitX && Math.abs(ax) > 0.2 && !this.pushing && !this.crawling && this.vy < 1 && rx.hitX.climb !== false) {
      const sd = rx.hitX, dh = sd.top - this.y, side = sd.x >= this.x ? 1 : -1;
      const room = { x: side > 0 ? sd.x + 0.02 : sd.right - this.w - 0.02, y: sd.top + 0.02, w: this.w, h: H_CROUCH };
      if (dh >= 0.36 && dh <= 0.75 && Math.sign(ax) === side && boxFree(room, this.solids)) {
        this.vy = Math.sqrt(2 * GRAV_UP * (dh + 0.19)); this.onGround = false; this.vaulting = true; this.coyote = 0;
        this.vx = side * Math.max(Math.abs(this.vx), 2.4);
        this.play('jump', { loop: false, fade: 0.06, timeScale: 1.6, startAt: 0.15 });
        w.audio.sfx('cloth', { x: this.x, y: this.y, gain: 0.5 });
        this.exert = Math.min(1, this.exert + 0.1);
      }
    }
    // duvara dayanmışken yerinde koşmasın (animasyon/ayak sesi durur)
    this._wallBlock = !!(rx.hitX && !stepped && this.onGround && !this.vaulting && (!this.pushing || pulling) && Math.abs(rx.dx ?? dx) > 0 && Math.abs(this.vx) > 0.3);
    if (this._wallBlock) this.vx = Math.sign(this.vx) * Math.min(Math.abs(this.vx), 0.5);
    const ry = moveBody(this, 0, vyStep * dt, this.solids, s => s !== this.pushing?.solid);
    if (ry.ground) {
      this.vaulting = false;
      if (!wasGround) this._land();
      this.onGround = true; this.ground = ry.ground; this.vy = 0; this.airTime = 0;
    } else {
      if (ry.ceiling && this.vy > 0) this.vy = 0;
      this.onGround = false; this.airTime += dt;
      if (wasGround && this.vy <= 0) this.fallStart = this.y;
    }
    if (this.onGround && !ry.ground) this.onGround = false;
    if (!this.onGround && this.vy > 0) this.fallStart = this.y;

    // ---- Kenara tutunma ----
    if (!this.onGround && !this.pushing && this.vy < 3) {
      const wall = rx.hitX || this._wallAhead(Math.abs(ax) > 0.2 && Math.sign(ax) === this.facing ? 0.22 : 0.06);
      if (wall && wall.climb && Math.abs(ax) > 0.2 || (wall && wall.climb && this.vy < 0)) this._tryGrab(wall);
    }

    // ---- Su ----
    const water = w.waters.find(v => this.x > v.x0 && this.x < v.x1);
    if (water && this.y < water.y && water.deep && this.y < water.y - water.deep * 0.8) this.kill('drown');

    // ---- Düşüp ölme ----
    if (this.y < (w.killY ?? -30)) this.kill('fall');
    if (this.dead) { this.anim.update(dt); this._sync(dt); return; } // ölümden sonra adım/nefes sesi gelmesin

    this._animate(dt, ax);
    this._footsteps(dt);
    this._breath(dt);
    this.anim.update(dt);
    this._sync(dt);
    if (this.pushing) {
      const c = this.pushing, side = c.x > this.x ? 1 : -1;
      const fx = (side > 0 ? c.solid.x : c.solid.right) - side * 0.015;
      const hy = Math.min(this.y + 0.74, c.solid.top - 0.1);
      this._pushW = Math.min(1, (this._pushW || 0) + dt * 6);
      this.reachHand('Left', fx, hy, null, this._pushW); this.reachHand('Right', fx, hy - 0.04, null, this._pushW);
    } else this._pushW = 0;
    if (this.scarf) { const t = w.time; for (const [i, tl] of this.scarf.userData.tails.entries()) tl.rotation.x = 0.4 + Math.sin(t * 3 + i) * 0.1 + Math.min(0.9, Math.abs(this.vx) * 0.25); }
  }

  // Görsel ağırlık: iniş/kalkışta yaylanma, havada ve koşarken öne eğilme (fiziği değiştirmez)
  _sync(dt) {
    super._sync(dt);
    // kritik sönümlü yay: _dip (m) -> 0
    this._dip = this._dip || 0; this._dipV = this._dipV || 0;
    const kS = 260, kD = 2 * Math.sqrt(kS) * 0.8;
    this._dipV += (-kS * this._dip - kD * this._dipV) * dt; this._dip += this._dipV * dt;
    this._dip = Math.max(-0.16, Math.min(0.05, this._dip));
    const free = !this.hang && !this.pushing && !this.onLadder && !this.crawling && !this.script;
    // ayaklar yerde kalsın: kökten (ayak hizası) hafif dikey sıkışma — dizler esniyor gibi okunur
    const sq = free ? this._dip * 0.38 : 0;
    this.holder.scale.set(1 - sq * 0.35, 1 + sq, 1 - sq * 0.35);
    let lean = 0;
    if (free) {
      const v = Math.max(-1, Math.min(1, this.vx / RUN)) * this.facing;
      lean = this.onGround ? (Math.abs(this.vx) > 2.6 ? 0.07 * v : 0) : 0.1 * v + Math.max(-0.06, Math.min(0.05, -this.vy * 0.012));
    }
    this._lean = (this._lean || 0) + (lean - (this._lean || 0)) * Math.min(1, dt * 8);
    this.holder.rotation.order = 'YXZ'; this.holder.rotation.x = this._lean;
  }

  _wallAhead(reach = 0.06) {
    const box = bodyBox(this); box.x += this.facing * reach;
    for (const s of this.solids) if (s.enabled && !s.oneWay && overlap(box, s)) return s;
    return null;
  }

  _tryGrab(s) {
    const top = s.top;
    const reachLo = this.y + 0.95, reachHi = this.y + 1.75;
    if (top < reachLo || top > reachHi) return false;
    const side = s.x >= this.x ? 1 : -1; // duvar sağda mı
    const edgeX = side > 0 ? s.x : s.right;
    // üstünde yer var mı
    const room = { x: side > 0 ? s.x + 0.02 : s.right - this.w - 0.02, y: top + 0.02, w: this.w, h: H_CROUCH };
    if (!boxFree(room, this.solids)) return false;
    // Asılı duruş: gövde duvardan bir göğüs kalınlığı uzakta, eller kenarın üstünde (IK ile oturur)
    this.hang = { s, side, top, edgeX, t: 0, sx: this.x, sy: this.y, hx: edgeX - side * HANG_DX, hy: top - HANG_DY };
    this.face(side); this.yaw = side * Math.PI / 2;
    this.vx = this.vy = 0;
    this.play('hang', { fade: 0.08, loop: false, clamp: true, startAt: 0.8, timeScale: 0 });
    this.world.audio.sfx('cloth', { x: this.x, y: this.y, gain: 0.6 });
    this.world.audio.footstep(s.mat, this.x, this.y + 1, 0.4);
    return true;
  }

  _hang(dt, ax, ay, inp) {
    const h = this.hang;
    h.t += dt;
    let grip = 1; // ellerin kenara kilitlenme ağırlığı
    const ss = k => k * k * (3 - 2 * k);
    if (h.climbing) {
      // 1) eller kenarda, gövde kendini yukarı çeker  2) çömelerek kenarın üstüne geçer  3) doğrulur
      h.ct += dt;
      const k = Math.min(1, h.ct / CLIMB_T);
      if (k < 0.45) {
        const e = ss(k / 0.45);
        this.y = h.y0 + (h.top - 0.72 - h.y0) * e;
        this.x = h.x0 + (h.edgeX - h.side * 0.12 - h.x0) * e;
      } else {
        if (!h.phase2) { h.phase2 = true; this.play('crouch', { fade: 0.14, timeScale: 0.0001 }); h.y1 = this.y; h.x1 = this.x; this.world.audio.footstep(h.s.mat, this.x, h.top, 0.5); }
        const e = ss((k - 0.45) / 0.55);
        this.y = h.y1 + (h.top - h.y1) * Math.min(1, e * 1.25);
        this.x = h.x1 + (h.edgeX + h.side * 0.34 - h.x1) * e;
        grip = 1 - Math.min(1, (k - 0.45) / 0.3);
      }
      if (k >= 1) {
        this.hang = null; this.onGround = true; this.vy = 0; this.y = h.top; this.ground = h.s;
        this.play('idle', { fade: 0.3 }); this.anim.update(dt); this._sync(dt); return;
      }
    } else {
      // kenara yumuşakça otur
      const k = ss(Math.min(1, h.t / 0.12));
      this.x = h.sx + (h.hx - h.sx) * k; this.y = h.sy + (h.hy - h.sy) * k;
      if (h.t > 0.15 && (inp.jumpPressed || ay > 0.5 || ax * h.side > 0.5)) {
        h.climbing = true; h.ct = 0; h.y0 = this.y; h.x0 = this.x;
        this.world.audio.sfx('cloth', { x: this.x, y: this.y, gain: 0.7 });
        this.world.audio.sfx('gasp', { x: this.x, y: this.y, gain: 0.25 });
        this.exert = Math.min(1, this.exert + 0.25);
      } else if (h.t > 0.15 && (ay < -0.5 || ax * h.side < -0.5)) {
        this.hang = null; this.vy = 0; this.x -= h.side * 0.08; this.play('fall');
        this.anim.update(dt); this._sync(dt); return;
      }
    }
    this.anim.update(dt); this._sync(dt);
    // eller kenarın üst köşesinde
    const ex = h.edgeX + h.side * 0.06;
    this.reachHand('Left', ex, h.top + 0.03, null, grip);
    this.reachHand('Right', ex, h.top + 0.03, null, grip);
  }

  _ladder(dt, ax, ay, inp) {
    const l = this.onLadder;
    const a = this.anim.current;
    this.vy = ay * 1.6;
    this.y += this.vy * dt;
    if (a) a.timeScale = ay * 1.4;
    if (this.y >= l.y1 - 1.0 && ay > 0) {
      // üstten çık
      // merdivenin çıktığı platformun gerçek üstüne, boş yere bas (çatının içine ışınlanma/titreme olmasın)
      let best = null;
      for (const side of [this.facing, -this.facing]) {
        for (const s of this.solids) {
          if (!s.enabled || s.top < l.y1 - 0.6 || s.top > l.y1 + 0.9) continue;
          const nx = side > 0 ? Math.max(this.x + 0.4, s.x + this.w / 2 + 0.05) : Math.min(this.x - 0.4, s.right - this.w / 2 - 0.05);
          if (nx - this.w / 2 < s.x - 0.01 || nx + this.w / 2 > s.right + 0.01 || Math.abs(nx - this.x) > 1.2) continue;
          if (!boxFree({ x: nx - this.w / 2, y: s.top + 0.01, w: this.w, h: this.h }, this.solids)) continue;
          if (!best || s.top > best.y) best = { x: nx, y: s.top + 0.01, side };
        }
        if (best) break;
      }
      this.onLadder = null; this.vy = 0; this.vx = 0;
      const to = best || { x: this.x + this.facing * 0.4, y: l.y1 + 0.01, side: this.facing };
      // tek karede ışınlanmasın: önce gövde basamakların üstüne çekilir, sonra çömelerek platforma geçer, doğrulur
      this.face(to.side);
      this._lex = { t: 0, x0: this.x, y0: this.y, x1: to.x, y1: to.y, side: to.side };
      this.world.audio.sfx('cloth', { x: this.x, y: this.y, gain: 0.5 });
      this.anim.update(dt); this._sync(dt); return;
    } else if (this.y <= l.y0 && ay < 0) { this.onLadder = null; this.y = l.y0; this.play('idle'); }
    else if (inp.jumpPressed && Math.abs(ax) > 0.3) { this.onLadder = null; this.vx = Math.sign(ax) * 2; this.vy = 3; this.face(Math.sign(ax)); }
    if (Math.floor(this.y * 3) !== this._lstep) { this._lstep = Math.floor(this.y * 3); this.world.audio.footstep('wood', this.x, this.y, 0.4); }
    this.anim.update(dt); this._sync(dt);
  }

  _ladderExit(dt) {
    const e = this._lex, T = 0.65;
    e.t += dt;
    const k = Math.min(1, e.t / T), ss = q => q * q * (3 - 2 * q);
    if (k < 0.55) { // yukarı: ayaklar platform hizasına
      const q = ss(k / 0.55);
      this.y = e.y0 + (e.y1 - e.y0) * q;
      this.x = e.x0 + (e.x1 - e.x0) * 0.15 * q;
      const a = this.anim.current; if (a && this.anim.currentName === 'climb') a.timeScale = 1.4;
    } else { // yana: platformun üstüne
      if (!e.p2) { e.p2 = true; this.play('crouch', { fade: 0.12, timeScale: 0.0001 }); this.world.audio.footstep(this.world.surfaceAt(e.x1, e.y1), e.x1, e.y1, 0.5); }
      const q = ss((k - 0.55) / 0.45);
      this.y = e.y1;
      this.x = e.x0 + (e.x1 - e.x0) * (0.15 + 0.85 * q);
    }
    if (k >= 1) {
      this._lex = null; this.x = e.x1; this.y = e.y1; this.onGround = true; this.vy = 0;
      this.play('idle', { fade: 0.3 });
    }
    this.anim.update(dt); this._sync(dt);
  }

  _adjacentCrate() {
    for (const e of this.world.entities) {
      if (!e.isCrate || e.removed) continue;
      const s = e.solid;
      if (Math.abs((s.y) - this.y) > 0.3) continue;
      const gapR = s.x - (this.x + this.w / 2), gapL = (this.x - this.w / 2) - s.right;
      if ((gapR >= -0.05 && gapR < 0.14) || (gapL >= -0.05 && gapL < 0.14)) return e; // yalnızca gerçekten bitişikse tut (uzaktan yapışma olmasın)
    }
    return null;
  }

  _land() {
    const fall = this.fallStart - this.y;
    const w = this.world;
    const surf = w.surfaceAt(this.x, this.y, this.ground);
    if (fall > 7.5) { this.kill('fall', true); return; }
    w.audio.land(surf, this.x, this.y, Math.min(1, 0.3 + fall / 4));
    // iniş: dizler düşüş yüksekliğiyle orantılı esner (yay gibi), sert inişte diz çöker
    this._dipV = -Math.min(2.6, 0.5 + fall * 0.9);
    if (fall > 2.5) { w.camera.shake(0.12 * fall, 0.25); this.play('kneel', { loop: false, fade: 0.05, timeScale: 2.5 }); this._landLock = 0.35; w.audio.sfx('gasp', { x: this.x, y: this.y, gain: 0.6 }); }
    else if (fall > 1.0 && Math.abs(this.vx) < 1.2) { this.play('crouch', { timeScale: 0.0001, fade: 0.05 }); this._landLock = 0.12; w.camera.shake(0.04 * fall, 0.12); }
    if (surf === 'water') w.audio.sfx('splash', { x: this.x, y: this.y, gain: Math.min(1, 0.4 + fall / 3) });
    this.fallStart = this.y;
  }

  _animate(dt, ax) {
    if (this._landLock > 0) { this._landLock -= dt; this.vx *= 0.6; return; }
    const sp = this._wallBlock ? 0 : Math.abs(this.vx);
    // kol çekme / eşya alma tek seferlik animasyonu aynı karede bekleme animasyonuyla ezilmesin
    if (this._actLock > 0) { this._actLock -= dt; if (sp < 0.3 && this.onGround) return; this._actLock = 0; }
    // ara sahnede betiğin oynattığı duygu animasyonu (diz çökme, bakma, eğilip alma) bir sonraki karede beklemeyle ezilmesin
    if (this.world?.cutscene && this.onGround && sp < 0.15 && !BASE_ANIMS.has(this.anim.currentName)) return;
    if (!this.onGround) {
      const cur = this.anim.currentName;
      // 'fall' klibi öne dalan bir poz: yalnızca gerçek (yüksek) düşüşte. Normal zıplamada zıplama klibi sonunda kalır,
      // inişte çocuk öne kapaklanmış gibi görünmez
      const drop = this.fallStart - this.y;
      if (this.vy < -3 && (drop > 1.6 || this.airTime > 0.95)) this.play('fall', { fade: 0.35, timeScale: 1.2 });
      // kenardan yürüyerek düşünce havada koşmaya devam etmesin: kısa düşüşte zıplama klibinin iniş kısmı
      else if (cur !== 'jump' && cur !== 'fall' && this.airTime > 0.16 && this.vy < -1.5) this.play('jump', { loop: false, fade: 0.15, timeScale: 0.7, startAt: 0.5 });
      return;
    }
    if (this.pushing) {
      const pushingDir = Math.sign(this.vx) === this.facing;
      if (sp > 0.05) this.play(pushingDir ? 'push' : 'walk', { timeScale: pushingDir ? 1.1 : -0.7, fade: 0.2, startAt: pushingDir ? 0.25 : 0 });
      else { this.play('push', { timeScale: 0.0001, fade: 0.2, startAt: 0.3 }); }
      return;
    }
    if (this.crawling) { this.play('crawl', { reverse: true, timeScale: sp > 0.05 ? 1.1 : 0.0001 }); return; }
    if (this.crouched) { this.play('crouch', { timeScale: sp > 0.05 ? sp / CROUCH * 1.1 : 0.0001 }); return; }
    if (sp > 2.6) this.play('run', { timeScale: sp / RUN * 1.05, fade: 0.18 });
    else if (sp > 0.15) this.play('walk', { timeScale: Math.max(0.6, sp / WALK) * 1.05, fade: 0.25 });
    else if (this.exert > 0.5) this.pant();
    else this.play('idle', { fade: 0.35 });
  }

  _footsteps(dt, scripted = false) {
    const sp = this._wallBlock && !scripted ? 0 : Math.abs(this.vx);
    if (!scripted && (!this.onGround || sp < 0.1)) { this.stepDist = 0.25; return; }
    if (sp < 0.1) return;
    this.stepDist += sp * dt;
    const stride = sp > 2.6 ? 0.95 : this.crawling ? 0.45 : 0.55;
    if (this.stepDist >= stride) {
      this.stepDist = 0;
      const surf = this.world.surfaceAt(this.x, this.y, this.ground);
      this.world.audio.footstep(surf, this.x, this.y, this.crawling ? 0.25 : this.crouched ? 0.35 : sp > 2.6 ? 1 : 0.6);
      if (surf === 'water') this.world.burst.emit(this.x, this.y + 0.05, 0.2, 6, { color: 0x8899aa, speed: 1.5, up: 1.2, life: 0.5, gravity: -9 });
    }
  }

  _breath(dt) {
    if (this.dead) return; // ölüm 'none' yaptı: sakin nefes geri gelmesin
    const sp = Math.abs(this.vx);
    if (sp > 2.6 || this.hang?.climbing) this.exert = Math.min(1, this.exert + dt * 0.09);
    else this.exert = Math.max(0, this.exert - dt * 0.06);
    const a = this.world.audio;
    let st = 'calm';
    if (this.fear > 0.6) st = 'panic'; else if (this.fear > 0.25) st = 'fear';
    else if (this.exert > 0.45) st = 'exert';
    if (this.crouched && this.fear > 0.2 && sp < 0.2) st = 'hold';
    // ara sahne sesi değiştirmiş olabilir: önbelleğe değil, sesin gerçek durumuna bak
    const cur = a.breathState?.() ?? this._bstate;
    if (st !== cur) { this._bstate = st; a.breath(st); }
    this.fear = Math.max(0, this.fear - dt * 0.15);
  }
}
