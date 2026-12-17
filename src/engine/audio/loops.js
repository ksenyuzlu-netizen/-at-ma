// Sürekli (konumsal) döngüler. Tarif: (v: kalıcı Voice, o, E) → { set(k, val) }
// Olay üreten döngüler E.addProc ile zamanlayıcıya kaydolur; stop() bunları kaldırır.

import { Voice, rnd, rndi, chance, clamp, glide, envH } from './core.js';
import { radioChain, radioVoice, squelch, inkGurgle } from './sfx.js';

function every(v, E, range, fn) {
  const proc = { next: v.t + rnd(range[0], range[1]) * 0.5, step: (t) => { if (v.dead) return null; fn(t); return t + rnd(range[0], range[1]); } };
  E.addProc(proc);
  (v._procs || (v._procs = [])).push(proc);
  return proc;
}

function ev(v, E, t, opts = {}) { return new Voice(E, v.in, { t, ...opts }); }

const now = (v) => v.ctx.currentTime;

/** Kalp atışı biçimli darbe LFO'su (sokak lambaları / ışık vızıltısı) */
export function pulseMod(v, target, pulse = 0, rate = 1) {
  const kit = v.kit;
  kit.wave('heart');
  const mean = kit.heartMean || 0.2;
  const o = v.osc('heart', clamp(rate, 0.05, 8), v.t);
  const depth = v.g(0);
  o.connect(depth); depth.connect(target.gain);
  const apply = (p, r, tc = 0.3) => {
    const t = now(v);
    p = clamp(p, 0, 1);
    // kazanç = (1-p) + p*s(φ); s ortalaması 'mean' (DC), salınım kısmı LFO'dan gelir
    glide(target.gain, (1 - p) + p * mean, t, tc);
    glide(depth.gain, p, t, tc);
    if (r != null) glide(o.frequency, clamp(r, 0.05, 8), t, tc);
  };
  apply(pulse, rate, 0);
  return apply;
}

export const LOOPS = {
  flashlight_hum(v) {
    const t = v.t;
    const o = v.osc('sawtooth', 120, t);
    const bp = v.f('bandpass', 2400, 2), hp = v.f('highpass', 1000, 0.7), g = v.g(0.035);
    v.chain(o, bp, hp, g); g.connect(v.in);
    const n = v.noise('white', t), nh = v.f('highpass', 7000, 0.7), ng = v.g(0.006);
    v.chain(n, nh, ng); ng.connect(v.in);
    v.mod(g.gain, 0.012, 3, t);
    return {};
  },

  searchlight_motor(v, o) {
    const t = v.t;
    let sp = o.speed != null ? o.speed : 0.5;
    const m = v.osc('sawtooth', 40 + 40 * sp, t), ml = v.f('lowpass', 420, 1), mg = v.g(0.12);
    v.chain(m, ml, mg); mg.connect(v.in);
    const w = v.osc('sine', 400 + 500 * sp, t), wg = v.g(0.025);
    v.mod(w.frequency, 15, 0.8, t);
    w.connect(wg); wg.connect(v.in);
    const gr = v.osc('impulse', 6 + 8 * sp, t), gb = v.f('bandpass', 1800, 3), gg = v.g(0.06);
    v.chain(gr, gb, gg); gg.connect(v.in);
    const b = v.noise('pink', t), bb = v.f('bandpass', 1200, 0.7), bg = v.g(0.04);
    v.chain(b, bb, bg); bg.connect(v.in);
    v.mod(bg.gain, 0.02, 1.2, t);
    return {
      set(k, val) {
        if (k !== 'speed') return;
        sp = clamp(val, 0, 1); const tt = now(v);
        glide(m.frequency, 40 + 40 * sp, tt, 0.3); glide(w.frequency, 400 + 500 * sp, tt, 0.3); glide(gr.frequency, 6 + 8 * sp, tt, 0.3);
      },
    };
  },

  radio_static(v, o, E) {
    const t = v.t;
    const n = v.noise('white', t), bp = v.f('bandpass', 2200, 0.5), g = v.g(0.05);
    v.chain(n, bp, g); g.connect(v.in);
    v.mod(g.gain, 0.03, 2, t);
    const c = v.texSrc('crackle', t), ch = v.f('highpass', 1500, 0.7), cg = v.g(0.06);
    v.chain(c, ch, cg); cg.connect(v.in);
    let chatter = o.chatter != null ? o.chatter : 0.6;
    every(v, E, [2.5, 6], (tt) => {
      if (!chance(chatter)) return;
      const e = ev(v, E, tt);
      const rc = radioChain(e);
      squelch(e, tt, 0.5, e.in);
      const end = radioVoice(e, tt + 0.1, rnd(0.5, 1.3), 0.45, rc);
      squelch(e, end + 0.04, 0.4, e.in);
      e.done();
    });
    return { set(k, val) { if (k === 'chatter') chatter = clamp(val, 0, 1); } };
  },

  hound_growl(v, o, E) {
    const t = v.t;
    let anger = o.anger != null ? o.anger : 0.5;
    const src = v.osc('glottal', 70 + anger * 22, t);
    v.mod(src.frequency, 6, 3, t);
    const mix = v.g(0.6); src.connect(mix);
    const br = v.noise('white', t), bg = v.g(0.5); br.connect(bg); bg.connect(mix);
    const sum = v.g(1);
    for (const [f, q, gg] of [[380, 4, 1], [950, 5, 0.7], [2300, 6, 0.35]]) {
      const bp = v.f('bandpass', f, q), g2 = v.g(gg * Math.sqrt(q) * 0.5);
      mix.connect(bp); bp.connect(g2); g2.connect(sum);
    }
    const am = v.g(0.6);
    v.lfo(am.gain, 0.35, 31, t);
    const sat = v.ws('sat');
    const swell = v.g(0.3 + anger * 0.2);
    v.mod(swell.gain, 0.2, 0.55, t);
    v.chain(sum, am, sat, swell); swell.connect(v.in);
    // ıslak mürekkep katmanı (sürekli)
    const gn = v.noise('brown', t), gb = v.f('bandpass', 450, 7), gg = v.g(0.25);
    v.mod(gb.frequency, 260, 8, t);
    v.chain(gn, gb, gg); gg.connect(v.in);
    every(v, E, [1, 3], (tt) => {
      const e = ev(v, E, tt);
      e.tex('crackle', { t: tt, a: 0.01, d: rnd(0.1, 0.25), type: 'lowpass', f: 1400, g: 0.25 });
      if (chance(0.3)) inkGurgle(e, tt, 0.4, 0.2, 520);
      e.done();
    });
    return {
      set(k, val) {
        if (k !== 'anger') return;
        anger = clamp(val, 0, 1); const tt = now(v);
        glide(src.frequency, 70 + anger * 22, tt, 0.3); glide(swell.gain, 0.3 + anger * 0.2, tt, 0.3);
      },
    };
  },

  conveyor(v, o, E) {
    const t = v.t;
    let sp = o.speed != null ? o.speed : 0.6;
    const r = v.noise('brown', t), rl = v.f('lowpass', 180, 0.8), rp = v.g(3), rw = v.ws('warm'), rg = v.g(0.18);
    v.chain(r, rl, rp, rw, rg); rg.connect(v.in);
    const m = v.noise('pink', t), mb = v.f('bandpass', 320, 0.8), mg = v.g(0.08);
    v.chain(m, mb, mg); mg.connect(v.in);
    const r1 = v.osc('impulse', 6 + 10 * sp, t), b1 = v.f('bandpass', 1700, 2.5), g1 = v.g(0.14);
    v.chain(r1, b1, g1); g1.connect(v.in);
    const r2 = v.osc('impulse', (6 + 10 * sp) * 1.37, t), b2 = v.f('bandpass', 900, 3), g2 = v.g(0.09);
    v.chain(r2, b2, g2); g2.connect(v.in);
    const h = v.noise('pink', t), hb = v.f('bandpass', 2500, 0.5), hg = v.g(0.02);
    v.chain(h, hb, hg); hg.connect(v.in);
    every(v, E, [0.5, 1.6], (tt) => {
      const e = ev(v, E, tt, { pan: rnd(-0.4, 0.4) });
      if (chance(0.6)) e.modes({ t: tt, f: rnd(1500, 2200), ratios: [1, 2.32, 4.25], decays: [0.3, 0.18, 0.1], gains: [1, 0.5, 0.3], g: 0.04 });
      else e.modes({ t: tt, f: rnd(500, 900), ratios: [1, 2.76, 5.4], decays: [0.15, 0.1, 0.06], gains: [1, 0.5, 0.3], g: 0.05 });
      e.done();
    });
    every(v, E, [3, 8], (tt) => {
      const e = ev(v, E, tt);
      e.creak({ t: tt, dur: rnd(0.2, 0.5), f0: rnd(30, 45), f1: rnd(60, 90), g: 0.04, modes: [[rnd(1100, 1500), 20, 1], [rnd(2400, 3000), 25, 0.5]], rasp: 0.05 });
      e.done();
    });
    return {
      set(k, val) {
        if (k !== 'speed') return;
        sp = clamp(val, 0, 1); const tt = now(v);
        glide(r1.frequency, 6 + 10 * sp, tt, 0.4); glide(r2.frequency, (6 + 10 * sp) * 1.37, tt, 0.4);
      },
    };
  },

  steam_leak(v, o) {
    const t = v.t;
    let p = o.pressure != null ? o.pressure : 0.6;
    const n = v.noise('white', t), hp = v.f('highpass', 2000, 0.7), bp = v.f('bandpass', 4500, 0.6), g = v.g(0.2 * p);
    v.chain(n, hp, bp, g); g.connect(v.in);
    const md = v.mod(g.gain, 0.05 * p, 5, t);
    const l = v.noise('pink', t), lb = v.f('bandpass', 900, 0.8), lg = v.g(0.05 * p);
    v.chain(l, lb, lg); lg.connect(v.in);
    return {
      set(k, val) {
        if (k !== 'pressure') return;
        p = clamp(val, 0, 1); const tt = now(v);
        glide(g.gain, 0.2 * p, tt, 0.2); glide(md.gain, 0.05 * p, tt, 0.2); glide(lg.gain, 0.05 * p, tt, 0.2);
      },
    };
  },

  truck_engine(v, o) {
    const t = v.t;
    let rpm = o.rpm != null ? o.rpm : 0.2;
    const fq = () => 24 + 30 * rpm;
    const osc = v.osc('sawtooth', fq(), t);
    const pre = v.g(2.5), ws = v.ws('warm'), lp = v.f('lowpass', 600 + 800 * rpm, 1), g = v.g(0.32);
    v.chain(osc, pre, ws, lp, g); g.connect(v.in);
    const ex = v.noise('brown', t), el = v.f('lowpass', 320, 0.8), eg = v.g(0.25);
    const am = v.g(0.12); osc.connect(am); am.connect(eg.gain);
    v.chain(ex, el, eg); eg.connect(v.in);
    const tk = v.osc('impulse', fq() * 2, t), tb = v.f('bandpass', 3000, 2), tg = v.g(0.012);
    v.chain(tk, tb, tg); tg.connect(v.in);
    v.mod(osc.frequency, 0.8, 0.7, t);
    return {
      set(k, val) {
        if (k !== 'rpm') return;
        rpm = clamp(val, 0, 1); const tt = now(v);
        glide(osc.frequency, fq(), tt, 0.4); glide(tk.frequency, fq() * 2, tt, 0.4); glide(lp.frequency, 600 + 800 * rpm, tt, 0.4);
      },
    };
  },

  light_buzz(v, o, E) {
    const t = v.t;
    const b = v.osc('sawtooth', 110, t), hp = v.f('highpass', 250, 0.7), pk = v.f('peaking', 1200, 1.5, 3), bg = v.g(0.05); // 110 Hz = La: kasaba lamba uğultusuyla aynı perde
    v.chain(b, hp, pk, bg);
    const a = v.noise('white', t), ab = v.f('bandpass', 5000, 0.6), ag = v.g(0.012);
    v.chain(a, ab, ag);
    const pg = v.g(1); bg.connect(pg); ag.connect(pg);
    const flick = v.g(1); pg.connect(flick); flick.connect(v.in);
    let P = o.pulse || 0, R = o.pulseRate || 1;
    const apply = pulseMod(v, pg, P, R);
    every(v, E, [2, 7], (tt) => {
      if (!chance(0.5)) return;
      const e = ev(v, E, tt);
      e.hit({ t: tt, type: 'bandpass', f: 2500, q: 2, d: 0.015, g: 0.08 });
      e.done();
      flick.gain.setValueAtTime(1, tt); flick.gain.linearRampToValueAtTime(0.15, tt + 0.02);
      flick.gain.setValueAtTime(0.15, tt + rnd(0.04, 0.12)); flick.gain.linearRampToValueAtTime(1, tt + 0.16);
    });
    return {
      set(k, val) {
        if (k === 'pulse') { P = val; apply(P, null); }
        if (k === 'pulseRate') { R = val; apply(P, R); }
      },
    };
  },

  whisper(v, o, E) {
    const t = v.t;
    let I = o.intensity != null ? o.intensity : 0.6;
    const hp = v.f('highpass', 250, 0.7); hp.connect(v.in);
    const a = v.noise('pink', t), ab = v.f('bandpass', 2500, 0.4), ag = v.g(0.012);
    v.chain(a, ab, ag); ag.connect(hp);
    v.mod(ag.gain, 0.008, 0.7, t);
    const vowels = [[300, 2300], [400, 2000], [600, 1700], [700, 1200], [450, 900], [350, 1500]];
    const proc = { next: t + 0.05, step: (tt) => {
      if (v.dead) return null;
      const e = ev(v, E, tt, { pan: rnd(-0.7, 0.7) });
      const dur = rnd(0.06, 0.2);
      if (chance(0.3)) e.hit({ t: tt, a: rnd(0.02, 0.05), d: dur, type: 'highpass', f: rnd(3500, 6000), g: rnd(0.02, 0.05) * (0.5 + I), dest: hp });
      else {
        const [f1, f2] = vowels[rndi(0, vowels.length - 1)];
        const sum = e.g(rnd(0.03, 0.07) * (0.5 + I));
        const n = e.noise('white', tt, tt + dur + 0.1);
        const b1 = e.f('bandpass', f1 * rnd(0.9, 1.2), 6), b2 = e.f('bandpass', f2 * rnd(0.9, 1.2), 8);
        const g1 = e.g(1.2), g2 = e.g(0.9);
        n.connect(b1); n.connect(b2); b1.connect(g1); b2.connect(g2);
        const env = e.g(0); envH(env.gain, tt, rnd(0.02, 0.06), 1, dur * 0.3, dur * 0.7);
        g1.connect(env); g2.connect(env); env.connect(sum); sum.connect(hp);
      }
      e.done();
      return tt + rnd(0.05, 0.16) / (0.4 + I);
    } };
    E.addProc(proc); (v._procs || (v._procs = [])).push(proc);
    return { set(k, val) { if (k === 'intensity') I = clamp(val, 0, 1); } };
  },

  core_hum(v, o) {
    const t = v.t;
    const f = o.freq || 55;
    const sum = v.g(1);
    [[1, 0.35], [2, 0.22], [3, 0.16], [4, 0.12], [5, 0.08], [6, 0.08], [8, 0.05], [10, 0.03]].forEach(([h, g], i) => {
      const s = v.osc('sine', f * h * (1 + rnd(-0.002, 0.002)), t), sg = v.g(g);
      v.mod(sg.gain, g * 0.4, 0.2 + i * 0.07, t);
      s.connect(sg); sg.connect(sum);
    });
    const ws = v.ws('warm'), am = v.g(0.6);
    v.lfo(am.gain, 0.18, 0.21, t);
    v.chain(sum, ws, am); am.connect(v.in);
    return {};
  },

  water_drip(v, o, E) {
    every(v, E, [0.35, 1.8], (tt) => {
      const e = ev(v, E, tt, { pan: rnd(-0.15, 0.15) });
      if (chance(0.2) && e.smp('drip', { t: tt, g: 0.35, dur: 0.3, rate: rnd(0.85, 1.15) })) { e.done(); return; }
      const f = rnd(900, 1800);
      e.tone({ t: tt, f, f2: f * rnd(1.4, 1.8), fd: 0.025, a: 0.001, d: rnd(0.04, 0.07), g: rnd(0.08, 0.14) });
      e.hit({ t: tt, type: 'highpass', f: 4000, d: 0.006, g: 0.05 });
      e.modes({ t: tt, f: f * 0.5, ratios: [1], decays: [0.25], gains: [1], g: 0.01 });
      e.done();
    });
    return {};
  },

  crowd_shuffle(v, o, E) {
    const t = v.t;
    let count = o.count != null ? o.count : 0.6;
    let rate = o.rate || 1.6;
    const c = v.noise('pink', t), cb = v.f('bandpass', 2500, 0.4), cg = v.g(0.015);
    v.chain(c, cb, cg); cg.connect(v.in);
    v.mod(cg.gain, 0.01, 1, t);
    let foot = 0;
    const proc = { next: t + 0.1, step: (tt) => {
      if (v.dead) return null;
      foot = 1 - foot;
      const e = ev(v, E, tt, { pan: foot ? -0.15 : 0.15 });
      const n = Math.round(4 + count * 10);
      for (let i = 0; i < n; i++) {
        e.hit({ t: tt + rnd(0, 0.05), kind: 'pink', a: rnd(0.01, 0.03), d: rnd(0.08, 0.14), type: 'bandpass', f: rnd(600, 1400), q: 0.6, g: 0.05 });
      }
      e.hit({ t: tt + 0.04, a: 0.05, d: 0.15, type: 'highpass', f: 1500, g: 0.02 + count * 0.02 });
      e.tone({ t: tt, f: 72, f2: 50, fd: 0.06, d: 0.08, g: 0.06 + count * 0.05, sat: 'warm', satGain: 2 });
      e.done();
      return tt + 1 / clamp(rate, 0.3, 4);
    } };
    E.addProc(proc); (v._procs || (v._procs = [])).push(proc);
    return { set(k, val) { if (k === 'count') count = clamp(val, 0, 1); if (k === 'rate') rate = val; } };
  },

  projector(v) {
    const t = v.t;
    const c = v.osc('impulse', 24, t), cb = v.f('bandpass', 2600, 2), cg = v.g(0.12);
    v.chain(c, cb, cg); cg.connect(v.in);
    const s = v.osc('impulse', 48, t), sb = v.f('bandpass', 900, 3), sg = v.g(0.035);
    v.chain(s, sb, sg); sg.connect(v.in);
    const m = v.osc('sawtooth', 110, t), ml = v.f('lowpass', 700, 0.8), mg = v.g(0.03); // La: ninniyle akortlu
    v.chain(m, ml, mg); mg.connect(v.in);
    const f = v.noise('pink', t), fb = v.f('bandpass', 600, 0.5), fg = v.g(0.05);
    v.chain(f, fb, fg); fg.connect(v.in);
    v.mod(c.frequency, 0.3, 0.5, t);
    return {};
  },

  crate_scrape(v, o) {
    const t = v.t;
    let sp = o.speed != null ? o.speed : 0.5;
    const n = v.noise('white', t);
    const b1 = v.f('bandpass', 650, 2.5), b2 = v.f('bandpass', 1400, 3);
    v.mod(b1.frequency, 120, 1.5, t);
    const am = v.g(0.5);
    const ss = v.osc('square', 8 + 20 * sp, t), ssg = v.g(0.45);
    v.mod(ss.frequency, 4, 2, t);
    ss.connect(ssg); ssg.connect(am.gain);
    const g = v.g(0.5 * sp);
    n.connect(b1); n.connect(b2); b1.connect(am); b2.connect(am); am.connect(g); g.connect(v.in);
    const r = v.noise('brown', t), rl = v.f('lowpass', 200, 0.8), rg = v.g(0.4 * sp);
    v.chain(r, rl, rg); rg.connect(v.in);
    return {
      set(k, val) {
        if (k !== 'speed') return;
        sp = clamp(val, 0, 1); const tt = now(v);
        glide(g.gain, 0.5 * sp, tt, 0.08); glide(rg.gain, 0.4 * sp, tt, 0.08); glide(ss.frequency, 8 + 20 * sp, tt, 0.1);
      },
    };
  },

  fire_crackle(v, o) {
    const t = v.t;
    const r = v.noise('brown', t), rl = v.f('lowpass', 500, 0.7), rg = v.g(0.22);
    v.chain(r, rl, rg); rg.connect(v.in);
    v.mod(rg.gain, 0.1, 0.8, t);
    const h = v.noise('pink', t), hb = v.f('bandpass', 3000, 0.4), hg = v.g(0.02);
    v.chain(h, hb, hg); hg.connect(v.in);
    const c = v.texSrc('crackle', t), ch = v.f('highpass', 1500, 0.7), cg = v.g(0.25);
    v.chain(c, ch, cg); cg.connect(v.in);
    const p = v.texSrc('pops', t, Infinity, rnd(0.8, 1.1)), pb = v.f('bandpass', 1200, 0.7), pg = v.g(0.35);
    v.chain(p, pb, pg); pg.connect(v.in);
    return {};
  },

  rain_on_metal(v, o) {
    const t = v.t;
    let I = o.intensity != null ? o.intensity : 0.6;
    const d = v.texSrc('drops', t), out = v.g(0.5 * I);
    for (const [f, q, g] of [[2100, 12, 0.5], [3300, 14, 0.4], [4700, 16, 0.3], [3500, 0.7, 0.6]]) {
      const bp = v.f('bandpass', f, q), bg = v.g(g); d.connect(bp); bp.connect(bg); bg.connect(out);
    }
    out.connect(v.in);
    const h = v.noise('pink', t), hh = v.f('highpass', 2000, 0.7), hg = v.g(0.06 * I);
    v.chain(h, hh, hg); hg.connect(v.in);
    const big = v.texSrc('drops', t, Infinity, 0.5), bl = v.f('lowpass', 700, 0.8), bg = v.g(0.35 * I);
    v.chain(big, bl, bg); bg.connect(v.in);
    return {
      set(k, val) {
        if (k !== 'intensity') return;
        I = clamp(val, 0, 1); const tt = now(v);
        glide(out.gain, 0.5 * I, tt, 0.3); glide(hg.gain, 0.06 * I, tt, 0.3); glide(bg.gain, 0.35 * I, tt, 0.3);
      },
    };
  },

  wind_gust(v, o) {
    const t = v.t;
    let s = o.strength != null ? o.strength : 0.6;
    const n = v.noise('pink', t), bp = v.f('bandpass', 700, 1.2), g = v.g(0.35 * s);
    v.mod(bp.frequency, 400, 0.3, t);
    const gm = v.mod(g.gain, 0.3 * s, 0.25, t);
    v.chain(n, bp, g); g.connect(v.in);
    const w = v.noise('white', t), wb = v.f('bandpass', 1800, 15), wg = v.g(0.08 * s);
    v.mod(wb.frequency, 300, 0.4, t);
    const wm = v.mod(wg.gain, 0.06 * s, 0.25, t);
    v.chain(w, wb, wg); wg.connect(v.in);
    return {
      set(k, val) {
        if (k !== 'strength') return;
        s = clamp(val, 0, 1); const tt = now(v);
        glide(g.gain, 0.35 * s, tt, 0.4); glide(gm.gain, 0.3 * s, tt, 0.4); glide(wg.gain, 0.08 * s, tt, 0.4); glide(wm.gain, 0.06 * s, tt, 0.4);
      },
    };
  },
};

export const LOOP_NAMES = Object.keys(LOOPS);

/** Döngü başına kalibre seviye (yakın mesafede kısa süreli RMS ≈ -22…-36 dBFS) */
export const LOOP_LEVEL = {
  flashlight_hum: 1.6, searchlight_motor: 0.6, radio_static: 1.2, hound_growl: 0.9, conveyor: 0.4,
  steam_leak: 0.8, truck_engine: 0.3, light_buzz: 1.3, whisper: 1.6, core_hum: 0.3, water_drip: 1,
  crowd_shuffle: 1.8, projector: 1.3, crate_scrape: 0.7, fire_crackle: 0.9, rain_on_metal: 1, wind_gust: 1,
};
