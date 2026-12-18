// Gerçek (fotoğraf tabanlı) PBR dokular — Poly Haven, CC0.
// Her set: renk (_d), normal (_n, OpenGL), ARM (_a: R=ortam gölgesi, G=pürüzlülük, B=metal).
// Malzeme rengi, dokunun ortalama rengini seviyenin istediği renge çeker (doku kendi desenini korur).
import * as THREE from 'three';
import { markShared } from './textures.js';

const BASE = './assets/tex/';
// tile: dokunun bir tekrarının dünya ölçüsü (metre)
export const PBR_SETS = {
  brick: { tile: 1.8, avg: [0.1483, 0.092, 0.0753] },
  concrete: { tile: 3.2, avg: [0.2512, 0.2296, 0.1895] },
  metal: { tile: 2.4, avg: [0.1853, 0.1565, 0.0916], metal: 0.55 },
  wood: { tile: 1.6, avg: [0.0804, 0.0571, 0.0434] },
  crate: { tile: 1.0, avg: [0.122, 0.0908, 0.0631] },
  plaster: { tile: 3.0, avg: [0.2641, 0.241, 0.1786] },
  dirt: { tile: 3.0, avg: [0.1456, 0.1025, 0.0579] },
  forest: { tile: 3.0, avg: [0.0372, 0.0188, 0.0065] },
  bark: { tile: 2.0, avg: [0.1191, 0.0972, 0.0573] },
  roof: { tile: 2.0, avg: [0.283, 0.2411, 0.1823] },
  snow: { tile: 4.0, avg: [0.3783, 0.3779, 0.388] },
};

const TEX = {};
let maxAniso = 4;
export function setMaxAnisotropy(n) { maxAniso = Math.min(8, n || 4); for (const k in TEX) for (const t of Object.values(TEX[k])) t.anisotropy = maxAniso; }

export function pbrJobs() { return Object.keys(PBR_SETS); }
export async function loadPBR(kind) {
  const L = new THREE.TextureLoader();
  const ld = async (suf, srgb) => {
    const t = await L.loadAsync(BASE + kind + suf + '.jpg');
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return markShared(t); // bölümler arasında paylaşılır: World.dispose() serbest bırakmaz
  };
  const [d, n, a] = await Promise.all([ld('_d', true), ld('_n', false), ld('_a', false)]);
  TEX[kind] = { d, n, a };
}
export const hasPBR = kind => !!TEX[kind];
export const pbrTex = kind => TEX[kind] || null;
// istenen (sRGB) rengi verecek çarpan: doku ortalaması bu renge çekilir
export function pbrTint(kind, color, k = 0.85) {
  const S = PBR_SETS[kind]; _c.set(color); const cl = v => Math.max(0.12, Math.min(5, v));
  return new THREE.Color(cl(1 + (_c.r / S.avg[0] - 1) * k), cl(1 + (_c.g / S.avg[1] - 1) * k), cl(1 + (_c.b / S.avg[2] - 1) * k));
}
export const pbrTile = kind => PBR_SETS[kind]?.tile ?? 2;

const _c = new THREE.Color();
// rep: dünya UV'si kullanılmayan (0..1 UV'li) geometriler için tekrar sayısı
export function pbrMaterial(kind, color, rep = [1, 1], o = {}) {
  const T = TEX[kind], S = PBR_SETS[kind];
  if (!T) return null;
  const tx = (t) => { if (rep[0] === 1 && rep[1] === 1) return t; const c = t.clone(); c.repeat.set(rep[0], rep[1]); c.needsUpdate = true; return c; };
  const map = tx(T.d), nrm = tx(T.n), arm = tx(T.a);
  _c.set(color ?? '#808080'); // doğrusal (çalışma) uzayı
  const k = o.tintAmt ?? 0.85, cl = v => Math.max(0.12, Math.min(4, v));
  const tint = new THREE.Color(
    cl(1 + (_c.r / S.avg[0] - 1) * k), cl(1 + (_c.g / S.avg[1] - 1) * k), cl(1 + (_c.b / S.avg[2] - 1) * k));
  const m = new THREE.MeshStandardMaterial({
    map, color: tint, normalMap: nrm, normalScale: new THREE.Vector2(o.normal ?? 1.15, o.normal ?? 1.15),
    aoMap: arm, aoMapIntensity: 0.85, roughnessMap: arm, roughness: 1.0,
    metalnessMap: S.metal ? arm : null, metalness: S.metal ?? 0,
  });
  m.userData.pbr = kind;
  return m;
}

// Kutu benzeri geometriye dünya ölçekli UV (yüzün baktığı eksene göre izdüşüm): bitişik bloklarda
// doku hizalı devam eder, derin yan yüzlerde uzamaz. off: meshin dünya konumu.
export function worldUV(geo, tile, off = { x: 0, y: 0, z: 0 }) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  const s = 1 / tile;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + off.x, y = p.getY(i) + off.y, z = p.getZ(i) + off.z;
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = z * Math.sign(n.getX(i) || 1); v = y; }
    else if (ay >= az) { u = x; v = z; }
    else { u = x * Math.sign(n.getZ(i) || 1); v = y; }
    uv.setXY(i, u * s, v * s);
  }
  uv.needsUpdate = true;
  return geo;
}
