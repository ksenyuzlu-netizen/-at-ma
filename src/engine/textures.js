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
// Bölümler arasında paylaşılan (önbellekteki) dokular: World.dispose() bunları serbest bırakmaz, yoksa her ölümde
// yeniden GPU'ya yüklenirlerdi. Önbellekten alınan dokunun .clone()'u paylaşılmış sayılmaz (kendi nesnesidir).
export const sharedTextures = new WeakSet();
export function markShared(t) { if (t) sharedTextures.add(t); return t; }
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
  } else if (kind === 'forest') {
    // orman tabanı: toprak + çürümüş yapraklar + dal parçaları + çakıl
    valueNoise(ctx, S, S, S / 6, 46, r); valueNoise(ctx, S, S, 12, 22, r); valueNoise(ctx, S, S, 3, 14, r);
    const leafCols = ['#5a4026', '#6b4a24', '#4a3a22', '#3d3423', '#74552c', '#2e3322', '#4a4a2a'];
    for (let i = 0; i < S * 1.6; i++) {
      const x = r() * S, y = r() * S, l = 2 + r() * S / 60, a = r() * 6.3;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.globalAlpha = 0.35 + r() * 0.5; ctx.fillStyle = leafCols[(r() * leafCols.length) | 0];
      ctx.beginPath(); ctx.ellipse(0, 0, l, l * (0.35 + r() * 0.25), 0, 0, 7); ctx.fill();
      ctx.globalAlpha *= 0.5; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-l, 0); ctx.lineTo(l, 0); ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 70; i++) { // dallar
      ctx.strokeStyle = `rgba(${30 + r() * 30 | 0},${24 + r() * 20 | 0},${16 + r() * 12 | 0},${0.6 + r() * 0.4})`; ctx.lineWidth = 0.8 + r() * 2;
      let x = r() * S, y = r() * S; ctx.beginPath(); ctx.moveTo(x, y); const a = r() * 6.3, L = 8 + r() * S / 10;
      for (let k = 0; k < 3; k++) { x += Math.cos(a + (r() - 0.5) * 0.6) * L / 3; y += Math.sin(a + (r() - 0.5) * 0.6) * L / 3; ctx.lineTo(x, y); } ctx.stroke();
    }
    for (let i = 0; i < 140; i++) { // çakıl
      const x = r() * S, y = r() * S, rr = 1 + r() * 3.5, g = 70 + r() * 50 | 0;
      ctx.fillStyle = `rgba(0,0,0,.45)`; ctx.beginPath(); ctx.ellipse(x + 1, y + 1.2, rr, rr * 0.75, 0, 0, 7); ctx.fill();
      ctx.fillStyle = `rgb(${g},${g - 4},${g - 10})`; ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.75, r(), 0, 7); ctx.fill();
    }
    for (let i = 0; i < 120; i++) { ctx.fillStyle = `rgba(70,80,40,${r() * 0.35})`; ctx.fillRect(r() * S, r() * S, 1, 3 + r() * 6); } // filiz
  } else if (kind === 'bark') {
    for (let x = 0; x < S; x++) { const v = Math.sin(x * 0.21 + Math.sin(x * 0.037) * 5) * 18 + Math.sin(x * 0.9) * 6; ctx.fillStyle = `rgba(0,0,0,${0.18 + v / 90})`; ctx.fillRect(x, 0, 1, S); }
    valueNoise(ctx, S, S, 24, 30, r); valueNoise(ctx, S, S, 4, 18, r);
    for (let i = 0; i < 60; i++) { ctx.fillStyle = 'rgba(0,0,0,.4)'; const x = r() * S; ctx.fillRect(x, r() * S, 1.5 + r() * 2, 10 + r() * 60); }
    for (let i = 0; i < 30; i++) { ctx.fillStyle = `rgba(70,90,50,${r() * 0.3})`; ctx.beginPath(); ctx.ellipse(r() * S, r() * S, 4 + r() * 14, 3 + r() * 8, 0, 0, 7); ctx.fill(); } // yosun
  } else if (kind === 'hay') {
    valueNoise(ctx, S, S, 32, 30, r);
    for (let i = 0; i < S * 5; i++) {
      const x = r() * S, y = r() * S, l = 6 + r() * 26, a = (r() - 0.5) * 0.5;
      const L = 90 + r() * 80 | 0; ctx.strokeStyle = `rgba(${L},${L * 0.82 | 0},${L * 0.5 | 0},${0.25 + r() * 0.5})`; ctx.lineWidth = 0.6 + r();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    for (let i = 0; i < 4; i++) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, (i + 0.5) * S / 4, S, 2); } // ip
  } else if (kind === 'hayend') {
    valueNoise(ctx, S, S, 24, 24, r);
    for (let k = 0; k < 2200; k++) {
      const rad = Math.sqrt(r()) * S * 0.5, a = r() * 6.3, x = S / 2 + Math.cos(a) * rad, y = S / 2 + Math.sin(a) * rad;
      const L = 80 + r() * 90 | 0; ctx.strokeStyle = `rgba(${L},${L * 0.8 | 0},${L * 0.5 | 0},.6)`; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(S / 2, S / 2, rad, a, a + 0.15 + r() * 0.3); ctx.stroke();
    }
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
    // şeritler yumuşak kenarlı ve düşük kontrastlı: güçlü ışıkta (mum) doygun bölge şerit şerit basamaklanmasın
    for (let x = 0; x < S; x += 16) { const g = ctx.createLinearGradient(x - 2, 0, x + 8, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,.045)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - 2, 0, 10, S); }
    for (let y = 0; y < S; y += 32) for (let x = 0; x < S; x += 32) { ctx.fillStyle = 'rgba(255,255,255,.025)'; ctx.beginPath(); ctx.arc(x + (y % 64 ? 16 : 0), y, 4, 0, 7); ctx.fill(); }
    // iri kare hücreli gürültü mum ışığında blok blok görünüyordu: hafif, çok katmanlı, yumuşak lekeler
    valueNoise(ctx, S, S, 64, 9, r); valueNoise(ctx, S, S, 16, 7, r); valueNoise(ctx, S, S, 4, 5, r);
    for (let i = 0; i < 14; i++) { const gx = r() * S, gy = r() * S, rr = 18 + r() * 40, g = ctx.createRadialGradient(gx, gy, 0, gx, gy, rr); g.addColorStop(0, `rgba(0,0,0,${0.06 + r() * 0.08})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(gx - rr, gy - rr, rr * 2, rr * 2); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, markShared(tex));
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
  cache.set(key, markShared(t));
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
