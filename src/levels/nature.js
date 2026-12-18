// Doğa kiti: oynanış katılarını izleyen yükseklik alanı (arazi), ot/taş serpiştirme, kütük, saman balyası.
// Arazi, oyun şeridinde (|z| < STRIP) katıların üst yüzeyine birebir oturur; arkada yumuşak tepelere,
// önde kameraya doğru alçalan bir yamaca dönüşür. Böylece "neyin üstünde koşuyorum" sorusu kalmaz:
// zemin kutu değil, yaprak, çakıl ve otla kaplı bir orman tabanıdır.
import * as THREE from 'three';
import { makeTexture } from '../engine/textures.js';
import { pbrTex, pbrTint } from '../engine/pbr.js';
import { shared } from '../engine/fx.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './kit.js';

const STRIP = 1.25;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 2B değer gürültüsü (tohumlu, tekrarlanabilir)
function noise2(seed = 1) {
  const r = rng(seed), P = new Float32Array(512); for (let i = 0; i < 512; i++) P[i] = r();
  const h = (i, j) => P[((i * 73856093) ^ (j * 19349663)) & 511];
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

export class Terrain {
  // rough: toprak setlerin (çevresinden belirgin yüksek bölgeler) şerit dışındaki üstü düz masa gibi kalmasın; tümsek, çukur
  constructor(w, { seed = 5, x0 = -20, x1 = 220, rough = 0 } = {}) {
    this.w = w; this.segs = []; this.channels = []; this.x0 = x0; this.x1 = x1; this.rough = rough;
    this.n = noise2(seed); this.n2 = noise2(seed + 17);
  }
  // Görünmez katı + arazi profiline katkı
  ground(x0, x1, y = 0, o = {}) { this.segs.push({ x0, x1, top: y }); return this.w.ground(x0, x1, y, { ...o, visual: false }); }
  block(x, y, wd, h, o = {}) { this.segs.push({ x0: x, x1: x + wd, top: y + h }); return this.w.block(x, y, wd, h, { ...o, visual: false }); }

  // Arazi boyunca derine uzanan dere yatağı: yükseklik bu x aralığında y'yi aşmaz
  channel(x0, x1, y) { this.channels.push({ x0, x1, y }); }

  P(x) { let t = -8; for (const s of this.segs) if (x >= s.x0 && x <= s.x1 && s.top > t) t = s.top; return t; }

  _prep() {
    const N = Math.ceil((this.x1 - this.x0) / 0.5) + 1; this._N = N;
    const raw = new Float32Array(N); for (let i = 0; i < N; i++) raw[i] = this.P(this.x0 + i * 0.5);
    const blur = (src, rad) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) { let s = 0, c = 0; for (let k = -rad; k <= rad; k++) { const j = Math.max(0, Math.min(N - 1, i + k)); s += src[j]; c++; } o[i] = s / c; } return o; };
    this._blur = blur(blur(raw, 10), 10);
    this._blurN = blur(blur(raw, 2), 2); // dar bulanık profil: ön yamaçta basamak kesiti kameraya doğru yumuşak bir şeve dönüşür
    const mn = new Float32Array(N); for (let i = 0; i < N; i++) { let m = 1e9; for (let k = -6; k <= 6; k++) { const j = Math.max(0, Math.min(N - 1, i + k)); m = Math.min(m, raw[j]); } mn[i] = m; }
    this._min = blur(mn, 3);
    // geniş pencereli en düşük: bir noktanın çevresine (±8 m) göre ne kadar yüksek bir set üstünde olduğu
    const mw = new Float32Array(N); for (let i = 0; i < N; i++) { let m = 1e9; for (let k = -16; k <= 16; k++) { const j = Math.max(0, Math.min(N - 1, i + k)); m = Math.min(m, raw[j]); } mw[i] = m; }
    this._minW = blur(mw, 4);
  }
  // set üstü engebesi: şeridin hemen dışında başlar, uzakta söner; yalnızca çevresinden ~1 m'den yüksek setlerde
  _bump(x, z, d, p) {
    if (!this.rough) return 0;
    const k = this.rough * smooth(0.9, 1.8, p - this._arr(this._minW, x));
    if (k <= 0) return 0;
    const n = this.n, n2 = this.n2;
    const m = (n2(x * 0.42 + 9.7, z * 0.5 + 3.1) - 0.42) * 0.9 + (n(x * 1.1 + 4.2, z * 1.2) - 0.5) * 0.35 + Math.max(0, n(x * 0.3 + 1.7, z * 0.3) - 0.62) * 1.6;
    return k * m * smooth(0.2, 1.8, d) * (1 - smooth(4.5, 9, d));
  }
  _arr(a, x) { const f = (x - this.x0) / 0.5, i = Math.max(0, Math.min(this._N - 2, Math.floor(f))), t = Math.max(0, Math.min(1, f - i)); return a[i] + (a[i + 1] - a[i]) * t; }

  heightAt(x, z) {
    let h = this._h(x, z);
    for (const c of this.channels) {
      const cf = smooth(c.x0 - 1.2, c.x0 + 1.6, x) * (1 - smooth(c.x1 - 1.6, c.x1 + 1.2, x)) * smooth(STRIP, STRIP + 1.2, Math.abs(z));
      if (cf > 0) h = h + (Math.min(h, c.y + (1 - cf) * 0.3) - h) * cf;
    }
    return h;
  }
  _h(x, z) {
    if (!this._blur) this._prep();
    let p = this.P(x);
    if (Math.abs(z) <= STRIP) return p;
    const n = this.n, n2 = this.n2;
    if (z < 0) {
      const d = -z - STRIP, b = smooth(0, 7, d);
      const hills = (n(x * 0.045, z * 0.06) - 0.5) * 3.2 + (n2(x * 0.16, z * 0.16) - 0.5) * 0.7;
      const rise = Math.max(0, -z - 10) * 0.075;
      const amb = this._arr(this._blur, x) + hills * smooth(2, 16, d) + rise + (n2(x * 0.7, z * 0.7) - 0.5) * 0.12;
      return p + (amb - p) * b + this._bump(x, z, d, p);
    }
    const d = z - STRIP;
    if (this.rough) { const t = smooth(0.3, 2.2, d) * this.rough; p = p + (this._arr(this._blurN, x) - p) * t; } // kutu gibi dik kesit yerine şev
    // yüksek setlerin ön yüzü: sırt çizgisi x boyunca girintili çıkıntılı (çıkıntı/oyuk), yüzde erozyon olukları
    const kb = this.rough ? this.rough * smooth(0.9, 1.8, p - this._arr(this._minW, x)) : 0;
    const b = smooth(0, 2.2 * (1 + kb * (0.9 * this.n2(x * 0.33 + 21, 4.2) - 0.42)), d);
    // basamak önünde dik duvar yerine yamaç (sert dikey ek yeri olmasın). (Gürültü terimi önceden yorumun içinde kalmıştı: ön yamaç dümdüzdü.)
    const front = Math.min(this._arr(this._min, x) * 0.5 + this._arr(this._blur, x) * 0.5, p + 0.35 * smooth(0, 3, d) + 9 * smooth(2.4, 3.4, d)) - d * 0.2 + (n2(x * 0.5, z * 0.8) - 0.5) * 0.18;
    const gully = kb ? (this.n(x * 1.7 + 5, z * 0.8 + 2) - 0.5) * 0.8 * kb * 4 * b * (1 - b) * Math.min(1, (p - front) / 2) : 0;
    return p + (front - p) * b + this._bump(x, z, d, p) * 0.9 + gully;
  }

  // Basamak kenarlarına kaya: dik toprak yüzleri kutu gibi görünmesin (oyun şeridinin önü ve arkası)
  dressSteps({ minH = 0.6, seed = 8, skip } = {}) {
    const r = rng(seed), edges = new Set();
    for (const s of this.segs) for (const e of [s.x0, s.x1]) edges.add(+e.toFixed(2));
    for (const e of edges) {
      if (skip && skip(e)) continue;
      const a = this.P(e - 0.06), b = this.P(e + 0.06), dh = Math.abs(a - b);
      if (dh < minH || a < -7 || b < -7) continue;
      const low = a < b ? -1 : 1; // alçak taraf
      for (const [z0, z1, k] of [[1.7, 2.9, 0.42], [-3.2, -1.75, 1], [3.2, 4.6, 0.36], [-5, -3.6, 0.8]]) { // öndekiler alçak: çocuğu örtmesin
        const zz = z0 + r() * (z1 - z0), x = e + low * (0.15 + r() * 0.35);
        const h = Math.min(1.6, dh * (0.55 + r() * 0.45)) * k;
        this.w.prop('rock', x, this.heightAt(x, zz) - h * 0.18, zz, { height: h, rotY: r() * 6.28, dark: 0.75 + r() * 0.2 });
      }
    }
  }

  // basamak kenarının şerit dışındaki girintisi (örgü ve kenar süsleri aynı çizgiyi izlesin)
  _edgeOff(e, z) { const a = smooth(STRIP, STRIP + 0.9, Math.abs(z)); return ((this.n2(e * 3.1, z * 1.3) - 0.5) * 0.26 + (this.n(e * 1.7, z * 3.7) - 0.5) * 0.08) * a; }

  // Yüksek toprak set kenarları (build'den sonra): üst kenarda sarkan çimli toprak dudağı, yüzden sarkan kökler,
  // yüze gömülü kaya çıkıntıları. Düz tepeli masa / kesilmiş kutu silueti kırılır. Oyun şeridinde çocuğun tırmandığı
  // bant (z ≈ -0.6..1.25) temiz kalır: dudak orada incelir, kök ve kaya oraya konmaz.
  dressBanks({ minH = 1.0, seed = 41, skip } = {}) {
    const r = rng(seed), edges = new Set(), w = this.w, n = this.n, n2 = this.n2;
    for (const s of this.segs) for (const e of [s.x0, s.x1]) edges.add(+e.toFixed(2));
    const lipG = [], rootG = [];
    // dudak şeridi: örnekler boyunca (taban noktası, dışa yön, çıkıntı, kalınlık, sarkma) bir enine kesit süpürülür
    const lip = (S) => {
      const pos = [], col = [], idx = [], uvs = [];
      for (const q of S) {
        const { bx, by, bz, ox, oz, pr, th, sag, c } = q;
        const P4 = [[-0.3, 0.015], [pr, -sag], [pr * 0.7, -sag - th], [-0.04, -sag - th * 1.6 - 0.05]];
        for (const [o, dy] of P4) { const px = bx + ox * o, pz = bz + oz * o, py = by + dy; pos.push(px, py, pz); col.push(c * 0.9, c * 0.85, c * 0.75); uvs.push((px + pz) / 2.6, py / 2.6); }
      }
      if (S.length < 2) return;
      const t = [S[1].bx - S[0].bx, S[1].bz - S[0].bz], up = S[0].ox * t[1] - S[0].oz * t[0]; // (dış × ilerleme).y
      for (let i = 1; i < S.length; i++) { const o = (i - 1) * 4, q = i * 4;
        for (let k = 0; k < 3; k++) { const A = o + k, B = o + k + 1, C = q + k, D = q + k + 1; if (up > 0) idx.push(A, C, B, B, C, D); else idx.push(A, B, C, B, D, C); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); lipG.push(g); // uv: normal haritası türevleri için (sıfır uv → NaN, siyah blok)
    };
    // kök: (x,y,z)'den sarkan, dışa (ox,oz) hafif kıvrılan ince kök; yarısında yan filiz
    const root = (x, y, z, ox, oz, L, i) => {
      const bend = (r() - 0.3) * 0.25, pts = [];
      for (let k = 0; k <= 5; k++) { const t = k / 5, o = Math.sin(t * 2.4) * 0.08 + bend * t * t, side = Math.sin(t * 5 + i) * 0.04; pts.push(new THREE.Vector3(x + ox * o + oz * side, y - L * t, z + oz * o + ox * side)); }
      rootG.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.012 + r() * 0.022, 4, false));
      if (r() < 0.5) { const p0 = pts[2 + Math.floor(r() * 2)];
        rootG.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, p0.clone().add(new THREE.Vector3(ox * 0.06, -0.12, oz * 0.06)), p0.clone().add(new THREE.Vector3(ox * 0.04 + (r() - 0.5) * 0.2 * oz, -0.3, oz * 0.04 + (r() - 0.5) * 0.2 * ox))]), 4, 0.008, 3, false)); }
    };
    // ---- 1) basamak yüzleri (x = sabit kenar), z boyunca ----
    const zones = [[-3.3, -0.7], [1.4, 3.3]], pickZ = () => { const [a, b] = r() < 0.55 ? zones[0] : zones[1]; return a + r() * (b - a); };
    for (const e of edges) {
      if (skip && skip(e)) continue;
      const a = this.P(e - 0.06), b = this.P(e + 0.06), dh = Math.abs(a - b);
      if (dh < minH || a < -7 || b < -7) continue;
      const low = a < b ? -1 : 1; // alçak taraf yönü
      const fx = z => e + this._edgeOff(e, z);
      const topY = z => this.heightAt(e - low * 0.35, z), baseY = z => this.heightAt(e + low * 0.6, z);
      const S = [];
      for (let z = -3.6; z <= 3.61; z += 0.15) {
        const on = smooth(0.35, 0.9, topY(z) - baseY(z));
        const clean = 1 - smooth(-0.9, -0.6, z) * (1 - smooth(1.2, 1.5, z)); // çocuğun tırmandığı bantta ince
        S.push({ bx: fx(z), by: topY(z), bz: z, ox: low, oz: 0,
          pr: on * (0.07 + 0.26 * n2(e * 2.3 + 5, z * 1.7) + 0.08 * n(e * 5.1, z * 4.3)) * (0.25 + 0.75 * clean),
          th: on * (0.1 + 0.3 * n(e * 1.9 + 2, z * 2.2)) * (0.4 + 0.6 * clean), sag: 0.05 + 0.06 * n2(e + 3, z * 3.1), c: 0.55 + 0.25 * n(e * 7 + z * 3, z * 5) });
      }
      lip(S);
      for (let i = 0, nr = Math.round(5 + dh * 4); i < nr; i++) {
        const z = pickZ(), ty = topY(z) - 0.08, hh = Math.max(0.3, ty - baseY(z) - 0.1);
        root(fx(z) + low * (0.02 + r() * 0.06), ty, z, low, 0, Math.min(hh, 0.35 + r() * (0.25 + dh * 0.3)), i);
      }
      for (let i = 0, nk = Math.round(1 + dh * 1.3); i < nk; i++) { // yüze gömülü kaya çıkıntıları
        const z = pickZ(), y0 = baseY(z), y1 = topY(z); if (y1 - y0 < 0.6) continue;
        const h = 0.3 + r() * 0.35, y = y0 + 0.15 + r() * Math.max(0, y1 - y0 - h - 0.35);
        w.prop('rock', fx(z) + low * (0.02 + r() * 0.08), y, z, { height: h, rotY: r() * 6.28, dark: 0.6 + r() * 0.2 });
      }
    }
    // ---- 2) yüksek setlerin kameraya bakan üst kenarı (x boyunca): düz masa çizgisi yerine çimli toprak saçağı,
    //         ön yamaçtan sarkan kökler ve sırtta yarı gömülü taşlar ----
    const runs = []; let ra = null;
    for (let x = this.x0; x <= this.x1 + 0.25; x += 0.25) {
      const p = this.P(x), hi = x <= this.x1 && p > -7 && p - this._arr(this._minW, x) >= minH && !(skip && skip(x));
      if (hi && ra === null) ra = x; else if (!hi && ra !== null) { if (x - ra > 2) runs.push([ra, x - 0.25]); ra = null; }
    }
    const z0 = STRIP + 0.02;
    for (const [xa, xb] of runs) {
      const S = [];
      for (let x = xa + 0.06; x <= xb - 0.05; x += 0.15) {
        const end = smooth(0, 0.6, Math.min(x - xa, xb - x)), y = this.heightAt(x, z0);
        const drop = y - this.heightAt(x, z0 + 1.2); // ön yamaç ne kadar dik
        const on = end * smooth(0.15, 0.6, drop);
        S.push({ bx: x, by: y + on * Math.max(0, n(x * 1.7 + 3, 7.1) - 0.45) * 0.22, bz: z0, ox: 0, oz: 1,
          pr: on * (0.1 + 0.32 * n2(x * 0.9 + 11, 2.3) + 0.1 * n(x * 3.7, 5.5)), th: on * (0.12 + 0.25 * n(x * 1.3 + 8, 1.9)),
          sag: 0.03 + 0.08 * n2(x * 2.1, 9.4), c: 0.5 + 0.28 * n(x * 2.9, 3.3) });
      }
      lip(S);
      for (let x = xa + 0.4; x < xb - 0.4; x += 0.35 + r() * 0.6) {
        const y = this.heightAt(x, z0) - 0.06, drop = y - this.heightAt(x, z0 + 1.2); if (drop < 0.3) continue;
        root(x + (r() - 0.5) * 0.1, y, z0 + 0.12 + r() * 0.2, 0, 1, Math.min(drop * 0.9, 0.3 + r() * 0.9), Math.floor(x * 7));
      }
      for (let x = xa + 0.8 + r(); x < xb - 0.6; x += 1.4 + r() * 2.2) { // sırtta ve ön yamaçta taşlar
        const zz = z0 + 0.25 + r() * 1.3, h = 0.22 + r() * 0.4;
        w.prop('rock', x, this.heightAt(x, zz) - h * 0.3, zz, { height: h, rotY: r() * 6.28, dark: 0.55 + r() * 0.25 });
      }
    }
    if (lipG.length) { const m = new THREE.Mesh(mergeGeometries(lipG), this.mesh.material); m.receiveShadow = true; m.castShadow = true; w.scene.add(m); }
    if (rootG.length) {
      const m = new THREE.Mesh(mergeGeometries(rootG), new THREE.MeshStandardMaterial({ color: 0x3a2e23, roughness: 0.95 }));
      m.receiveShadow = true; m.castShadow = false; w.scene.add(m);
    }
  }

  // Kafes örgüsü: x örnekleri basamak kenarlarına hizalı (görsel kenar = çarpışma kenarı)
  // color: dokunun temel rengi; tint/rockTint/grassTint: köşe rengi çarpanları (1 civarı)
  build({ zFront = 6, zBack = -80, color = '#5a5544', tint = '#ffffff', rockTint = '#d4d4d8', grassTint = '#dcf2b4', texSize = 512, rep = 2.6 } = {}) {
    if (!this._blur) this._prep();
    const xsSet = new Set();
    for (let x = this.x0; x <= this.x1; x += 0.25) xsSet.add(+x.toFixed(3));
    for (const s of this.segs) for (const e of [s.x0, s.x1]) for (const dx of [-0.012, 0.012]) xsSet.add(+(e + dx).toFixed(3));
    const edgeL = [...new Set(this.segs.flatMap(s => [s.x0, s.x1]))];
    // basamak kenarına çok yakın ızgara sütunlarını at: kenar sütunları önde girintili çıkıntılı kaydırılabilsin (katlanma olmasın)
    for (const x of [...xsSet]) if (edgeL.some(e => Math.abs(x - e) > 0.02 && Math.abs(x - e) < 0.2)) xsSet.delete(x);
    const xs = [...xsSet].filter(x => x >= this.x0 && x <= this.x1).sort((a, b) => a - b);
    const edgeOf = x => { for (const e of edgeL) if (Math.abs(x - e) < 0.02) return e; return null; };
    const zs = [];
    for (let z = zFront; z > 2.4; z -= 0.6) zs.push(z);
    for (let z = 2.4; z >= -3.0; z -= 0.3) zs.push(+z.toFixed(2));
    for (let z = -3.5, st = 0.6; z > zBack; z -= st, st *= 1.12) zs.push(z);
    zs.push(zBack);
    const NX = xs.length, NZ = zs.length;
    const pos = new Float32Array(NX * (NZ + 1) * 3), uv = new Float32Array(NX * (NZ + 1) * 2), col = new Float32Array(NX * (NZ + 1) * 3);
    const c0 = new THREE.Color(tint), cR = new THREE.Color(rockTint), cG = new THREE.Color(grassTint), tmp = new THREE.Color();
    const n = this.n;
    let k = 0;
    const put = (x, y, z) => {
      // basamak kenarı oyun şeridinin önünde/arkasında cetvel gibi düz bir dikey çizgi olmasın: kayalık girinti
      const e = edgeOf(x);
      if (e !== null) x += this._edgeOff(e, z);
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
      uv[k * 2] = (x + y * 0.5) / rep; uv[k * 2 + 1] = (z + y) / rep;
      k++;
    };
    // ilk satır: ön kenar eteği (kamera altında boşluk görünmesin)
    for (let i = 0; i < NX; i++) put(xs[i], this.heightAt(xs[i], zFront) - 8, zFront + 0.4);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) put(xs[i], this.heightAt(xs[i], zs[j]), zs[j]);
    const idx = [];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX - 1; i++) {
      const a = j * NX + i, b = a + 1, c = (j + 1) * NX + i, d = c + 1;
      // z azalan sırada → üst yüz yukarı baksın
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // renk: dik yüzler kaya, düzlükler yaprak/ot karışımı
    const nrm = g.attributes.normal.array;
    for (let v = 0; v < NX * (NZ + 1); v++) {
      const x = pos[v * 3], z = pos[v * 3 + 2], ny = Math.abs(nrm[v * 3 + 1]);
      const steep = 1 - smooth(0.45, 0.85, ny);
      const gr = smooth(0.45, 0.75, n(x * 0.35 + 50, z * 0.35)) * (1 - steep);
      tmp.copy(c0).lerp(cG, gr * 0.85).lerp(cR, steep * 0.9);
      const v2 = 0.85 + n(x * 1.3, z * 1.3) * 0.3;
      col[v * 3] = tmp.r * v2; col[v * 3 + 1] = tmp.g * v2; col[v * 3 + 2] = tmp.b * v2;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // gerçek orman toprağı (çakıl, kök, yaprak) — renk/normal/pürüzlülük; yoksa prosedürel doku
    const P = pbrTex('dirt');
    const tex = P ? P.d : makeTexture('forest', { color, size: texSize });
    const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: P ? 1 : 0.97, metalness: 0 });
    if (P) { m.color.copy(pbrTint('dirt', color, 0.9)); m.normalMap = P.n; m.normalScale.set(1.3, 1.3); m.roughnessMap = P.a; m.aoMap = P.a; m.aoMapIntensity = 0.9; }
    // üç yönlü doku: dik basamak/yamaç yüzlerinde doku uzayıp çizgi çizgi görünmesin
    m.onBeforeCompile = sh => {
      sh.uniforms.triRep = { value: 1 / rep };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriP; varying vec3 vTriN;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTriP = (modelMatrix * vec4(transformed, 1.0)).xyz; vTriN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriP; varying vec3 vTriN; uniform float triRep;')
        .replace('#include <map_fragment>', `
          vec3 tbw = pow(abs(normalize(vTriN)), vec3(4.0)); tbw /= (tbw.x + tbw.y + tbw.z);
          vec4 tX = texture2D(map, vec2(vTriP.z, vTriP.y) * triRep);
          vec4 tY = texture2D(map, vec2(vTriP.x, vTriP.z) * triRep);
          vec4 tZ = texture2D(map, vec2(vTriP.x, vTriP.y) * triRep);
          diffuseColor *= tX * tbw.x + tY * tbw.y + tZ * tbw.z;`);
    };
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true; mesh.castShadow = false;
    this.w.scene.add(mesh); this.mesh = mesh;
    return mesh;
  }
}

// ---------------- Ot tutamları (çapraz düzlemler, rüzgârda salınır) ----------------
let _grassTex = null;
function grassTex() {
  if (_grassTex) return _grassTex;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'); const r = rng(9);
  for (let i = 0; i < 46; i++) {
    const bx = S * (0.15 + r() * 0.7), h = S * (0.35 + r() * 0.62), lean = (r() - 0.5) * S * 0.5, wdt = 1.5 + r() * 3;
    const L = 60 + r() * 70 | 0;
    x.fillStyle = `rgb(${L * 0.85 | 0},${L | 0},${L * 0.55 | 0})`;
    x.beginPath(); x.moveTo(bx - wdt, S); x.quadraticCurveTo(bx + lean * 0.3, S - h * 0.6, bx + lean, S - h); x.quadraticCurveTo(bx + lean * 0.3 + wdt * 0.3, S - h * 0.6, bx + wdt, S); x.fill();
  }
  _grassTex = new THREE.CanvasTexture(c); _grassTex.colorSpace = THREE.SRGBColorSpace;
  return _grassTex;
}

export function grass(w, T, { x0, x1, count = 1400, z = [-4, 3.5], h = [0.18, 0.55], seed = 3, color = 0xffffff, skip, avoidStrip = 0 } = {}) {
  const r = rng(seed), tint = new THREE.Color(color);
  const geo = new THREE.BufferGeometry();
  // iki çapraz düzlem
  const P = [], U = [], I = [];
  for (const a of [0.35, 0.35 + Math.PI / 2]) {
    const cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5, b = P.length / 3;
    P.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz); U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
  geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: grassTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, color: 0xffffff });
  m.onBeforeCompile = sh => {
    sh.uniforms.time = shared.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 gw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(time * 1.7 + gw.x * 0.9 + gw.z * 0.5) * 0.10 + sin(time * 3.1 + gw.x * 2.3) * 0.04;
        transformed.x += sway * uv.y * uv.y;`);
  };
  // normalleri yukarı çevir: ot gövdesi yandan değil, gökyüzünden aydınlansın
  const nn = geo.attributes.normal.array; for (let i = 0; i < nn.length; i += 3) { nn[i] = 0; nn[i + 1] = 1; nn[i + 2] = 0; }
  const mesh = new THREE.InstancedMesh(geo, m, count);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), cc = new THREE.Color();
  let n = 0;
  for (let i = 0; i < count * 3 && n < count; i++) {
    const x = x0 + r() * (x1 - x0), zz = z[0] + r() * (z[1] - z[0]);
    if (skip && skip(x, zz)) continue;
    if (avoidStrip && Math.abs(zz) < avoidStrip) continue;
    const y = T.heightAt(x, zz);
    // dik yamaçlara koyma
    const dy = Math.abs(T.heightAt(x + 0.2, zz) - T.heightAt(x - 0.2, zz)) + Math.abs(T.heightAt(x, zz + 0.2) - T.heightAt(x, zz - 0.2));
    if (dy > 0.25) continue;
    const hh = h[0] + r() * (h[1] - h[0]);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
    s.set(hh * (0.9 + r() * 0.8), hh, hh * (0.9 + r() * 0.8));
    p.set(x, y - 0.02, zz);
    M.compose(p, q, s); mesh.setMatrixAt(n, M);
    cc.setHSL(0.13 + r() * 0.1, 0.2 + r() * 0.2, 0.55 + r() * 0.25).multiply(tint); mesh.setColorAt(n, cc);
    n++;
  }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false;
  w.scene.add(mesh);
  return mesh;
}

// ---------------- Çakıl ve taşlar ----------------
export function stones(w, T, { x0, x1, count = 400, z = [-5, 4], size = [0.04, 0.22], seed = 4, avoidStrip = 0.7, color = 0x56544e } = {}) {
  const r = rng(seed);
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true });
  const mesh = new THREE.InstancedMesh(geo, m, count);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler(), cc = new THREE.Color();
  let n = 0;
  for (let i = 0; i < count * 3 && n < count; i++) {
    const x = x0 + r() * (x1 - x0), zz = z[0] + r() * (z[1] - z[0]);
    if (Math.abs(zz) < avoidStrip) continue;
    const sz = size[0] + Math.pow(r(), 2.5) * (size[1] - size[0]);
    e.set(r() * 6, r() * 6, r() * 6); q.setFromEuler(e);
    s.set(sz * (1 + r() * 0.6), sz * (0.5 + r() * 0.4), sz * (1 + r() * 0.5));
    p.set(x, T.heightAt(x, zz) + sz * 0.1, zz);
    M.compose(p, q, s); mesh.setMatrixAt(n, M);
    cc.setScalar(0.7 + r() * 0.5); mesh.setColorAt(n, cc);
    n++;
  }
  mesh.count = n; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  w.scene.add(mesh);
  return mesh;
}

// ---------------- Devrik ağaç kütüğü (çarpışma kutusu ayrı verilir) ----------------
export function log(w, x, y, { r = 0.38, len = 3.2, z = -0.4, rotY = 0.12, color = '#5a4a3a' } = {}) {
  const g = new THREE.Group();
  const PB = pbrTex('bark');
  const bark = PB ? PB.d : makeTexture('bark', { color });
  const rp = t => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(2, len / 1.2); return c; };
  const bm = new THREE.MeshStandardMaterial({ map: rp(bark), roughness: PB ? 1 : 0.95 });
  if (PB) { bm.color.copy(pbrTint('bark', color, 0.8)); bm.normalMap = rp(PB.n); bm.normalScale.set(1.4, 1.4); bm.roughnessMap = rp(PB.a); }
  const ring = makeTexture('hayend', { color: '#6b5a44' });
  const em = new THREE.MeshStandardMaterial({ map: ring, roughness: 0.9, color: 0xb9a080 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, len, 14, 1, true), bm);
  body.rotation.x = Math.PI / 2; g.add(body);
  for (const sgn of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(r * (sgn > 0 ? 0.92 : 1), 14), em);
    cap.position.z = sgn * len / 2; if (sgn < 0) cap.rotation.y = Math.PI; g.add(cap);
  }
  // kırık dal güdükleri
  for (const [a, zz, l] of [[0.6, -0.5, 0.5], [2.4, 0.6, 0.35], [-0.9, 1.1, 0.4]]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.07, l, 6), bm);
    st.position.set(Math.cos(a) * r, Math.sin(a) * r, zz); st.rotation.z = a - Math.PI / 2; st.translateY(l / 2); g.add(st);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, y + r * 0.96, z); g.rotation.y = rotY;
  w.scene.add(g);
  return g;
}

// ---------------- Yuvarlak saman balyası ----------------
export function hayBale(w, x, y, wd, h, { z = 0, len = 1.3 } = {}) {
  const g = new THREE.Group();
  const side = makeTexture('hay', { color: '#7a6a48' }), end = makeTexture('hayend', { color: '#7a6a48' });
  const sm = new THREE.MeshStandardMaterial({ map: side, roughness: 1 });
  const em = new THREE.MeshStandardMaterial({ map: end, roughness: 1 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, len, 20, 1, true), sm);
  body.rotation.x = Math.PI / 2; g.add(body);
  for (const sgn of [-1, 1]) { const c = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), em); c.position.z = sgn * len / 2; if (sgn < 0) c.rotation.y = Math.PI; g.add(c); }
  g.scale.set(wd, h, 1);
  g.position.set(x + wd / 2, y + h / 2, z);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  w.scene.add(g);
  return g;
}
