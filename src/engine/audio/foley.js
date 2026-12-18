// Foley: ayak sesleri, iniş, çocuk nefesi (sürekli), korku kalp atışı, çocuk sesleri (gasp/sob/giggle)

import { Voice, rnd, rndi, chance, clamp, lerp, TAU, curveEnv } from './core.js';

export const SURFACES = ['dirt', 'grass', 'wood', 'metal', 'grate', 'water', 'glass', 'concrete', 'snow', 'carpet'];

// ------------------------------------------------------------------ ayak sesleri

/** Topuk gümlemesi: kısa düşen sinüs + doyum (telefon hoparlöründe 150 Hz üstü harmonikler) */
function heelThump(v, t, g, f = 95) {
  v.tone({ t, f: f * rnd(0.9, 1.1), f2: f * 0.55, fd: 0.06, a: 0.002, d: 0.08, g, sat: 'warm', satGain: 1.6 });
}

function stepLayer(v, s, t, I, b) {
  const gi = 0.45 + 0.4 * I;            // yürüme ↔ koşma kazancı
  const vr = () => rnd(0.85, 1.15);
  switch (s) {
    case 'dirt':
      heelThump(v, t, 0.22 * gi);
      v.hit({ t, kind: 'pink', type: 'lowpass', f: 520 * b * vr(), d: 0.06, g: 0.55 * gi * vr() });
      v.tex('grit', { t: t + 0.004, type: 'bandpass', f: 1700 * b * vr(), q: 0.8, d: 0.08, g: 0.5 * gi * vr() });
      return 0.05;
    case 'grass':
      heelThump(v, t, 0.12 * gi, 85);
      v.hit({ t, a: 0.018, type: 'highpass', f: 2300 * b, f2: 4800, d: 0.13, g: 0.22 * gi * vr() });
      v.tex('crackle', { t: t + 0.01, type: 'highpass', f: 2600, d: 0.12, g: 0.16 * gi * vr(), rate: rnd(0.8, 1.2) });
      v.hit({ t, kind: 'pink', type: 'lowpass', f: 320, d: 0.05, g: 0.3 * gi });
      return 0.06;
    case 'wood':
      heelThump(v, t, 0.25 * gi, 110);
      v.hit({ t, kind: 'pink', type: 'lowpass', f: 1000 * b * vr(), d: 0.035, g: 0.6 * gi * vr() });
      v.modes({ t, f: rnd(165, 200), ratios: [1, 2.31, 4.12, 6.7], decays: [0.13, 0.08, 0.05, 0.03], gains: [1, 0.5, 0.3, 0.15], g: 0.16 * gi, jit: 0.03 });
      if (chance(0.12)) v.creak({ t: t + 0.03, dur: rnd(0.2, 0.4), f0: rnd(18, 26), f1: rnd(35, 55), g: 0.06 * gi, modes: [[rnd(380, 520), 10, 1], [rnd(900, 1200), 12, 0.5]] });
      return 0.05;
    case 'metal': {
      heelThump(v, t, 0.2 * gi, 120);
      v.hit({ t, type: 'highpass', f: 2200 * b, d: 0.014, g: 0.32 * gi * vr() });
      v.hit({ t, kind: 'pink', type: 'bandpass', f: 260 * vr(), q: 2, d: 0.09, g: 0.45 * gi });
      v.modes({ t, f: rnd(330, 430), ratios: [1, 2.76, 5.4, 8.93, 13.3], decays: [0.38, 0.26, 0.18, 0.12, 0.08], gains: [1, 0.6, 0.45, 0.3, 0.2], g: 0.07 * gi, jit: 0.02 });
      return 0.045;
    }
    case 'grate': {
      heelThump(v, t, 0.2 * gi, 115);
      v.hit({ t, type: 'highpass', f: 2600 * b, d: 0.012, g: 0.3 * gi });
      v.modes({ t, f: rnd(135, 160), ratios: [1, 2.1, 3.4, 5.2], decays: [0.28, 0.18, 0.12, 0.08], gains: [1, 0.6, 0.4, 0.25], g: 0.12 * gi });
      const n = rndi(2, 4);
      for (let i = 0; i < n; i++) {
        const tt = t + rnd(0.012, 0.07);
        v.modes({ t: tt, f: rnd(800, 1400), ratios: [1, 2.7, 5.1], decays: [0.06, 0.04, 0.03], gains: [1, 0.5, 0.3], g: rnd(0.02, 0.05) * gi });
      }
      return 0.04;
    }
    case 'water': {
      heelThump(v, t, 0.1 * gi, 80);
      v.hit({ t, a: 0.004, type: 'bandpass', f: 1900 * b * vr(), q: 0.7, f2: 850, d: 0.2, g: 0.45 * gi });
      v.hit({ t, kind: 'brown', a: 0.03, type: 'lowpass', f: 650, d: 0.26, g: 0.5 * gi });
      const nb = rndi(3, 6);
      for (let i = 0; i < nb; i++) {
        const f = rnd(450, 1400);
        v.tone({ t: t + rnd(0.01, 0.18), f, f2: f * rnd(1.5, 2.1), fd: 0.04, a: 0.002, d: rnd(0.03, 0.06), g: rnd(0.03, 0.07) * gi });
      }
      v.tex('drops', { t: t + 0.08, type: 'bandpass', f: 2800, q: 0.7, a: 0.02, d: 0.3, g: 0.12 * gi });
      return 0.07;
    }
    case 'glass': {
      heelThump(v, t, 0.16 * gi);
      v.hit({ t, kind: 'pink', type: 'lowpass', f: 600, d: 0.04, g: 0.3 * gi });
      v.tex('grit', { t, type: 'highpass', f: 3400, d: 0.09, g: 0.45 * gi, rate: rnd(0.9, 1.3) });
      const n = rndi(4, 7);
      for (let i = 0; i < n; i++) v.modes({ t: t + rnd(0, 0.09), f: rnd(3000, 7000), ratios: [1, 2.43], decays: [0.07, 0.035], gains: [1, 0.4], g: rnd(0.02, 0.05) * gi });
      return 0.05;
    }
    case 'concrete':
      heelThump(v, t, 0.24 * gi, 105);
      v.hit({ t, kind: 'pink', type: 'bandpass', f: 950 * b * vr(), q: 1, d: 0.03, g: 0.6 * gi });
      v.hit({ t, type: 'highpass', f: 3200 * b, d: 0.012, g: 0.25 * gi * vr() });
      return 0.045;
    case 'snow':
      heelThump(v, t, 0.1 * gi, 80);
      v.tex('grit', { t, a: 0.03, type: 'bandpass', f: 1900 * b * vr(), q: 0.6, d: 0.12, g: 0.55 * gi, rate: rnd(0.6, 0.8) });
      v.hit({ t, kind: 'pink', type: 'lowpass', f: 380, a: 0.02, d: 0.08, g: 0.35 * gi });
      return 0.07;
    case 'carpet':
    default:
      heelThump(v, t, 0.14 * gi, 90);
      v.hit({ t, kind: 'brown', type: 'lowpass', f: 380 * vr(), d: 0.06, g: 0.5 * gi });
      v.hit({ t, kind: 'pink', type: 'bandpass', f: 950, q: 0.5, a: 0.01, d: 0.08, g: 0.1 * gi });
      return 0.05;
  }
}

/** Parmak ucu / sürtünme (ikinci, hafif katman) */
function toeLayer(v, s, t, I, b) {
  const gi = (0.45 + 0.4 * I) * 0.45;
  switch (s) {
    case 'grass': v.hit({ t, a: 0.02, type: 'highpass', f: 3000, d: 0.1, g: 0.18 * gi }); break;
    case 'water': v.hit({ t, type: 'bandpass', f: 1300, q: 0.8, d: 0.1, g: 0.25 * gi }); break;
    case 'metal': case 'grate': v.hit({ t, type: 'bandpass', f: 1800 * b, q: 1.4, d: 0.03, g: 0.3 * gi }); break;
    case 'snow': v.tex('grit', { t, type: 'bandpass', f: 2400, q: 0.7, d: 0.06, g: 0.35 * gi }); break;
    case 'carpet': v.hit({ t, kind: 'pink', type: 'bandpass', f: 700, q: 0.6, d: 0.06, g: 0.25 * gi }); break;
    default:
      v.hit({ t, kind: 'pink', type: 'bandpass', f: 1200 * b * rnd(0.85, 1.15), q: 0.7, a: 0.006, d: 0.06, g: 0.35 * gi });
  }
}

// Kayıtlı ayak sesleri (CC0). Çocuk ayağı: hafif yukarı perde, yürürken yumuşak (alçak geçiren).
const STEP_SMP = { dirt: ['st_dirt', 10], grass: ['st_grass', 5], wood: ['st_wood', 5], concrete: ['st_conc', 5], carpet: ['st_carpet', 5], snow: ['st_grass', 5], metal: ['st_conc', 5], grate: ['st_conc', 5], glass: ['st_conc', 5] };
// Kayıtlı adım örneklerinin yüzeye göre kazancı: ölçülen ortalama düzeyleri eşitler (ahşap kayıtları yüksek,
// beton/cam/kar kısık geliyordu: ~10 dB fark).
const STEP_GAIN = { dirt: 0.8, grass: 1.3, wood: 0.78, concrete: 1.4, carpet: 1.25, snow: 1.35, metal: 1.2, grate: 1.12, glass: 1.35 };
const _lastStep = {};
function pickStep(s) {
  const e = STEP_SMP[s]; if (!e) return null;
  let i = rndi(0, e[1] - 1); if (i === _lastStep[s]) i = (i + 1) % e[1];
  _lastStep[s] = i; return e[0] + i;
}
/** Kayıtlı ayak sesi; örnek yoksa false döner (prosedürel yedeğe düşülür) */
function stepSample(v, s, t, I, g = 1) {
  const key = pickStep(s);
  if (!key || !v.eng.sample(key)) return false;
  const run = clamp((I - 0.6) / 0.8, 0, 1);
  const sg = STEP_GAIN[s] ?? 1; // yüzeyler arası düzey dengesi (ortalama düzeyler ±1.5 dB içinde)
  v.smp(key, { t, g: (0.22 + 0.2 * run) * g * sg * rnd(0.85, 1.08), rate: rnd(1.05, 1.16), f: (2400 + 5600 * run) * rnd(0.85, 1.15), type: 'lowpass' });
  // ahşap döşeme: telefon hoparlöründe de duyulsun diye kısa orta frekans "tak" katmanı
  if (s === 'wood') v.hit({ t: t + 0.004, kind: 'pink', type: 'bandpass', f: rnd(650, 950), q: 1.3, a: 0.003, d: 0.045, g: (0.035 + 0.035 * run) * g });
  // orman tabanı: toprağa ince yaprak hışırtısı
  if (s === 'dirt' && v.eng.sample('st_grass0') && chance(0.7)) v.smp(pickStep('grass'), { t: t + 0.01, g: 0.12 * g, rate: rnd(1.1, 1.3), f: 5000, type: 'lowpass' });
  // metal/ızgara: kayıtlı adımın üstüne çınlama
  if (s === 'metal') v.modes({ t, f: rnd(330, 430), ratios: [1, 2.76, 5.4, 8.93], decays: [0.3, 0.2, 0.14, 0.1], gains: [1, 0.6, 0.45, 0.3], g: 0.03 * g, jit: 0.02 });
  if (s === 'grate') v.modes({ t, f: rnd(135, 160), ratios: [1, 2.1, 3.4, 5.2], decays: [0.24, 0.16, 0.1, 0.07], gains: [1, 0.6, 0.4, 0.25], g: 0.05 * g });
  if (s === 'glass') for (let i = 0; i < 3; i++) v.modes({ t: t + rnd(0, 0.07), f: rnd(3000, 6500), ratios: [1, 2.43], decays: [0.06, 0.03], gains: [1, 0.4], g: rnd(0.01, 0.025) * g });
  return true;
}

export function footstep(v, surface, intensity = 1) {
  const s = SURFACES.includes(surface) ? surface : 'dirt';
  const I = clamp(intensity, 0.1, 2);
  const b = 0.85 + 0.2 * I;
  const t = v.t;
  if (stepSample(v, s, t, I)) return;
  v.in.gain.value *= (s === 'snow' || s === 'carpet' ? 2.6 : 1.9) * 0.35;
  v.p *= rnd(0.93, 1.07);
  stepLayer(v, s, t, I, b);
  const toe = rnd(0.04, 0.075) / (0.6 + 0.4 * I);
  if (I < 1.3 || chance(0.5)) toeLayer(v, s, t + toe, I, b);
}

export function land(v, surface, intensity = 1) {
  const s = SURFACES.includes(surface) ? surface : 'dirt';
  const I = clamp(intensity, 0.2, 2);
  const t = v.t;
  v.in.gain.value *= 0.7;
  // iki ayak (kayıtlı, yoksa prosedürel)
  if (!stepSample(v, s, t, I * 1.3, 1.3)) stepLayer(v, s, t, I * 1.25, 1);
  if (!stepSample(v, s, t + rnd(0.018, 0.045), I, 0.9)) stepLayer(v, s, t + rnd(0.018, 0.045), I * 0.9, 0.95);
  v.smp('soft' + rndi(0, 4), { t, g: 0.22 * I, rate: rnd(0.85, 1.0), f: 1800, type: 'lowpass' });
  // gövde
  v.tone({ t, f: 72, f2: 40, fd: 0.12, d: 0.2, g: 0.32 * I, sat: 'warm', satGain: 2 });
  v.hit({ t, kind: 'brown', type: 'lowpass', f: 260, d: 0.16, g: 0.55 * I });
  v.hit({ t, kind: 'pink', type: 'bandpass', f: 170, q: 1.2, d: 0.1, g: 0.4 * I });
  // kumaş
  if (!v.smp('cloth_b', { t: t - 0.005, g: 0.35 * I, rate: rnd(0.9, 1.1) })) {
    v.hit({ t: t - 0.01, a: 0.012, type: 'highpass', f: 1800, f2: 3500, d: 0.13, g: 0.12 * I });
  }
  v.hit({ t: t + 0.04, a: 0.02, type: 'bandpass', f: 2500, q: 0.6, d: 0.16, g: 0.06 * I });
  // sert inişte küçük nefes verme
  if (I > 0.8) breathPhase(v.eng, v.in, t + 0.06, 'out', 0.22, { gain: 0.06 * I, br: 0.8, vo: 0.04, sh: 0, f0: 320 });
}

// ------------------------------------------------------------------ çocuk nefesi

const BSTATE = {
  calm: { in: [0.95, 1.3], out: [1.25, 1.7], pin: [0.05, 0.2], pout: [0.5, 1.1], gi: 0.075, go: 0.06, br: 0.25, vo: 0, sh: 0, f0: 300 },
  exert: { in: [0.36, 0.5], out: [0.42, 0.6], pin: [0, 0.04], pout: [0.04, 0.14], gi: 0.24, go: 0.22, br: 0.6, vo: 0.05, sh: 0, f0: 310 },
  fear: { in: [0.5, 0.85], out: [0.6, 1.0], pin: [0.08, 0.25], pout: [0.25, 0.7], gi: 0.13, go: 0.1, br: 0.5, vo: 0.035, sh: 1, f0: 330 },
  panic: { in: [0.22, 0.32], out: [0.26, 0.38], pin: [0, 0.03], pout: [0, 0.06], gi: 0.32, go: 0.27, br: 0.85, vo: 0.09, sh: 0.45, f0: 360 },
};
const NUMKEYS = ['gi', 'go', 'br', 'vo', 'sh', 'f0'];

function breathCurve(kind, sh, N = 96) {
  const c = new Float32Array(N);
  const k = rnd(2.5, 4.5), ph = rnd(0, TAU);
  let r = 0;
  for (let i = 0; i < N; i++) {
    const x = i / (N - 1);
    let e = kind === 'in'
      ? Math.pow(Math.sin(Math.PI / 2 * Math.min(1, x / 0.6)), 1.4) * (x > 0.8 ? Math.pow(1 - (x - 0.8) / 0.2, 2) : 1)
      : Math.pow(Math.min(1, x / 0.1), 0.8) * Math.pow(1 - x, 1.3);
    if (sh) e *= 1 - sh * 0.55 * (0.5 + 0.5 * Math.cos(TAU * k * x + ph));
    r += 0.25 * ((Math.random() * 2 - 1) - r);
    e *= 1 + 0.15 * r;
    c[i] = Math.max(0, e);
  }
  c[0] = 0; c[N - 1] = 0;
  return c;
}

/**
 * Tek nefes evresi (içe/dışa). Çocuk formantları: F1 ~650-1000, F2 ~1500-2700, F3 ~3400-3900 Hz.
 * P: {gain, br (parlaklık/hırıltı), vo (seslilik), sh (titreme), f0}
 */
export function breathPhase(eng, dest, t, kind, dur, P) {
  const v = new Voice(eng, dest, { t });
  const inh = kind === 'in';
  const end = t + dur;
  const src = v.g(1);
  const w = v.noise('white', t, end + 0.05, rnd(0.9, 1.1)); const wg = v.g(inh ? 0.55 : 0.3); w.connect(wg); wg.connect(src);
  const pk = v.noise('pink', t, end + 0.05); const pg = v.g(inh ? 0.45 : 0.8); pk.connect(pg); pg.connect(src);
  const sum = v.g(1);
  const fs = P.fs || 1; // formant ölçeği (yetişkin < 1)
  const F = (inh
    ? [[rnd(850, 1000), 5, 1], [rnd(2250, 2700), 7, 0.25 + 0.45 * P.br], [rnd(3600, 4000), 9, 0.3 * P.br]]
    : [[rnd(620, 800), 4.5, 1], [rnd(1450, 1900), 6, 0.2 + 0.4 * P.br], [rnd(3200, 3600), 8, 0.22 * P.br]]).map(([f, q, g]) => [f * fs, q, g]);
  for (const [f, q, g] of F) {
    const bp = v.f('bandpass', f, q); const bg = v.g(g * Math.sqrt(q) * 0.55);
    src.connect(bp); bp.connect(bg); bg.connect(sum);
    // evre boyunca hafif formant kayması (ağız şekli)
    bp.frequency.setValueAtTime(f, t); bp.frequency.linearRampToValueAtTime(f * (inh ? 1.06 : 0.93), end);
  }
  const hs = v.f('highpass', inh ? 4200 : 3600, 0.7); const hg = v.g((inh ? 0.3 : 0.16) * (0.3 + P.br));
  src.connect(hs); hs.connect(hg); hg.connect(sum);
  if (!inh) { const lp = v.f('bandpass', 380, 0.9); const lg = v.g(0.22); src.connect(lp); lp.connect(lg); lg.connect(sum); }
  const hpo = v.f('highpass', 160, 0.7); // nefeste mikrofon gümbürtüsü olmasın
  const eg = v.g(0);
  const curve = breathCurve(kind, P.sh);
  curveEnv(eg.gain, t, dur, curve, P.gain);
  const out = v.f('lowpass', inh ? 8000 : 6500, 0.6);
  sum.connect(hpo); hpo.connect(eg); eg.connect(out); out.connect(v.in);
  // seslilik (hafif "hh-ah"): yalnızca yorgun/panik nefes verirken, çok düşük
  if (P.vo > 0 && (!inh || P.sh > 0.3)) {
    v.vox({ t: t + dur * 0.05, dur: dur * 0.75, f0: P.f0 * rnd(0.95, 1.05), f0End: P.f0 * (inh ? 1.08 : 0.88), breath: 0.7, g: P.gain * P.vo * 2.2, a: dur * 0.2, rel: dur * 0.2, formants: F.map(([f, q, g]) => [f, q + 2, g]), jitter: 0.03, dest: out });
  }
  v.done();
  return v;
}

export class Breath {
  constructor(eng) {
    this.eng = eng;
    this.state = 'none';
    this.phase = 'in';
    this.cur = { ...BSTATE.calm };
    this.active = new Set();
    this.tl = []; this._id = 0; // zaman çizelgesi: görsel nefes (göğüs, buhar) sesle aynı anda olsun
    this.out = eng.ctx.createGain();
    this.out.gain.value = 1.8;
    this.out.connect(eng.bus.foley);
    this.proc = { next: eng.now(), step: (t) => this.step(t) };
    eng.addProc(this.proc);
  }

  set(state) {
    const eng = this.eng;
    if (state === this.state && state !== 'gasp') return;
    const prev = this.state;
    if (state === 'gasp') {
      const t = eng.now() + 0.01;
      for (const v of this.active) v.release(0.06);
      this.active.clear();
      this._phase(t, 'in', 0.34, { gain: 0.36, br: 1, vo: 0, sh: 0, f0: 420 });
      const v = new Voice(eng, this.out, { t });
      v.vox({ t: t + 0.02, dur: 0.14, f0: 430, f0End: 540, breath: 0.65, g: 0.045, a: 0.02, rel: 0.05, formants: [[950, 7, 1], [2600, 9, 0.6], [3900, 11, 0.3]] });
      v.done();
      this.state = 'exert';
      this.phase = 'out';
      this.proc.next = t + 0.34 + 0.12;
      return;
    }
    if (!BSTATE[state] && state !== 'hold' && state !== 'none') return;
    this.state = state;
    if (prev === 'hold' && state !== 'none') this.pendingRelease = true;
    if (state === 'hold' || state === 'none') {
      // nefes tutma: mevcut evreyi yumuşakça kes
      for (const v of this.active) v.release(state === 'hold' ? 0.12 : 0.4);
      this.active.clear();
      this._mark(eng.now(), state, 1e6, 0);
    } else if (prev === 'none' || prev === 'hold') {
      this.proc.next = Math.max(this.proc.next, eng.now() + 0.05);
    }
  }

  _phase(t, kind, dur, P) {
    const v = breathPhase(this.eng, this.out, t, kind, dur, P);
    this.active.add(v);
    v.onDispose = () => this.active.delete(v);
    this._mark(t, kind, dur, P.gain);
  }

  _mark(t, kind, dur, g) {
    // ileri planlanan evreler: araya giren tutma/kesme, sonrakileri geçersiz kılar
    if (kind === 'hold' || kind === 'none') this.tl = this.tl.filter(e => e.t < t);
    this.tl.push({ t, kind, dur, g, id: ++this._id });
    if (this.tl.length > 10) this.tl.shift();
  }

  /** O anda duyulan nefes: kind 'in'|'out'|'hold'|'none', p 0..1 ilerleme, g evre kazancı, id evre no. */
  signal(now) {
    let cur = null;
    for (const e of this.tl) if (e.t <= now) cur = e;
    if (!cur) return null;
    return { kind: cur.kind, p: Math.min(1, (now - cur.t) / cur.dur), dur: cur.dur, g: cur.g, id: cur.id, state: this.state };
  }

  step(t) {
    const st = this.state;
    if (st === 'none' || st === 'hold') return t + 0.1;
    const T = BSTATE[st] || BSTATE.calm;
    // durumlar arası yumuşak geçiş: parametreler her evrede hedefe %45 yaklaşır
    for (const k of NUMKEYS) this.cur[k] = lerp(this.cur[k], T[k], 0.45);
    const c = this.cur;
    if (this.pendingRelease) {
      this.pendingRelease = false;
      const d = rnd(0.6, 0.8);
      this._phase(t, 'out', d, { gain: Math.max(c.go, 0.16) * 1.2, br: 0.6, vo: 0.04, sh: 0, f0: c.f0 });
      this.phase = 'in';
      return t + d + rnd(0.1, 0.25);
    }
    if (this.phase === 'in') {
      const d = rnd(T.in[0], T.in[1]);
      this._phase(t, 'in', d, { gain: c.gi * rnd(0.85, 1.15), br: c.br, vo: c.vo, sh: c.sh, f0: c.f0 });
      this.phase = 'out';
      return t + d + rnd(T.pin[0], T.pin[1]);
    }
    const d = rnd(T.out[0], T.out[1]);
    this._phase(t, 'out', d, { gain: c.go * rnd(0.85, 1.15), br: c.br, vo: c.vo, sh: c.sh * 0.6, f0: c.f0 });
    this.phase = 'in';
    return t + d + rnd(T.pout[0], T.pout[1]);
  }
}

// ------------------------------------------------------------------ kalp atışı

/** Tek "lub-dub". Alt bas + doyum + 140 Hz gövde → telefonda da duyulur. */
export function heartbeatSound(v, t, bpm = 70, g = 1) {
  g *= 0.55;
  const T = 60 / clamp(bpm, 30, 220);
  const s2 = t + Math.min(0.3, T * 0.36);
  v.tone({ t, f: 60, f2: 36, fd: 0.12, a: 0.004, d: 0.17, g: 0.7 * g, sat: 'warm', satGain: 2.4 });
  v.tone({ t, type: 'triangle', f: 120, f2: 80, fd: 0.06, a: 0.003, d: 0.07, g: 0.12 * g });
  v.hit({ t, kind: 'brown', type: 'lowpass', f: 200, a: 0.004, d: 0.1, g: 0.6 * g });
  v.hit({ t, kind: 'pink', type: 'bandpass', f: 150, q: 1.3, a: 0.003, d: 0.06, g: 0.45 * g });
  // göğüs "tıkırtısı" (≈300 Hz) — telefonda kalp atışının duyulan kısmı
  v.tone({ t, type: 'triangle', f: 170, f2: 105, fd: 0.05, a: 0.002, d: 0.06, g: 0.35 * g });
  v.hit({ t, kind: 'pink', type: 'bandpass', f: 330, q: 1.2, a: 0.002, d: 0.05, g: 1.1 * g });
  v.hit({ t: s2, kind: 'pink', type: 'bandpass', f: 370, q: 1.2, a: 0.002, d: 0.04, g: 0.7 * g });
  v.tone({ t: s2, f: 74, f2: 44, fd: 0.09, a: 0.003, d: 0.12, g: 0.55 * g, sat: 'warm', satGain: 2 });
  v.hit({ t: s2, kind: 'pink', type: 'bandpass', f: 170, q: 1.3, a: 0.003, d: 0.05, g: 0.3 * g });
}

export class Heartbeat {
  constructor(eng) {
    this.eng = eng;
    this.bpm = 70; this.target = 70; this.gain = 0;
    this.out = eng.ctx.createGain();
    this.out.gain.value = 0;
    this.lp = eng.ctx.createBiquadFilter();
    this.lp.type = 'lowpass'; this.lp.frequency.value = 1400;
    this.out.connect(this.lp); this.lp.connect(eng.bus.foley);
    this.proc = null;
  }
  set(bpm, gain) {
    const eng = this.eng;
    this.target = clamp(Number.isFinite(bpm) ? bpm : 70, 30, 200);
    this.gain = clamp(Number.isFinite(gain) ? gain : 0, 0, 1.5);
    const t = eng.ctx.currentTime;
    const p = this.out.gain;
    p.cancelScheduledValues(t); p.setValueAtTime(p.value, t);
    p.setTargetAtTime(this.gain, t, 0.5);
    if (this.gain > 0 && !this.proc) {
      this.proc = { next: eng.now() + 0.05, step: (tt) => this.step(tt) };
      eng.addProc(this.proc);
    }
  }
  step(t) {
    if (this.gain <= 0 && this.out.gain.value < 0.002) { this.proc = null; return null; }
    this.bpm += (this.target - this.bpm) * 0.22;
    const v = new Voice(this.eng, this.out, { t });
    heartbeatSound(v, t, this.bpm, 1);
    v.done();
    return t + (60 / this.bpm) * rnd(0.985, 1.015);
  }
}

// ------------------------------------------------------------------ çocuk sesleri (sözsüz)

export function childGasp(v) {
  const t = v.t;
  breathPhase(v.eng, v.in, t, 'in', 0.32, { gain: 0.8, br: 1, vo: 0, sh: 0, f0: 420 });
  v.vox({ t: t + 0.015, dur: 0.13, f0: 440, f0End: 560, breath: 0.6, g: 0.1, a: 0.02, rel: 0.05, formants: [[950, 7, 1], [2600, 9, 0.6], [3900, 11, 0.3]] });
  return t + 0.4;
}

/** Yumuşak, sözsüz hıçkırık: titrek iç çekişler + kısa sesli inleme */
export function childSob(v) {
  let t = v.t;
  const n = rndi(2, 3);
  for (let i = 0; i < n; i++) {
    const d = rnd(0.11, 0.17);
    breathPhase(v.eng, v.in, t, 'in', d, { gain: 0.3 + i * 0.08, br: 0.8, vo: 0, sh: 0.2, f0: 380 });
    t += d + rnd(0.04, 0.07);
  }
  t += 0.05;
  const vd = rnd(0.42, 0.55);
  v.vox({ t, dur: vd, f0: rnd(370, 395), f0End: rnd(280, 300), breath: 0.55, g: 0.22, a: 0.06, rel: 0.18, vib: 28, vibRate: 5.5, jitter: 0.035, formants: [[760, 6, 1], [1500, 8, 0.45], [3300, 10, 0.18]] });
  breathPhase(v.eng, v.in, t, 'out', vd + 0.2, { gain: 0.22, br: 0.5, vo: 0, sh: 0.3, f0: 300 });
  // burun çekme
  v.hit({ t: t + vd + 0.4, a: 0.03, type: 'bandpass', f: 3100, q: 1.8, d: 0.12, g: 0.15 });
}

/** Küçük kız kardeşin minik kıkırdaması. o.degraded → yavaş, akortsuz, ezik, tekinsiz. */
export function sisterGiggle(v, o = {}) {
  const deg = !!o.degraded || (o.degrade || 0) > 0.3;
  let dest = v.in;
  if (deg) {
    // bitcrush: sessiz sinyal basamakta kaybolmasın diye önce yükselt, sonra indir
    const up = v.g(8), crush = v.ws('crush12'), down = v.g(0.125);
    const lp = v.f('lowpass', 2000, 0.9);
    const dl = v.delay(0.02, 0.1);
    v.lfo(dl.delayTime, 0.006, 0.9);
    const pre = v.g(1);
    v.chain(pre, dl, up, crush, down, lp); lp.connect(v.in);
    dest = pre;
    v.p *= 0.78;
  }
  let t = v.t;
  const slow = deg ? 1.7 : 1;
  // ön nefes
  v.hit({ t, a: 0.03, type: 'bandpass', f: 2600, q: 1.2, d: 0.08, g: 0.1, dest });
  t += 0.07 * slow;
  const n = rndi(3, 5);
  let f0 = rnd(450, 510);
  for (let i = 0; i < n; i++) {
    const d = rnd(0.055, 0.08) * slow;
    v.vox({ t, dur: d, f0, f0End: f0 * 0.9, breath: 0.5, g: 0.22 * Math.pow(0.82, i), a: 0.012, rel: 0.035, jitter: deg ? 0.08 : 0.02, formants: [[620, 6, 1], [2500, 10, 0.55], [3700, 12, 0.25]], dest });
    t += d + rnd(0.05, 0.075) * slow;
    f0 *= rnd(0.95, 1.0);
  }
  // sondaki küçük iç çekiş
  v.hit({ t: t + 0.02, a: 0.05, type: 'bandpass', f: 2900, q: 1.5, d: 0.12, g: 0.08, dest });
}
