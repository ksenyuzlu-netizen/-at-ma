// GÖLGESİZ — ses motoru (AudioEngine)
//
// Grafik:
//   [ambience | foley | sfx | music] → bus → duck → silence ─┬→ master
//                                                            └→ reverb gönderimi
//   [stinger] → bus ─┬→ master   (duck/silence'tan etkilenmez)
//                    └→ reverb gönderimi
//   reverbIn → HP/LP → Convolver(A/B çapraz geçiş) → master
//   master → kompresör → limitleyici → yumuşak kesici (≈ -1.2 dBFS tavan) → çıkış
//
// Her şey yerel Web Audio düğümleri ile prosedürel üretilir; isteğe bağlı CC0 örnekleri
// (public/audio) tembel yüklenir ve katman olarak eklenir. Test için:
//   new AudioEngine({ context: offlineCtx, manualTick: true, sampleBase: '...' })

import { Kit, Voice, clamp, glide, hold, fin } from './audio/core.js';
import { SPACES, getIR } from './audio/ir.js';
import { loadSamples, SAMPLE_FILES } from './audio/samples.js';
import { SFX, SFX_NAMES } from './audio/sfx.js';
import { LOOPS, LOOP_NAMES, LOOP_LEVEL } from './audio/loops.js';
import { footstep as footstepRecipe, land as landRecipe, Breath, Heartbeat, SURFACES } from './audio/foley.js';
import { Bed, BEDS, Tension, AMB_KEYS } from './audio/ambience.js';
import { MUSIC, STINGERS } from './audio/music.js';

const BUS_LEVEL = { ambience: 0.65, foley: 0.9, sfx: 0.9, music: 0.75, stinger: 1.0 };
const BUS_SEND = { ambience: 0.45, foley: 0.3, sfx: 0.45, music: 0.55, stinger: 0.45 };
const DUCKED = ['ambience', 'foley', 'sfx', 'music'];
const MAX_VOICES = 32;
const LOOKAHEAD = 0.3;
const TICK_MS = 50;
const SAFETY = 0.015;

export const AUDIO_NAMES = {
  sfx: SFX_NAMES,
  loops: LOOP_NAMES,
  ambience: [...Object.keys(BEDS), 'none'],
  spaces: Object.keys(SPACES),
  surfaces: SURFACES,
  breath: ['none', 'calm', 'exert', 'fear', 'panic', 'hold', 'gasp'],
  music: [...Object.keys(MUSIC), 'none'],
  stingers: Object.keys(STINGERS),
  ambienceParams: AMB_KEYS,
  samples: Object.keys(SAMPLE_FILES),
};

// ------------------------------------------------------------------ döngü tutamacı

class LoopHandle {
  constructor(eng, name, o) {
    this._e = eng;
    this.name = name;
    this.o = { ...o };
    this.x = o.x; this.y = o.y;
    this.gain = fin(o.gain, 1);
    this.lvl = LOOP_LEVEL[name] || 1;
    this.params = {};
    this.v = null;
    this.ctrl = null;
    this.stopped = false;
  }
  get playing() { return !!this.v && !this.stopped; }
  setPos(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return this;
    this.x = x; this.y = y;
    try { if (this.v) this.v.setPos(x, y, 0.06); } catch (e) { this._e._err(e); }
    return this;
  }
  setGain(g, fade = 0.3) {
    this.gain = clamp(fin(g, 1), 0, 4);
    try { if (this.v) glide(this.v.in.gain, this.gain * this.lvl, this._e.ctx.currentTime, Math.max(0.005, fade / 3)); } catch (e) { this._e._err(e); }
    return this;
  }
  setParam(k, val) {
    if (k === 'gain') return this.setGain(val);
    if (!Number.isFinite(val)) return this;
    this.params[k] = val;
    try { if (this.ctrl && this.ctrl.set) this.ctrl.set(k, val); } catch (e) { this._e._err(e); }
    return this;
  }
  stop(fade = 0.5) {
    if (this.stopped) return;
    this.stopped = true;
    const E = this._e;
    E._loops.delete(this);
    if (this.v) {
      try {
        for (const p of this.v._procs || []) E.removeProc(p);
        this.v.release(Math.max(0.02, fade));
      } catch (e) { E._err(e); }
    }
  }
}

// ------------------------------------------------------------------ motor

// Hikâye anı sesleri: konumlu çalar ama uzaklıkla bu düzeyin altına inmez (ör. çekirdeğin çatlaması, kapı çarpması,
// düşerek ölüm). Fabrikadaki cam kırılması bilerek uzak/kısık: listede yok.
const STORY_NEAR = { core_crack: 0.8, core_shatter: 0.8, door_slam: 0.7, death_fall: 1, impact_big: 0.55, light_burst: 0.6, shadow_tear: 0.6 };

export class AudioEngine {
  constructor(opts = {}) {
    this.opts = opts || {};
    this.ctx = null;
    this.offline = false;
    this.strict = !!this.opts.strict;
    this.sampleBase = this.opts.sampleBase || './audio/';
    this._L = { x: 0, y: 0 };
    this._want = { space: 'room', amb: null, ambFade: 3, ambParams: {}, tension: 0, music: null, musicOpts: {}, breath: 'none', hb: null, master: 1 };
    this._loops = new Set();
    this._procs = new Set();
    this._voices = [];
    this._samples = {};
    this._sampP = null;
    this._paused = false;
    this._silTok = 0;
    if (this.opts.context) {
      try { this._init(this.opts.context); } catch (e) { this._err(e); }
    }
  }

  // ---------------------------------------------------------------- yaşam döngüsü

  unlock() {
    try {
      if (typeof window === 'undefined') return;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        let ctx;
        try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
        this._init(ctx);
      }
      // iOS: sessiz anahtar açıkken de çalsın (Safari 16.4+)
      try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* */ }
      if (!this.offline && this.ctx.state !== 'running' && !this._paused) {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
      if (!this._kicked && !this.offline) {
        // eski iOS kilit açma: 1 örneklik sessiz tampon
        const b = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
        const s = this.ctx.createBufferSource();
        s.buffer = b; s.connect(this.ctx.destination); s.start(0);
        this._kicked = true;
      }
      this._loadSamples();
    } catch (e) { this._err(e); }
  }

  get ready() {
    return !!this.ctx && (this.offline || this.ctx.state === 'running');
  }

  /** Örnekleri önceden yükle (isteğe bağlı). Promise döndürür. */
  loadSamples() {
    if (!this.ctx) return Promise.resolve({});
    this._loadSamples();
    return this._sampP;
  }

  setPaused(b) {
    this._paused = !!b;
    if (!this.ctx || this.offline) return;
    try {
      const p = b ? this.ctx.suspend() : this.ctx.resume();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { this._err(e); }
  }

  dispose() {
    try {
      if (this._timer) clearInterval(this._timer);
      if (this._onVis && typeof document !== 'undefined') document.removeEventListener('visibilitychange', this._onVis);
      for (const h of [...this._loops]) h.stop(0.05);
      if (this.ctx && !this.offline && this.ctx.close) this.ctx.close().catch(() => {});
    } catch (e) { this._err(e); }
  }

  // ---------------------------------------------------------------- kurulum

  _init(ctx) {
    this.ctx = ctx;
    this.offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
    this.nyq = ctx.sampleRate / 2 * 0.98;
    this.kit = new Kit(ctx);
    const G = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };

    // master zinciri
    this.master = G(this._want.master);
    const c1 = ctx.createDynamicsCompressor();
    c1.threshold.value = -20; c1.knee.value = 12; c1.ratio.value = 2.5; c1.attack.value = 0.008; c1.release.value = 0.3;
    const trim = G(0.9);
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    const clip = ctx.createWaveShaper(); clip.curve = this.kit.curve('clip');
    this.out = G(1);
    // çıkış profili: 'speaker' = telefon hoparlörünün veremediği alt bası kompresöre sokma + gövde bölgesini öne al
    //   (24 dB/oktav HP: hoparlörün çalamadığı enerji limitleyiciyi boşuna sıkıştırmasın)
    const mkF = (type, f, q, gn = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = gn; return n; };
    this._hpf = [mkF('highpass', 10, 0.54), mkF('highpass', 10, 1.31)];
    this._body = mkF('peaking', 380, 0.9);
    this.master.connect(this._hpf[0]); this._hpf[0].connect(this._hpf[1]); this._hpf[1].connect(this._body); this._body.connect(c1); c1.connect(trim); trim.connect(lim); lim.connect(clip); clip.connect(this.out); this.out.connect(ctx.destination);
    this._sink = G(0); this._sink.connect(ctx.destination);

    // reverb
    this.reverbIn = G(1);
    const rhp = ctx.createBiquadFilter(); rhp.type = 'highpass'; rhp.frequency.value = 140;
    const rlp = ctx.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 9000;
    this.reverbIn.connect(rhp); rhp.connect(rlp);
    this._revPre = rlp;
    this._revOut = G(1); this._revOut.connect(this.master);
    this._conv = null;

    // otobüsler
    this.bus = {}; this._duckG = []; this._silG = [];
    for (const name of Object.keys(BUS_LEVEL)) {
      const b = G(BUS_LEVEL[name]);
      let tail = b;
      if (DUCKED.includes(name)) {
        const d = G(1), s = G(1);
        b.connect(d); d.connect(s); tail = s;
        d._bus = s._bus = name;
        this._duckG.push(d); this._silG.push(s);
      }
      tail.connect(this.master);
      const send = G(BUS_SEND[name]); tail.connect(send); send.connect(this.reverbIn);
      this.bus[name] = b;
    }

    // zamanlayıcı
    this._offLook = this.opts.lookahead || LOOKAHEAD;
    if (!this.offline && !this.opts.manualTick) this._timer = setInterval(() => this.update(), TICK_MS);

    // iOS: kesinti / görünürlük
    if (!this.offline) {
      ctx.onstatechange = () => {
        if (ctx.state === 'running') this._resync();
      };
      if (typeof document !== 'undefined') {
        this._onVis = () => {
          try {
            if (document.hidden) { if (ctx.state === 'running') ctx.suspend().catch(() => {}); }
            else if (!this._paused) ctx.resume().catch(() => {});
          } catch (e) { /* */ }
        };
        document.addEventListener('visibilitychange', this._onVis);
      }
    }

    // bekleyen durumu uygula
    const w = this._want;
    this._applyProfile(w.profile || this.opts.profile || 'auto');
    this._applySpace(w.space, 0.01);
    if (w.amb) this._applyAmbience(w.amb, Math.min(w.ambFade, 1.5));
    for (const [k, v] of Object.entries(w.ambParams)) if (this._bed) this._bed.setParam(k, v, 0.01);
    if (w.tension > 0) this._tensionObj().set(w.tension, 1);
    if (w.music && w.music !== 'none') this._applyMusic(w.music, w.musicOpts);
    if (w.breath && w.breath !== 'none') this._breathObj().set(w.breath);
    if (w.hb) this._hbObj().set(w.hb[0], w.hb[1]);
    for (const h of this._loops) if (!h.v) this._startLoop(h);
  }

  _loadSamples() {
    if (this._sampP || !this.ctx || this.opts.samples === false) return;
    this._sampP = loadSamples(this.ctx, this.sampleBase, (k, b) => { this._samples[k] = b; }).catch(() => ({}));
  }

  _err(e) {
    if (this.strict) throw e;
    if (typeof console !== 'undefined' && !this._warned) { this._warned = true; console.warn('[audio]', e); }
  }

  _resync() { const t = this.ctx.currentTime; for (const p of this._procs) if (p.next < t) p.next = t + 0.02; }

  // ---------------------------------------------------------------- iç yardımcılar (tariflerin kullandığı)

  now() { return this.ctx.currentTime + (this.offline ? 0 : SAFETY); }
  sample(key) { return this._samples[key] || null; }
  addProc(p) { if (p.next == null) p.next = this.now(); this._procs.add(p); return p; }
  removeProc(p) { this._procs.delete(p); }

  /** Zamanlayıcı adımı. Gerçek zamanda setInterval ile çağrılır; manualTick modunda dışarıdan. */
  update() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const until = now + (this.offline ? this._offLook : LOOKAHEAD);
    for (const p of this._procs) {
      if (p.next < now - 0.25) p.next = now + 0.01; // gecikmişse olay yağmuru yapma
      let guard = 0;
      while (p.next < until && guard++ < 64) {
        let n = null;
        try { n = p.step(Math.max(p.next, now)); } catch (e) { this._err(e); n = null; }
        if (n == null || !Number.isFinite(n)) { this._procs.delete(p); break; }
        p.next = Math.max(n, p.next + 0.002);
      }
    }
  }

  /** Dinleyiciye göre konum: pan, mesafe kazancı, mesafe alçak geçiren, ek reverb */
  spatial(x, y, near = 0) {
    const dx = x - this._L.x, dy = (y - this._L.y) * 1.2;
    const d = Math.sqrt(dx * dx + dy * dy);
    // near (0..1): hikâye anı sesleri için asgari düzey / parlaklık — uzaklık onları fazla kısmasın
    return {
      pan: clamp(dx / 12, -1, 1) * 0.9 * (1 - near * 0.5),
      gain: Math.max(near, d <= 2 ? 1 : Math.pow(2 / d, 0.9)),
      lp: Math.max(near * 9000, clamp(22000 / (1 + Math.pow(d / 14, 1.6) * 2.5), 700, this.nyq)),
      wet: clamp((d - 3) / 30, 0, 0.6),
    };
  }

  _voice(bus, o) {
    const v = new Voice(this, this.bus[bus] || this.bus.sfx, o);
    v.bus = bus;
    this._voices.push(v);
    v.onDispose = (vv) => { const i = this._voices.indexOf(vv); if (i >= 0) this._voices.splice(i, 1); };
    // ses çalma (voice stealing): en eskiyi hızla sustur
    let live = 0;
    for (const x of this._voices) if (!x.stolen) live++;
    if (live > MAX_VOICES) {
      for (const x of this._voices) {
        if (!x.stolen && x.bus !== 'stinger' && x !== v) { x.stolen = true; x.release(0.04); break; }
      }
    }
    return v;
  }

  /** Bağlam zamanında geri çağırma (setTimeout yerine; çevrimdışı oluşturmada da doğru) */
  _at(t, fn) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
    s.connect(this._sink);
    s.onended = () => { try { s.disconnect(); fn(); } catch (e) { this._err(e); } };
    s.start(Math.max(this.ctx.currentTime, t));
  }

  _breathObj() { return this._br || (this._br = new Breath(this)); }
  _hbObj() { return this._hb || (this._hb = new Heartbeat(this)); }
  _tensionObj() { return this._ten || (this._ten = new Tension(this)); }

  // ---------------------------------------------------------------- dinleyici / mekân

  setListener(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const moved = Math.abs(x - this._L.x) + Math.abs(y - this._L.y);
    this._L.x = x; this._L.y = y;
    if (!this.ctx || moved < 0.03) return;
    try { for (const h of this._loops) if (h.v && h.v.dg) h.v.setPos(h.x, h.y, 0.08); } catch (e) { this._err(e); }
  }

  setSpace(name, fade = 1.5) {
    if (!SPACES[name]) return;
    this._want.space = name;
    if (!this.ctx) return;
    try { this._applySpace(name, fade); } catch (e) { this._err(e); }
  }

  _applySpace(name, fade) {
    if (this._conv && this._conv.name === name) return;
    const ctx = this.ctx, sp = SPACES[name];
    const conv = ctx.createConvolver();
    conv.normalize = false;
    conv.buffer = getIR(ctx, name);
    const g = ctx.createGain(); g.gain.value = 0;
    this._revPre.connect(conv); conv.connect(g); g.connect(this._revOut);
    const t = ctx.currentTime, tc = Math.max(0.005, fade / 3);
    glide(g.gain, sp.wet, t, tc);
    const old = this._conv;
    if (old) {
      glide(old.g.gain, 0, t, tc);
      this._at(t + fade * 1.5 + 0.5 + (SPACES[old.name].dur || 1), () => {
        try { this._revPre.disconnect(old.conv); } catch (e) { /* */ }
        try { old.conv.disconnect(); old.g.disconnect(); } catch (e) { /* */ }
      });
    }
    this._conv = { name, conv, g };
  }

  // ---------------------------------------------------------------- ortam

  setAmbience(name, fade = 3) {
    if (name !== 'none' && !BEDS[name]) return;
    this._want.amb = name; this._want.ambFade = fade; this._want.ambParams = {};
    if (!this.ctx) return;
    try { this._applyAmbience(name, fade); } catch (e) { this._err(e); }
  }

  _applyAmbience(name, fade) {
    if (this._bed && this._bed.name === name) return;
    const f = Math.max(0.05, fin(fade, 3));
    if (this._bed) { this._bed.fadeOut(f); this._bed = null; }
    if (name === 'none') return;
    this._bed = new Bed(this, name);
    this._bed.fadeIn(f);
  }

  setAmbienceParam(key, value) {
    if (!Number.isFinite(value)) return;
    try {
      if (key === 'tension') {
        this._want.tension = value;
        if (this.ctx) this._tensionObj().set(value);
        return;
      }
      this._want.ambParams[key] = value;
      if (this._bed) this._bed.setParam(key, value);
    } catch (e) { this._err(e); }
  }

  // ---------------------------------------------------------------- çocuk: kalp, nefes, adımlar

  setHeartbeat(bpm, gain) {
    this._want.hb = [fin(bpm, 70), fin(gain, 0)];
    if (!this.ctx) return;
    try { this._hbObj().set(bpm, gain); } catch (e) { this._err(e); }
  }

  /** Görsel nefes için: şu an kulağa gelen nefes evresi (ses başlamadıysa null). */
  breathSignal() {
    if (!this.ctx || !this._br) return null;
    try { return this._br.signal(this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0)); } catch (e) { return null; }
  }
  breathState() { return this._want.breath; }

  breath(state) {
    if (!AUDIO_NAMES.breath.includes(state)) return;
    this._want.breath = state === 'gasp' ? 'exert' : state;
    if (!this.ctx) return;
    try { this._breathObj().set(state); } catch (e) { this._err(e); }
  }

  footstep(surface, x, y, intensity = 1) {
    if (!this.ctx) return;
    try {
      const v = this._voice('foley', { x, y });
      footstepRecipe(v, surface, fin(intensity, 1));
      v.done();
    } catch (e) { this._err(e); }
  }

  land(surface, x, y, intensity = 1) {
    if (!this.ctx) return;
    try {
      const v = this._voice('foley', { x, y });
      landRecipe(v, surface, fin(intensity, 1));
      v.done();
    } catch (e) { this._err(e); }
  }

  // ---------------------------------------------------------------- efektler

  sfx(name, opts = {}) {
    if (!this.ctx) return null;
    const entry = SFX[name];
    if (!entry) return null;
    try {
      const o = opts || {};
      const v = this._voice(o.bus || entry[0], { x: o.x, y: o.y, gain: fin(o.gain, 1), pitch: clamp(fin(o.pitch, 1), 0.25, 4), near: o.near ?? STORY_NEAR[name] ?? 0 });
      entry[1](v, o, this);
      v.done();
      return { stop: (f = 0.1) => v.release(f) };
    } catch (e) { this._err(e); return null; }
  }

  loop(name, opts = {}) {
    const h = new LoopHandle(this, name, opts || {});
    if (!LOOPS[name]) { h.stopped = true; return h; }
    this._loops.add(h);
    if (this.ctx) this._startLoop(h);
    return h;
  }

  _startLoop(h) {
    try {
      const o = h.o;
      const v = new Voice(this, this.bus[o.bus] || this.bus.sfx, { persistent: true, x: h.x, y: h.y, gain: 0 });
      h.v = v;
      glide(v.in.gain, h.gain * h.lvl, this.ctx.currentTime, 0.1);
      h.ctrl = LOOPS[h.name](v, { ...o, ...h.params }, this) || {};
      if (h.ctrl.set) for (const [k, val] of Object.entries(h.params)) h.ctrl.set(k, val);
    } catch (e) { this._err(e); }
  }

  /** Sahne değişince (ölüm/yeniden doğma, bölüm geçişi, menü): bölüm döngüleri, gerilim ve kovalama müziği
   *  bir sonraki sahneye sızmasın. Ortam yatağı setEnv ile yeniden kurulur. */
  resetScene(fade = 0.4) {
    try {
      for (const h of [...this._loops]) h.stop(fade);
      this._stLast = {};
      this._want.tension = 0;
      if (this.ctx && this._ten) this._ten.set(0, 0.5);
      if (this._want.music === 'chase') this.music('none', { fade: 1.2 });
      if (this.ctx && this._silenced) this.restore(0.6);
    } catch (e) { this._err(e); }
  }

  // ---------------------------------------------------------------- müzik

  music(name, opts = {}) {
    if (name !== 'none' && !MUSIC[name]) return;
    const o = opts || {};
    this._want.music = name; this._want.musicOpts = { ...o };
    if (!this.ctx) return;
    try { this._applyMusic(name, o); } catch (e) { this._err(e); }
  }

  _applyMusic(name, o) {
    const fade = fin(o.fade, 2.5);
    if (this._music && this._music.name === name) {
      for (const k of ['degrade', 'intensity', 'gain']) if (o[k] != null) this._music.param(k, o[k]);
      return;
    }
    if (this._music) { this._music.stop(fade); this._music = null; }
    const C = MUSIC[name];
    if (!C) return;
    const m = new C(this, o);
    m.name = name;
    if (o.gain != null) m.gain = clamp(o.gain, 0, 2);
    m.start(fade);
    this._music = m;
  }

  musicParam(key, value) {
    if (!Number.isFinite(value)) return;
    this._want.musicOpts[key] = value;
    try { if (this._music) this._music.param(key, value); } catch (e) { this._err(e); }
  }

  // ---------------------------------------------------------------- stinger / karışım kontrolü

  stinger(kind) {
    if (!this.ctx) return;
    const fn = STINGERS[kind];
    if (!fn) return;
    // aynı stinger kısa aralıkla tekrar çalınca kulak yorulur: ≥4 sn (şok: oynanış uyarısı da olduğu için kısa),
    // ≥5 sn (diğerleri). Sayaç sahne sıfırlanınca (ölüm/yeniden doğma) temizlenir: hızlı ikinci ölüm de duyulur.
    const now = this.ctx.currentTime, last = (this._stLast ||= {})[kind] ?? -99;
    if (now - last < (kind === 'shock' ? 4 : 5)) return;
    this._stLast[kind] = now;
    try {
      const v = this._voice('stinger', {});
      const info = fn(v, this) || { len: 3, duck: 0.5 };
      v.done();
      // ekrandaki eylemin sesi (sfx/foley) stinger'ın altında kaybolmasın: o otobüsler hızla açılır, az bastırılır
      if (this._silenced) this.restore(kind === 'shock' ? 2 : 1.2, 0.12);
      this.duck(info.duck, info.len * 0.6, 0.3);
    } catch (e) { this._err(e); }
  }

  /** "Tutulan nefes": tüm otobüsleri hızla indir. sec sonra (stinger/restore gelmezse) kendiliğinden döner. */
  silence(sec = 1.5) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      for (const g of this._silG) glide(g.gain, 0.04, t, 0.06);
      this._silenced = true;
      const tok = ++this._silTok;
      this._at(t + Math.max(0.1, fin(sec, 1.5)), () => { if (this._silenced && tok === this._silTok) this.restore(1.5); });
    } catch (e) { this._err(e); }
  }

  restore(fade = 1, fastDiegetic = null) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      this._silenced = false; this._silTok++;
      for (const g of this._silG) {
        const f = fastDiegetic != null && (g._bus === 'sfx' || g._bus === 'foley') ? fastDiegetic : fade;
        glide(g.gain, 1, t, Math.max(0.01, f / 3));
      }
    } catch (e) { this._err(e); }
  }

  duck(amount = 0.6, sec = 1, diegeticScale = 1) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      for (const g of this._duckG) {
        const lvl = clamp(1 - fin(amount, 0.6) * (g._bus === 'sfx' || g._bus === 'foley' ? diegeticScale : 1), 0, 1);
        hold(g.gain, t);
        g.gain.setTargetAtTime(lvl, t, 0.04);
        g.gain.setTargetAtTime(1, t + Math.max(0.05, fin(sec, 1)), 0.35);
      }
    } catch (e) { this._err(e); }
  }

  /**
   * Çıkış profili: 'speaker' (telefon/tablet hoparlörü), 'full' (kulaklık / iyi hoparlör), 'auto' (mobil → speaker).
   * Oyun ayarlarında "Kulaklık" seçeneği olarak sunulabilir.
   */
  setOutputProfile(name = 'auto') {
    this._want.profile = name;
    if (!this.ctx) return;
    try { this._applyProfile(name); } catch (e) { this._err(e); }
  }

  get outputProfile() { return this._profile || 'full'; }

  _applyProfile(name) {
    let p = name;
    if (p === 'auto') {
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
      const touchMac = typeof navigator !== 'undefined' && /Macintosh/.test(ua) && navigator.maxTouchPoints > 1; // iPadOS
      p = (/iPhone|iPad|iPod|Android/i.test(ua) || touchMac) ? 'speaker' : 'full';
    }
    if (p !== 'speaker') p = 'full';
    this._profile = p;
    const t = this.ctx.currentTime;
    for (const f of this._hpf) glide(f.frequency, p === 'speaker' ? 135 : 10, t, 0.1);
    glide(this._body.gain, p === 'speaker' ? 3 : 0, t, 0.1);
  }

  setMaster(g, fade = 0.5) {
    this._want.master = clamp(fin(g, 1), 0, 2);
    if (!this.ctx) return;
    try { glide(this.master.gain, this._want.master, this.ctx.currentTime, Math.max(0.005, fade / 3)); } catch (e) { this._err(e); }
  }

  /** Hata ayıklama */
  stats() {
    return { voices: this._voices.length, procs: this._procs.size, loops: this._loops.size, state: this.ctx ? this.ctx.state : 'none', samples: Object.keys(this._samples).length };
  }
}

export default AudioEngine;
