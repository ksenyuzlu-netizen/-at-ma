// Prosedürel dürtü yanıtları (IR): erken yansımalar + frekansa bağlı sönümlenen dağınık kuyruk.
// Her IR enerjisi 1'e normalize edilir; ıslaklık seviyesi SPACES[].wet ile ayarlanır.

import { rnd } from './core.js';

export const SPACES = {
  //            süre  ön-gecikme  birikme  HF başlangıç  HF sönüm  ıslak
  room:      { dur: 0.75, pre: 0.003, build: 0.012, hf: 6500, damp: 3.2, wet: 0.16, er: [[6, 0.55], [9, 0.45], [13, 0.4], [19, 0.32], [26, 0.25], [33, 0.18]] },
  forest:    { dur: 1.7, pre: 0.012, build: 0.07, hf: 5000, damp: 1.7, wet: 0.2, er: 'scatter' },
  street:    { dur: 1.35, pre: 0.008, build: 0.03, hf: 5500, damp: 2.0, wet: 0.19, er: [[9, 0.4], [21, 0.3], [88, 0.38], [165, 0.26], [243, 0.17], [330, 0.1]] },
  hall:      { dur: 3.4, pre: 0.025, build: 0.09, hf: 7500, damp: 0.75, wet: 0.28, er: [[18, 0.5], [31, 0.42], [47, 0.38], [66, 0.3], [91, 0.24], [123, 0.18]], metal: 0.45 },
  cathedral: { dur: 5.0, pre: 0.04, build: 0.16, hf: 5200, damp: 0.5, wet: 0.32, er: [[28, 0.4], [52, 0.34], [79, 0.3], [113, 0.24], [151, 0.18]] },
  tunnel:    { dur: 2.3, pre: 0.006, build: 0.02, hf: 3800, damp: 1.1, wet: 0.28, er: 'flutter' },
  outdoor:   { dur: 0.6, pre: 0.018, build: 0.03, hf: 6000, damp: 3.5, wet: 0.07, er: [[24, 0.2], [57, 0.12]] },
};

const cache = new Map();

export function getIR(ctx, name) {
  const key = name + '@' + ctx.sampleRate;
  let b = cache.get(key);
  if (!b) { b = makeIR(ctx, SPACES[name] || SPACES.room); cache.set(key, b); }
  return b;
}

function makeIR(ctx, sp) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * sp.dur);
  const buf = ctx.createBuffer(2, len, sr);
  const preN = Math.floor(sp.pre * sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    // --- dağınık kuyruk: gürültü × üstel sönüm, zamanla kararan tek kutuplu LP
    let lp = 0, lp2 = 0;
    let a = 0;
    for (let i = preN; i < len; i++) {
      const t = (i - preN) / sr;
      if ((i & 63) === 0) {
        const fc = sp.hf * Math.exp(-t * sp.damp * 2.2) + 350;
        a = 1 - Math.exp(-2 * Math.PI * fc / sr);
      }
      const n = Math.random() * 2 - 1;
      lp += a * (n - lp);
      lp2 += a * (lp - lp2);
      const env = Math.exp(-6.9 * t / (sp.dur - sp.pre)) * Math.min(1, t / sp.build);
      d[i] = lp2 * env * 1.8;
    }
    // --- metalik renklenme (fabrika salonu): kısa geri beslemeli tarak
    if (sp.metal) {
      const D = [Math.floor(sr * 0.0047), Math.floor(sr * 0.0071)][ch], g = 0.55;
      const y = new Float32Array(len);
      for (let i = 0; i < len; i++) y[i] = d[i] + (i >= D ? g * y[i - D] : 0);
      for (let i = 0; i < len; i++) d[i] = d[i] * (1 - sp.metal) + y[i] * sp.metal * 0.45;
    }
    // --- erken yansımalar
    let taps = sp.er;
    if (taps === 'scatter') {
      taps = [];
      for (let k = 0; k < 14; k++) taps.push([rnd(8, 140), rnd(0.05, 0.25)]);
    } else if (taps === 'flutter') {
      taps = [];
      for (let k = 1; k < 24; k++) taps.push([k * 37 + rnd(-2, 2), 0.55 * Math.pow(0.84, k)]);
    }
    for (const [ms, g] of taps) {
      const at = Math.floor((ms * (1 + (ch ? 0.04 : -0.03)) / 1000) * sr) + preN;
      const sign = Math.random() < 0.5 ? -1 : 1;
      for (let j = 0; j < 24 && at + j < len; j++) d[at + j] += sign * g * Math.exp(-j / 4) * (j === 0 ? 1 : (Math.random() * 2 - 1) * 0.5);
    }
    // --- kenar yumuşatma
    const fo = Math.floor(sr * 0.05);
    for (let i = 0; i < fo; i++) d[len - 1 - i] *= i / fo;
  }
  // enerji normalizasyonu (kanal başına toplam kare = 1)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let e = 0;
    for (let i = 0; i < len; i++) e += d[i] * d[i];
    const k = e > 0 ? 1 / Math.sqrt(e) : 1;
    for (let i = 0; i < len; i++) d[i] *= k;
  }
  return buf;
}
