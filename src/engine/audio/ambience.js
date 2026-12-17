// Prosedürel ortam yatakları (home, forest, town, factory, heart, silence) + küresel gerilim katmanı.
// Her yatak: kalıcı katmanlar (tek kalıcı Voice üzerinde) + zamanlayıcıyla üretilen rastgele olaylar.

import { Voice, rnd, rndi, pick, chance, clamp, glide, mtof } from './core.js';
import { metalHit, boom } from './sfx.js';
import { pulseMod } from './loops.js';
import { lullabyEvents, musicBox } from './music.js';

export const AMB_KEYS = ['wind', 'rain', 'pulse', 'pulseRate', 'machine', 'crowd', 'tension'];
const COMMON = { wind: 0, rain: 0, pulse: 0, pulseRate: 1, machine: 0, crowd: 0 };

// ------------------------------------------------------------------ katman yapıcılar

function windLayer(b, { base = 500, lp, whistle = 0.5, leaves = 0, gain = 1 } = {}) {
  const v = b.v, t = v.t;
  const out = v.g(0);
  let dest = out;
  if (lp) { const l = v.f('lowpass', lp, 0.7); out.connect(l); dest = l; } else dest = out;
  dest.connect(v.in);
  const mk = (pan, rate) => {
    const n = v.noise('pink', t, Infinity, rate);
    const bp = v.f('bandpass', base, 0.8);
    v.mod(bp.frequency, base * 0.45, rnd(0.14, 0.24), t);
    const g = v.g(0.5);
    v.mod(g.gain, 0.45, rnd(0.11, 0.18), t);
    const pn = v.panNode(pan);
    v.chain(n, bp, g, pn); pn.connect(out);
  };
  mk(-0.55, 0.97); mk(0.55, 1.03);
  // uğultu/ıslık (boşluklardan, ağaç dallarından)
  const w = v.noise('white', t), wb = v.f('bandpass', base * 3.2, 10), wg = v.g(0);
  v.mod(wb.frequency, base * 0.9, 0.2, t);
  const wm = v.g(0.5); v.mod(wm.gain, 0.5, 0.13, t);
  v.chain(w, wb, wm, wg); wg.connect(out);
  // yapraklar
  let lg = null;
  if (leaves) {
    const l = v.noise('white', t, Infinity, 1.01), lh = v.f('highpass', 3500, 0.7), lm = v.g(0.5);
    v.mod(lm.gain, 0.5, 0.17, t);
    lg = v.g(0);
    v.chain(l, lh, lm, lg); lg.connect(out);
  }
  return {
    set(x, tc = 1) {
      const tt = v.ctx.currentTime;
      glide(out.gain, x * 0.6 * gain, tt, tc);
      glide(wg.gain, x * x * 0.25 * whistle, tt, tc);
      if (lg) glide(lg.gain, x * 0.12 * leaves, tt, tc);
    },
  };
}

function rainLayer(b, { surface = 'street' } = {}) {
  const v = b.v, t = v.t;
  const out = v.g(0);
  let dest = out;
  if (surface === 'roof') { const l = v.f('lowpass', 1600, 0.7); out.connect(l); dest = l; }
  dest.connect(v.in);
  const h = v.noise('pink', t), hh = v.f('highpass', 900, 0.7), hl = v.f('lowpass', 9000, 0.7), hg = v.g(0.3);
  v.chain(h, hh, hl, hg); hg.connect(out);
  const dropF = surface === 'leaves' ? 1800 : surface === 'roof' ? 1400 : 3000;
  for (const [pan, rate] of [[-0.5, 1], [0.5, 0.82]]) {
    const d = v.texSrc('drops', t, Infinity, rate), db = v.f('bandpass', dropF, 0.6), dg = v.g(0.55), pn = v.panNode(pan);
    v.chain(d, db, dg, pn); pn.connect(out);
  }
  if (surface === 'street') {
    // oluk şırıltısı
    const g = v.noise('pink', t), gb = v.f('bandpass', 750, 2), gg = v.g(0.08);
    v.mod(gg.gain, 0.06, 1.3, t);
    v.chain(g, gb, gg); gg.connect(out);
  }
  if (surface === 'leaves') {
    const l = v.texSrc('drops', t, Infinity, 0.45), ll = v.f('lowpass', 1500, 0.7), lg = v.g(0.35);
    v.chain(l, ll, lg); lg.connect(out);
  }
  return { set(x, tc = 1) { glide(out.gain, x * 0.55, v.ctx.currentTime, tc); } };
}

function roomTone(b, g, lp = 900) {
  const v = b.v, t = v.t;
  const n = v.noise('pink', t, Infinity, 0.9), l = v.f('lowpass', lp, 0.7), ng = v.g(g);
  v.chain(n, l, ng); ng.connect(v.in);
  const r = v.noise('brown', t), rl = v.f('lowpass', 160, 0.7), rg = v.g(g * 0.8);
  v.chain(r, rl, rg); rg.connect(v.in);
}

// ------------------------------------------------------------------ olay sesleri

const EVT = {
  tick(e, t, tock) {
    e.hit({ t, type: 'bandpass', f: tock ? 2300 : 2800, q: 4, d: 0.018, g: 0.22 });
    e.modes({ t, f: tock ? 1120 : 1290, ratios: [1, 2.7], decays: [0.07, 0.035], gains: [1, 0.4], g: 0.035 });
    e.hit({ t, kind: 'pink', type: 'lowpass', f: 650, d: 0.025, g: 0.1 });
  },
  creak(e, t, hi = 1) {
    e.creak({ t, dur: rnd(0.4, 1.3), f0: rnd(10, 18), f1: rnd(28, 55), g: rnd(0.12, 0.25), modes: [[rnd(300, 450) * hi, 9, 1], [rnd(750, 1000) * hi, 11, 0.6], [rnd(1500, 2000) * hi, 13, 0.3]] });
  },
  dog(e, t) {
    const n = rndi(2, 4);
    let tt = t;
    const f0b = rnd(380, 560);
    for (let i = 0; i < n; i++) {
      e.vox({ t: tt, dur: rnd(0.1, 0.16), f0: f0b * rnd(0.95, 1.08), f0End: f0b * 0.72, breath: 0.45, g: 0.25, a: 0.01, rel: 0.06, jitter: 0.04, formants: [[750, 4, 1], [1650, 5, 0.6], [2900, 6, 0.25]] });
      tt += rnd(0.28, 0.45);
    }
  },
  owl(e, t) {
    const hoo = (tt, d, g) => {
      const f = rnd(370, 400);
      e.tone({ t: tt, f: f * 0.93, f2: f, fd: 0.08, a: 0.05, h: d, d: 0.18, g });
      e.hit({ t: tt, a: 0.05, h: d, d: 0.15, type: 'bandpass', f: 400, q: 4, g: g * 0.2, kind: 'pink' });
    };
    hoo(t, 0.22, 0.09); hoo(t + 0.62, 0.08, 0.07); hoo(t + 0.85, 0.3, 0.08);
  },
  rattle(e, t) {
    const n = rndi(4, 9);
    for (let i = 0; i < n; i++) e.modes({ t: t + i * rnd(0.03, 0.06), f: rnd(800, 1300), ratios: [1, 2.6, 4.9], decays: [0.05, 0.03, 0.02], gains: [1, 0.5, 0.3], g: rnd(0.02, 0.05) });
  },
  candle(e, t) {
    const h = e.hit({ t, kind: 'pink', a: 0.08, h: 0.2, d: 0.3, type: 'lowpass', f: 300, g: 0.08 });
    e.mod(h.gain, 0.05, 3, t, t + 0.7);
  },
  door(e, t) {
    e.hit({ t, kind: 'pink', type: 'lowpass', f: 700, d: 0.25, g: 0.5 });
    e.tone({ t, f: 70, f2: 45, fd: 0.2, d: 0.3, g: 0.3, sat: 'warm', satGain: 2 });
  },
  twig(e, t) { e.tex('crackle', { t, a: 0.002, d: 0.08, type: 'bandpass', f: 1800, g: 0.4, rate: 1.5 }); },
  drip(e, t) {
    const f = rnd(800, 1700);
    e.tone({ t, f, f2: f * 1.6, fd: 0.02, a: 0.001, d: 0.05, g: 0.1 });
  },
  metal(e, t) { metalHit(e, t, rnd(140, 300), 0.5, rnd(1, 1.8)); },
  groan(e, t) {
    e.creak({ t, dur: rnd(1.8, 3), f0: rnd(8, 14), f1: rnd(18, 28), g: 0.22, modes: [[rnd(160, 200), 20, 1], [rnd(380, 450), 25, 0.6], [rnd(850, 950), 30, 0.3]], rasp: 0.06 });
  },
  steam(e, t) {
    e.hit({ t, a: 0.01, h: rnd(0.2, 0.8), d: 0.6, type: 'bandpass', f: 4200, q: 0.5, g: 0.2, hp: 1800 });
  },
  press(e, t, g) {
    boom(e, t, 0.45 * g, 52, 0.45);
    metalHit(e, t, rnd(115, 125), 0.55 * g, 0.5);
    e.hit({ t: t + 0.12, a: 0.005, d: 0.3, type: 'bandpass', f: 3500, q: 0.6, g: 0.12 * g });
  },
  pneu(e, t, g) { e.hit({ t, a: 0.004, h: 0.05, d: 0.25, type: 'bandpass', f: 3000, q: 0.6, g: 0.22 * g }); },
  ratchet(e, t, g) { e.hit({ t, type: 'bandpass', f: 3200, q: 3, d: 0.012, g: 0.12 * g }); },
  clank(e, t, g) { e.modes({ t, f: rnd(400, 700), ratios: [1, 2.76, 5.4], decays: [0.25, 0.15, 0.08], gains: [1, 0.5, 0.3], g: 0.05 * g }); e.hit({ t, type: 'highpass', f: 2000, d: 0.01, g: 0.15 * g }); },
  jars(e, t) {
    const n = rndi(1, 3);
    for (let i = 0; i < n; i++) e.modes({ t: t + i * rnd(0.05, 0.15), f: rnd(1500, 2300), ratios: [1, 2.32, 4.25], decays: [0.35, 0.2, 0.1], gains: [1, 0.5, 0.25], g: rnd(0.025, 0.05) });
  },
  settle(e, t) { e.hit({ t, type: 'bandpass', f: rnd(1500, 3000), q: 3, d: 0.02, g: 0.06 }); },
};

// ------------------------------------------------------------------ yataklar

export const BEDS = {
  home: {
    level: 1.1,
    defaults: { wind: 0.35 },
    build(b) {
      roomTone(b, 0.05, 700);
      b.L.wind = windLayer(b, { base: 380, lp: 700, whistle: 0.7, gain: 0.8 });
      let tock = false;
      b.periodic(1.0, (t) => { b.event(t, { pan: -0.35, dist: 0.1, g: 0.8 }, (e) => EVT.tick(e, t, (tock = !tock))); });
      b.every([7, 18], (t) => b.event(t, { pan: rnd(-0.8, 0.8), dist: rnd(0.2, 0.5) }, (e) => EVT.creak(e, t)));
      b.every([6, 15], (t) => { if (chance(b.P.wind)) b.event(t, { pan: 0.6, dist: 0.3 }, (e) => EVT.rattle(e, t)); });
      b.every([3, 9], (t) => b.event(t, { pan: 0.2, g: 0.7 }, (e) => EVT.candle(e, t)));
    },
    rain: 'roof',
  },
  forest: {
    level: 1.0,
    defaults: { wind: 0.6 },
    build(b) {
      const v = b.v, t = v.t;
      b.L.wind = windLayer(b, { base: 550, whistle: 1, leaves: 1, gain: 1 });
      const r = v.noise('brown', t), rl = v.f('lowpass', 140, 0.7), rg = v.g(0.05);
      v.chain(r, rl, rg); rg.connect(v.in);
      b.every([5, 12], (tt) => b.event(tt, { pan: rnd(-0.9, 0.9), dist: rnd(0.35, 0.7) }, (e) => EVT.creak(e, tt, 1.4)));
      b.every([14, 35], (tt) => b.event(tt, { pan: pick([-0.8, -0.5, 0.6, 0.85]), dist: 0.8, g: 0.8 }, (e) => EVT.dog(e, tt)));
      b.every([30, 70], (tt) => { if (chance(0.6)) b.event(tt, { pan: rnd(-0.7, 0.7), dist: 0.7 }, (e) => EVT.owl(e, tt)); });
      b.every([8, 22], (tt) => { if (chance(0.5)) b.event(tt, { pan: rnd(-0.9, 0.9), dist: rnd(0.4, 0.7) }, (e) => EVT.twig(e, tt)); });
    },
    rain: 'leaves',
  },
  town: {
    level: 0.42,
    defaults: { rain: 0.5, wind: 0.2, crowd: 0.4, pulse: 0, pulseRate: 1 },
    build(b) {
      const v = b.v, t = v.t;
      // şehir uğultusu (uzak trafik / makine) — doyumla 150 Hz üstüne taşınır
      const h = v.noise('brown', t), hl = v.f('lowpass', 230, 0.7), hp = v.g(2), hw = v.ws('warm'), hg = v.g(0.055);
      v.chain(h, hl, hp, hw, hg); hg.connect(v.in);
      const m = v.noise('pink', t), mb = v.f('bandpass', 480, 0.6), mg = v.g(0.05);
      v.mod(mg.gain, 0.03, 0.2, t);
      v.chain(m, mb, mg); mg.connect(v.in);
      // senkron nabız gibi atan sokak lambaları
      // (iki lamba grubu: 110 Hz (La, müzikle uyumlu) vızıltı + balast "cızırtısı"; ikisi de aynı nabızla atar)
      const bz = v.osc('sawtooth', 110, t), bh = v.f('highpass', 250, 0.7), bpk = v.f('peaking', 1200, 1.5, 3), bpk2 = v.f('peaking', 2600, 2, 3), bg = v.g(0.26);
      const bz2 = v.osc('square', 110.4, t), bz2g = v.g(0.05);
      const arc = v.noise('white', t), ab = v.f('bandpass', 5000, 0.6), ag = v.g(0.02);
      const lg = v.g(1), lpn = v.panNode(0.3);
      v.chain(bz, bh, bpk, bpk2, bg); bz2.connect(bz2g); bz2g.connect(bh); bg.connect(lg); v.chain(arc, ab, ag); ag.connect(lg);
      lg.connect(lpn); lpn.connect(v.in);
      b.L.pulse = pulseMod(v, lg, b.P.pulse, b.P.pulseRate);
      // uzak kalabalık sürüklenmesi
      const cg = v.g(0);
      for (const [pan, rate] of [[-0.6, 1], [0.6, 0.8]]) {
        const s = v.texSrc('scuffs', t, Infinity, rate), sb = v.f('bandpass', 900, 0.5), sp = v.panNode(pan);
        v.chain(s, sb, sp); sp.connect(cg);
      }
      const mu = v.noise('pink', t), mub = v.f('bandpass', 380, 1.2), mug = v.g(0.15);
      v.mod(mug.gain, 0.1, 0.6, t);
      v.chain(mu, mub, mug); mug.connect(cg);
      const cl = v.f('lowpass', 2400, 0.7); cg.connect(cl); cl.connect(v.in);
      b.L.crowd = { set(x, tc = 1) { glide(cg.gain, x * 0.4, v.ctx.currentTime, tc); } };
      b.L.wind = windLayer(b, { base: 450, whistle: 0.4, gain: 0.7 });
      b.every([10, 25], (tt) => b.event(tt, { pan: rnd(-0.9, 0.9), dist: 0.85 }, (e) => EVT.door(e, tt)));
      b.every([0.6, 2.5], (tt) => { if (b.P.rain > 0.2) b.event(tt, { pan: 0.45, dist: 0.25 }, (e) => EVT.drip(e, tt)); });
      b.every([15, 30], (tt) => b.event(tt, { pan: rnd(-0.9, 0.9), dist: 0.8 }, (e) => EVT.metal(e, tt)));
      b.every([25, 50], (tt) => { if (chance(0.35)) b.event(tt, { pan: rnd(-0.9, 0.9), dist: 0.85, g: 0.7 }, (e) => EVT.dog(e, tt)); });
    },
    param(b, k, x) {
      if (k === 'pulse' || k === 'pulseRate') b.L.pulse(b.P.pulse, b.P.pulseRate);
    },
    rain: 'street',
  },
  factory: {
    level: 0.5,
    defaults: { machine: 0.7, crowd: 0 },
    build(b) {
      const v = b.v, t = v.t;
      // elektrik uğultusu + büyük salon havası
      const mg = v.g(0);
      const e1 = v.osc('sawtooth', 55, t), el = v.f('lowpass', 320, 0.8), eg = v.g(0.08);
      v.chain(e1, el, eg); eg.connect(mg);
      const e2 = v.osc('sine', 110, t), e2g = v.g(0.02); e2.connect(e2g); e2g.connect(mg);
      const air = v.noise('brown', t), al = v.f('lowpass', 200, 0.7), ap = v.g(2), aw = v.ws('warm'), ag = v.g(0.12);
      v.chain(air, al, ap, aw, ag); ag.connect(v.in);
      // konveyör
      const r1 = v.osc('impulse', 11, t), b1 = v.f('bandpass', 1700, 2.5), g1 = v.g(0.08);
      v.chain(r1, b1, g1); g1.connect(mg);
      const r2 = v.osc('impulse', 15.07, t), b2 = v.f('bandpass', 900, 3), g2 = v.g(0.05);
      v.chain(r2, b2, g2); g2.connect(mg);
      const cr = v.noise('pink', t), cb = v.f('bandpass', 350, 0.8), cgn = v.g(0.06);
      v.chain(cr, cb, cgn); cgn.connect(mg);
      mg.connect(v.in);
      b.L.machine = { set(x, tc = 1) { glide(mg.gain, 0.3 + x * 0.9, v.ctx.currentTime, tc); } };
      // gri işçilerin senkron sürüklenmesi
      const wg = v.g(0);
      const s = v.texSrc('scuffs', t, Infinity, 0.9), sb = v.f('bandpass', 1000, 0.5);
      v.chain(s, sb, wg); wg.connect(v.in);
      b.L.crowd = { set(x, tc = 1) { glide(wg.gain, x * 0.25, v.ctx.currentTime, tc); } };
      // ritmik makine (88 BPM, sekizlik)
      let st = 0;
      const spb8 = 60 / 88 / 2;
      b.periodic(spb8, (tt) => {
        const M = b.P.machine;
        if (M < 0.02) { st++; return; }
        const s16 = st++ % 16, h = rnd(-0.006, 0.006);
        if (s16 === 0 || s16 === 8) b.event(tt + h, { pan: -0.3, dist: 0.3 }, (e) => EVT.press(e, tt + h, M));
        else if ((s16 === 4 || s16 === 12) && chance(0.85)) b.event(tt + h, { pan: 0.45, dist: 0.35 }, (e) => EVT.pneu(e, tt + h, M));
        else if ((s16 === 6 || s16 === 14) && chance(0.5)) b.event(tt + h, { pan: rnd(-0.5, 0.5), dist: 0.4 }, (e) => EVT.clank(e, tt + h, M));
        else if (s16 === 10 && chance(0.4)) b.event(tt + h, { pan: -0.3, dist: 0.4 }, (e) => EVT.press(e, tt + h, M * 0.5));
        if (s16 % 2 === 1) b.event(tt + h, { pan: 0.2, dist: 0.3 }, (e) => EVT.ratchet(e, tt + h, M * 0.6));
      });
      b.every([4, 10], (tt) => b.event(tt, { pan: rnd(-0.9, 0.9), dist: rnd(0.3, 0.6) }, (e) => EVT.steam(e, tt)));
      b.every([1.5, 4], (tt) => { if (chance(b.P.machine)) b.event(tt, { pan: rnd(-0.8, 0.8), dist: 0.4 }, (e) => EVT.jars(e, tt)); });
      b.every([12, 30], (tt) => b.event(tt, { pan: rnd(-0.9, 0.9), dist: 0.75 }, (e) => EVT.groan(e, tt)));
    },
  },
  heart: {
    level: 0.08, // kalp/final yatağı ayak seslerini gömmesin (≈ −3 dB)
    defaults: {},
    build(b) {
      const v = b.v, t = v.t;
      const f0 = mtof(26); // D1 ≈ 36.7 Hz
      const sum = v.g(1);
      // kısmi sesler 3 gruba ayrılır; her grup tek bir yavaş rastgele kontrolle nefes alır (CPU dostu)
      const groups = [0.13, 0.21, 0.29].map((r) => { const gg = v.g(0.75); v.mod(gg.gain, 0.35, r, t); gg.connect(sum); return gg; });
      [[1, 0.5], [2, 0.32], [3, 0.24], [4, 0.22], [6, 0.18], [7, 0.06], [8, 0.12], [12, 0.06], [16, 0.025]].forEach(([h, g], i) => {
        const o = v.osc('sine', f0 * h * (1 + rnd(-0.0015, 0.0015)), t), og = v.g(g);
        o.connect(og); og.connect(groups[i % 3]);
      });
      const pre = v.g(1.5), ws = v.ws('warm');
      const swell = v.g(0.65), lp = v.f('lowpass', 1100, 0.9);
      // nefes alır gibi yavaş kabarma (~0.09 Hz): genlik + süzgeç
      const br = v.osc('sine', 0.09, t);
      const d1 = v.g(0.3), d2 = v.g(550);
      br.connect(d1); d1.connect(swell.gain); br.connect(d2); d2.connect(lp.frequency);
      v.chain(sum, pre, ws, lp, swell); swell.connect(v.in);
      const air = v.noise('pink', t), ab = v.f('bandpass', 500, 0.7), ag = v.g(0.06), d3 = v.g(0.05);
      br.connect(d3); d3.connect(ag.gain);
      v.chain(air, ab, ag); ag.connect(v.in);
      // sızan, yavaşlamış, bozuk ninni hayaleti
      const gp = v.g(1), dl = v.delay(0.03, 0.1), gpre = v.g(3), gw = v.ws('hard'), gb = v.f('bandpass', 900, 0.7), gg = v.g(0.032), gwet = v.g(0.6);
      v.lfo(dl.delayTime, 0.006, 0.4, t);
      v.chain(gp, dl, gpre, gw, gb, gg); gg.connect(v.in); gg.connect(gwet); gwet.connect(b.E.reverbIn);
      const ev = lullabyEvents(false).filter((e) => e.kind === 'mel' || e.kind === 'bass');
      let i = 0;
      const spb = 60 / 38;
      const proc = {
        next: t + 2,
        step: (tt) => {
          if (b.dead) return null;
          const e = ev[i];
          if (chance(0.75)) {
            const n = new Voice(b.E, gp, { t: tt });
            musicBox(n, tt, e.midi - 12, e.kind === 'mel' ? 1 : 0.6, { cents: rnd(-8, 8), decay: 1.6 });
            n.done();
          }
          i++;
          let nx;
          if (i >= ev.length) { i = 0; nx = 6; } else nx = ev[i].pos - e.pos;
          return tt + nx * spb * rnd(0.9, 1.15);
        },
      };
      b.addProc(proc);
      b.every([5, 9], (tt) => b.event(tt, { dist: 0.5, g: 0.7 }, (e) => boom(e, tt, 0.4, 40, 1.4)));
      b.every([10, 22], (tt) => b.event(tt, { pan: rnd(-0.8, 0.8), dist: 0.7 }, (e) => EVT.groan(e, tt)));
    },
  },
  silence: {
    level: 1.0,
    defaults: {},
    build(b) {
      const v = b.v, t = v.t;
      roomTone(b, 0.022, 1500);
      const h = v.osc('sine', 55, t), hp = v.g(1.5), hw = v.ws('warm'), hg = v.g(0.006);
      v.chain(h, hp, hw, hg); hg.connect(v.in);
      b.every([12, 30], (tt) => b.event(tt, { pan: rnd(-0.8, 0.8), dist: 0.5, g: 0.5 }, (e) => EVT.settle(e, tt)));
    },
  },
};

// ------------------------------------------------------------------ yatak nesnesi

export class Bed {
  constructor(E, name) {
    this.E = E;
    this.name = name;
    this.def = BEDS[name];
    this.out = E.ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(E.bus.ambience);
    this.v = new Voice(E, this.out, { persistent: true });
    this.P = { ...COMMON, ...this.def.defaults };
    this.L = {};
    this.procs = [];
    this.dead = false;
    this.def.build(this);
    for (const k of ['wind', 'rain', 'crowd', 'machine']) if (this.P[k] > 0) this.setParam(k, this.P[k], 0.001);
  }

  addProc(p) { this.procs.push(p); this.E.addProc(p); return p; }

  every(range, fn) {
    return this.addProc({ next: this.v.t + rnd(range[0], range[1]) * 0.6, step: (t) => { if (this.dead) return null; fn(t); return t + rnd(range[0], range[1]); } });
  }

  periodic(T, fn) {
    return this.addProc({ next: this.v.t + 0.1, step: (t) => { if (this.dead) return null; fn(t); return t + T * rnd(0.998, 1.002); } });
  }

  event(t, o, fn) {
    const e = new Voice(this.E, this.out, { t, pan: o.pan, dist: o.dist, gain: o.g != null ? o.g : 1 });
    try { fn(e); } finally { e.done(); }
  }

  setParam(k, x, tc = 1) {
    if (!Number.isFinite(x)) return;
    this.P[k] = x;
    if (k === 'rain' && x > 0 && !this.L.rain && this.def.rain) this.L.rain = rainLayer(this, { surface: this.def.rain });
    if (k === 'wind' && x > 0 && !this.L.wind) this.L.wind = windLayer(this, { base: 500, whistle: 0.5, gain: 0.8 });
    const L = this.L[k];
    if (L && L.set) L.set(clamp(x, 0, 1), tc);
    if (this.def.param) this.def.param(this, k, x);
  }

  fadeIn(f) { glide(this.out.gain, this.def.level, this.E.ctx.currentTime, Math.max(0.01, f / 3)); }

  fadeOut(f) {
    this.dead = true;
    for (const p of this.procs) this.E.removeProc(p);
    glide(this.out.gain, 0, this.E.ctx.currentTime, Math.max(0.01, f / 4));
    this.v.release(f * 1.3);
    const out = this.out;
    this.v.onDispose = () => { try { out.disconnect(); } catch (e) { /* */ } };
  }
}

// ------------------------------------------------------------------ küresel gerilim katmanı

export class Tension {
  constructor(E) {
    this.E = E;
    this.x = 0;
    this.out = E.ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(E.bus.ambience);
    this.v = null;
  }
  _build() {
    const E = this.E;
    const v = this.v = new Voice(E, this.out, { persistent: true });
    const t = v.t;
    const lp = v.f('lowpass', 320, 0.8), pre = v.g(2), ws = v.ws('warm'), g = v.g(0.2);
    for (const [f, dt] of [[55, -4], [58.27, 4], [73.42, 0]]) {
      const o = v.osc('sawtooth', f, t); o.detune.value = dt;
      v.mod(o.detune, 8, 0.15, t);
      o.connect(lp);
    }
    v.chain(lp, pre, ws, g); g.connect(v.in);
    for (const f of [1760, 1864.66]) {
      const o = v.osc('sine', f, t), og = v.g(0.004);
      v.mod(og.gain, 0.004, 0.2, t);
      o.connect(og); og.connect(v.in);
    }
    const r = v.noise('pink', t), rb = v.f('bandpass', 180, 1.2), rg = v.g(0.12);
    v.mod(rb.frequency, 80, 0.15, t);
    v.mod(rg.gain, 0.08, 0.3, t);
    v.chain(r, rb, rg); rg.connect(v.in);
    this.proc = {
      next: t + 4,
      step: (tt) => {
        if (this.x > 0.45 && chance(this.x)) {
          const e = new Voice(E, this.out, { t: tt, pan: rnd(-0.8, 0.8), dist: 0.7 });
          EVT.groan(e, tt); e.done();
        }
        return tt + rnd(8, 20);
      },
    };
    E.addProc(this.proc);
  }
  set(x, fade = 2) {
    this.x = clamp(Number.isFinite(x) ? x : 0, 0, 1);
    if (this.x > 0 && !this.v) this._build();
    glide(this.out.gain, Math.pow(this.x, 1.5) * 0.25, this.E.ctx.currentTime, fade / 3);
  }
}

