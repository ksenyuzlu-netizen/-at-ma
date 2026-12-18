// Sözsüz sinematik yönetmeni: oyuncu girdisini kilitler, letterbox, kamera, zamanlama yardımcıları.
export class Director {
  constructor(game) { this.game = game; this.running = 0; }

  get w() { return this.game.world; }

  // fn(c) async; c üzerindeki yardımcılarla sahne yazılır
  async run(fn, { letterbox = true, lockInput = true, skippable = false } = {}) {
    const g = this.game, w = this.w;
    // koşarken başlayan sahnede çocuk tek karede durmasın: ~0.25 sn'de yavaşlar (betik walkTo verirse ya da
    // çocuğu ters çevirirse fren kendiliğinden biter)
    if (!this.running && w.boy && !w.boy.dead && w.controlled === w.boy && !w.boy.script) w.boy.brake?.(0.25);
    this.running++;
    w.cutscene = true;
    if (lockInput) g.input.locked = true;
    g.input.setTouchVisible(false);
    if (letterbox) w.tween(g.renderer.post, 'letterbox', 1, 1.0);
    const token = w;
    const c = this.api(token);
    try { await fn(c); }
    catch (e) { if (e !== 'abort') console.error(e); }
    finally {
      if (this.w === token) {
        this.running--;
        if (this.running <= 0) {
          this.running = 0;
          w.cutscene = false; g.input.locked = false; g.input.setTouchVisible(true);
          w.camera.setOverride(null);
          // bantlar hemen çekilmez: ardından başka sahne geliyorsa gidip gelmesin
          const t0 = w.time, f = () => { if (this.running > 0) return w.updaters.splice(w.updaters.indexOf(f), 1); if (w.time - t0 > 1.1) { w.updaters.splice(w.updaters.indexOf(f), 1); w.tween(g.renderer.post, 'letterbox', 0, 0.9); } };
          w.updaters.push(f);
        }
      }
    }
  }

  api(token) {
    const g = this.game;
    const w = () => { if (g.world !== token) throw 'abort'; return token; };
    const c = {
      world: token, game: g, audio: g.audio, post: g.renderer.post, cam: g.cam,
      wait: (s) => new Promise((res, rej) => { const t0 = token.time; const f = () => { if (g.world !== token) return rej('abort'); if (token.time - t0 >= s) { token.updaters.splice(token.updaters.indexOf(f), 1); res(); } }; token.updaters.push(f); }),
      until: (cond, timeout = 60) => new Promise((res, rej) => { const t0 = token.time; const f = () => { if (g.world !== token) return rej('abort'); if (cond() || token.time - t0 > timeout) { token.updaters.splice(token.updaters.indexOf(f), 1); res(); } }; token.updaters.push(f); }),
      // o: {x, y, z, dist, height, yaw, fov, k}. k: yumuşak geçiş hızı. cut: true (ya da k >= 30) → sert kesme:
      // konum, hedef ve görüş açısı aynı karede yerine oturur (ara kare ve sonradan zoom kayması olmaz)
      camTo: (o) => { w(); g.cam.setOverride({ ...o }); },
      // çocuğu yumuşakça durdur (Boy.brake): await c.brake() ya da c.brake(0.3)
      brake: (s = 0.25) => w().boy?.brake?.(s) ?? Promise.resolve(),
      camFree: () => { w(); g.cam.setOverride(null); },
      fade: (to, s = 1) => w().tween(g.renderer.post, 'fade', to, s),
      tween: (obj, key, to, s, e) => w().tween(obj, key, to, s, e),
      letterbox: (on, s = 0.8) => w().tween(g.renderer.post, 'letterbox', on ? 1 : 0, s),
      shake: (a, d) => g.cam.shake(a, d),
      flash: async (a = 0.8, s = 0.6) => { g.renderer.post.flash = a; await w().tween(g.renderer.post, 'flash', 0, s, 'out'); },
      slowmo: async (scale, s) => { token.timeScale = scale; await c.realWait(s); token.timeScale = 1; },
      realWait: (s) => new Promise(res => setTimeout(res, s * 1000)),
      sfx: (n, o) => g.audio.sfx(n, o), stinger: (k) => g.audio.stinger(k),
    };
    return c;
  }
}
