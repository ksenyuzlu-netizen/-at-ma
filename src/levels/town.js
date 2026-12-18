// BÖLÜM II — Kasaba. Gölgeyle ilk bulmacalar: kalp atışıyla yanıp sönen sokak lambaları, ışığı
// kutuyla kapatmak. Gri insanların erzak kuyruğu: ışık üstündeyken kıpırdama. Kalabalıkta bir adam
// başını çevirip çocuğa bakar: fotoğraftaki şapka onda. Sonra çatılardan fabrikaya.
import * as THREE from 'three';
import { Hunter, Worker } from '../entities/creatures.js';
import { Crate, Lever, Door } from '../entities/objects.js';
import { factoryHorizon, photo, cpTrigger, wall, after, when, rng } from './kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { worldUV, pbrTile, hasPBR } from '../engine/pbr.js';

// Yumuşak ışık lekesi dokusu (pencere ışığı duvara sızar, kapı lambası)
function spillTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Ev modellerinin kendi pencereleri ve kapısı, yüksekliğe oranlı yerel koordinatta (model taban ortası = 0):
// [merkez x, merkez y, genişlik, yükseklik, camın z'si]. Modelin önden dik izdüşümünden ölçüldü.
const HOUSE = {
  house: { panes: 3, door: [0.077, 0.271, 0.129], // tuğla, panjurlu, 2x3 bölmeli
    wins: [[-0.079, 0.634, 0.075, 0.144, 0.131], [0.079, 0.634, 0.075, 0.144, 0.131], [-0.079, 0.417, 0.075, 0.146, 0.131], [0.079, 0.417, 0.075, 0.146, 0.131], [-0.079, 0.193, 0.075, 0.156, 0.131]] },
  house2: { panes: 2, door: [0.1, 0.31, 0.141], // sıvalı, sürgülü pencereler + cumba
    wins: [[-0.0997, 0.523, 0.081, 0.151, 0.155], [0.09, 0.523, 0.08, 0.15, 0.155], [-0.0953, 0.228, 0.08, 0.153, 0.214]] },
};

// Yanan pencere: sıcak, ortası parlak cam, kayıtlar (kasa/kayıt çıtaları) ve yanlarda perde gölgesi
function winTex(rows) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 52, 4, 32, 48, 60); gr.addColorStop(0, '#ffe0a0'); gr.addColorStop(0.6, '#f0a850'); gr.addColorStop(1, '#a8642a');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 96);
  g.fillStyle = 'rgba(60,25,10,0.45)'; g.fillRect(3, 3, 9, 90); g.fillRect(52, 3, 9, 90); // perdeler
  g.fillStyle = '#2a1c12'; g.fillRect(0, 0, 64, 3); g.fillRect(0, 93, 64, 3); g.fillRect(0, 0, 3, 96); g.fillRect(61, 0, 3, 96); g.fillRect(30, 0, 4, 96);
  for (let i = 1; i < rows; i++) g.fillRect(0, Math.round(i * 96 / rows) - 2, 64, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Eskitme: aşağıdan yükselen nem lekesi, saçaktan inen akıntı izleri ve yer yer kir; dünya konumuna göre
// (her ev farklı kirlenir). Ev malzemesi örnek başına zaten kopyalanmış durumda.
function grime(holder) {
  holder.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGw;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvGw = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vGw;
float gH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gH(i), gH(i + vec2(1.0, 0.0)), f.x), mix(gH(i + vec2(0.0, 1.0)), gH(i + vec2(1.0, 1.0)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
  float gStreak = smoothstep(0.55, 0.95, gN(vec2(vGw.x * 3.1, vGw.y * 0.22 + gH(vec2(floor(vGw.x * 3.1), 3.0)) * 9.0)));
  float gDamp = 1.0 - smoothstep(0.0, 1.5 + gN(vec2(vGw.x * 0.9, 1.0)) * 1.2, vGw.y);
  float gBlot = gN(vGw.xy * 0.7 + vGw.z * 0.3);
  float gK = 1.0 - 0.32 * gStreak - 0.38 * gDamp - 0.18 * gBlot;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.0, 0.95, 0.86), 0.3) * gK;`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= gK;');
    };
    m.customProgramCacheKey = () => 'townGrime';
    m.needsUpdate = true;
  });
}

const STREET = '#77746d';
const FAC = { x: 232, z: -58, scale: 1.35 }; // ufuktaki fabrika: kasabanın bittiği yerin ardında, son çekimde açıkça görünsün
let fatherSeen = false; // ölüp kuyruğa dönünce baba sahnesi uzun haliyle tekrar oynamaz

export const TOWN = {
  id: 'town',
  env: {
    fog: 0x252a30, fogDensity: 0.028, bg: 0x12161a, hemi: 0.85, sky: 0x8a96a6, ground: 0x2a2a2c, moon: 1.5, moonColor: 0xb0bccf, fill: 2.2,
    moonDir: [-0.7, 0.85, -0.45],
    sky_gradient: [[0, '#08090b'], [0.55, '#1b2026'], [1, '#3a3f45']],
    grade: { exposure: 1.12, bloom: 0.7, desat: 0.5, lift: [0.025, 0.028, 0.03], tint: [1.0, 0.99, 0.96], vignette: 0.62, grain: 0.055, contrast: 1.1 },
    particles: [['rain', 700, { opacity: 0.4, wind: 0.2 }], ['dust', 80]],
    coldBreath: { wind: 0.25 },
    fogLayers: [{ y: 1.2, z: -8, opacity: 0.16, h: 6, color: 0x39424c }, { y: 7.5, z: -5.2, opacity: 0.38, h: 8, color: 0x5a6572 }, { y: 6, z: -26, opacity: 0.22, h: 14, color: 0x313a44 }],
    ambience: 'town', space: 'street', ambParams: { rain: 0.55, pulse: 0.7, pulseRate: 0.7, crowd: 0.2 }, surface: 'concrete',
  },
  checkpoints: [{ x: 2, y: 0 }, { x: 39, y: 0 }, { x: 63, y: 0 }, { x: 111, y: 0 }, { x: 150, y: 4.2 }],
  build(w, cp, game) {
    const f = w.flags;
    w.killY = -8;
    const R = rng(21);
    const PULSE = 0.7;
    f.lamps = [];
    const townLamp = (x, y, o = {}) => {
      const L = w.light({ x, y, dir: -Math.PI / 2, angle: 0.42, range: y + 1.5, kind: 'lamp', color: 0xffd9a0, intensity: 34, pulse: 0.12, pulseRate: PULSE, volume: 0.28, glowSize: 0.55, ...o });
      L.coneIntensity = 0.28; L.shadowNear = 0.5; f.lamps.push(L); return L; // fenerin kendi gövdesi lekesini gölgelemesin
    };
    // Sokak lambası: ışık, parıltı ve koni fenerin camında (direğin üstünde, aynı z'de; önceden 1.1 m öndeydi),
    // fener camı ışıkla birlikte yanar. Model: cam y ≈ 0.76–0.88·h, şapka altı ≈ 0.87·h.
    const lanternGeo = new THREE.CylinderGeometry(0.142, 0.106, 0.3, 10, 1, true);
    const streetLamp = (x, z, h, o = {}) => {
      w.prop('streetlamp', x, 0, z, { height: h });
      const s = h / 2.95, L = townLamp(x, 2.55 * s, { z, glowSize: 0.42 * s, ...o });
      const gm = new THREE.Mesh(lanternGeo, new THREE.MeshBasicMaterial({ color: 0xffd49a, transparent: true, opacity: 0.9, fog: true, side: THREE.DoubleSide, depthWrite: false }));
      gm.position.set(x, 2.41 * s, z); gm.scale.setScalar(s); gm.renderOrder = 5; w.scene.add(gm); L.glass = gm;
      return L;
    };

    // ---------------- Zemin + cepheler ----------------
    // ön kenar kameraya yakın: zeminin kesit yüzü (siyah bant) telefon kadrajının altına düşmesin
    w.ground(-40, 215, 0, { mat: 'concrete', tex: 'concrete', color: STREET, front: 5.6 }); // sokak duvarın ötesinde de sürer (bölüm başında boşluk görünmesin)
    wall(w, -11.5);
    // Pencereler evlerin KENDİ pencerelerine oturur (modelin önden dik izdüşümünden ölçüldü, yüksekliğe oranlı).
    // Önceden cephelerden bağımsız sabit bir ızgaraydı: camlar duvar kenarından, kornişlerin üstünden taşıyordu.
    const winMatA = new THREE.MeshBasicMaterial({ map: winTex(3), transparent: true, opacity: 0.85, fog: true, depthWrite: false });
    const winMatB = new THREE.MeshBasicMaterial({ map: winTex(2), transparent: true, opacity: 0.85, fog: true, depthWrite: false });
    f.winMats = [winMatA, winMatB];
    const winsA = [], winsB = [], spills = [], bulbs = [], far = [];
    // yerel (x, y, z) × yükseklik → dünya; ev hafif döndürülmüşse pencere de onunla döner
    const toWorld = (hx, hz, h, ry, lx, ly, lz) => [hx + (lx * Math.cos(ry) + lz * Math.sin(ry)) * h, ly * h, hz + (-lx * Math.sin(ry) + lz * Math.cos(ry)) * h];
    // eskimiş, kirli cepheler (bembeyaz değil); kendi ışığı eskisinin yarısından az (tuğla ev koyu dokulu: biraz daha fazla)
    const aged = { house: { tint: 0xb4aa9c, dark: 0.66, glowI: 1.0 }, house2: { tint: 0xa79f92, dark: 0.6, glowI: 0.55 } };
    // bitişik nizam: evler arasında yalnızca dar, karanlık ara sokaklar (önceden 3–5 m'lik boşluklar kapkara kalıyordu)
    for (let cx = -38; cx < 215;) {
      const tall = 7 + R() * 5, name = R() < 0.5 ? 'house' : 'house2', z = -5.5 - R() * 1.2, ry = (R() - 0.5) * 0.1;
      const hw = (name === 'house' ? 0.39 : 0.45) * tall, x = cx + hw / 2; cx += hw + 0.4 + R() * 1.6;
      // kendi ışığı yok denecek kadar az (sokaktan parlak "plastik ev" olmasın); ay ve sokak ışığı aydınlatır
      const hp = w.prop(name, x, 0, z, { height: tall, rotY: ry, glow: 0x4a5462, ...aged[name] });
      grime(hp);
      const H = HOUSE[name];
      for (const [lx, ly, ww, hh, lz] of H.wins) {
        if (R() >= 0.36) continue; // çoğu karanlık: modelin kendi camı görünür
        const p = toWorld(x, z, tall, ry, lx, ly, lz + 0.004);
        (H.panes === 3 ? winsA : winsB).push([...p, ww * tall * 0.96, hh * tall * 0.96, ry]);
        spills.push([p[0], p[1] - 0.05 * tall * hh, p[2] + 0.06, ww * tall * 2.6, ry]);
      }
      if (R() < 0.45) { const [dx, dy, dz] = H.door; bulbs.push([...toWorld(x, z, tall, ry, dx, dy + 0.018, dz + 0.012), ry]); }
    }
    {
      const q = new THREE.PlaneGeometry(1, 1), d = new THREE.Object3D();
      const inst = (mat, list, fn) => { const im = new THREE.InstancedMesh(q, mat, Math.max(1, list.length)); im.count = list.length;
        list.forEach((e, i) => { fn(e); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.renderOrder = 6; w.scene.add(im); return im; };
      const place = ([x, y, z, sx, sy, ry]) => { d.position.set(x, y, z); d.rotation.set(0, ry, 0); d.scale.set(sx, sy, 1); };
      inst(winMatA, winsA, place); inst(winMatB, winsB, place);
      // pencere ışığının duvara sızması ve kapı lambaları: tek örnekli (instanced) toplu çizim
      const st = spillTex();
      const sm = new THREE.MeshBasicMaterial({ map: st, color: 0xffb060, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
      inst(sm, spills, ([x, y, z, s, ry]) => { d.position.set(x, y, z); d.rotation.set(0, ry, 0); d.scale.set(s, s * 1.1, 1); }); f.spillMat = sm;
      const bm = new THREE.MeshBasicMaterial({ map: st, color: 0xffc888, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }), pm = bm.clone(); pm.opacity = 0.07;
      inst(bm, bulbs, ([x, y, z, ry]) => { d.position.set(x, y - 0.02, z + 0.14); d.rotation.set(0, ry, 0); d.scale.set(0.24, 0.24, 1); });
      inst(pm, bulbs, ([x, y, z, ry]) => { d.position.set(x, y - 0.6, z + 0.08); d.rotation.set(0, ry, 0); d.scale.set(1.3, 1.6, 1); });
      // kapı lambasının küçük fener gövdesi
      const lg = []; for (const [x, y, z] of bulbs) { const g = new THREE.BoxGeometry(0.13, 0.2, 0.13); g.translate(x, y, z + 0.06); lg.push(g); }
      if (lg.length) w.scene.add(new THREE.Mesh(mergeGeometries(lg), new THREE.MeshStandardMaterial({ color: 0x1d1c1a, roughness: 0.6, metalness: 0.5 })));
    }
    // arka sıra: koyu siluet evler + seyrek yanan pencereler (yine modelin kendi pencerelerinde).
    // x 190'dan sonra kesilir: fabrikaya bakan son çekimde kasaba fabrikayı örtmesin.
    const winFar = new THREE.MeshBasicMaterial({ map: winTex(2), color: 0xb89060, fog: true });
    for (let x = -40; x < 190; x += 9 + R() * 4) {
      const z = -16 - R() * 4, hgt = 12 + R() * 6, name = R() < 0.5 ? 'house' : 'house2';
      w.prop(name, x, 0, z, { height: hgt, dark: 0.26, glow: 0x2a323c, glowI: 0.5, castShadow: false }); // sisin içinde seçilsin: pencereler duvarsız havada asılı durmasın
      for (const [lx, ly, ww, hh, lz] of HOUSE[name].wins) if (R() < 0.3) far.push([...toWorld(x, z, hgt, 0, lx, ly, lz + 0.004), ww * hgt * 0.9, hh * hgt * 0.9, 0]);
    }
    { const q = new THREE.PlaneGeometry(1, 1), d = new THREE.Object3D(), im = new THREE.InstancedMesh(q, winFar, Math.max(1, far.length)); im.count = far.length;
      far.forEach(([x, y, z, sx, sy], i) => { d.position.set(x, y, z); d.scale.set(sx, sy, 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); w.scene.add(im); }
    // en arkada şehir silueti: bacalar, çatılar — gökyüzü ile evler arasında düz boşluk kalmasın (fabrikanın önünde alçalır)
    { const pts = []; let px = -40; const R2 = rng(77);
      while (px < 196) { const hh = 9 + R2() * 9; pts.push([px, hh]); px += 3 + R2() * 6; pts.push([px, hh]); if (R2() < 0.3) { pts.push([px, hh + 4 + R2() * 4]); pts.push([px + 0.8, hh + 4 + R2() * 4]); px += 0.8; } }
      pts.push([px + 4, 6], [px + 12, 2.5], [260, 1]);
      w.silhouette(pts, -34, 0x171b20, { base: -2 }); }
    w.updaters.push((dt, ww) => {
      const ph = (ww.time * PULSE) % 1; const beat = Math.exp(-ph * 7) + 0.6 * (ph > 0.22 ? Math.exp(-(ph - 0.22) * 9) : 0);
      const fade = f.lampFade = 1 - Math.min(0.55, Math.max(0, (ww.boy?.x ?? 0) / 330));
      const o = (0.78 + 0.12 * Math.min(1, beat)) * fade; // şehrin nabzı yalnızca hafifçe hissedilir (bozuk lamba gibi yanıp sönmesin)
      winMatA.opacity = winMatB.opacity = o;
      if (f.spillMat) f.spillMat.opacity = o * 0.26;
      for (const L of f.lamps) if (!L.gate) L.intensity = 34 * fade;
      for (const L of f.lamps) if (L.glass) L.glass.material.opacity = 0.1 + 0.85 * Math.min(1, L.level * L.intensity / 34); // fener camı ışıkla birlikte yanar
    });
    // afişler (piktogram propaganda)
    const posterWall = (x, img, y = 1.9, z = -2.35, s = 1) => {
      w.deco(x, 2.4, z - 0.15, 3.4, 4.8, 0.3, { tex: 'brick', color: '#5a4c44' });
      w.picture(img, x, y, z + 0.02, 1.15 * s, 1.6 * s);
    };
    posterWall(4, 'poster1'); posterWall(13, 'poster2', 2.0); posterWall(70, 'poster3', 2.1); posterWall(98, 'poster1'); posterWall(126, 'poster2', 2.0);
    w.prop('kiosk', 9, 0, -1.8, { height: 2.6, dark: 0.5 });
    streetLamp(21, -1.6, 4.4, { range: 5.5 });
    factoryHorizon(w, FAC.x, FAC.z, { scale: FAC.scale, y: 0 });
    factoryLights(w, R);

    // ---------------- A: arka planda yürüyen gri insanlar ----------------
    for (let i = 0; i < 5; i++) {
      const wk = w.add(new Worker(-6 - i * 1.4, 0, { facing: 1, path: [40 + i * 0.5], speed: 0.75 }));
      wk.z = -3.0; wk.idleAnim = 'shuffle';
    }

    // ---------------- B: ızgara + nabızlı lamba (gölge zamanlaması) ----------------
    const gate1 = w.add(new Door(30, 0, { w: 0.4, h: 3.0, model: 'gate' }));
    gate1.solid.grate = true; gate1.solid.climb = false;
    w.block(26, 3.0, 8.5, 0.4, { mat: 'concrete', tex: 'brick', color: '#4d403a', depth: 1.4, front: 0.6, castShadow: false }); // sığ saçak: arkadaki cephe ay ışığı alsın, altı kara boşluk gibi görünmesin
    // Bulmaca lambası: şehrin nabzına bağlı, iki atışta bir yanar. Yanarken (≈1.3 sn) gölgeyi yakar; ikinci atışta
    // tamamen söner (≈1.5 sn karanlık), gölge altından o zaman geçer. Yakma, görünen ışıkla aynı anda başlar/biter:
    // sönmeye başlayan lamba ancak yarı parlaklığın altına inince zararsızlaşır, karanlıkta hiç yakmaz.
    const gateL = streetLamp(31.6, -0.9, 2.95, { angle: 0.28, range: 3.7, pulse: 0 });
    gateL.gate = true;
    w.updaters.push((dt, ww) => {
      const cyc = (ww.time * PULSE * 0.5) % 1; let k = 0;
      if (cyc < 0.5) {
        const ph = cyc * 2, beat = Math.exp(-ph * 7) + 0.6 * (ph > 0.22 ? Math.exp(-(ph - 0.22) * 9) : 0);
        k = (0.62 + 0.38 * Math.min(1, beat * 1.2)) * (ph > 0.86 ? Math.max(0, 1 - (ph - 0.86) / 0.14) : 1);
      }
      gateL.on = k > 0.3;
      gateL.intensity = 34 * (f.lampFade ?? 1) * Math.max(k, 0.0001);
    });
    w.add(new Lever(33.6, 0, { onPull: () => gate1.open(w) }));
    cpTrigger(w, 1, 38);

    // ---------------- C: kutuyla lamba kapatma ----------------
    const wl = w.light({ x: 47.5, y: 0.95, z: 0.1, dir: 0, angle: 0.3, range: 10, kind: 'lamp', color: 0xfff0d0, intensity: 40, volume: 0.3, glowSize: 0.5, flicker: 0.1 });
    wl.coneIntensity = 0.3;
    w.deco(47.2, 0.95, -0.1, 0.4, 0.5, 0.4, { tex: 'metal', color: '#2a2c2f' });
    w.deco(47.2, 0.36, -0.1, 0.07, 0.72, 0.07, { tex: 'metal', color: '#1f2123' }); w.deco(47.2, 0.03, -0.1, 0.6, 0.06, 0.5, { tex: 'metal', color: '#1f2123' }); // projektör ayağı (havada durmasın)
    f.buzz = w.audio.loop('light_buzz', { x: 47.5, y: 1 });
    w.add(new Crate(43.2, 0, { w: 1.0, h: 1.05 }));
    const gate2 = w.add(new Door(55, 0, { w: 0.4, h: 3.0, model: 'gate' }));
    gate2.solid.grate = true; gate2.solid.climb = false;
    w.block(50, 3.0, 9, 0.4, { mat: 'concrete', tex: 'brick', color: '#4d403a', depth: 3, front: 0.6 });
    w.add(new Lever(57.8, 0, { onPull: () => gate2.open(w) }));
    cpTrigger(w, 2, 62);

    // ---------------- D: erzak kuyruğu + gözcü + şapkalı adam ----------------
    // Gözcü kulesi alçak (platform üstü y 3.75): gözcü ve projektörü oyun kadrajına sığar, huzme kaynağından okunur.
    const PY = 3.4, plat = w.block(84.5, PY, 3.2, 0.35, { mat: 'metal', tex: 'metal', color: '#2e3034', depth: 1.5, front: 0.2, z0: -1.6, z1: -0.2 });
    w.deco(85.2, PY / 2, -1.2, 0.15, PY, 0.15, { tex: 'metal', color: '#222' }); w.deco(87.0, PY / 2, -1.2, 0.15, PY, 0.15, { tex: 'metal', color: '#222' });
    w.deco(86.1, PY + 0.85, -0.25, 3.2, 0.06, 0.06, { tex: 'metal', color: '#1c1d1f' }); // korkuluk
    const ov = w.add(new Hunter(86.6, PY + 0.35, { facing: -1, ai: false, lamp: false }));
    ov.z = -0.9;
    // projektör korkuluğa bağlı; platform ışığı kesmez (ignoreSolid): huzme de, "ışıkta kıpırdama" kuralı da gözcünün tam altında işler
    const OL = f.ol = w.light({ x: 85.6, y: PY + 1.25, z: -0.25, dir: -1.6, angle: 0.12, range: 23, kind: 'soft', color: 0xf2f6ff, intensity: 90, volume: 0.42, glowSize: 0.9, burnShadow: true, ignoreSolid: plat });
    OL.coneIntensity = 0.42;
    w.deco(85.6, PY + 0.75, -0.25, 0.08, 0.8, 0.08, { tex: 'metal', color: '#1c1d1f' }); // projektör ayağı
    const olHead = w.deco(85.6, PY + 1.25, -0.25, 0.46, 0.3, 0.3, { tex: 'metal', color: '#3a3d41', bevel: 0.05 }); // projektör gövdesi, huzmeyle döner
    // süpürme sınırları: sol uçta en uzak ışın bile cp2 doğuş noktasından (x 63) ~2 m uzakta kalır
    const DIR_L = Math.atan2(0.9 - OL.y, 65.2 - OL.x) + OL.angle, DIR_R = Math.atan2(-OL.y, 95.5 - OL.x);
    const queue = f.queue = [];
    const qx = [66, 67.6, 69.1, 71, 72.4, 74.3, 76, 77.4, 79.2, 81, 82.6, 84.4, 86.1, 88.0, 89.6, 91.4, 93];
    const FATHER_I = 13;
    for (const [i, x] of qx.entries()) {
      const wk = w.add(new Worker(x, 0, { facing: 1, idle: 'idle', father: i === FATHER_I }));
      if (i === FATHER_I) { wk.setDrain(0.6); f.father = wk; }
      wk.z = -0.65; wk.qx = x;
      queue.push(wk);
    }
    // kuyruğun sonunda kapı (gri insanları içeri alır)
    w.deco(100.4, 2.0, -2.0, 3.2, 4.0, 0.3, { tex: 'brick', color: '#3f3833' });
    w.deco(99.9, 1.15, -1.8, 1.3, 2.3, 0.2, { color: '#050506' }); // kapı boşluğu
    // kuyruk kesiminde kamera biraz geri ve yukarı: gözcü ile projektörü kadrajda
    const qCam = k => { w.camera.distTarget = 9.5 + 2.6 * k; w.camera.offset.y = 1.25 + 0.85 * k; };
    f.qCamK = cp === 2 ? 1 : 0; if (f.qCamK) qCam(1);
    w.updaters.push((dt, ww) => {
      const b = ww.boy, want = b && b.x > 61 && b.x < 101 && !ww.cutscene ? 1 : 0;
      if (f.qCamK === want) return;
      f.qCamK += Math.sign(want - f.qCamK) * Math.min(Math.abs(want - f.qCamK), dt * 0.8);
      qCam(f.qCamK * f.qCamK * (3 - 2 * f.qCamK));
    });
    // ışık süpürmesi + "kıpırdama" kuralı. Süpürme her yüklemede SAĞ uçtan başlar (doğuşta ışık hemen yakalamaz).
    f.sweepT = 2 * Math.PI; f.lock = 0; f.qT = 0;
    w.updaters.push((dt, ww) => {
      if (ww.cutscene || f.qDone) return;
      f.sweepT += dt;
      const s = 0.5 - 0.5 * Math.cos(f.sweepT * 0.5);
      OL.dir = DIR_L + s * (DIR_R - DIR_L); // sol-alt ↔ sağ-alt
      olHead.rotation.z = OL.dir;
      // kuyruk: her 5 sn'de bir adım; IŞIK ÜSTÜNDEKİ kişi donar (kuralı öğretir), ışık geçince yerine yetişir
      f.qT += dt;
      if (f.qT > 5) { f.qT = 0; for (const q of queue) if (!q.removed) q.qx += 1.25; }
      // öndekinden (kapıya yakın olan, x'i büyük) başlayarak: kimse öndekinin içine yürümez
      let ahead = null;
      for (let i = queue.length - 1; i >= 0; i--) {
        const q = queue[i];
        if (q.removed) continue;
        if (q.script || q.qHold) { ahead = q; continue; }
        const litQ = ww.isLitBy(OL, q.x, 1.0) || ww.isLitBy(OL, q.x, 0.3);
        const want = Math.min(q.qx, ahead ? ahead.x - 0.8 : 1e9) - q.x;
        if (!litQ && want > 0.02) {
          const st = Math.min(want, 0.8 * dt); q.x += st; q.vx = st / dt;
          if (!q._qMove) { q._qMove = true; q.face(1); q.play(q.anim.has('shuffle') ? 'shuffle' : 'walk', { fade: 0.25 }); }
        } else {
          q.vx = 0;
          if (q._qMove) { q._qMove = false; q.play(q.idleAnim, { fade: litQ ? 0.12 : 0.3 }); }
        }
        ahead = q;
      }
      // kapıya ulaşan girer
      for (const q of queue) if (!q.removed && q.x > 99.2) { ww.remove(q); }
      const boy = ww.boy; if (!boy || boy.dead) return;
      const lit = boy.x > 62 && (ww.isLitBy(OL, boy.x, boy.y + 0.9) || ww.isLitBy(OL, boy.x, boy.y + 0.3));
      if (lit) boy.fear = Math.min(1, boy.fear + dt * 1.5);
      const moving = Math.abs(boy.vx) > 0.35 || !boy.onGround;
      if (lit && moving) f.lock += dt; else f.lock = Math.max(0, f.lock - dt * 1.5);
      if (f.lock > 0.45 && !f.caught) {
        f.caught = true;
        ww.audio.stinger('shock'); ww.audio.sfx('radio_chatter', { x: 86, y: 5 });
        ov.play('alert', { fade: 0.1 });
        OL.dir = Math.atan2(boy.y + 0.8 - OL.y, boy.x - OL.x); olHead.rotation.z = OL.dir; f.qDone = true;
        after(ww, 0.6, () => boy.kill('catch'));
      }
    });
    f.crowd = w.audio.loop('crowd_shuffle', { x: 78, y: 0 });
    // şapkalı adam bakar (ölüp aynı yerden dönünce uzun sahne tekrar oynamaz: yalnızca kısa bir bakış)
    when(w, () => f.father && !f.father.removed && Math.abs(w.boy.x - f.father.x) < 2.4 && !w.boy.dead, () => fatherLooks(w, game));
    cpTrigger(w, 3, 108);

    // ---------------- E: çatılar ----------------
    w.ladder(112.5, 0, 3.6);
    w.block(113, 3.5, 9, 0.5, { glow: 0x8c98a8, glowI: 1.5, mat: 'wood', tex: 'wood', color: '#3b3028', depth: 4, front: 0.8 });
    w.block(113, 0, 9, 3.5, { glow: 0x8c98a8, glowI: 1.5, mat: 'concrete', tex: 'brick', color: '#4e4039', depth: 4, front: 0.6 });
    w.block(124.2, 0, 8.5, 4.4, { glow: 0x8c98a8, glowI: 1.5, mat: 'concrete', tex: 'brick', color: '#463a34', depth: 4, front: 0.6 });
    w.block(127.6, 4.4, 1.0, 2.85, { glow: 0x8c98a8, glowI: 1.5, mat: 'concrete', tex: 'brick', color: '#3a302b', depth: 1, front: 0.4 }); // baca
    photo(w, 128.1, 7.25, 2); // baca yüksek: parçaya ancak kutuyla ulaşılır
    // kutu bacanın BERİ yanında: baca (2.85 m) tek başına aşılamaz, kutuyu bacaya itip üstüne çık
    w.add(new Crate(126.0, 4.4, { w: 1.0, h: 1.0 }));
    w.block(134.5, 0, 9, 5.6, { glow: 0x8c98a8, glowI: 1.5, mat: 'concrete', tex: 'brick', color: '#4e4039', depth: 4, front: 0.6 });
    w.block(146.5, 0, 10, 4.2, { glow: 0x8c98a8, glowI: 1.5, mat: 'concrete', tex: 'brick', color: '#463a34', depth: 4, front: 0.6 });
    streetLamp(144.6, -0.8, 3.8, { range: 4.4, pulse: 0.85 });
    cpTrigger(w, 4, 149, 2, 10);
    // çatılar okunsun: arkada bulut arası ay ışığı (çatılar ona karşı siluet), kenarlarda ay ışığı yalağı
    {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(120,136,156,1)'); gr.addColorStop(0.45, 'rgba(70,82,98,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(90, 34), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0.3 }));
      halo.position.set(140, 10, -70); halo.renderOrder = -5; w.scene.add(halo);
      // çatı kenarı: çizgi yerine gerçek beton harpuşta (kenardan taşan, yağmurla kararmış taş başlık)
      for (const [x, top, wd, front, dp] of [[113, 4.0, 9, 0.8, 4], [124.2, 4.4, 8.5, 0.6, 4], [127.6, 7.25, 1.0, 0.4, 1], [134.5, 5.6, 9, 0.6, 4], [146.5, 4.2, 10, 0.6, 4], [160, 2.0, 4, 0.6, 4]]) {
        w.deco(x + wd / 2, top - 0.085, front - dp / 2 + 0.04, wd + 0.16, 0.18, dp + 0.08, { tex: 'concrete', color: '#5d5a55', glow: 0x8c98a8, glowI: 1.1, bevel: 0.03 });
      }
    }
    // Çatılar kutu gibi durmasın: cephede pencereler (çoğu karanlık), harpuştanın altında oluk + iniş borusu,
    // arkada kiremit kaplı eğimli çatı (ön kenarı yürünen düzlüğün gerisinde), bacalar.
    roofDetail(w, [[113, 9, 4.0, 0.8], [124.2, 8.5, 4.4, 0.6], [134.5, 9, 5.6, 0.6], [146.5, 10, 4.2, 0.6], [160, 4, 2.0, 0.6]], f.winMats[0], R);
    // Çatı araları: düşen çocuk ölmez (4–5.6 m düşüş başka her yerde zararsız), dar ve karanlık bir avluya düşer;
    // avlunun arka duvarı yüksek ve sağır (aşağıda davetkâr kapı görünmez), merdivenle çatıya geri çıkılır.
    for (const [x0, x1, tl, tr, ladderX, ladderTop] of [[122, 124.2, 4.0, 4.4, 122.45, 3.6], [132.7, 134.5, 4.4, 5.6, 133.15, 4.0], [143.5, 146.5, 5.6, 4.2, 146.05, 3.8]]) {
      const hh = Math.max(tl, tr) + 1.6;
      w.deco((x0 + x1) / 2, hh / 2, -3.3, x1 - x0 + 0.1, hh, 0.3, { tex: 'brick', color: '#2c2522' });
      w.deco((x0 + x1) / 2, 0.02, -1.4, x1 - x0, 0.04, 3.6, { tex: 'concrete', color: '#1d1e1f' }); // ıslak, karanlık avlu zemini
      w.ladder(ladderX, 0, ladderTop);
    }
    w.block(160, 0, 4, 2.0, { glow: 0x8c98a8, glowI: 1.5, mat: 'concrete', tex: 'brick', color: '#463a34', depth: 4, front: 0.6 });
    // fabrika avlusuna inen boru
    w.trigger(166, -1, 1, 10, () => toFactory(w, game));

    return {
      at: TOWN.checkpoints[cp],
      onStart: (ww) => { ww.camera.bounds.minX = -9; if (cp === 0 && !game.replay) intro(ww, game); },
    };
  },
};

// Ufuktaki fabrika kara gökte kara siluet olarak kayboluyordu: arkasında soğuk bir ışık sisi (siluet ona karşı
// okunur), gövdesinde seyrek yanan pencereler, baca uçlarında yanıp sönen kırmızı ikaz lambaları, bacalardan duman.
// Hepsi sissiz (fog: false), siluetle aynı; oyun sırasında kadraja girmez, yalnızca son çekimde görünür.
function factoryLights(w, R) {
  const S = FAC.scale, X = v => FAC.x + v * S, Y = v => v * S, Z = FAC.z;
  { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
    const gr = g.createRadialGradient(64, 70, 6, 64, 64, 64); gr.addColorStop(0, 'rgba(150,170,195,0.9)'); gr.addColorStop(0.5, 'rgba(80,96,118,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(120, 56), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0.45 }));
    m.position.set(X(1), Y(13), Z - 6); m.renderOrder = -4; w.scene.add(m); }
  // pencere sıraları: kitteki siluetin gövde blokları [x0, x1, üst]
  const wins = [];
  for (const [a, b, top] of [[-6, -2, 9], [-0.8, 3, 12], [4.2, 8, 13], [9, 15, 7.5]]) for (let y = 1.6; y < top - 1.2; y += 1.6) for (let x = a + 0.6; x < b - 0.4; x += 0.9) if (R() < 0.42) wins.push([X(x), Y(y), R() < 0.3]);
  const q = new THREE.PlaneGeometry(0.42 * S, 0.7 * S), d = new THREE.Object3D();
  for (const cold of [false, true]) { const list = wins.filter(v => v[2] === cold); if (!list.length) continue;
    const im = new THREE.InstancedMesh(q, new THREE.MeshBasicMaterial({ color: cold ? 0x7f98b8 : 0xc8904a, fog: false }), list.length);
    list.forEach(([x, y], i) => { d.position.set(x, y, Z + 0.3); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); w.scene.add(im); }
  // ikaz lambaları + duman
  const tex = w._glowTex, tops = [[-7.5, 16], [-1.4, 20], [3.6, 24]];
  const reds = tops.map(([x, y]) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex || null, color: 0xff3a2a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    s.scale.setScalar(1.6); s.position.set(X(x), Y(y) + 0.4, Z + 0.4); w.scene.add(s); return s; });
  const smk = document.createElement('canvas'); smk.width = smk.height = 64; { const g = smk.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const st = new THREE.CanvasTexture(smk), puffs = [];
  for (const [x, y] of tops) for (let k = 0; k < 5; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, color: 0x4a525c, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    s.userData = { x: X(x), y: Y(y) + 0.6, ph: k / 5 }; w.scene.add(s); puffs.push(s); }
  w.updaters.push((dt, ww) => {
    const on = (ww.time * 0.6) % 1 < 0.5; for (const r of reds) r.material.opacity = on ? 0.9 : 0.15;
    for (const s of puffs) { const u = s.userData, k = (ww.time * 0.07 + u.ph) % 1;
      s.position.set(u.x + k * 9, u.y + k * 7, FAC.z + 0.2); s.scale.setScalar(2 + k * 9); s.material.opacity = 0.32 * Math.sin(Math.PI * k); }
  });
}

// Çatı ayrıntıları (roofs: [x0, genişlik, üst, ön z]; hepsinin derinliği 4 m)
function roofDetail(w, roofs, litMat, R) {
  const trim = [], glass = [], metal = [], lit = [];
  const box = (arr, x, y, z, sx, sy, sz) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z); arr.push(g); };
  const roofMat = w.mat('roof', '#3a3530', [1, 1]), brickMat = w.mat('brick', '#3e322d', [1, 1]);
  for (const m of [roofMat, brickMat]) { m.emissive = new THREE.Color(0x8c98a8); m.emissiveMap = m.map; m.emissiveIntensity = 0.75; } // ay arkadan: kameraya bakan eğim simsiyah kalmasın
  for (const [x0, wd, top, front] of roofs) {
    const back = front - 4, fz = front + 0.012;
    // cephe pencereleri: kat hizalarında, çoğu karanlık
    const n = Math.max(0, Math.floor((wd - 1.0) / 2.1)), gap = wd / Math.max(1, n);
    for (let y = 1.25; y + 0.45 < top - 0.6; y += 1.6) for (let i = 0; i < n; i++) {
      const x = x0 + gap * (i + 0.5);
      if (R() < 0.22) lit.push([x, y, fz + 0.002]); else box(glass, x, y, fz, 0.6, 0.9, 0.01);
      box(trim, x, y - 0.5, front + 0.06, 0.78, 0.08, 0.14); box(trim, x, y + 0.49, front + 0.03, 0.72, 0.1, 0.07); // denizlik + lento
      box(trim, x - 0.33, y, front + 0.03, 0.06, 0.92, 0.06); box(trim, x + 0.33, y, front + 0.03, 0.06, 0.92, 0.06);
    }
    // oluk (harpuştanın hemen altında) + iniş borusu
    box(metal, x0 + wd / 2, top - 0.26, front + 0.1, wd + 0.12, 0.11, 0.13);
    const px = x0 + wd - 0.3; box(metal, px, (top - 0.3) / 2, front + 0.1, 0.09, top - 0.3, 0.09); box(metal, px + 0.06, 0.12, front + 0.18, 0.2, 0.08, 0.16);
    // arkada eğimli kiremit çatı: ön saçağı yürünen düzlüğün gerisinde (z ≈ ön − 2), arkaya doğru yükselir
    const D = 2.0, H = top > 3 ? 1.35 : 0.8, sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(D, 0), new THREE.Vector2(D, H)]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: wd - 0.1, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(x0 + 0.05, top, front - 2.0);
    g.computeVertexNormals(); if (hasPBR('roof')) worldUV(g, pbrTile('roof'));
    const rm = new THREE.Mesh(g, [brickMat, roofMat]); rm.castShadow = true; rm.receiveShadow = true; w.scene.add(rm);
    box(trim, x0 + wd / 2, top + 0.03, front - 2.0 + 0.05, wd - 0.1, 0.06, 0.12); // eğimin dibinde saçak çıtası
    // baca (kiremit eğiminin üstünde) + iki toprak külah
    if (wd > 5) { const cx = x0 + wd * (0.3 + R() * 0.45), cz = back + 0.45, ch = H + 0.9;
      w.deco(cx, top + ch / 2, cz, 0.62, ch, 0.5, { tex: 'brick', color: '#43352f' });
      box(trim, cx, top + ch + 0.04, cz, 0.72, 0.08, 0.6);
      for (const dx of [-0.14, 0.14]) { const pg = new THREE.CylinderGeometry(0.07, 0.09, 0.3, 8); pg.translate(cx + dx, top + ch + 0.23, cz); metal.push(pg); } }
  }
  const trimM = new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: 0.85, emissive: 0x1a1d22, emissiveIntensity: 1 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x141a20, roughness: 0.15, metalness: 0.4, emissive: 0x0b0f14, emissiveIntensity: 1 });
  const metalM = new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: 0.45, metalness: 0.7, emissive: 0x0e1013, emissiveIntensity: 1 });
  for (const [arr, m] of [[trim, trimM], [glass, glassM], [metal, metalM]]) if (arr.length) { const me = new THREE.Mesh(mergeGeometries(arr.map(a => a.index ? a.toNonIndexed() : a)), m); me.receiveShadow = true; w.scene.add(me); }
  if (lit.length) { const q = new THREE.PlaneGeometry(0.56, 0.86), im = new THREE.InstancedMesh(q, litMat, lit.length), d = new THREE.Object3D();
    lit.forEach(([x, y, z], i) => { d.position.set(x, y, z); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.renderOrder = 6; w.scene.add(im); }
}

async function intro(w, game) {
  await game.director.run(async c => {
    c.camTo({ x: 8, y: 3, dist: 14, height: 1, k: 50, fov: 34 });
    await c.wait(0.2);
    c.camTo({ x: 4, y: 1.6, dist: 10, height: 0.6, k: 0.35, fov: 32 });
    w.boy.walkTo(3.5, { speed: 1.0 });
    await c.wait(3.8);
  }, { letterbox: true });
}

// Kalabalıkta bir adam başını çevirir: şapka...
async function fatherLooks(w, game) {
  const f = w.flags, fa = f.father, boy = w.boy;
  const look = () => { fa.qHold = true; fa._qMove = false; const toward = boy.x < fa.x ? -1 : 1;
    fa.face(toward); fa.yawOffset = -toward * 0.5; fa.play(fa.anim.has('look') ? 'look' : 'dumb', { fade: 0.4 }); return toward; };
  const done = () => { fa.face(1); fa.yawOffset = 0; fa.play('idle', { fade: 0.6 }); fa.qHold = false; };
  // tekrar (ölüp aynı kontrol noktasından dönüş): sahne yok, kontrol çocukta; adam yalnızca kısa bir süre bakar
  if (fatherSeen && game.replay) { look(); after(w, 2.4, () => { if (!fa.removed) done(); }); return; }
  fatherSeen = true;
  // yüz ışığı: kameranın yanından yumuşak, sıcak bir dolgu (beyaz cephe önünde kapkara siluet kalmasın)
  const key = w.light({ point: true, x: fa.x, y: 1.95, z: 1.4, kind: 'soft', color: 0xffe4c4, intensity: 0, range: 4, glow: false, volume: false, burnShadow: false, harmBoy: false, scareHound: false });
  try {
    await game.director.run(async c => {
      w.timeScale = 0.55;
      c.audio.silence?.(3);
      c.camTo({ x: (fa.x + boy.x) / 2, y: 1.5, dist: 5.2, height: 0.25, k: 1.0, fov: 30 });
      await c.wait(0.6);
      const toward = look();
      key.x = fa.x + toward * 0.7; c.tween(key, 'intensity', 7, 1.2);
      if (f.ol) c.tween(f.ol, 'intensity', 30, 1.0); // projektör huzmesi yakın çekimde kadrajı yarmasın
      await c.wait(1.1);
      c.stinger('dread');
      c.camTo({ x: fa.x, y: 1.65, dist: 2.6, height: 0.05, k: 0.9, fov: 28 });
      await c.wait(2.2);
      boy.face(fa.x > boy.x ? 1 : -1);
      await c.wait(0.8);
      done(); c.tween(key, 'intensity', 0, 1.0); if (f.ol) c.tween(f.ol, 'intensity', 90, 1.2);
      w.timeScale = 1;
      c.camTo({ x: boy.x + 1, y: 1.3, dist: 9.5, height: 0.7, k: 1.0, fov: 32 });
      await c.wait(1.0);
    }, { letterbox: true, lockInput: true });
  } finally { key.on = false; key.intensity = 0; if (f.ol) f.ol.intensity = 90; }
}

async function toFactory(w, game) {
  const boy = w.boy;
  await game.director.run(async c => {
    // çocuk durur, ileri bakar; kamera yükselip kasabanın üstünden ufuktaki fabrikaya döner (bantların içinde, tam boy)
    boy.face(1);
    c.camTo({ x: boy.x + 2.4, y: 1.9, dist: 7.5, height: 0.6, yaw: -0.22, k: 1.4, fov: 34 });
    await c.wait(1.3);
    c.stinger('reveal');
    c.camTo({ x: FAC.x - 4, y: 19, z: FAC.z, dist: 88, height: -6, yaw: -0.69, k: 0.6, fov: 34 });
    await c.wait(4.8);
    c.fade(1, 1.6);
    await c.wait(1.7);
  });
  game.nextLevel();
}
