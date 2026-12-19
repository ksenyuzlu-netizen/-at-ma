// Oyun yöneticisi: döngü, bölüm yükleme, ölüm/kontrol noktası, gölge ayırma, kayıt, duraklatma.
import * as THREE from 'three';
import { Renderer } from '../engine/renderer.js';
import { CameraRig } from '../engine/camera.js';
import { Input } from '../engine/input.js';
import { World } from './world.js';
import { Director } from './director.js';
import { Boy } from '../entities/boy.js';
import { ShadowSelf } from '../entities/creatures.js';
import { LEVELS } from '../levels/index.js';

const SAVE_KEY = 'golgesiz.save.v1';

export class Game {
  constructor(audio) {
    this.audio = audio;
    this.renderer = new Renderer(document.getElementById('game'));
    this.cam = new CameraRig(innerWidth / innerHeight);
    this.renderer.onResize = (w, h) => this.cam.setAspect(w / h);
    this.input = new Input(document.getElementById('ui'));
    this.input.onFirstGesture = () => this.audio.unlock();
    this.director = new Director(this);
    this.save = this._load();
    this.world = null; this.level = null; this.levelIndex = 0; this.cp = 0;
    this.paused = false; this.transitioning = false;
    this.clock = new THREE.Clock();
    this._buildPause();
    this._cards = []; this._deathT = null; this._deathTok = 0;
    // arka plandan dönünce oyun duraklatılmış kalır; ses de ancak duraklatma kalkınca sürer
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.world && !this.paused && this.state === 'play') this.pause(true); this._syncAudioPause(); });
    // telefon dikey çevrilince (yalnızca "telefonu çevirin" ekranı görünür) oyun ve ses durur; yataya dönünce
    // duraklatma menüsü açık kalır, oyuncu hazır olunca devam eder
    const mq = matchMedia('(orientation: portrait) and (pointer: coarse)');
    this._portrait = mq.matches;
    const onOrient = () => {
      this._portrait = mq.matches;
      if (this._portrait && this.world && !this.paused && this.state === 'play') this.pause(true);
      this._syncAudioPause();
    };
    if (mq.addEventListener) mq.addEventListener('change', onOrient); else mq.addListener?.(onOrient);
  }

  _syncAudioPause() { this.audio.setPaused?.(document.hidden || this.paused || this._portrait); }

  _load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { /* yok */ }
    return Object.assign({ chapter: 0, cp: 0, maxChapter: 0, photos: [], shadowUnlocked: false, ending: null }, s || {});
  }
  persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { /* özel mod */ } }

  // ---------------- Bölüm yönetimi ----------------
  async loadLevel(index, cp = 0, opts = {}) {
    const L = LEVELS[index];
    if (!L) return;
    this.levelIndex = index; this.cp = cp;
    this._advanceSave(index, cp); this.save.maxChapter = Math.max(this.save.maxChapter, index);
    if (this._storyShadow(index, cp)) this.save.shadowUnlocked = true;
    this.persist();
    return this.loadScene(L, cp, opts);
  }

  // "Devam" kaydı yalnızca ileri gider: bölüm seçiminden eski bir bölümü tekrar oynamak en ileri noktayı ezmez
  _advanceSave(index, cp) {
    const s = this.save;
    if (index > s.chapter || (index === s.chapter && cp > s.cp)) { s.chapter = index; s.cp = cp; }
  }

  // Gölge yeteneği hikâyede ormandaki yakalanma sahnesinde verilir (o bölümün unlocksShadow kontrol noktası).
  // Daha önceki bölüm/kontrol noktalarında, kayıtta açık olsa bile kullanılamaz.
  _storyShadow(index, cp) {
    const ui = LEVELS.findIndex(l => l.unlocksShadow != null);
    return ui >= 0 && (index > ui || (index === ui && cp >= LEVELS[ui].unlocksShadow));
  }
  shadowAllowed() {
    const L = this.level, w = this.world;
    if (!L || !w || L.id === 'menu' || w.noShadow) return false;
    if (L.id === 'sandbox') return true;
    const i = LEVELS.indexOf(L);
    return i >= 0 && this._storyShadow(i, this.cp);
  }
  _syncShadowButton() {
    const on = this.state === 'play' && this.shadowAllowed();
    if (on !== !!this.input.shadowUnlocked) this.input.showShadowButton(on);
  }

  async loadScene(L, cp = 0, { fadeIn = 1.2 } = {}) {
    this.transitioning = true;
    this._deathT = null; this._deathTok++; // bekleyen ölüm yeniden yüklemesi (Menü/Yeniden başlat seçildi) iptal
    this._clearCards(true);
    if (this.world) { this.world.dispose(); }
    this.audio.resetScene?.();
    // önceki sahnede yarım kalan sinematik girdiyi kilitli bırakmasın (yeniden başlatma, menü, sinematikte ölüm)
    this.director.running = 0; this.input.locked = false; this.input.setTouchVisible?.(true);
    // aynı bölüm/kontrol noktası tekrar yükleniyorsa (ölüm, yeniden başlat) kısa giriş sinematiği tekrar oynamasın
    const key = (L.id || L.name) + ':' + cp; this.replay = this._lastKey === key; this._lastKey = key;
    this.level = L;
    this._dying = false;
    document.body.classList.toggle('inmenu', L.id === 'menu');
    const w = this.world = new World(this);
    this.cam.handheld = 0.6; this.cam.distTarget = 9.5; this.cam.heightTarget = 0.7; this.cam.yawTarget = 0; this.cam.offset.set(0, 1.25); this.cam.lookAhead = 1.6; this.cam.fovTarget = 32;
    this.cam.bounds = { minX: -1e9, maxX: 1e9, minY: -1e9, maxY: 1e9 };
    this.cam.setOverride(null);
    this.renderer.post.letterbox = 0; this.renderer.post.ink = 0; this.renderer.post.flash = 0; this.renderer.post.ca = 0;
    w.setEnv(L.env);
    const spawn = L.build(w, cp, this) || {};
    if (!w.boy && spawn.boy !== false) {
      const sp = spawn.at || L.checkpoints?.[cp] || { x: 0, y: 0 };
      w.boy = w.add(new Boy(sp.x, sp.y, sp.facing ?? 1));
    }
    if (w.boy && L.scarf !== false && L.id !== 'prologue') w.boy.addScarf();
    // doğma noktası zeminin üst yüzüne tam otursun: y kayan nokta farkıyla zeminin 1e-16 içinde kalırsa ilk karede
    // (ör. ölümden sonra hemen zıplayınca) yatay çarpışma çocuğu kutunun kenarına itip zeminin altına atıyordu
    if (w.boy) {
      const b = w.boy, s = w.solids.find(s => s.enabled && !s.oneWay && b.x > s.x && b.x < s.right && Math.abs(s.top - b.y) < 0.03);
      if (s) { b.y = s.top; b.onGround = true; b.vy = 0; }
    }
    w.controlled = w.boy;
    this.cam.target = w.boy;
    this.cam.snap();
    this.renderer.precompile(w.scene, this.cam.cam); // ekran kararıkken: bölümün tüm gölgelendiricileri (gizli olanlar dahil)
    this.input.setTouchVisible(L.id !== 'menu');
    this.state = L.id === 'menu' ? 'menu' : 'play';
    this._syncShadowButton();
    this.renderer.post.fade = 1;
    w.tween(this.renderer.post, 'fade', 0, fadeIn);
    this.transitioning = false;
    if (spawn.onStart) spawn.onStart(w);
  }

  checkpoint(i) {
    if (i <= this.cp) return;
    this.cp = i; this._advanceSave(this.levelIndex, i); this.persist();
  }

  async nextLevel() {
    if (this.transitioning) return;
    this.transitioning = true;
    this.input.locked = true; this.input.setTouchVisible?.(false); // kararan ekranda (ör. son sahneden menüye) kontrol geri verilmesin
    await this.world.tween(this.renderer.post, 'fade', 1, 1.8);
    const next = this.levelIndex + 1;
    if (next >= LEVELS.length) { this.save.chapter = 0; this.save.cp = 0; this.persist(); this.toMenu(); return; }
    this.save.maxChapter = Math.max(this.save.maxChapter, next);
    await this.loadLevel(next, 0, { fadeIn: 2 });
  }

  async gotoLevelById(id, cp = 0) {
    const i = LEVELS.findIndex(l => l.id === id);
    if (i >= 0) { await this.world.tween(this.renderer.post, 'fade', 1, 1.5); await this.loadLevel(i, cp, { fadeIn: 2 }); }
  }

  // ---------------- Ölüm ----------------
  onBoyDeath(kind) {
    const w = this.world, p = this.renderer.post;
    if (this._dying || this.transitioning) return; // bölüm geçişinde (ör. fabrika çıkışı çukuru) ölüm sayılmaz
    this._dying = true;
    // dışarıdaki gölge bir anda yok olmasın: çocuğa geri çekilerek çözülür; kamera ölen çocuğa döner
    if (w.shadow) w.shadow.returnToBoy(true);
    w.controlled = w.boy; this.cam.target = w.boy;
    this.audio.stinger(kind === 'fall' ? 'dread' : 'death'); // şok yalnızca senaryo anları için; ölüm için daha kısık, ayrı bir vuruş
    this.audio.setHeartbeat(0, 0);
    w.timeScale = 0.35;
    this.cam.shake(0.35, 0.5);
    w.tween(p, 'ink', 1, 1.4, 'in');
    w.tween(p, 'desat', 0.9, 1.0);
    this._deathT = 2.3; // oyun saatiyle (duraklatınca durur); Menü/Yeniden başlat iptal eder
  }
  _deathTick(dt) {
    if (this._deathT == null) return;
    this._deathT -= dt;
    if (this._deathT > 0) return;
    this._deathT = null;
    const w = this.world, tok = this._deathTok;
    w.timeScale = 1;
    w.tween(this.renderer.post, 'fade', 1, 0.9).then(() => {
      if (this.world !== w || tok !== this._deathTok) return; // bu arada Menü / Yeniden başlat seçildi
      this._dying = false;
      this.loadLevel(this.levelIndex, this.cp, { fadeIn: 1.0 });
    });
  }

  // ---------------- Gölge ----------------
  _tryDetachShadow() {
    const w = this.world, b = w.boy;
    if (!this.shadowAllowed() || !b || b.dead || !b.onGround || b.pushing || b.hang || b.onLadder || w.shadow || w.cutscene || w.noShadow) return;
    b.controlled = false; b.vx = 0; b.kneeling = true;
    b.play('kneel', { loop: false, clamp: true, fade: 0.15, timeScale: 1.6 });
    const s = w.shadow = w.add(new ShadowSelf(b));
    w.controlled = s; this.cam.target = s;
    this.input.shadowPressed = false;
    this.audio.sfx('shadow_tear', { x: b.x, y: b.y });
    this.renderer.post.ca = 1.2; w.tween(this.renderer.post, 'ca', 0, 0.8);
    w.onShadow && w.onShadow(true);
  }
  shadowReturned() {
    const w = this.world, b = w.boy;
    if (w.shadow) { w.remove(w.shadow); w.shadow = null; }
    if (b.dead) { w.onShadow && w.onShadow(false); return; } // ölüm sırasında geri döndü: ölüm pozu ezilmesin
    b.controlled = true; b.kneeling = false; b.play('idle', { fade: 0.3 });
    w.controlled = b; this.cam.target = b;
    w.onShadow && w.onShadow(false);
  }

  collectPhoto(i) {
    if (!this.save.photos.includes(i)) { this.save.photos.push(i); this.persist(); }
    this._photoCard(i);
  }

  // ---------------- Ekran kartları (oyun saatiyle; duraklatınca durur ve gizlenir) ----------------
  _addCard(el, off, end, title = false) {
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    const c = { el, t: 0, off, end, title };
    this._cards.push(c);
    if (title) document.body.classList.add('titleon'); // başlık kartında oyun düğmeleri görünmesin
    return c;
  }
  _cardsTick(dt) {
    for (let i = this._cards.length - 1; i >= 0; i--) {
      const c = this._cards[i]; c.t += dt;
      if (c.t >= c.off) c.el.classList.remove('on');
      if (c.t >= c.end) { c.el.remove(); this._cards.splice(i, 1); }
    }
    if (!this._cards.some(c => c.title)) document.body.classList.remove('titleon');
  }
  _clearCards(titlesOnly = false) {
    for (let i = this._cards.length - 1; i >= 0; i--) if (!titlesOnly || this._cards[i].title) { this._cards[i].el.remove(); this._cards.splice(i, 1); }
    if (!this._cards.some(c => c.title)) document.body.classList.remove('titleon');
  }
  // Sinematik başlık kartı ("GÖLGESİZ"): dur sn görünür, sonra 2.5 sn'de söner
  titleCard(text = 'GÖLGESİZ', dur = 4) {
    const el = document.createElement('div');
    el.className = 'titlecard'; el.textContent = text;
    this._addCard(el, dur, dur + 2.5, true);
  }
  // Fotoğraf parçası alınınca: köşede küçük kart; yırtık fotoğrafın toplanan parçaları ve "n/6"
  _photoCard(idx) {
    for (const c of this._cards.filter(c => c.photo)) { c.el.remove(); this._cards.splice(this._cards.indexOf(c), 1); }
    const have = this.save.photos, el = document.createElement('div');
    el.className = 'pickcard';
    let cells = '';
    for (let k = 0; k < 6; k++) {
      const cx = k % 3, cy = (k / 3) | 0;
      const cls = k === idx ? 'new' : have.includes(k) ? 'got' : '';
      cells += `<i class="${cls}" style="background-image:url(assets/img/photofull.jpg);background-position:${cx * 50}% ${cy * 100}%"></i>`;
    }
    el.innerHTML = `<div class="ph">${cells}</div><span>${have.length}/6</span>`;
    const c = this._addCard(el, 1.6, 2.4); c.photo = true;
  }


  // ---------------- Duraklatma ----------------
  _buildPause() {
    const el = document.createElement('div'); el.id = 'pausemenu';
    const ic = { play: '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="#fff"/></svg>', redo: '<svg viewBox="0 0 24 24"><path d="M5 12a7 7 0 107-7H9" fill="none" stroke="#fff" stroke-width="2"/><path d="M11 2L8 5l3 3" fill="none" stroke="#fff" stroke-width="2"/></svg>', home: '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>' };
    el.innerHTML = `<button data-a="resume" aria-label="Devam">${ic.play}</button><button data-a="restart" aria-label="Kontrol noktası">${ic.redo}</button><button data-a="menu" aria-label="Menü">${ic.home}</button>`;
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      if (a === 'resume') this.pause(false);
      if (a === 'restart') { this._cancelDeath(); this.pause(false); this.loadLevel(this.levelIndex, this.cp); }
      if (a === 'menu') { this._cancelDeath(); this.pause(false); this.toMenu(); }
    });
    this.pauseEl = el;
  }
  pause(on) {
    if (this.state !== 'play') return;
    this.paused = on; this.pauseEl.classList.toggle('on', on);
    document.body.classList.toggle('paused', on);
    this._syncAudioPause();
  }

  // ölüm yavaş çekimi de biter: Menü/Yeniden başlat solması 0.35x hızda ~3.5 sn sürmesin
  _cancelDeath() { this._deathT = null; this._deathTok++; if (this._dying && this.world) this.world.timeScale = 1; }
  toMenu() { this.onMenu && this.onMenu(); }

  // Bir oyun adımı. Fizik kare hızından bağımsız olsun diye dt en çok 1/60 sn'lik alt adımlara bölünür
  // (yavaş telefonda zıplama yüksekliği/çarpışma aynı kalır). Tek seferlik girdiler yalnızca ilk alt adımda okunur.
  _step(dt) {
    const w = this.world;
    if (this.state === 'play' && this.input.shadowPressed && w.controlled === w.boy) this._tryDetachShadow();
    const n = Math.max(1, Math.ceil(dt * 60 - 0.02)), h = dt / n;
    for (let i = 0; i < n && this.world === w; i++) {
      if (i === 1) this.input.consumeEdges();
      w.update(h);
    }
    this._deathTick(dt);
    this._cardsTick(dt);
    this._syncShadowButton();
  }

  // Test için: sabit adımlarla simülasyon (render yok)
  simulate(sec, dt = 1 / 60) {
    for (let t = 0; t < sec - 1e-9; t += dt) {
      this.input.update();
      this._step(dt);
      this.cam.update(dt, this.world.time);
    }
  }

  // ---------------- Döngü ----------------
  start() {
    const loop = () => {
      requestAnimationFrame(loop);
      const raw = this.clock.getDelta(), dt = Math.min(1 / 20, raw);
      if (this.manual && this.world) { if (!this.simBusy) this.renderer.render(this.world.scene, this.cam.cam, this.world.time); return; }
      this.input.update();
      if (this.input.pausePressed && this.state === 'play') this.pause(!this.paused);
      if (this.paused || !this.world) { if (this.world) this.renderer.render(this.world.scene, this.cam.cam, this.world.time); return; }
      const w = this.world;
      this._step(dt);
      this.cam.update(dt, w.time);
      this.renderer.render(w.scene, this.cam.cam, w.time);
      this.renderer.measure(raw); // ölçüm sınırlanmamış süreyle: uzun takılmalar (sekme, yükleme) ayıklanabilsin
    };
    loop();
  }
}
