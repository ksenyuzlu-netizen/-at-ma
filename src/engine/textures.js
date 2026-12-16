// Prosedürel dokular (canvas). Dış görsel dosyası gerektirmez.
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function valueNoise(ctx, w, h, scale, amp, r, alpha = 1) {
  const cw = Math.ceil(w / scale) + 2, ch = Math.ceil(h / scale) + 2;
  const g = new Float32Array(cw * ch).map(() => r());
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const gx = x / scale, gy = y / scale, ix = gx | 0, iy = gy | 0, fx = gx - ix, fy = gy - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = g[iy * cw + ix], b = g[iy * cw + ix + 1], c = g[(iy + 1) * cw + ix], e = g[(iy + 1) * cw + ix + 1];
    const v = (a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy - 0.5) * amp * alpha;
    const i = (y * w + x) * 4;
    d[i] += v; d[i + 1] += v; d[i + 2] += v;
  }
  ctx.putImageData(img, 0, 0);
}

const cache = new Map();
export function makeTexture(kind, opts = {}) {
  const key = kind + JSON.stringify(opts);
  if (cache.has(key)) return cache.get(key);
  const S = opts.size || 256;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const r = rng(opts.seed || kind.length * 977);
  const base = opts.color || '#555';
  ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
  if (kind === 'dirt' || kind === 'grass' || kind === 'snow') {
    valueNoise(ctx, S, S, 32, 40, r); valueNoise(ctx, S, S, 8, 26, r); valueNoise(ctx, S, S, 2, 18, r);
    for (let i = 0; i < 260; i++) { ctx.fillStyle = `rgba(0,0,0,${r() * 0.25})`; ctx.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 2); }
  } else if (kind === 'concrete') {
    valueNoise(ctx, S, S, 48, 30, r); valueNoise(ctx, S, S, 6, 14, r);
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); let x = r() * S, y = r() * S; ctx.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (r() - .5) * 40; y += r() * 30; ctx.lineTo(x, y); } ctx.stroke(); }
    for (let y = 0; y < S; y += S / 2) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, y, S, 2); }
  } else if (kind === 'brick') {
    const bh = S / 8, bw = S / 4;
    for (let row = 0; row < 8; row++) for (let col = -1; col < 5; col++) {
      const off = row % 2 ? bw / 2 : 0;
      const l = 0.85 + r() * 0.3;
      ctx.fillStyle = `rgba(${(l * 70) | 0},${(l * 52) | 0},${(l * 46) | 0},1)`;
      ctx.fillRect(col * bw + off + 2, row * bh + 2, bw - 4, bh - 4);
    }
    valueNoise(ctx, S, S, 4, 22, r);
  } else if (kind === 'metal') {
    valueNoise(ctx, S, S, 64, 22, r); valueNoise(ctx, S, S, 3, 10, r);
    for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(60,30,10,${r() * 0.25})`; const x = r() * S; ctx.fillRect(x, r() * S, 1 + r() * 2, 8 + r() * 50); }
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    for (let x = 8; x < S; x += S / 4) for (let y = 8; y < S; y += S / 4) { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill(); }
    ctx.fillRect(0, 0, S, 2); ctx.fillRect(0, 0, 2, S);
  } else if (kind === 'wood') {
    for (let y = 0; y < S; y++) { const v = Math.sin(y * 0.35 + Math.sin(y * 0.05) * 4) * 12; ctx.fillStyle = `rgba(0,0,0,${0.12 + v / 120})`; ctx.fillRect(0, y, S, 1); }
    for (let x = 0; x < S; x += S / 4) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x, 0, 2, S); }
    valueNoise(ctx, S, S, 6, 14, r);
  } else if (kind === 'plaster') {
    valueNoise(ctx, S, S, 40, 34, r); valueNoise(ctx, S, S, 5, 12, r);
    for (let i = 0; i < 18; i++) { ctx.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.1})`; ctx.beginPath(); ctx.ellipse(r() * S, r() * S, 4 + r() * 20, 3 + r() * 12, r() * 3, 0, 7); ctx.fill(); }
  } else if (kind === 'wallpaper') {
    for (let x = 0; x < S; x += 16) { ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.fillRect(x, 0, 6, S); }
    for (let y = 0; y < S; y += 32) for (let x = 0; x < S; x += 32) { ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.beginPath(); ctx.arc(x + (y % 64 ? 16 : 0), y, 4, 0, 7); ctx.fill(); }
    valueNoise(ctx, S, S, 30, 26, r);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

// Yumuşak radyal leke (parçacık, ışık hâlesi için)
export function softDot(size = 64, inner = 'rgba(255,255,255,1)') {
  const key = 'dot' + size + inner;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  cache.set(key, t);
  return t;
}

// Gökyüzü / arka plan gradyanı
export function gradientTexture(stops) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
