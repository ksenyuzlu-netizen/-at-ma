// Tek seferlik efektler. Her tarif: (v: Voice, o: opts, E: AudioEngine) → void
// Örnek (CC0 sample) yüklüyse katman olarak kullanılır; yoksa tamamen prosedürel yedek çalışır.

import { Voice, rnd, rndi, pick, chance, clamp, mtof, envH, curveEnv } from './core.js';
import { breathPhase, childGasp, childSob, sisterGiggle, heartbeatSound } from './foley.js';

// ------------------------------------------------------------------ ortak yapı taşları

/** Büyük alt bas darbe — doyum + üst kısmi sesler (telefonda da "büyük" hissettirir) */
export function boom(v, t, g = 1, f = 55, d = 0.9) {
  v.tone({ t, f, f2: f * 0.5, fd: d * 0.6, a: 0.003, d, g: 0.5 * g, sat: 'warm', satGain: 2.5 });
  v.tone({ t, type: 'triangle', f: f * 2, f2: f, fd: d * 0.4, a: 0.003, d: d * 0.5, g: 0.15 * g });
  v.hit({ t, kind: 'brown', type: 'lowpass', f: 220, a: 0.003, d: d * 0.7, g: 0.4 * g });
  v.hit({ t, kind: 'pink', type: 'bandpass', f: 180, q: 1, a: 0.002, d: d * 0.35, g: 0.3 * g });
  knock(v, t, 1.6 * g, f * 6, Math.min(0.22, d * 0.25));
  // gövde/oda tepkisi (500 Hz – 2.5 kHz): küçük hoparlörde "büyüklüğü" taşıyan katman
  v.hit({ t, kind: 'pink', type: 'bandpass', f: 520, q: 0.7, a: 0.002, d: Math.min(0.5, d * 0.45), g: 1.3 * g });
  v.hit({ t, kind: 'white', type: 'bandpass', f: 1300, q: 0.8, a: 0.001, d: 0.14, g: 0.7 * g });
  v.tex('grit', { t, a: 0.001, d: 0.08, type: 'bandpass', f: 2500, q: 0.7, g: 0.45 * g });
}

/** Orta bölge "gövde" vuruşu (250–500 Hz): telefon hoparlöründe darbenin duyulan kısmı */
export function knock(v, t, g = 1, f = 250, d = 0.12) {
  v.tone({ t, type: 'triangle', f, f2: f * 0.6, fd: d, a: 0.002, d, g: 0.22 * g, sat: 'sat', satGain: 1.5 });
  v.hit({ t, kind: 'pink', type: 'bandpass', f: f * 1.4, q: 1.1, a: 0.002, d: d * 1.2, g: 0.4 * g });
}

export function metalHit(v, t, f = 220, g = 1, dec = 1, dest = v.in) {
  v.modes({ t, f, ratios: [1, 2.76, 5.4, 8.93, 13.34, 17.2], decays: [1.2 * dec, 0.8 * dec, 0.55 * dec, 0.35 * dec, 0.22 * dec, 0.15 * dec], gains: [1, 0.7, 0.5, 0.35, 0.25, 0.15], g: 0.16 * g, dest, jit: 0.02 });
  v.hit({ t, type: 'highpass', f: 2200, d: 0.02, g: 0.45 * g, dest });
  v.hit({ t, kind: 'pink', type: 'bandpass', f: 420, q: 1, d: 0.08, g: 0.35 * g, dest });
}

function glassShards(v, t, n, span, g, pans) {
  for (let i = 0; i < n; i++) {
    const tt = t + Math.pow(Math.random(), 1.8) * span;
    const dest = pans ? pick(pans) : v.in;
    const gg = g * rnd(0.3, 1) * (1 - 0.6 * (tt - t) / span);
    v.modes({ t: tt, f: rnd(2600, 7800), ratios: [1, 2.43, 4.1], decays: [rnd(0.08, 0.3), 0.07, 0.04], gains: [1, 0.45, 0.2], g: 0.05 * gg, dest });
    if (chance(0.3)) v.hit({ t: tt, type: 'highpass', f: 5000, d: 0.01, g: 0.12 * gg, dest });
  }
}

function panBank(v, ps = [-0.8, -0.3, 0.3, 0.8]) {
  return ps.map((p) => { const n = v.panNode(p); n.connect(v.in); return n; });
}

export function whooshSyn(v, t, dur = 0.6, g = 0.5, f = 900, dest = v.in) {
  const end = t + dur;
  g *= 1.8;
  const src = v.noise('pink', t, end + 0.05);
  const bp = v.f('bandpass', f * 0.5, 0.9);
  bp.frequency.setValueAtTime(f * 0.45, t);
  bp.frequency.exponentialRampToValueAtTime(f * 1.6, t + dur * 0.55);
  bp.frequency.exponentialRampToValueAtTime(f * 0.6, end);
  const eg = v.g(0);
  curveEnv(eg.gain, t, dur, v.kit.shape('swell'), g);
  src.connect(bp); bp.connect(eg); eg.connect(dest);
  return end;
}

export function revWhooshSyn(v, t, dur = 0.5, g = 0.5, dest = v.in) {
  const end = t + dur;
  const src = v.noise('pink', t, end + 0.05);
  const bp = v.f('bandpass', 400, 0.8);
  bp.frequency.setValueAtTime(350, t);
  bp.frequency.exponentialRampToValueAtTime(3200, end);
  const eg = v.g(0);
  curveEnv(eg.gain, t, dur, v.kit.shape('revhit'), g);
  src.connect(bp); bp.connect(eg); eg.connect(dest);
  return end;
}

/** Islak mürekkep gurultusu: rezonanslı süzgeç, hızlı rastgele frekans modülasyonu */
export function inkGurgle(v, t, dur, g, f = 500, dest = v.in) {
  const end = t + dur;
  const src = v.noise('brown', t, end + 0.05);
  const bp = v.f('bandpass', f, 7);
  v.mod(bp.frequency, f * 0.6, rnd(6, 10), t, end + 0.05);
  const eg = v.g(0);
  envH(eg.gain, t, dur * 0.15, g, dur * 0.5, dur * 0.35);
  src.connect(bp); bp.connect(eg); eg.connect(dest);
}

/** Telsiz zinciri: band geçiren + sert doyum (sözsüz, anlaşılmaz) */
export function radioChain(v, dest = v.in) {
  const inp = v.g(1);
  const hp = v.f('highpass', 380, 0.8);
  const ws = v.ws('hard');
  const bp = v.f('peaking', 1700, 1.2, 6);
  const lp = v.f('lowpass', 3000, 0.9);
  const out = v.g(0.55);
  v.chain(inp, hp, ws, bp, lp, out); out.connect(dest);
  return inp;
}

export function radioVoice(v, t, dur, g, dest) {
  // heceler: rastgele formant sıçramaları, tonlama eğrisi
  let tt = t;
  const base = rnd(100, 135);
  while (tt < t + dur) {
    const sd = rnd(0.07, 0.2);
    const f0 = base * rnd(0.85, 1.3);
    const F1 = rnd(350, 800), F2 = rnd(900, 2200);
    v.vox({ t: tt, dur: sd, f0, f0End: f0 * rnd(0.85, 1.1), breath: 0.35, g: g * rnd(0.6, 1), a: 0.015, rel: 0.03, formants: [[F1, 5, 1], [F2, 7, 0.6], [2700, 8, 0.25]], dest });
    tt += sd + (chance(0.2) ? rnd(0.08, 0.2) : rnd(0.0, 0.03));
  }
  return tt;
}

export function squelch(v, t, g, dest) {
  v.hit({ t, type: 'bandpass', f: 2300, q: 0.8, a: 0.002, d: 0.09, g: g * 0.6, dest });
  v.hit({ t: t + 0.01, type: 'highpass', f: 1200, a: 0.002, h: 0.04, d: 0.05, g: g * 0.25, dest });
}

export function chainRattle(v, t, dur = 0.7, g = 1) {
  const clusters = rndi(2, 3);
  for (let c = 0; c < clusters; c++) {
    const ct = t + rnd(0, dur * 0.6);
    const n = rndi(6, 10);
    for (let i = 0; i < n; i++) {
      const tt = ct + Math.abs(rnd(-1, 1) * rnd(0, 1)) * 0.25;
      v.modes({ t: tt, f: rnd(1700, 3800), ratios: [1, 2.7, 5.2], decays: [rnd(0.06, 0.12), 0.05, 0.03], gains: [1, 0.5, 0.25], g: rnd(0.02, 0.06) * g });
    }
    v.modes({ t: ct, f: rnd(600, 900), ratios: [1, 2.6], decays: [0.15, 0.08], gains: [1, 0.4], g: 0.05 * g });
  }
  v.hit({ t, a: 0.05, h: dur * 0.4, type: 'bandpass', f: 3000, q: 1, d: dur * 0.4, g: 0.05 * g });
}

function click(v, t, g = 1, f = 2800) {
  v.hit({ t, type: 'highpass', f, d: 0.008, g: 0.5 * g });
  v.hit({ t, type: 'bandpass', f: f * 0.5, q: 3, d: 0.02, g: 0.3 * g });
}

function smpOr(v, keys, o, fallback) {
  const k = Array.isArray(keys) ? pick(keys) : keys;
  const r = v.smp(k, o);
  if (!r && fallback) fallback();
  return r;
}

function extraWet(v, amt) {
  const s = v.g(amt); v.in.connect(s); s.connect(v.eng.reverbIn);
}

// ------------------------------------------------------------------ tarifler

export const SFX = {
  shadow_tear: ['sfx', (v) => {
    v.in.gain.value *= 0.7;
    const t = v.t;
    const r = v.smp('rwhoosh', { t, g: 0.55, rate: rnd(1.05, 1.2), f: 6000 });
    const tear = r ? r.end - 0.04 : revWhooshSyn(v, t, 0.45, 0.45) - 0.02;
    // kâğıt yırtılması: hızlanan çıtırtı + bant gürültü
    v.tex('crackle', { t: tear, a: 0.03, h: 0.12, d: 0.18, type: 'bandpass', f: 2600, q: 0.6, g: 0.55, rate: 1.6 });
    v.tex('grit', { t: tear, a: 0.02, h: 0.1, d: 0.2, type: 'highpass', f: 3000, g: 0.3 });
    v.hit({ t: tear, a: 0.01, h: 0.14, d: 0.1, type: 'bandpass', f: 1300, f2: 2600, q: 1.2, g: 0.22 });
    v.smp('paper_a', { t: tear, g: 0.45, rate: rnd(0.75, 0.9) });
    v.tone({ t: tear, f: 82, f2: 44, fd: 0.2, d: 0.28, g: 0.28, sat: 'warm', satGain: 2 });
    v.hit({ t: tear + 0.05, a: 0.06, d: 0.7, type: 'bandpass', f: 850, q: 0.6, g: 0.07, kind: 'pink' });
  }],

  shadow_return: ['sfx', (v) => {
    v.in.gain.value *= 0.7;
    const t = v.t;
    const r = v.smp('whoosh_b', { t, g: 0.5, rate: rnd(1.1, 1.3), f: 5000 });
    const land = r ? t + 0.35 : whooshSyn(v, t, 0.45, 0.4, 700) - 0.1;
    v.tone({ t: land, f: 70, f2: 48, fd: 0.2, d: 0.32, g: 0.26, sat: 'warm', satGain: 2 });
    v.hit({ t: land, kind: 'pink', type: 'lowpass', f: 420, d: 0.2, g: 0.3 });
    v.smp('paper_b', { t: land, g: 0.25, rate: rnd(0.8, 0.95) });
    if (!v.smp('shimmer', { t: land, g: 0.1, rate: 0.6674 })) {
      v.modes({ t: land, f: rnd(1800, 2200), ratios: [1, 1.5, 2.25], decays: [0.8, 0.6, 0.4], gains: [1, 0.6, 0.3], g: 0.02, a: 0.03 });
    }
  }],

  shadow_burn: ['sfx', (v) => {
    const t = v.t;
    v.tex('crackle', { t, a: 0.01, h: 0.4, d: 0.7, type: 'highpass', f: 2500, g: 0.55, rate: 1.6 });
    const n = v.hit({ t, a: 0.005, h: 0.3, d: 0.8, type: 'highpass', f: 5200, g: 0.28 });
    v.lfo(n.gain, 0.08, 23, t, t + 1.2);
    v.hit({ t, a: 0.01, d: 0.25, type: 'bandpass', f: 1500, f2: 3200, q: 0.6, g: 0.3 });
    v.tex('pops', { t, a: 0.01, h: 0.3, d: 0.5, type: 'bandpass', f: 1300, q: 0.7, g: 0.25 });
    const w = v.tone({ t: t + 0.03, f: 1900, f2: 1150, fd: 0.9, a: 0.05, d: 1.0, g: 0.035 });
    v.lfo(w.o.detune, 40, 7, t, t + 1.2);
  }],

  possess: ['sfx', (v) => {
    const t = v.t;
    const r = v.smp('rwhoosh_long', { t, g: 0.45, rate: rnd(0.9, 1.0), f: 3200 });
    const hitT = r ? r.end - 0.05 : revWhooshSyn(v, t, 0.9, 0.4) - 0.03;
    inkGurgle(v, t + 0.15, hitT - t + 0.4, 0.4, 420);
    v.hit({ t, kind: 'pink', a: 0.5, h: 0.2, d: 0.4, type: 'bandpass', f: 380, q: 2, g: 0.18 });
    boom(v, hitT, 0.5, 52, 0.7);
    v.hit({ t: hitT, a: 0.02, d: 0.9, type: 'bandpass', f: 700, q: 0.5, g: 0.08 });
  }],

  unpossess: ['sfx', (v) => {
    const t = v.t;
    smpOr(v, ['whoosh_a', 'whoosh_c'], { t, g: 0.45, rate: rnd(0.8, 0.95), f: 4000 }, () => whooshSyn(v, t, 0.5, 0.35, 600));
    v.tone({ t, f: 320, f2: 80, fd: 0.08, d: 0.1, g: 0.18 });
    v.hit({ t, type: 'lowpass', f: 800, d: 0.1, g: 0.3, kind: 'pink' });
    for (let i = 0; i < 4; i++) { const f = rnd(220, 520); v.tone({ t: t + rnd(0.04, 0.3), f, f2: f * 1.9, fd: 0.05, d: 0.06, g: 0.06 }); }
    inkGurgle(v, t, 0.5, 0.2, 380);
    v.tone({ t: t + 0.02, f: 65, f2: 45, fd: 0.2, d: 0.25, g: 0.2, sat: 'warm', satGain: 2 });
  }],

  lever: ['sfx', (v) => {
    const t = v.t;
    if (!v.smp('ratchet', { t, g: 0.55, rate: rnd(0.85, 1.0) })) {
      for (let i = 0; i < 4; i++) {
        const tt = t + i * rnd(0.07, 0.09);
        v.modes({ t: tt, f: rnd(1100, 1300), ratios: [1, 2.7, 5.1], decays: [0.05, 0.03, 0.02], gains: [1, 0.5, 0.3], g: 0.12 });
        click(v, tt, 0.4, 3500);
      }
    }
    v.creak({ t: t + 0.05, dur: 0.32, f0: 40, f1: 85, g: 0.05, modes: [[1300, 25, 1], [2700, 30, 0.5]], rasp: 0.05 });
    const c = t + 0.45;
    smpOr(v, 'latch', { t: c, g: 0.6, rate: 0.8 }, () => click(v, c, 0.8, 2000));
    metalHit(v, c, rnd(190, 230), 0.6, 0.35);
    v.tone({ t: c, f: 95, f2: 55, fd: 0.1, d: 0.14, g: 0.3, sat: 'warm', satGain: 2 });
  }],

  door_open: ['foley', (v) => {
    const t = v.t;
    smpOr(v, 'latch', { t, g: 0.45, rate: rnd(0.9, 1.05) }, () => click(v, t, 0.6, 2200));
    const d = rnd(0.9, 1.4);
    v.creak({ t: t + 0.12, dur: d, f0: rnd(11, 16), f1: rnd(35, 50), g: 0.32, modes: [[rnd(360, 420), 9, 1], [rnd(780, 880), 11, 0.6], [rnd(1500, 1750), 13, 0.3]] });
    v.hit({ t: t + 0.1, kind: 'pink', a: 0.3, h: 0.2, d: 0.5, type: 'lowpass', f: 500, g: 0.08 });
  }],

  door_slam: ['sfx', (v) => {
    const t = v.t;
    if (!v.smp('slam', { t, g: 0.85, rate: rnd(0.95, 1.05) })) {
      v.hit({ t, kind: 'pink', type: 'lowpass', f: 900, d: 0.25, g: 0.8 });
      v.modes({ t, f: rnd(110, 130), ratios: [1, 2.2, 3.6, 5.3], decays: [0.4, 0.25, 0.15, 0.1], gains: [1, 0.6, 0.35, 0.2], g: 0.3 });
    }
    v.tone({ t, f: 60, f2: 35, fd: 0.3, d: 0.4, g: 0.4, sat: 'warm', satGain: 2 });
    knock(v, t, 0.9, 210, 0.14);
    v.modes({ t, f: rnd(190, 215), ratios: [1, 2.3, 4.1], decays: [0.25, 0.14, 0.08], gains: [1, 0.5, 0.25], g: 0.12 });
    smpOr(v, 'latch', { t: t + 0.03, g: 0.35, rate: 0.9 }, () => click(v, t + 0.03, 0.5, 2000));
    for (let i = 0; i < 3; i++) v.hit({ t: t + 0.05 + i * rnd(0.04, 0.07), type: 'bandpass', f: rnd(1500, 2500), q: 3, d: 0.03, g: 0.08 });
  }],

  gate_heavy: ['sfx', (v) => {
    const t = v.t;
    v.creak({ t, dur: 1.25, f0: 28, f1: 70, g: 0.22, modes: [[620, 25, 1], [1350, 30, 0.6], [2900, 35, 0.3]], rasp: 0.2, jit: 0.25 });
    const n = v.hit({ t, a: 0.2, h: 0.7, d: 0.35, type: 'bandpass', f: 800, q: 3, g: 0.12, kind: 'pink' });
    void n;
    v.hit({ t, kind: 'brown', a: 0.3, h: 0.7, d: 0.3, type: 'lowpass', f: 180, g: 0.35 });
    chainRattle(v, t + 0.2, 0.9, 0.6);
    const c = t + 1.32;
    if (!v.smp('metal_big', { t: c, g: 0.7, rate: rnd(0.75, 0.85) })) metalHit(v, c, 105, 1.2, 1.6);
    boom(v, c, 0.6, 48, 0.8);
  }],

  crate_push_start: ['foley', (v) => {
    const t = v.t;
    v.modes({ t, f: rnd(110, 130), ratios: [1, 2.3, 3.9], decays: [0.18, 0.1, 0.06], gains: [1, 0.5, 0.3], g: 0.25 });
    v.hit({ t, kind: 'pink', type: 'lowpass', f: 500, d: 0.12, g: 0.55 });
    v.tone({ t, f: 85, f2: 50, fd: 0.1, d: 0.15, g: 0.25, sat: 'warm', satGain: 2 });
    const s = v.hit({ t: t + 0.05, a: 0.06, h: 0.22, d: 0.22, type: 'bandpass', f: 700, q: 2, g: 0.25 });
    v.lfo(s.gain, 0.12, 17, t, t + 0.6, 'square');
    v.hit({ t: t + 0.05, kind: 'brown', a: 0.06, h: 0.22, d: 0.2, type: 'lowpass', f: 220, g: 0.3 });
  }],

  splash: ['foley', (v) => {
    const t = v.t;
    if (!v.smp('splash', { t, g: 0.8, rate: rnd(0.85, 1.05) })) {
      v.hit({ t, a: 0.004, type: 'bandpass', f: 2000, q: 0.6, f2: 700, d: 0.35, g: 0.6 });
      v.tex('drops', { t: t + 0.1, type: 'bandpass', f: 2800, q: 0.6, a: 0.02, d: 0.6, g: 0.3 });
    }
    v.hit({ t, kind: 'brown', a: 0.02, type: 'lowpass', f: 450, d: 0.35, g: 0.45 });
    v.tone({ t, f: 90, f2: 50, fd: 0.1, d: 0.15, g: 0.15, sat: 'warm', satGain: 1.5 });
    for (let i = 0; i < 5; i++) { const f = rnd(400, 1200); v.tone({ t: t + rnd(0.05, 0.4), f, f2: f * 1.8, fd: 0.04, d: 0.05, g: 0.05 }); }
  }],

  jar_clink: ['sfx', (v) => {
    const t = v.t;
    const one = (tt, g) => {
      if (!v.smp('glass', { t: tt, g: 0.5 * g, rate: rnd(0.9, 1.25) })) click(v, tt, 0.3 * g, 4500);
      v.modes({ t: tt, f: rnd(1550, 2150), ratios: [1, 2.32, 4.25, 6.6], decays: [0.5, 0.3, 0.18, 0.1], gains: [1, 0.5, 0.3, 0.15], g: 0.09 * g, jit: 0.02 });
    };
    one(t, 1);
    if (chance(0.45)) one(t + rnd(0.07, 0.16), 0.5);
  }],

  glass_break: ['sfx', (v) => {
    const t = v.t;
    const pans = panBank(v);
    v.hit({ t, type: 'highpass', f: 2000, d: 0.05, g: 0.6 });
    v.hit({ t, kind: 'pink', type: 'bandpass', f: 900, d: 0.08, g: 0.35 });
    v.hit({ t, type: 'highpass', f: 4200, a: 0.002, d: 0.45, g: 0.3 });
    glassShards(v, t, 20, 0.7, 1, pans);
    for (let i = 0; i < 3; i++) v.smp('glass', { t: t + rnd(0.02, 0.4), g: rnd(0.15, 0.3), rate: rnd(1.4, 2.2), dest: pick(pans) });
    v.tex('grit', { t: t + 0.05, a: 0.02, d: 0.6, type: 'highpass', f: 5000, g: 0.12 });
    v.tone({ t, f: 120, f2: 70, fd: 0.08, d: 0.1, g: 0.15, sat: 'warm' });
  }],

  flashlight_click: ['sfx', (v) => {
    v.in.gain.value *= 1.2;
    const t = v.t;
    click(v, t, 0.8, 3200);
    v.modes({ t, f: 2400, ratios: [1, 2.6], decays: [0.03, 0.02], gains: [1, 0.4], g: 0.05 });
    click(v, t + rnd(0.04, 0.06), 0.35, 2600);
  }],

  radio_chatter: ['sfx', (v) => {
    v.in.gain.value *= 0.5;
    const t = v.t;
    const rc = radioChain(v);
    squelch(v, t, 0.6, v.in);
    const dur = rnd(1.1, 1.9);
    const st = v.hit({ t, a: 0.02, h: dur, d: 0.1, type: 'bandpass', f: 2200, q: 0.5, g: 0.06 });
    void st;
    const end = radioVoice(v, t + 0.12, dur, 0.5, rc);
    squelch(v, end + 0.05, 0.5, v.in);
    v.hit({ t: end + 0.05, a: 0.002, h: 0.12, d: 0.08, type: 'bandpass', f: 1800, q: 0.6, g: 0.12 });
  }],

  hound_bark: ['sfx', (v) => {
    const one = (t, g) => {
      const dist = v.ws('hard');
      const dg = v.g(0.5 * g); dist.connect(dg); dg.connect(v.in);
      const f0 = rnd(95, 125);
      v.vox({ t, dur: 0.2, f0, f0End: f0 * 0.6, breath: 0.6, g: 0.55, a: 0.012, rel: 0.08, jitter: 0.06, formants: [[450, 4, 1], [1100, 5, 0.7], [2400, 6, 0.3]], dest: dist });
      v.vox({ t: t + 0.012, dur: 0.24, f0: f0 * 0.68, f0End: f0 * 0.42, breath: 0.5, g: 0.4 * g, a: 0.015, rel: 0.1, jitter: 0.08, formants: [[320, 4, 1], [800, 5, 0.6], [1800, 6, 0.25]] });
      v.tone({ t, type: 'square', f: f0 / 2, f2: f0 / 3, fd: 0.25, d: 0.25, g: 0.07 * g, lp: 600 });
      v.hit({ t, type: 'bandpass', f: 1500, q: 0.7, d: 0.05, g: 0.3 * g });
      inkGurgle(v, t, 0.38, 0.35 * g, 520);
    };
    one(v.t, 1);
    if (chance(0.55)) one(v.t + rnd(0.26, 0.34), 0.8);
  }],

  hound_snarl: ['sfx', (v) => {
    const t = v.t, dur = rnd(1.1, 1.4);
    const am = v.g(0.6);
    v.lfo(am.gain, 0.4, rnd(28, 40), t, t + dur + 0.3);
    const ds = v.ws('sat'); am.connect(ds); ds.connect(v.in);
    v.vox({ t, dur, f0: rnd(75, 85), f0End: rnd(90, 105), breath: 0.8, g: 0.45, a: 0.2, rel: 0.25, jitter: 0.08, formants: [[380, 4, 1], [950, 5, 0.7], [2300, 6, 0.35]], dest: am });
    v.hit({ t, a: 0.15, h: dur * 0.5, d: 0.4, type: 'highpass', f: 3500, g: 0.08 });
    v.tex('crackle', { t, a: 0.1, h: dur * 0.6, d: 0.3, type: 'lowpass', f: 1500, g: 0.2 });
    inkGurgle(v, t, dur, 0.3, 450);
  }],

  catch: ['sfx', (v) => {
    v.in.gain.value *= 0.8;
    const t = v.t;
    v.smp('drum_big', { t, g: 0.55, rate: rnd(1.05, 1.15) });
    boom(v, t, 0.75, 62, 0.6);
    v.hit({ t, type: 'highpass', f: 1500, d: 0.04, g: 0.5 });
    smpOr(v, 'cloth_a', { t: t - 0.02, g: 0.6, rate: rnd(1.1, 1.3) }, () => v.hit({ t, a: 0.01, type: 'highpass', f: 1600, f2: 3200, d: 0.25, g: 0.25 }));
    v.smp('cloth_b', { t: t + 0.08, g: 0.45, rate: rnd(0.8, 1.0) });
    // kesilen nefes
    const cut = v.g(1);
    cut.gain.setValueAtTime(1, t + 0.15); cut.gain.linearRampToValueAtTime(0, t + 0.165);
    cut.connect(v.in);
    breathPhase(v.eng, cut, t + 0.01, 'in', 0.3, { gain: 0.42, br: 1, vo: 0, sh: 0, f0: 430 });
    v.vox({ t: t + 0.02, dur: 0.12, f0: 450, f0End: 580, breath: 0.6, g: 0.06, a: 0.015, rel: 0.02, dest: cut, formants: [[950, 7, 1], [2600, 9, 0.6], [3900, 11, 0.3]] });
    extraWet(v, 0.25);
  }],

  death_fall: ['sfx', (v) => {
    const t = v.t;
    v.hit({ t, a: 0.1, h: 0.9, d: 0.4, type: 'bandpass', f: 2500, f2: 280, fd: 1.4, q: 1.2, g: 0.3 });
    v.hit({ t, kind: 'pink', a: 0.3, h: 0.7, d: 0.45, type: 'lowpass', f: 1300, f2: 350, fd: 1.4, g: 0.35 });
    const end = t + 1.5;
    if (!v.smp('thud_deep', { t: end, g: 0.4, f: 900 })) v.hit({ t: end, kind: 'pink', type: 'lowpass', f: 500, d: 0.3, g: 0.4 });
    boom(v, end, 0.45, 45, 1.2);
    extraWet(v, 0.35);
  }],

  truck_door: ['sfx', (v) => {
    const t = v.t;
    smpOr(v, 'lock', { t, g: 0.55, rate: rnd(0.8, 0.9) }, () => click(v, t, 0.8, 1800));
    v.tone({ t, f: 110, f2: 70, fd: 0.15, d: 0.2, g: 0.35, sat: 'warm', satGain: 2 });
    v.modes({ t, f: rnd(90, 100), ratios: [1, 1.6, 2.4, 3.3, 4.7], decays: [0.32, 0.22, 0.16, 0.1, 0.07], gains: [1, 0.7, 0.5, 0.3, 0.2], g: 0.18 });
    v.hit({ t, kind: 'pink', type: 'bandpass', f: 400, q: 1.5, d: 0.15, g: 0.45 });
    for (let i = 0; i < 3; i++) v.modes({ t: t + rnd(0.04, 0.16), f: rnd(900, 1500), ratios: [1, 2.6], decays: [0.06, 0.03], gains: [1, 0.4], g: 0.04 });
  }],

  engine_start: ['sfx', (v) => {
    const t = v.t;
    // marş motoru
    const st = v.tone({ t, type: 'sawtooth', f: 150, f2: 175, fd: 1.1, a: 0.05, h: 0.95, d: 0.15, g: 0.12, lp: 900 });
    v.lfo(st.eg.gain, 0.06, 8.5, t, t + 1.3);
    for (let i = 0; i < 9; i++) {
      const tt = t + 0.08 + i * rnd(0.11, 0.125);
      v.tone({ t: tt, f: 58, f2: 40, fd: 0.06, d: 0.09, g: 0.28, sat: 'warm', satGain: 2 });
      v.hit({ t: tt, kind: 'brown', type: 'lowpass', f: 450, d: 0.07, g: 0.3 });
    }
    // ateşleme → rölanti
    const c = t + 1.2, end = c + 2.4;
    const o = v.osc('sawtooth', 20, c, end + 0.05);
    o.frequency.setValueAtTime(20, c);
    o.frequency.linearRampToValueAtTime(42, c + 0.35);
    o.frequency.exponentialRampToValueAtTime(27, c + 1.3);
    const pre = v.g(2.5), ws = v.ws('warm'), lp = v.f('lowpass', 700, 1), eg = v.g(0);
    envH(eg.gain, c, 0.03, 0.45, 1.4, 1.0);
    v.chain(o, pre, ws, lp, eg); eg.connect(v.in);
    const ex = v.noise('brown', c, end + 0.05), exl = v.f('lowpass', 320, 0.8), exg = v.g(0);
    envH(exg.gain, c, 0.05, 0.35, 1.3, 1.0);
    v.chain(ex, exl, exg); exg.connect(v.in);
    boom(v, c, 0.35, 50, 0.4);
  }],

  candle_flare: ['sfx', (v) => {
    v.in.gain.value *= 1.5;
    const t = v.t;
    v.hit({ t, a: 0.005, d: 0.2, type: 'bandpass', f: 1200, f2: 2600, q: 0.6, g: 0.35 });
    v.hit({ t, kind: 'brown', a: 0.02, d: 0.35, type: 'lowpass', f: 480, g: 0.4 });
    v.tex('crackle', { t, a: 0.01, d: 0.4, type: 'highpass', f: 2000, g: 0.15 });
    const fl = v.hit({ t: t + 0.05, kind: 'pink', a: 0.1, h: 0.3, d: 0.5, type: 'lowpass', f: 320, g: 0.14 });
    v.mod(fl.gain, 0.08, 1.5, t, t + 1);
  }],

  candle_out: ['sfx', (v) => {
    v.in.gain.value *= 2.5;
    const t = v.t;
    breathPhase(v.eng, v.in, t, 'out', 0.42, { gain: 0.22, br: 1, vo: 0, sh: 0, f0: 320 });
    v.hit({ t, a: 0.05, h: 0.12, d: 0.18, type: 'bandpass', f: 1900, q: 1, g: 0.14 });
    const fl = v.hit({ t: t + 0.05, kind: 'pink', a: 0.02, d: 0.28, type: 'lowpass', f: 260, g: 0.2 });
    v.lfo(fl.gain, 0.1, 14, t, t + 0.5);
    v.tex('crackle', { t: t + 0.3, a: 0.02, d: 0.35, type: 'highpass', f: 4200, g: 0.05 });
  }],

  cloth: ['foley', (v) => {
    const t = v.t;
    const s = smpOr(v, ['kcloth0', 'kcloth1', 'kcloth2', 'kcloth3', 'cloth_a'], { t, g: 0.5, rate: rnd(0.9, 1.1) }, () => {});
    const h = v.hit({ t, a: 0.03, d: 0.2, type: 'highpass', f: 1500, f2: 3000, g: s ? 0.05 : 0.35 });
    v.mod(h.gain, 0.06, 6, t, t + 0.4);
  }],

  pickup: ['sfx', (v) => {
    v.in.gain.value *= 1.6;
    const t = v.t;
    smpOr(v, 'cloth_b', { t, g: 0.3, rate: rnd(1.1, 1.3) }, () => v.hit({ t, a: 0.01, d: 0.1, type: 'highpass', f: 2000, g: 0.12 }));
    v.hit({ t: t + 0.03, type: 'bandpass', f: 2500, q: 2, d: 0.02, g: 0.15 });
    v.tone({ t: t + 0.05, type: 'triangle', f: mtof(57), a: 0.02, d: 1.0, g: 0.035, lp: 1800 });
    v.tone({ t: t + 0.08, f: mtof(64), a: 0.02, d: 0.9, g: 0.03 });
  }],

  photo_piece: ['sfx', (v) => {
    const t = v.t;
    if (!v.smp('shimmer', { t, g: 0.3, rate: 0.6674 })) {
      for (let i = 0; i < 6; i++) v.modes({ t: t + rnd(0, 0.25), f: rnd(2200, 5200), ratios: [1, 2.01], decays: [rnd(0.6, 1.2), 0.4], gains: [1, 0.2], g: 0.06, a: 0.02 });
    }
    smpOr(v, 'paper_a', { t: t + 0.02, g: 0.4, rate: rnd(0.9, 1.1) }, () => v.tex('crackle', { t, a: 0.02, d: 0.2, type: 'bandpass', f: 2500, g: 0.2 }));
    v.tone({ t: t + 0.05, f: mtof(62), a: 0.3, d: 1.5, g: 0.025 });
    v.tone({ t: t + 0.1, f: mtof(69), a: 0.3, d: 1.4, g: 0.02 });
  }],

  thud: ['sfx', (v) => {
    const t = v.t;
    v.smp('thud', { t, g: 0.6, rate: rnd(0.9, 1.1) });
    v.tone({ t, f: 80, f2: 45, fd: 0.2, d: 0.25, g: 0.4, sat: 'warm', satGain: 2 });
    v.hit({ t, kind: 'pink', type: 'lowpass', f: 420, d: 0.15, g: 0.45 });
  }],

  metal_clank: ['sfx', (v) => {
    const t = v.t;
    metalHit(v, t, rnd(180, 260), 1, 1);
    v.tone({ t, f: 90, f2: 60, fd: 0.1, d: 0.15, g: 0.2, sat: 'warm', satGain: 2 });
  }],

  film_start: ['sfx', (v) => {
    const t = v.t;
    click(v, t, 0.8, 2500);
    v.modes({ t, f: 300, ratios: [1, 2.4], decays: [0.1, 0.05], gains: [1, 0.4], g: 0.15 });
    v.tone({ t: t + 0.05, type: 'sawtooth', f: 35, f2: 115, fd: 1.3, a: 0.2, h: 1.2, d: 0.4, g: 0.06, lp: 900 });
    const o = v.osc('impulse', 4, t + 0.05, t + 2.1);
    o.frequency.setValueAtTime(4, t + 0.05);
    o.frequency.linearRampToValueAtTime(24, t + 1.4);
    const bp = v.f('bandpass', 2600, 2), eg = v.g(0);
    envH(eg.gain, t + 0.05, 0.15, 0.22, 1.5, 0.35);
    v.chain(o, bp, eg); eg.connect(v.in);
  }],

  film_stop: ['sfx', (v) => {
    const t = v.t;
    const o = v.osc('impulse', 24, t, t + 1.6);
    o.frequency.setValueAtTime(24, t);
    o.frequency.exponentialRampToValueAtTime(3, t + 1.5);
    const bp = v.f('bandpass', 2600, 2), eg = v.g(0);
    envH(eg.gain, t, 0.01, 0.22, 1.0, 0.5);
    v.chain(o, bp, eg); eg.connect(v.in);
    v.tone({ t, type: 'sawtooth', f: 115, f2: 30, fd: 1.4, a: 0.01, h: 0.9, d: 0.5, g: 0.06, lp: 900 });
    const fl = v.osc('impulse', 12, t + 0.6, t + 1.6);
    const fb = v.f('bandpass', 1500, 1), fg = v.g(0);
    envH(fg.gain, t + 0.6, 0.02, 0.12, 0.5, 0.35);
    v.chain(fl, fb, fg); fg.connect(v.in);
    click(v, t + 1.45, 0.6, 2200);
  }],

  core_crack: ['sfx', (v) => {
    v.in.gain.value *= 0.8;
    const t = v.t;
    v.hit({ t, type: 'highpass', f: 1500, d: 0.06, g: 0.7 });
    v.tex('crackle', { t, a: 0.005, h: 0.15, d: 0.35, type: 'highpass', f: 2500, g: 0.45, rate: 2 });
    boom(v, t, 0.75, 50, 1.0);
    v.modes({ t, f: 820, ratios: [1, 1.5, 2.7, 4.2], decays: [2, 1.5, 1, 0.6], gains: [1, 0.6, 0.4, 0.25], g: 0.08, detune: 8 });
    v.creak({ t: t + 0.1, dur: 1.0, f0: 26, f1: 14, g: 0.15, modes: [[300, 15, 1], [700, 18, 0.5], [1400, 20, 0.25]], rasp: 0.1 });
    v.smp('metal_big', { t, g: 0.3, rate: 0.6 });
    extraWet(v, 0.2);
  }],

  core_shatter: ['stinger', (v) => {
    v.in.gain.value *= 0.55;
    const t = v.t;
    const pans = panBank(v, [-0.9, -0.45, 0, 0.45, 0.9]);
    v.smp('drum_big', { t, g: 0.6, rate: 0.9 });
    v.smp('boom', { t, g: 0.5, rate: 0.85 });
    boom(v, t, 0.8, 42, 2.2);
    v.hit({ t, type: 'highpass', f: 2500, a: 0.002, d: 1.2, g: 0.4 });
    v.hit({ t, type: 'highpass', f: 1200, d: 0.08, g: 0.6 });
    glassShards(v, t, 42, 1.6, 1.2, pans);
    for (let i = 0; i < 4; i++) v.smp('glass', { t: t + rnd(0.02, 0.8), g: rnd(0.15, 0.3), rate: rnd(1.3, 2.4), dest: pick(pans) });
    smpOr(v, 'whoosh_b', { t: t + 0.05, g: 0.45, rate: 0.7 }, () => whooshSyn(v, t, 1.2, 0.35, 600));
    v.tone({ t, f: 70, f2: 25, fd: 2.5, a: 0.01, d: 2.6, g: 0.4, sat: 'warm', satGain: 2.5 });
    for (let i = 0; i < 6; i++) v.modes({ t: t + rnd(0.2, 0.8), f: mtof(pick([74, 78, 81, 86, 90])), ratios: [1, 2.01], decays: [rnd(2, 3.5), 1], gains: [1, 0.15], g: 0.02, a: 0.2, dest: pick(pans) });
    extraWet(v, 0.3);
  }],

  whoosh: ['sfx', (v) => {
    smpOr(v, ['whoosh_a', 'whoosh_b', 'whoosh_c'], { t: v.t, g: 0.7, rate: rnd(0.85, 1.15) }, () => whooshSyn(v, v.t, rnd(0.45, 0.7), 0.5, rnd(700, 1100)));
  }],

  impact_big: ['sfx', (v) => {
    v.in.gain.value *= 0.8;
    const t = v.t;
    if (!v.smp('drum_big', { t, g: 0.75, rate: rnd(0.9, 1.05) })) {
      v.hit({ t, kind: 'pink', type: 'bandpass', f: 140, q: 0.8, d: 0.5, g: 0.6 });
    }
    boom(v, t, 0.9, 55, 1.1);
    v.hit({ t, type: 'highpass', f: 1800, d: 0.05, g: 0.35 });
    extraWet(v, 0.15);
  }],

  light_burst: ['sfx', (v) => {
    const t = v.t;
    v.hit({ t, a: 0.01, d: 0.45, type: 'bandpass', f: 2000, f2: 6000, q: 0.5, g: 0.4 });
    v.tone({ t, f: 420, f2: 2400, fd: 0.3, a: 0.005, d: 0.35, g: 0.05 });
    v.tone({ t, f: 60, f2: 40, fd: 0.2, d: 0.3, g: 0.35, sat: 'warm', satGain: 2 });
    v.tex('crackle', { t, a: 0.01, d: 0.5, type: 'highpass', f: 3000, g: 0.22 });
    v.smp('shimmer', { t: t + 0.02, g: 0.25, rate: 1 });
    v.hit({ t, a: 0.05, d: 1.2, type: 'highpass', f: 4200, g: 0.08 });
  }],

  steam_burst: ['sfx', (v) => {
    const t = v.t;
    v.hit({ t, kind: 'pink', type: 'bandpass', f: 600, q: 1, d: 0.04, g: 0.4 });
    const h = v.hit({ t, a: 0.015, h: 0.25, d: 0.9, type: 'bandpass', f: 4500, q: 0.5, g: 0.45, hp: 1800 });
    v.mod(h.gain, 0.08, 4, t, t + 1.3);
    v.hit({ t, kind: 'brown', a: 0.02, d: 0.6, type: 'lowpass', f: 500, g: 0.25 });
  }],

  sparks: ['sfx', (v) => {
    v.in.gain.value *= 1.8;
    const t = v.t;
    const n = rndi(3, 6);
    let tt = t;
    for (let i = 0; i < n; i++) {
      v.tex('crackle', { t: tt, a: 0.002, d: rnd(0.05, 0.15), type: 'highpass', f: 2500, g: 0.5, rate: 2 });
      v.tone({ t: tt, type: 'square', f: rnd(60, 120), a: 0.002, d: 0.05, g: 0.06, lp: 4000 });
      tt += rnd(0.03, 0.12);
    }
    for (let i = 0; i < rndi(5, 8); i++) v.modes({ t: t + rnd(0.1, 0.9), f: rnd(3500, 7000), ratios: [1], decays: [0.05], gains: [1], g: 0.02 });
    v.hit({ t, a: 0.01, d: 0.5, type: 'highpass', f: 6000, g: 0.05 });
  }],

  chain_rattle: ['sfx', (v) => chainRattle(v, v.t, rnd(0.6, 0.9), 2)],

  wood_creak: ['sfx', (v) => {
    v.in.gain.value *= 3;
    v.creak({ t: v.t, dur: rnd(0.6, 1.4), f0: rnd(12, 20), f1: rnd(30, 60), g: 0.35, modes: [[rnd(330, 450), 9, 1], [rnd(800, 1000), 11, 0.6], [rnd(1600, 2000), 13, 0.3]] });
  }],

  gasp: ['foley', (v) => { childGasp(v); }],
  sob: ['foley', (v) => { childSob(v); }],
  sister_giggle: ['sfx', (v, o) => { sisterGiggle(v, o); }],

  crowd_gasp: ['sfx', (v) => {
    v.in.gain.value *= 4;
    const t = v.t;
    for (let i = 0; i < 12; i++) {
      const pn = v.panNode(rnd(-0.85, 0.85)); pn.connect(v.in);
      breathPhase(v.eng, pn, t + rnd(0, 0.16), 'in', rnd(0.35, 0.55), { gain: rnd(0.04, 0.07), br: rnd(0.4, 0.9), vo: 0, sh: 0, f0: 200, fs: rnd(0.72, 0.92) });
    }
    for (let i = 0; i < 3; i++) v.vox({ t: t + rnd(0.3, 0.5), dur: rnd(0.25, 0.4), f0: rnd(110, 220), f0End: rnd(90, 160), breath: 0.8, g: 0.015, a: 0.06, rel: 0.15, formants: [[600, 5, 1], [1000, 6, 0.5], [2500, 8, 0.2]] });
  }],

  applause_distant: ['sfx', (v) => {
    v.in.gain.value *= 0.55;
    const t = v.t;
    const bp = v.f('bandpass', 1500, 0.5), hp = v.f('highpass', 350, 0.7), lp = v.f('lowpass', 3800, 0.7), cr = v.ws('crush32'), out = v.g(1);
    v.chain(bp, hp, cr, lp, out); out.connect(v.in);
    const eg = v.g(0);
    eg.connect(bp);
    if (v.smp('applause', { t, g: 1, rate: rnd(0.95, 1.05), dest: eg })) {
      envH(eg.gain, t, 0.5, 0.75, 2.2, 1.6);
    } else {
      const a = v.texSrc('claps', t, t + 4.5), b = v.texSrc('claps', t, t + 4.5, 0.83);
      a.connect(eg); b.connect(eg);
      envH(eg.gain, t, 0.6, 0.6, 1.8, 1.8);
    }
    v.tex('crackle', { t, a: 0.3, h: 3, d: 0.8, type: 'highpass', f: 1500, g: 0.07 });
    v.hit({ t, a: 0.3, h: 3, d: 0.8, type: 'bandpass', f: 3000, q: 0.5, g: 0.025 });
  }],

  /** kamyon havalı freni: kısa hava fısıltısı + alçak gövde sarsıntısı (motor marşı değil) */
  brake: ['sfx', (v) => {
    const t = v.t;
    v.hit({ t, kind: 'pink', type: 'bandpass', f: 2400, f2: 1100, q: 0.9, a: 0.015, d: 0.75, g: 0.1 });
    v.hit({ t: t + 0.02, kind: 'brown', type: 'lowpass', f: 220, a: 0.01, d: 0.3, g: 0.3 });
    v.smp('latch', { t: t + 0.01, g: 0.18, rate: 0.62 });
  }],
  /** kâğıt (fotoğraf yakın çekimi): ödül çanı değil, kâğıt hışırtısı */
  paper: ['foley', (v) => {
    const t = v.t;
    smpOr(v, ['paper_a', 'paper_b'], { t, g: 0.55, rate: rnd(0.9, 1.05) }, () => v.hit({ t, a: 0.02, d: 0.25, type: 'bandpass', f: 3000, q: 0.8, g: 0.12 }));
  }],
  // tek kalp atışı: finalde çekilme UYARISI — telefon hoparlöründe de seçilsin diye orta frekans "tok" katmanı
  heartbeat_single: ['foley', (v) => {
    const t = v.t; heartbeatSound(v, t, 70, 1.3);
    v.hit({ t, kind: 'pink', type: 'bandpass', f: 520, q: 1.6, a: 0.002, d: 0.06, g: 0.32 });
    v.hit({ t: t + 0.3, kind: 'pink', type: 'bandpass', f: 600, q: 1.6, a: 0.002, d: 0.05, g: 0.22 });
  }],
};

export const SFX_NAMES = Object.keys(SFX);

/** Voice içinde ek nefes/karışım ölçeği için dışa açık */
export { Voice, clamp };
