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
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.world && !this.paused && this.state === 'play') this.pause(true); this.audio.setPaused?.(document.hidden); });
  }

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
    this.save.chapter = index; this.save.cp = cp; this.save.maxChapter = Math.max(this.save.maxChapter, index);
    const ui = LEVELS.findIndex(l => l.unlocksShadow != null);
    if (ui >= 0 && (index > ui || (index === ui && cp >= LEVELS[ui].unlocksShadow))) this.save.shadowUnlocked = true;
    this.persist();
    return this.loadScene(L, cp, opts);
  }

  async loadScene(L, cp = 0, { fadeIn = 1.2 } = {}) {
    this.transitioning = true;
    if (this.world) { this.world.dispose(); }
    this.audio.resetScene?.();
    // önceki sahnede yarım kalan sinematik girdiyi kilitli bırakmasın (yeniden başlatma, menü, sinematikte ölüm)
    this.director.running = 0; this.input.locked = false; this.input.setTouchVisible?.(true);
    // aynı bölüm/kontrol noktası tekrar yükleniyorsa (ölüm, yeniden başlat) kısa giriş sinematiği tekrar oynamasın
    const key = (L.id || L.name) + ':' + cp; this.replay = this._lastKey === key; this._lastKey = key;
    this.level = L;
    this._dying = false;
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
    w.controlled = w.boy;
    this.cam.target = w.boy;
    this.cam.snap();
    this.input.showShadowButton(this.save.shadowUnlocked && L.id !== 'menu');
    this.input.setTouchVisible(L.id !== 'menu');
    this.state = L.id === 'menu' ? 'menu' : 'play';
    this.renderer.post.fade = 1;
    w.tween(this.renderer.post, 'fade', 0, fadeIn);
    this.transitioning = false;
    if (spawn.onStart) spawn.onStart(w);
  }

  checkpoint(i) {
    if (i <= this.cp) return;
    this.cp = i; this.save.cp = i; this.persist();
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
    if (w.shadow) { w.remove(w.shadow); w.shadow = null; }
    w.controlled = w.boy;
    this.audio.stinger(kind === 'fall' ? 'dread' : 'death'); // şok yalnızca senaryo anları için; ölüm için daha kısık, ayrı bir vuruş
    this.audio.setHeartbeat(0, 0);
    w.timeScale = 0.35;
    this.cam.shake(0.35, 0.5);
    w.tween(p, 'ink', 1, 1.4, 'in');
    w.tween(p, 'desat', 0.9, 1.0);
    setTimeout(async () => {
      if (this.world !== w) return;
      w.timeScale = 1;
      await w.tween(p, 'fade', 1, 0.9);
      this._dying = false;
      await this.loadLevel(this.levelIndex, this.cp, { fadeIn: 1.0 });
    }, 2300);
  }

  // ---------------- Gölge ----------------
  _tryDetachShadow() {
    const w = this.world, b = w.boy;
    if (!this.save.shadowUnlocked || !b || b.dead || !b.onGround || b.pushing || b.hang || b.onLadder || w.shadow || w.cutscene || w.noShadow) return;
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
    b.controlled = true; b.kneeling = false; b.play('idle', { fade: 0.3 });
    w.controlled = b; this.cam.target = b;
    w.onShadow && w.onShadow(false);
  }

  collectPhoto(i) {
    if (!this.save.photos.includes(i)) { this.save.photos.push(i); this.persist(); }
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
      if (a === 'restart') { this.pause(false); this.loadLevel(this.levelIndex, this.cp); }
      if (a === 'menu') { this.pause(false); this.toMenu(); }
    });
    this.pauseEl = el;
  }
  pause(on) {
    if (this.state !== 'play') return;
    this.paused = on; this.pauseEl.classList.toggle('on', on);
    this.audio.setPaused?.(on);
  }

  toMenu() { this.onMenu && this.onMenu(); }

  // Test için: sabit adımlarla simülasyon (render yok)
  simulate(sec, dt = 1 / 60) {
    for (let t = 0; t < sec; t += dt) {
      this.input.update();
      const w = this.world;
      if (this.input.shadowPressed && w.controlled === w.boy) this._tryDetachShadow();
      w.update(dt); this.cam.update(dt, w.time);
    }
  }

  // ---------------- Döngü ----------------
  start() {
    const loop = () => {
      requestAnimationFrame(loop);
      let dt = Math.min(1 / 20, this.clock.getDelta());
      if (this.manual && this.world) { if (!this.simBusy) this.renderer.render(this.world.scene, this.cam.cam, this.world.time); return; }
      this.input.update();
      if (this.input.pausePressed && this.state === 'play') this.pause(!this.paused);
      if (this.paused || !this.world) { if (this.world) this.renderer.render(this.world.scene, this.cam.cam, this.world.time); return; }
      const w = this.world;
      if (this.state === 'play' && this.input.shadowPressed && w.controlled === w.boy) this._tryDetachShadow();
      w.update(dt);
      this.cam.update(dt, w.time);
      this.renderer.render(w.scene, this.cam.cam, w.time);
      this.renderer.measure(dt);
    };
    loop();
  }
}
