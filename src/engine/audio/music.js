// Müzik: annenin ninnisi (müzik kutusu, bozulma parametreli), kovalama, final düzenlemesi, stinger'lar.
// Ninni — özgün beste, Re minör (armonik minör renkli), 3/4, 16 ölçü.

import { Voice, rnd, rndi, pick, chance, clamp, mtof, glide, envH, curveEnv } from './core.js';
import { boom, knock, metalHit } from './sfx.js';

// m: [midi|null, vuruş], c: [bas, 2. vuruş, 3. vuruş]
export const LULLABY = [
  { m: [[69, 2], [74, 1]], c: [50, 57, 62] },             // Dm
  { m: [[72, 1.5], [70, 0.5], [69, 1]], c: [46, 53, 62] }, // Bb
  { m: [[67, 2], [70, 1]], c: [43, 50, 58] },             // Gm
  { m: [[69, 3]], c: [45, 52, 61] },                      // A
  { m: [[69, 2], [74, 1]], c: [50, 57, 65] },             // Dm
  { m: [[76, 1.5], [77, 0.5], [76, 1]], c: [45, 52, 60] }, // Am
  { m: [[72, 1], [70, 1], [67, 1]], c: [43, 50, 58] },    // Gm
  { m: [[69, 2], [null, 1]], c: [45, 52, 61] },           // A
  { m: [[65, 2], [67, 1]], c: [41, 48, 57] },             // F
  { m: [[69, 1.5], [67, 0.5], [65, 1]], c: [50, 57, 62] }, // Dm
  { m: [[64, 2], [65, 1]], c: [48, 55, 60] },             // C
  { m: [[62, 2], [69, 1]], c: [50, 57, 62] },             // Dm
  { m: [[70, 2], [69, 1]], c: [43, 50, 58] },             // Gm
  { m: [[67, 1], [65, 1], [64, 1]], c: [48, 55, 64] },    // C
  { m: [[65, 1], [64, 1], [61, 1]], c: [45, 52, 55] },    // A7
  { m: [[62, 3]], c: [38, 45, 50] },                      // Dm
];

/** Olay listesi: {pos (vuruş), midi, dur, kind:'mel'|'bass'|'acc', bar} */
export function lullabyEvents(picardy = false) {
  const ev = [];
  LULLABY.forEach((b, bi) => {
    const base = bi * 3;
    let p = 0;
    for (const [m, d] of b.m) { if (m != null) ev.push({ pos: base + p, midi: m, dur: d, kind: 'mel', bar: bi }); p += d; }
    const c = (picardy && bi === 15) ? [38, 45, 54] : b.c;
    ev.push({ pos: base, midi: c[0], dur: 1, kind: 'bass', bar: bi });
    ev.push({ pos: base + 1, midi: c[1], dur: 1, kind: 'acc', bar: bi });
    ev.push({ pos: base + 2, midi: c[2], dur: 1, kind: 'acc', bar: bi });
  });
  if (picardy) ev.push({ pos: 45 + 1, midi: 66, dur: 2, kind: 'mel', bar: 15, soft: true });
  ev.sort((a, b) => a.pos - b.pos);
  return ev;
}

/** Müzik kutusu dili: temel + hafif akortsuz ikiz (yavaş vuru) + 2. harmonik + 5.93× dil kısmi sesi + pim tıkı */
export function musicBox(v, t, midi, g = 1, o = {}) {
  const cents = o.cents || 0;
  const f = mtof(midi) * Math.pow(2, cents / 1200);
  const dec = clamp(2.4 * Math.pow(440 / f, 0.3), 0.5, 3.2) * (o.decay || 1);
  if (o.dark) {
    v.modes({ t, f, ratios: [1, 2, 3], decays: [dec * 1.3, dec * 0.6, dec * 0.35], gains: [1, 0.35, 0.18], g: 0.11 * g, a: 0.02, jit: 0, dest: o.dest });
    return;
  }
  v.modes({ t, f, ratios: [1, 1 + rnd(0.0008, 0.002) + (o.sour || 0), 2, 5.93], decays: [dec, dec * 0.8, dec * 0.4, dec * 0.12], gains: [1, 0.35, 0.08, 0.14], g: 0.1 * g, a: 0.0012, jit: 0, dest: o.dest });
  v.hit({ t, type: 'highpass', f: 3800, d: 0.006, g: 0.05 * g, dest: o.dest });
}

// ------------------------------------------------------------------ parça tabanı

class Piece {
  constructor(E, level) {
    this.E = E;
    this.level = level;
    this.out = E.ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(E.bus.music);
    this.v = new Voice(E, this.out, { persistent: true });
    this.in = this.v.in;
    this.proc = null;
    this.gain = 1;
  }
  start(fade = 2) {
    const t = this.E.ctx.currentTime;
    glide(this.out.gain, this.level * this.gain, t, fade / 3);
    this.proc = { next: this.E.now() + 0.05, step: (tt) => this.step(tt) };
    this.E.addProc(this.proc);
  }
  stop(fade = 2) {
    const t = this.E.ctx.currentTime;
    glide(this.out.gain, 0, t, fade / 4);
    if (this.proc) { this.E.removeProc(this.proc); this.proc = null; }
    this.v.release(fade * 1.2);
    const out = this.out;
    this.v.onDispose = () => { try { out.disconnect(); } catch (e) { /* */ } };
  }
  setGain(g, fade = 1) {
    this.gain = clamp(g, 0, 2);
    glide(this.out.gain, this.level * this.gain, this.E.ctx.currentTime, fade / 3);
  }
  param() {}
  step(t) { return t + 1; }
}

// ------------------------------------------------------------------ ninni

export class Lullaby extends Piece {
  constructor(E, o = {}) {
    super(E, 0.55);
    this.d = clamp(o.degrade || 0, 0, 1);
    this.ev = lullabyEvents(false);
    this.i = 0;
    this.pass = 0;
    const v = this.v, t = v.t;
    // bant kayması (wow/flutter) — gecikme hattı modülasyonu ile tüm ninniye perde salınımı
    const pre = v.g(1);
    const dl = v.delay(0.03, 0.1);
    this.wow = v.lfo(dl.delayTime, 0, 0.55, t);
    this.flut = v.lfo(dl.delayTime, 0, 6.3, t);
    this.wand = v.mod(dl.delayTime, 0, 0.3, t);
    this.dry = v.g(1);
    const cpre = v.g(5), crush = v.ws('crush10');
    this.crushG = v.g(0);
    this.lp = v.f('lowpass', 9000, 0.7);
    const hp = v.f('highpass', 90, 0.7);
    v.chain(pre, dl);
    dl.connect(this.dry); this.dry.connect(this.lp);
    dl.connect(cpre); cpre.connect(crush); crush.connect(this.crushG); this.crushG.connect(this.lp);
    this.lp.connect(hp); hp.connect(this.out);
    // aşınmış kayıt gürültüsü
    const h = v.noise('pink', t), hh = v.f('highpass', 3000, 0.7); this.hissG = v.g(0);
    v.chain(h, hh, this.hissG); this.hissG.connect(this.lp);
    const c = v.texSrc('crackle', t), ch = v.f('highpass', 1200, 0.7); this.crG = v.g(0);
    v.chain(c, ch, this.crG); this.crG.connect(this.lp);
    this.in = pre;
    this.applyDeg(this.d, 0);
  }

  applyDeg(d, tc = 0.8) {
    this.d = d = clamp(d, 0, 1);
    const t = this.E.ctx.currentTime;
    const set = (p, val) => (tc ? glide(p, val, t, tc) : p.setValueAtTime(val, t));
    set(this.wow.g.gain, d * 0.0052);
    set(this.flut.g.gain, d * 0.00009);
    set(this.wand.gain, d * 0.0025);
    const cm = clamp((d - 0.35) / 0.65, 0, 1) * 0.65;
    set(this.dry.gain, 1 - cm);
    set(this.crushG.gain, cm * 0.2);
    set(this.lp.frequency, 9000 * Math.pow(0.24, d));
    set(this.hissG.gain, d * 0.01);
    set(this.crG.gain, d * d * 0.07);
  }

  param(k, val) { if (k === 'degrade') this.applyDeg(val); if (k === 'gain') this.setGain(val); }

  spb() {
    const d = this.d;
    return (60 / (76 * (1 - 0.32 * d))) * (1 + rnd(-1, 1) * 0.1 * d);
  }

  step(t) {
    const d = this.d;
    const ev = this.ev;
    const pos = ev[this.i].pos;
    const v = new Voice(this.E, this.in, { t });
    // mekanizma tıkırtısı (her vuruşta, bozuldukça belirginleşir)
    if (pos === Math.floor(pos)) v.hit({ t, type: 'highpass', f: 2200, d: 0.01, g: 0.012 + d * 0.05 });
    while (this.i < ev.length && ev[this.i].pos === pos) {
      const e = ev[this.i++];
      const first = e.bar === 0 && e.pos === 0;
      if (!first) {
        if (e.kind === 'mel' && chance(d * 0.22)) continue;
        if (e.kind !== 'mel' && chance(d * 0.42)) continue;
      }
      const cents = rnd(-1, 1) * d * 28;
      const g = e.kind === 'mel' ? 1 : e.kind === 'bass' ? 0.36 : 0.3;
      const tt = t + (e.kind === 'mel' ? 0 : rnd(0, 0.012)) + rnd(0, d * 0.03);
      musicBox(v, tt, e.midi, g * rnd(0.9, 1.05), { cents, sour: d * 0.012 });
      // alt oktav ikizi: hakikat açığa çıktıkça karanlık gölge
      if (e.kind === 'mel' && d > 0.25) musicBox(v, tt + 0.01, e.midi - 12, (d - 0.25) * 1.1, { dark: true, cents: cents - d * 15 });
      if (e.kind === 'mel' && d > 0.65) musicBox(v, tt + 0.02, e.midi - 24, (d - 0.65) * 1.6, { dark: true, cents: cents - d * 25 });
    }
    v.done();
    let next;
    if (this.i >= ev.length) {
      this.i = 0; this.pass++;
      next = 48 - pos + 2 + (d > 0.5 ? rnd(0, 2 * d) : 0); // nefes boşluğu
    } else next = ev[this.i].pos - pos;
    let spb = this.spb();
    if (ev[this.i] && ev[this.i].bar === 15 || this.i === 0) spb *= 1 + d * 0.5; // sonda yavaşlama
    return t + next * spb;
  }
}

// ------------------------------------------------------------------ kovalama

const CHASE_ROOTS = [50, 46, 43, 45]; // D Bb G A — ninninin armonisinden

export class Chase extends Piece {
  constructor(E, o = {}) {
    super(E, 0.4);
    this.I = clamp(o.intensity != null ? o.intensity : 0.5, 0, 1);
    this.s = 0;
    const v = this.v, t = v.t;
    // gerilimli yaylı tremolo kümesi (kalıcı)
    this.str = v.g(0);
    const bp = v.f('bandpass', 1200, 0.8); v.mod(bp.frequency, 400, 0.2, t);
    const trem = v.g(0.6); v.lfo(trem.gain, 0.4, 11, t);
    for (const m of [62, 63, 69, 70]) {
      const o1 = v.osc('sawtooth', mtof(m), t); o1.detune.value = rnd(-8, 8);
      v.mod(o1.detune, 10, 0.5, t);
      o1.connect(bp);
    }
    v.chain(bp, trem, this.str); this.str.connect(this.in);
    this.apply(0);
  }
  apply(tc = 0.5) {
    const I = this.I, t = this.E.ctx.currentTime;
    glide(this.str.gain, clamp((I - 0.45) * 2, 0, 1) * 0.03, t, tc || 0.001);
  }
  param(k, val) { if (k === 'intensity') { this.I = clamp(val, 0, 1); this.apply(); } if (k === 'gain') this.setGain(val); }

  step(t) {
    const I = this.I, s = this.s % 16, bar = Math.floor(this.s / 16);
    const root = CHASE_ROOTS[Math.floor(bar / 2) % 4];
    const v = new Voice(this.E, this.in, { t });
    // ostinato
    const pat = [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0];
    if (pat[s]) {
      const m = root + (s % 4 === 2 ? 12 : 0);
      v.tone({ t, type: 'sawtooth', f: mtof(m), a: 0.003, d: 0.12, g: 0.1 + 0.08 * I, lp: 400 + 1900 * I, sat: 'warm', satGain: 1.5 });
      v.tone({ t, type: 'square', f: mtof(m - 12), a: 0.003, d: 0.1, g: 0.03 + 0.03 * I, lp: 500 });
    }
    // taiko benzeri davullar
    const kick = s === 0 || s === 6 || s === 10 || (I > 0.6 && (s === 3 || s === 14));
    if (kick && I > 0.15) {
      v.tone({ t, f: 66, f2: 38, fd: 0.25, d: 0.3, g: 0.35 + 0.25 * I, sat: 'warm', satGain: 2.2 });
      v.hit({ t, kind: 'brown', type: 'lowpass', f: 220, d: 0.2, g: 0.35 * I });
      v.hit({ t, kind: 'pink', type: 'bandpass', f: 160, q: 1, d: 0.12, g: 0.4 * I });
      knock(v, t, 0.6 * I, 230, 0.1);
    }
    // metalik saat tıkı
    if (I > 0.3 && s % 2 === 0) {
      v.hit({ t, type: 'highpass', f: 6000, d: 0.02, g: (s % 4 === 2 ? 0.07 : 0.04) * I });
      if (s % 4 === 2) v.modes({ t, f: 3100, ratios: [1, 2.7], decays: [0.06, 0.03], gains: [1, 0.4], g: 0.015 * I });
    }
    // vuruş başına alt nabız
    if (s % 4 === 0) v.tone({ t, f: 46, f2: 40, d: 0.18, g: 0.12 * I, sat: 'warm', satGain: 2 });
    // ninni motifi (yüksek yoğunlukta), 4 ölçüde bir
    if (I > 0.65 && s === 0 && bar % 4 === 0) {
      [[69, 0], [74, 2], [72, 3], [70, 4]].forEach(([m, st]) => {
        const tt = t + st * this.spb16();
        musicBox(v, tt, m, 0.6, { cents: rnd(-15, 15), decay: 0.7 });
        musicBox(v, tt, m - 12, 0.5, { dark: true });
      });
    }
    // yükselen gürültü (8 ölçüde bir, en yüksek yoğunlukta)
    if (I > 0.8 && s === 0 && bar % 8 === 6) {
      const d = this.spb16() * 32;
      v.hit({ t, a: d * 0.95, d: 0.05, type: 'bandpass', f: 400, f2: 5000, fd: d, q: 0.8, g: 0.15 });
    }
    v.done();
    this.s++;
    return t + this.spb16();
  }
  spb16() { return 60 / 112 / 4; }
}

// ------------------------------------------------------------------ final: sıcak, bütün ninni

export class Final extends Piece {
  constructor(E) {
    super(E, 0.5);
    this.ev = lullabyEvents(true);
    this.i = 0; this.pass = 0;
    const v = this.v;
    this.padBus = v.g(1);
    const lp = v.f('lowpass', 1600, 0.6);
    this.padBus.connect(lp); lp.connect(this.in);
  }
  param(k, val) { if (k === 'gain') this.setGain(val); }
  step(t) {
    const ev = this.ev, pos = ev[this.i].pos, spb = 60 / 64;
    const v = new Voice(this.E, this.in, { t });
    while (this.i < ev.length && ev[this.i].pos === pos) {
      const e = ev[this.i++];
      if (e.kind === 'mel') {
        musicBox(v, t, e.midi, e.soft ? 0.5 : 0.9, { decay: 1.2 });
        if (this.pass >= 1) v.tone({ t: t + 0.02, f: mtof(e.midi - 12), a: 0.05, d: e.dur * spb * 1.2, g: 0.018 }); // yumuşak ikiz
      } else if (e.kind === 'bass') {
        const m = e.midi < 40 ? e.midi + 12 : e.midi;
        const bar = LULLABY[e.bar];
        const chord = (e.bar === 15) ? [50, 54, 57] : [bar.c[0] + 12, bar.c[1], bar.c[2]];
        const dur = 3 * spb;
        // sıcak ped: notada iki akortsuz üçgen
        const pv = new Voice(this.E, this.padBus, { t });
        for (const cm of chord) {
          for (const dt of [-6, 6]) {
            const o = pv.osc('triangle', mtof(cm), t, t + dur + 1.8);
            o.detune.value = dt + rnd(-2, 2);
            const g = pv.g(0); envH(g.gain, t, 0.9, 0.022, dur - 0.9, 1.6);
            o.connect(g); g.connect(pv.in);
          }
        }
        if (this.pass >= 1) {
          pv.tone({ t, f: mtof(m - 12), a: 0.3, h: dur - 0.3, d: 1.2, g: 0.09, sat: 'warm', satGain: 1.5 });
          pv.tone({ t: t + spb, f: mtof(chord[2] + 12), a: 0.08, d: 2.2, g: 0.02 }); // karşı ezgi çanı
        }
        pv.done();
        musicBox(v, t, e.midi, 0.45);
      } else musicBox(v, t + rnd(0, 0.01), e.midi, 0.32);
    }
    v.done();
    let next;
    if (this.i >= ev.length) { this.i = 0; this.pass++; next = 48 - pos + 3; } else next = ev[this.i].pos - pos;
    let k = 1;
    if (ev[this.i] && ev[this.i].bar === 15) k = 1.25;
    return t + next * spb * k;
  }
}

export const MUSIC = { lullaby: Lullaby, chase: Chase, final: Final };

// ------------------------------------------------------------------ stinger'lar

export const STINGERS = {
  /** ani şok: devasa alt darbe + uyumsuz yaylı çığlık kümesi + metal sürtünme */
  shock(v) {
    const t = v.t;
    v.in.gain.value *= 0.7;
    boom(v, t, 1.1, 48, 1.8);
    v.smp('drum_big', { t, g: 0.6, rate: 0.85 });
    v.smp('slam', { t, g: 0.35, rate: 0.7 });
    v.hit({ t, type: 'highpass', f: 1500, d: 0.05, g: 0.6 });
    metalHit(v, t, 146.8, 0.6, 1.4);
    // küme Re'ye oturur (D5–A5 arası, b2/b6 renkleri), alçak geçiren ile yumuşatılır: çığlık değil, yay ürpertisi
    const bp = v.f('bandpass', 1300, 0.5), lp = v.f('lowpass', 2600, 0.6), sg = v.g(0.7);
    v.chain(bp, lp, sg); sg.connect(v.in);
    [74, 75, 77, 80, 81].forEach((m) => {
      const o = v.osc(rnd() < 0.5 ? 'sawtooth' : 'triangle', mtof(m + rnd(-0.15, 0.15)), t, t + 2.3);
      o.detune.setValueAtTime(0, t);
      o.detune.linearRampToValueAtTime(rnd(-60, -20), t + 1.8);
      v.lfo(o.detune, rnd(10, 18), rnd(5, 6.5), t, t + 2.3);
      const g = v.g(0); envH(g.gain, t, 0.01, 0.12, 0.15, 1.9);
      o.connect(g); g.connect(bp);
    });
    v.hit({ t, a: 0.006, h: 0.12, d: 1.4, type: 'bandpass', f: 2400, q: 1.5, g: 0.06 });
    v.creak({ t: t + 0.05, dur: 0.9, f0: 55, f1: 110, g: 0.04, modes: [[880, 30, 1], [1760, 35, 0.4]], rasp: 0.06 });
    return { len: 2.4, duck: 0.6 };
  },

  /** ölüm: şoktan daha kısık, kısa ve alçak bir darbe + Re'ye oturan boğuk kabarma (her ölümde yorucu olmasın) */
  death(v) {
    const t = v.t;
    v.in.gain.value *= 0.55;
    boom(v, t, 0.7, 46, 1.2);
    v.smp('drum_big', { t, g: 0.35, rate: 0.8 });
    v.hit({ t, a: 0.004, d: 0.5, type: 'bandpass', f: 600, q: 0.8, g: 0.18, kind: 'pink' });
    v.tone({ t, f: mtof(50), a: 0.02, d: 2.2, g: 0.08, sat: 'warm', satGain: 1.5 });
    v.tone({ t, f: mtof(57), a: 0.02, d: 1.8, g: 0.04 });
    return { len: 2.2, duck: 0.35 };
  },

  /** yavaş yükselen uyumsuz kabarma → alçak vuruşa çözülme */
  reveal(v) {
    const t = v.t, dur = 3.2, hitT = t + dur;
    v.in.gain.value *= 0.7;
    const lp = v.f('lowpass', 300, 0.9);
    lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(4200, hitT);
    lp.connect(v.in);
    for (const m of [50, 51, 56, 57, 62]) {
      const o = v.osc('sawtooth', mtof(m), t, hitT + 0.1);
      o.detune.setValueAtTime(rnd(-10, 10), t); o.detune.linearRampToValueAtTime(100 + rnd(-20, 20), hitT);
      const g = v.g(0); curveEnv(g.gain, t, dur, v.kit.shape('rise3'), 0.05);
      g.gain.setValueAtTime(0.05, hitT); g.gain.linearRampToValueAtTime(0, hitT + 0.06);
      o.connect(g); g.connect(lp);
    }
    const n = v.noise('pink', t, hitT + 0.05), nb = v.f('bandpass', 500, 0.8), ng = v.g(0);
    nb.frequency.setValueAtTime(500, t); nb.frequency.exponentialRampToValueAtTime(5000, hitT);
    curveEnv(ng.gain, t, dur, v.kit.shape('revhit'), 0.3);
    v.chain(n, nb, ng); ng.connect(v.in);
    const rw = v.eng.sample('rwhoosh_long');
    if (rw) v.smp('rwhoosh_long', { t: hitT - rw.duration + 0.03, g: 0.4 });
    boom(v, hitT, 1, 50, 2.2);
    v.smp('boom', { t: hitT, g: 0.55 });
    v.tone({ t: hitT, f: mtof(38), a: 0.05, d: 3.2, g: 0.18, sat: 'warm', satGain: 1.8 });
    v.tone({ t: hitT, f: mtof(45), a: 0.08, d: 2.8, g: 0.06 });
    return { len: dur + 3, duck: 0.45, at: dur };
  },

  /** alt bas kabarması + uzak metalik inilti */
  dread(v) {
    const t = v.t;
    v.in.gain.value *= 0.4;
    // Re pedalı (müzikle aynı ton): D1 + D2 + A2
    v.tone({ t, f: 36.71, a: 2.5, h: 1, d: 2.5, g: 0.45, sat: 'warm', satGain: 2.5 });
    v.tone({ t, type: 'triangle', f: 73.42, a: 2.5, h: 1, d: 2.2, g: 0.07 });
    v.tone({ t, f: 110, a: 2.6, h: 0.8, d: 2, g: 0.03 });
    // zengin harmonikli hırıltı: telefonda alt basın "duyulan gölgesi"
    const gr = v.tone({ t, type: 'sawtooth', f: 36.71, a: 2.8, h: 0.8, d: 2.3, g: 0.05, lp: 700 });
    v.mod(gr.o.detune, 20, 0.6, t, t + 6.2);
    v.smp('rumble', { t, g: 0.5, a: 0.8 });
    const far = v.f('lowpass', 2200, 0.7), fw = v.g(0.6);
    far.connect(v.in); far.connect(fw); fw.connect(v.eng.reverbIn);
    v.creak({ t: t + 0.8, dur: 3, f0: 8, f1: 22, g: 0.3, modes: [[160, 20, 1], [370, 25, 0.6], [820, 30, 0.35], [1500, 35, 0.2]], rasp: 0.08, dest: far });
    for (const f of [1760, 1864.66]) v.tone({ t, f, a: 2, h: 1, d: 3, g: 0.005 });
    return { len: 6, duck: 0.35 };
  },

  /** yumuşak sıcak akor kabarması (Re majör add9) */
  release(v) {
    const t = v.t;
    v.in.gain.value *= 0.75;
    const lp = v.f('lowpass', 2200, 0.6); lp.connect(v.in);
    [50, 57, 62, 66, 69, 76].forEach((m, i) => {
      for (const dt of [-5, 5]) {
        const o = v.osc(i < 2 ? 'triangle' : 'sine', mtof(m), t, t + 7);
        o.detune.value = dt;
        const g = v.g(0); envH(g.gain, t + i * 0.08, 1.8, 0.035 - i * 0.003, 1.5, 3.2);
        o.connect(g); g.connect(lp);
      }
    });
    v.tone({ t, f: mtof(38), a: 1.5, h: 1.5, d: 3, g: 0.12, sat: 'warm', satGain: 1.5 });
    v.smp('shimmer', { t: t + 1.2, g: 0.12, rate: 0.6674 }); // Fa/La/Re: Re akoruna oturur
    return { len: 6.5, duck: 0.3 };
  },
};
