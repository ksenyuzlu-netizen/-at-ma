// GÖLGESİZ — ses motoru çekirdeği
// Yardımcılar, Kit (bir kez üretilen gürültü/doku tamponları, eğriler, dalga biçimleri)
// ve Voice (düğüm yaşam döngüsü + sentez ilkelleri).
// Yalnızca yerel Web Audio düğümleri kullanılır (ScriptProcessor / AudioWorklet yok).

export const TAU = Math.PI * 2;
export const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
export const rndi = (a, b) => Math.floor(rnd(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const db = (d) => Math.pow(10, d / 20);
export const vary = (v, amt) => v * (1 + rnd(-amt, amt));
export const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);

// ---------------------------------------------------------------- AudioParam helpers

/** Mevcut değeri tutarak gelecekteki otomasyonu iptal eder (Safari'de cancelAndHold yoksa yedek). */
export function hold(p, t) {
  if (p.cancelAndHoldAtTime) {
    try { p.cancelAndHoldAtTime(t); return; } catch (e) { /* düş */ }
  }
  const v = p.value;
  p.cancelScheduledValues(t);
  p.setValueAtTime(v, t);
}

/** Tıklamasız yumuşak hedefe kayma. tc = zaman sabiti (s). */
export function glide(p, v, t, tc = 0.1) {
  v = fin(v, 0);
  hold(p, t);
  if (tc <= 0.0005) p.setValueAtTime(v, t);
  else p.setTargetAtTime(v, t, tc);
}

/** Saldırı-tut-bırak zarfı. Döndürür: bitiş zamanı (≈-52 dB). */
export function envH(p, t, a, peak, h, d, floor = 0) {
  p.setValueAtTime(floor, t);
  p.linearRampToValueAtTime(peak, t + Math.max(0.0008, a));
  if (h > 0) p.setValueAtTime(peak, t + a + h);
  p.setTargetAtTime(floor, t + a + h, Math.max(0.002, d / 6));
  return t + a + h + d;
}

/** Hazır eğri ile zarf (setValueCurveAtTime). Eğri 0..1, peak ile ölçeklenir. */
export function curveEnv(p, t, dur, curve, peak = 1) {
  const c = new Float32Array(curve.length);
  for (let i = 0; i < c.length; i++) c[i] = curve[i] * peak;
  p.setValueAtTime(c[0], t);
  // eğri [t+ε, t+dur-ε] aralığında: sınırlardaki olaylarla çakışmaz
  p.setValueCurveAtTime(c, t + 0.0001, Math.max(0.01, dur - 0.0003));
  return t + dur;
}

// ---------------------------------------------------------------- Kit

const NOISE_SEC = 6;

/** d: n+fade uzunlukta veri; ilk 'fade' örneği sondakiyle çapraz geçirir, sonra ilk n örnek kullanılır */
function crossfadeLoop(d, n, fade) {
  for (let i = 0; i < fade; i++) {
    const w = i / fade;
    d[i] = d[i] * w + d[n + i] * (1 - w);
  }
}

function normPeak(d, peak = 0.9) {
  let m = 0;
  for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > m) m = a; }
  if (m > 0) { const k = peak / m; for (let i = 0; i < d.length; i++) d[i] *= k; }
}

export class Kit {
  constructor(ctx) {
    this.ctx = ctx;
    this.sr = ctx.sampleRate;
    this.c = new Map();
    this.rev = new WeakMap();
  }

  _memo(key, fn) {
    let v = this.c.get(key);
    if (!v) { v = fn(); this.c.set(key, v); }
    return v;
  }

  _buf(sec, fill, loopFade = 0.08) {
    const n = Math.floor(sec * this.sr);
    const fade = Math.floor(loopFade * this.sr);
    const tmp = new Float32Array(n + fade);
    fill(tmp, this.sr);
    if (fade) crossfadeLoop(tmp, n, fade);
    const b = this.ctx.createBuffer(1, n, this.sr);
    b.getChannelData(0).set(tmp.subarray(0, n));
    return b;
  }

  /** 'white' | 'pink' | 'brown' — 6 s mono, döngüye uygun */
  noise(kind = 'white') {
    return this._memo('n_' + kind, () => this._buf(NOISE_SEC, (d) => {
      if (kind === 'white') {
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        normPeak(d, 0.95);
      } else if (kind === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < d.length; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
        }
        normPeak(d, 0.95);
      } else {
        let last = 0;
        for (let i = 0; i < d.length; i++) {
          last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
          d[i] = last;
        }
        // DC kaldır
        let m = 0; for (let i = 0; i < d.length; i++) m += d[i]; m /= d.length;
        for (let i = 0; i < d.length; i++) d[i] -= m;
        normPeak(d, 0.95);
      }
    }, 0.15));
  }

  /** Dokular: crackle, grit, pops, drops, claps, scuffs, ctl (yumuşak rastgele kontrol −1..1) */
  tex(kind) {
    return this._memo('t_' + kind, () => {
      const sr = this.sr;
      switch (kind) {
        case 'crackle': return this._buf(4, (d) => impulses(d, sr, 260, 2.4, 3, 28));
        case 'grit': return this._buf(4, (d) => impulses(d, sr, 2600, 1.6, 1.5, 6));
        case 'pops': return this._buf(4, (d) => { impulses(d, sr, 14, 1.2, 40, 160); impulses(d, sr, 90, 3, 4, 20, 0.35); });
        case 'drops': return this._buf(4, (d) => drops(d, sr, 420));
        case 'claps': return this._buf(4, (d) => claps(d, sr, 34));
        case 'scuffs': return this._buf(6, (d) => scuffs(d, sr, 14));
        case 'ctl': return this._buf(4, (d) => ctlNoise(d, sr), 0);
        default: return this.noise('white');
      }
    });
  }

  /** Ters çevrilmiş tampon (önbellekli) */
  reversed(buf) {
    let r = this.rev.get(buf);
    if (!r) {
      r = this.ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const s = buf.getChannelData(c), d = r.getChannelData(c), L = s.length;
        for (let i = 0; i < L; i++) d[i] = s[L - 1 - i];
      }
      this.rev.set(buf, r);
    }
    return r;
  }

  /** WaveShaper eğrileri */
  curve(kind) {
    return this._memo('c_' + kind, () => {
      const N = 2048, c = new Float32Array(N);
      const m = /^crush(\d+)$/.exec(kind);
      for (let i = 0; i < N; i++) {
        const x = (i / (N - 1)) * 2 - 1;
        if (m) { const q = +m[1]; c[i] = Math.round(x * q) / q; continue; }
        switch (kind) {
          case 'sat': c[i] = Math.tanh(x * 1.6) / Math.tanh(1.6); break;      // yumuşak doyum
          case 'warm': c[i] = (Math.tanh(x * 2.5 + 0.25) - Math.tanh(0.25)) / 1.2; break; // asimetrik: çift harmonikler
          case 'hard': c[i] = Math.tanh(x * 5) / Math.tanh(5); break;
          case 'fold': c[i] = Math.sin(x * Math.PI * 1.5) * 0.8; break;
          case 'clip': { // son güvenlik kesicisi: |x|<0.7 doğrusal, sonra yumuşak tavan 0.87 (≈ -1.2 dBFS)
            const a = Math.abs(x), k = 0.17;
            const y = a < 0.7 ? a : 0.7 + k * Math.tanh((a - 0.7) / k);
            c[i] = Math.sign(x) * y; break;
          }
          default: c[i] = x;
        }
      }
      return c;
    });
  }

  /** PeriodicWave: 'glottal' (çocuk/insan ses kaynağı), 'impulse' (sürtünme/gıcırtı), 'heart' (lub-dub LFO) */
  wave(kind) {
    return this._memo('w_' + kind, () => {
      const N = 48, re = new Float32Array(N), im = new Float32Array(N);
      if (kind === 'glottal') {
        for (let n = 1; n < N; n++) im[n] = Math.pow(n, -1.35) * (n % 2 ? 1 : 0.8);
        return this.ctx.createPeriodicWave(re, im);
      }
      if (kind === 'impulse') {
        for (let n = 1; n < N; n++) re[n] = 1 / (1 + n * 0.04);
        return this.ctx.createPeriodicWave(re, im);
      }
      if (kind === 'heart') {
        // tek döngü: lub (φ≈0.06) + dub (φ≈0.34); DC ayrı tutulur (this.heartMean)
        const M = 512, s = new Float32Array(M);
        let mean = 0;
        for (let i = 0; i < M; i++) {
          const ph = i / M;
          s[i] = Math.exp(-(((ph - 0.06) / 0.045) ** 2)) + 0.72 * Math.exp(-(((ph - 0.34) / 0.05) ** 2));
          mean += s[i];
        }
        mean /= M;
        this.heartMean = mean;
        for (let k = 1; k < N; k++) {
          let a = 0, b = 0;
          for (let i = 0; i < M; i++) { const w = TAU * k * i / M; a += s[i] * Math.cos(w); b += s[i] * Math.sin(w); }
          re[k] = 2 * a / M; im[k] = 2 * b / M;
        }
        return this.ctx.createPeriodicWave(re, im, { disableNormalization: true });
      }
      im[1] = 1;
      return this.ctx.createPeriodicWave(re, im);
    });
  }

  /** Zarf eğrileri (0..1) */
  shape(kind) {
    return this._memo('s_' + kind, () => {
      const N = 128, c = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const x = i / (N - 1);
        switch (kind) {
          case 'rise3': c[i] = x * x * x; break;                       // ters whoosh / swell
          case 'rise2': c[i] = x * x; break;
          case 'swell': c[i] = Math.sin(Math.PI * x) ** 1.5; break;     // yükselip inen
          case 'revhit': c[i] = Math.pow(x, 4) * (x > 0.97 ? (1 - x) / 0.03 : 1); break; // ters + ani kesim
          default: c[i] = x;
        }
      }
      return c;
    });
  }
}

// --- doku üreticileri ---
function impulses(d, sr, rate, ampPow, tMin, tMax, gain = 1) {
  const L = d.length;
  let i = 0;
  while (true) {
    i += Math.floor(-Math.log(1 - Math.random()) * sr / rate);
    if (i >= L) break;
    const A = Math.pow(Math.random(), ampPow) * (Math.random() < 0.5 ? -1 : 1) * gain;
    const tau = rnd(tMin, tMax);
    const len = Math.min(L - i, Math.floor(tau * 6));
    let lp = 0;
    const k = rnd(0.2, 0.9);
    for (let j = 0; j < len; j++) {
      const n = Math.random() * 2 - 1;
      lp += k * (n - lp);
      d[i + j] += A * Math.exp(-j / tau) * (j < 2 ? 1.4 * Math.sign(A) : lp);
    }
  }
  normPeak(d, 0.9);
}

function drops(d, sr, rate) {
  const L = d.length;
  let i = 0;
  while (true) {
    i += Math.floor(-Math.log(1 - Math.random()) * sr / rate);
    if (i >= L) break;
    const A = Math.pow(Math.random(), 2.2) * (Math.random() < 0.5 ? -1 : 1);
    const f0 = rnd(1400, 5200), tau = rnd(0.002, 0.009) * sr;
    const len = Math.min(L - i, Math.floor(tau * 5));
    let ph = 0;
    for (let j = 0; j < len; j++) {
      const f = f0 * (1 + 0.6 * j / len); // Minnaert kabarcığı: yükselen perde
      ph += TAU * f / sr;
      d[i + j] += A * Math.exp(-j / tau) * (Math.sin(ph) * 0.8 + (j < 3 ? 0.5 : 0));
    }
  }
  normPeak(d, 0.9);
}

function claps(d, sr, rate) {
  const L = d.length;
  let i = 0;
  while (true) {
    i += Math.floor(-Math.log(1 - Math.random()) * sr / rate);
    if (i >= L) break;
    const A = rnd(0.3, 1);
    const tau = rnd(0.003, 0.009) * sr;
    const len = Math.min(L - i, Math.floor(tau * 6));
    let lp = 0, hpIn = 0, hpOut = 0;
    const k = rnd(0.25, 0.6);
    for (let j = 0; j < len; j++) {
      const n = Math.random() * 2 - 1;
      lp += k * (n - lp);
      hpOut = 0.92 * (hpOut + lp - hpIn); hpIn = lp;
      // çift tepe (gerçek el çırpması)
      const e = Math.exp(-j / tau) + (j > tau * 0.8 ? 0.5 * Math.exp(-(j - tau * 0.8) / tau) : 0);
      d[i + j] += A * e * hpOut;
    }
  }
  normPeak(d, 0.9);
}

function scuffs(d, sr, rate) {
  const L = d.length;
  let i = 0;
  while (true) {
    i += Math.floor(-Math.log(1 - Math.random()) * sr / rate);
    if (i >= L) break;
    const A = rnd(0.25, 1);
    const at = rnd(0.008, 0.03) * sr, dt = rnd(0.04, 0.13) * sr;
    const len = Math.min(L - i, Math.floor(at + dt * 4));
    let lp = 0;
    const k = rnd(0.15, 0.5);
    for (let j = 0; j < len; j++) {
      const n = Math.random() * 2 - 1;
      lp += k * (n - lp);
      const e = j < at ? j / at : Math.exp(-(j - at) / dt);
      d[i + j] += A * e * lp;
    }
  }
  normPeak(d, 0.9);
}

function ctlNoise(d, sr) {
  // çok oktavlı değer gürültüsü, döngüsel, −1..1
  const L = d.length;
  const oct = [[8, 1], [32, 0.4], [128, 0.15]];
  for (const [pts, amp] of oct) {
    const v = Array.from({ length: pts }, () => Math.random() * 2 - 1);
    for (let i = 0; i < L; i++) {
      const x = (i / L) * pts, i0 = Math.floor(x) % pts, i1 = (i0 + 1) % pts, f = x - Math.floor(x);
      const w = (1 - Math.cos(Math.PI * f)) / 2;
      d[i] += amp * (v[i0] * (1 - w) + v[i1] * w);
    }
  }
  normPeak(d, 1);
}

// ---------------------------------------------------------------- Voice

/**
 * Bir ses olayı için düğüm grubu. Kaynakları kaydeder, en son biten kaynak bittiğinde
 * tüm düğümleri ayırır. Konumsal ise: in → dg(mesafe kazancı) → lp → pan → hedef (+ reverb gönderimi).
 */
export class Voice {
  constructor(eng, dest, o = {}) {
    this.eng = eng;
    this.ctx = eng.ctx;
    this.kit = eng.kit;
    this.t = o.t != null ? o.t : eng.now();
    this.p = o.pitch || 1;
    this.o = o;
    this.nodes = [];
    this.srcs = [];
    this.end = this.t;
    this.dead = false;
    this.persistent = !!o.persistent;
    this.in = this.g(fin(o.gain, 1));
    let tail = this.in;
    if (o.x != null && o.y != null && Number.isFinite(o.x) && Number.isFinite(o.y)) {
      this.dg = this.g(1);
      this.lp = this.f('lowpass', 20000, 0.5);
      this.pn = this.panNode(0);
      this.send = this.g(0);
      this.in.connect(this.dg); this.dg.connect(this.lp); this.lp.connect(this.pn);
      this.pn.connect(this.send); this.send.connect(eng.reverbIn);
      tail = this.pn;
      this.setPos(o.x, o.y, 0);
    } else if (o.pan) {
      const pn = this.panNode(o.pan);
      this.in.connect(pn); tail = pn;
    }
    if (o.dist) { // ortam olayları için sabit "uzaklık" (0..1)
      const lp = this.f('lowpass', 18000 * Math.pow(1 - clamp(o.dist, 0, 0.95), 2.2) + 500, 0.5);
      tail.connect(lp); tail = lp;
      const s = this.g(o.dist * 1.4); lp.connect(s); s.connect(eng.reverbIn);
    }
    tail.connect(dest);
  }

  // --- düğüm fabrikaları (kayıtlı) ---
  reg(n) { this.nodes.push(n); return n; }
  g(v = 1) { const n = this.ctx.createGain(); n.gain.value = v; return this.reg(n); }
  f(type, freq, Q = 0.7, gain) {
    const n = this.ctx.createBiquadFilter();
    n.type = type; n.frequency.value = clamp(fin(freq, 1000), 10, this.eng.nyq); n.Q.value = Q;
    if (gain != null) n.gain.value = gain;
    return this.reg(n);
  }
  ws(curve = 'sat', os = 'none') { const n = this.ctx.createWaveShaper(); n.curve = this.kit.curve(curve); n.oversample = os; return this.reg(n); }
  panNode(v = 0) {
    if (this.ctx.createStereoPanner) { const n = this.ctx.createStereoPanner(); n.pan.value = clamp(v, -1, 1); return this.reg(n); }
    return this.g(1);
  }
  delay(t, max = 1) { const n = this.ctx.createDelay(max); n.delayTime.value = t; return this.reg(n); }
  chain(...ns) { for (let i = 0; i < ns.length - 1; i++) ns[i].connect(ns[i + 1]); return ns[0]; }

  _src(n, t0, t1) {
    t0 = Math.max(t0, 0);
    n.start(t0);
    if (t1 !== Infinity) { n.stop(Math.max(t0 + 0.01, t1)); if (t1 > this.end) this.end = t1; }
    n._stopAt = t1;
    this.srcs.push(n);
    return n;
  }
  osc(type, freq, t0, t1 = Infinity) {
    const o = this.ctx.createOscillator();
    if (typeof type === 'string' && ['sine', 'square', 'sawtooth', 'triangle'].includes(type)) o.type = type;
    else o.setPeriodicWave(this.kit.wave(type));
    o.frequency.value = clamp(fin(freq, 100), 0.01, this.eng.nyq);
    return this._src(o, t0, t1);
  }
  buf(buffer, t0, t1 = Infinity, { rate = 1, offset = 0, loop = false } = {}) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer; s.loop = loop; s.playbackRate.value = rate;
    s.start(Math.max(0, t0), loop ? offset % buffer.duration : Math.min(offset, buffer.duration - 0.001));
    const t1c = loop ? t1 : Math.min(t1, t0 + (buffer.duration - offset) / rate + 0.01);
    if (t1c !== Infinity) { s.stop(Math.max(t0 + 0.01, t1c)); if (t1c > this.end) this.end = t1c; }
    s._stopAt = t1c;
    this.srcs.push(s);
    return s;
  }
  noise(kind, t0, t1 = Infinity, rate = 1) {
    const b = this.kit.noise(kind);
    return this.buf(b, t0, t1, { rate, offset: rnd(0, b.duration), loop: true });
  }
  texSrc(kind, t0, t1 = Infinity, rate = 1) {
    const b = this.kit.tex(kind);
    return this.buf(b, t0, t1, { rate, offset: rnd(0, b.duration), loop: true });
  }
  /** Yavaş rastgele kontrol sinyali (−depth..+depth) → param'a eklenir */
  mod(param, depth, rate = 0.25, t0 = this.t, t1 = Infinity, kind = 'ctl') {
    const s = this.texSrc(kind, t0, t1, rate);
    const g = this.g(depth);
    s.connect(g); g.connect(param);
    return g;
  }
  lfo(param, depth, freq, t0 = this.t, t1 = Infinity, type = 'sine') {
    const o = this.osc(type, freq, t0, t1);
    const g = this.g(depth);
    o.connect(g); g.connect(param);
    return { o, g };
  }

  // --- sentez ilkelleri (hepsi mutlak zaman t alır) ---

  /** Filtrelenmiş gürültü patlaması */
  hit({ t = this.t, kind = 'white', a = 0.002, h = 0, d = 0.1, g = 1, type = 'bandpass', f = 1000, q = 1, f2, fd, rate = 1, dest = this.in, sat, hp, lp, tex } = {}) {
    const end = t + a + h + d;
    const src = tex ? this.texSrc(tex, t, end + 0.02, rate) : this.noise(kind, t, end + 0.02, rate);
    const fl = this.f(type, f, q);
    if (f2) { fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(clamp(f2, 20, this.eng.nyq), t + (fd || a + h + d)); }
    const eg = this.g(0);
    envH(eg.gain, t, a, g, h, d);
    let n = src; n.connect(fl); n = fl;
    if (hp) { const x = this.f('highpass', hp, 0.7); n.connect(x); n = x; }
    if (lp) { const x = this.f('lowpass', lp, 0.7); n.connect(x); n = x; }
    if (sat) { const x = this.ws(sat); n.connect(x); n = x; }
    n.connect(eg); eg.connect(dest);
    return eg;
  }

  /** Perdeli ton, isteğe bağlı perde kayması ve doyum (telefon hoparlörü için harmonik) */
  tone({ t = this.t, type = 'sine', f = 220, f2, fd, a = 0.003, h = 0, d = 0.3, g = 1, dest = this.in, sat, detune = 0, lp, satGain = 1 } = {}) {
    const end = t + a + h + d;
    const o = this.osc(type, f * this.p, t, end + 0.02);
    if (detune) o.detune.value = detune;
    if (f2) { o.frequency.setValueAtTime(f * this.p, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f2 * this.p), t + (fd || a + h + d)); }
    const eg = this.g(0);
    envH(eg.gain, t, a, g, h, d);
    let n = o;
    if (sat) { const pre = this.g(satGain); const s = this.ws(sat); n.connect(pre); pre.connect(s); n = s; }
    if (lp) { const x = this.f('lowpass', lp, 0.7); n.connect(x); n = x; }
    n.connect(eg); eg.connect(dest);
    return { o, eg };
  }

  /** Modal rezonans bankası (metal, cam, tahta): sinüs kısmi sesler, üstel sönüm */
  modes({ t = this.t, f = 400, ratios = [1], decays = [0.5], gains = [1], g = 1, dest = this.in, a = 0.0015, jit = 0.01, detune = 0 } = {}) {
    const out = this.g(g);
    out.connect(dest);
    for (let i = 0; i < ratios.length; i++) {
      const fr = f * ratios[i] * this.p * (1 + rnd(-jit, jit));
      if (fr >= this.eng.nyq * 0.95) continue;
      const dk = decays[i] != null ? decays[i] : decays[decays.length - 1];
      const gn = gains[i] != null ? gains[i] : gains[gains.length - 1];
      const o = this.osc('sine', fr, t, t + a + dk + 0.02);
      if (detune) o.detune.value = rnd(-detune, detune);
      const eg = this.g(0);
      eg.gain.setValueAtTime(0, t);
      eg.gain.linearRampToValueAtTime(gn, t + a);
      eg.gain.setTargetAtTime(0, t + a, dk / 6.9);
      o.connect(eg); eg.connect(out);
    }
    return out;
  }

  /** Doku (crackle/grit/drops…) parçası */
  tex(kind, { t = this.t, a = 0.005, h = 0, d = 0.2, g = 1, rate = 1, type = 'highpass', f = 1000, q = 0.7, f2, fd, dest = this.in, lp } = {}) {
    return this.hit({ t, a, h, d, g, rate, type, f, q, f2, fd, dest, lp, tex: kind });
  }

  /** Örnek (sample) çalma; yüklü değilse null döner → çağıran prosedürel yedeği kullanır */
  smp(key, { t = this.t, g = 1, rate = 1, dest = this.in, offset = 0, dur, rev = false, a = 0, fade = 0.02, f, type = 'lowpass', q = 0.7 } = {}) {
    let b = this.eng.sample(key);
    if (!b) return null;
    if (rev) b = this.kit.reversed(b);
    rate *= this.p;
    const len = dur != null ? dur : (b.duration - offset) / rate;
    const s = this.buf(b, t, t + len + 0.01, { rate, offset });
    const eg = this.g(0);
    if (a > 0) { eg.gain.setValueAtTime(0, t); eg.gain.linearRampToValueAtTime(g, t + a); } else eg.gain.setValueAtTime(g, t);
    if (dur != null) { eg.gain.setValueAtTime(g, t + Math.max(a, len - fade)); eg.gain.linearRampToValueAtTime(0, t + len); }
    let n = s;
    if (f) { const fl = this.f(type, f, q); n.connect(fl); n = fl; }
    n.connect(eg); eg.connect(dest);
    return { s, eg, end: t + len };
  }

  /** Sürtünme gıcırtısı (tahta/metal): itme-kayma darbe dizisi → rezonanslar */
  creak({ t = this.t, dur = 0.8, f0 = 18, f1 = 55, modes = [[420, 9, 1], [960, 12, 0.6], [2100, 14, 0.25]], g = 1, dest = this.in, jit = 0.35, rasp = 0.15 } = {}) {
    const end = t + dur;
    const o = this.osc('impulse', f0, t, end + 0.05);
    // perde: rastgele kırılma noktaları (stick-slip)
    const fr = o.frequency;
    fr.setValueAtTime(f0, t);
    let tt = t;
    while (tt < end) {
      tt += rnd(0.03, 0.09);
      const prog = clamp((tt - t) / dur, 0, 1);
      const target = lerp(f0, f1, Math.sin(prog * Math.PI * 0.9)) * (1 + rnd(-jit, jit));
      fr.linearRampToValueAtTime(Math.max(4, target), Math.min(tt, end));
    }
    const eg = this.g(0);
    eg.gain.setValueAtTime(0, t);
    eg.gain.linearRampToValueAtTime(g, t + Math.min(0.08, dur * 0.2));
    eg.gain.setValueAtTime(g, end - Math.min(0.12, dur * 0.3));
    eg.gain.linearRampToValueAtTime(0, end);
    const pre = this.g(0.5);
    o.connect(pre);
    if (rasp > 0) { const n = this.noise('white', t, end + 0.05); const ng = this.g(rasp); const hp = this.f('bandpass', 2500, 0.8); n.connect(hp); hp.connect(ng); ng.connect(pre); }
    const sum = this.g(1);
    for (const [mf, mq, mg] of modes) {
      const bp = this.f('bandpass', mf * this.p * rnd(0.95, 1.05), mq);
      const bg = this.g(mg * Math.sqrt(mq) * 0.6);
      pre.connect(bp); bp.connect(bg); bg.connect(sum);
    }
    sum.connect(eg); eg.connect(dest);
    return end;
  }

  /** Formant sesi: glottal kaynak + nefes gürültüsü → paralel formant süzgeçleri */
  vox({ t = this.t, dur = 0.2, f0 = 300, f0End, formants = [[800, 6, 1], [2300, 9, 0.5], [3600, 10, 0.25]], breath = 0.3, g = 1, a = 0.02, rel = 0.06, dest = this.in, vib = 0, vibRate = 6, jitter = 0.02, curve } = {}) {
    const end = t + dur;
    const o = this.osc('glottal', f0, t, end + rel + 0.05);
    o.frequency.setValueAtTime(f0 * this.p, t);
    if (f0End) o.frequency.exponentialRampToValueAtTime(f0End * this.p, end);
    if (jitter) this.mod(o.frequency, f0 * jitter * this.p, rnd(2, 4), t, end + rel + 0.05);
    if (vib) this.lfo(o.detune, vib, vibRate, t, end + rel + 0.05);
    const src = this.g(1 - breath * 0.5);
    o.connect(src);
    if (breath > 0) {
      const n = this.noise('white', t, end + rel + 0.05);
      const ng = this.g(breath * 0.9);
      n.connect(ng); ng.connect(src);
    }
    const sum = this.g(1);
    for (const [ff, fq, fg] of formants) {
      const bp = this.f('bandpass', ff * this.p, fq);
      const bg = this.g(fg * Math.sqrt(fq) * 0.5);
      src.connect(bp); bp.connect(bg); bg.connect(sum);
    }
    const eg = this.g(0);
    if (curve) curveEnv(eg.gain, t, dur + rel, curve, g);
    else {
      eg.gain.setValueAtTime(0, t);
      eg.gain.linearRampToValueAtTime(g, t + a);
      eg.gain.setValueAtTime(g, Math.max(t + a, end - 0.01));
      eg.gain.setTargetAtTime(0, Math.max(t + a, end - 0.01), rel / 4);
    }
    sum.connect(eg); eg.connect(dest);
    return { o, eg, end: end + rel };
  }

  // --- konum ---
  setPos(x, y, tc = 0.06) {
    if (!this.dg || !Number.isFinite(x) || !Number.isFinite(y)) return;
    this.x = x; this.y = y;
    const s = this.eng.spatial(x, y, this.o.near || 0);
    const t = this.ctx.currentTime;
    if (tc <= 0) {
      this.dg.gain.setValueAtTime(s.gain, t); this.lp.frequency.setValueAtTime(s.lp, t);
      if (this.pn.pan) this.pn.pan.setValueAtTime(s.pan, t);
      this.send.gain.setValueAtTime(s.wet, t);
    } else {
      glide(this.dg.gain, s.gain, t, tc); glide(this.lp.frequency, s.lp, t, tc);
      if (this.pn.pan) glide(this.pn.pan, s.pan, t, tc);
      glide(this.send.gain, s.wet, t, tc);
    }
  }

  // --- yaşam döngüsü ---
  /** Tek seferlik ses tamamlandı: son kaynak bitince temizle */
  done() {
    if (this.persistent) return this;
    let last = null, lt = -1;
    for (const s of this.srcs) if (s._stopAt !== Infinity && s._stopAt > lt) { lt = s._stopAt; last = s; }
    if (!last) { this.dispose(); return this; }
    last.onended = () => this.dispose();
    // güvenlik: onended hiç gelmezse (bağlam askıya alındıysa sorun yok, zaman ilerlemez)
    return this;
  }

  /** Hızlı sönümle durdur (ses çalma / loop stop) */
  release(fade = 0.05, t = this.ctx.currentTime) {
    if (this.dead) return;
    glide(this.in.gain, 0, t, Math.max(0.005, fade / 4));
    const stopAt = t + fade + 0.03;
    for (const s of this.srcs) {
      if (s._stopAt > stopAt) { try { s.stop(stopAt); } catch (e) { /* */ } s._stopAt = stopAt; }
    }
    this.persistent = false;
    this.end = stopAt;
    this.done();
  }

  dispose() {
    if (this.dead) return;
    this.dead = true;
    for (const s of this.srcs) { try { s.onended = null; s.disconnect(); } catch (e) { /* */ } }
    for (const n of this.nodes) { try { n.disconnect(); } catch (e) { /* */ } }
    this.srcs.length = 0; this.nodes.length = 0;
    if (this.onDispose) this.onDispose(this);
  }
}
