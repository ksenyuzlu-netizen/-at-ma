// BÖLÜM II — Kasaba. Gölgeyle ilk bulmacalar: kalp atışıyla yanıp sönen sokak lambaları, ışığı
// kutuyla kapatmak. Gri insanların erzak kuyruğu: ışık üstündeyken kıpırdama. Kalabalıkta bir adam
// başını çevirip çocuğa bakar: fotoğraftaki şapka onda. Sonra çatılardan fabrikaya.
import * as THREE from 'three';
import { Hunter, Worker } from '../entities/creatures.js';
import { Crate, Lever, Door } from '../entities/objects.js';
import { factoryHorizon, photo, cpTrigger, wall, after, when, rng } from './kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Yumuşak ışık lekesi dokusu (pencere ışığı duvara sızar, kapı lambası)
function spillTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const STREET = '#77746d';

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
      L.coneIntensity = 0.28; f.lamps.push(L); return L;
    };

    // ---------------- Zemin + cepheler ----------------
    w.ground(-40, 215, 0, { mat: 'concrete', tex: 'concrete', color: STREET, front: 3.5 }); // sokak duvarın ötesinde de sürer (bölüm başında boşluk görünmesin)
    wall(w, -11.5);
    // arka plan evleri (iki sıra) + pencerelerde nabız gibi atan ışıklar
    const winMat = new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.6, fog: true });
    f.winMat = winMat;
    const winGeo = new THREE.PlaneGeometry(0.5, 0.72);
    const winDark = new THREE.MeshBasicMaterial({ color: 0x28313d, fog: true });
    // cephe ayrıntıları tek seferde birleştirilir (iPhone'da çizim çağrısı az kalsın): çerçeve/denizlik, kapı, yağmur borusu
    const trimG = [], doorG = [], spills = [], bulbs = [];
    const box = (arr, x, y, z, sx, sy, sz) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z); arr.push(g); };
    for (let x = -36; x < 215; x += 7 + R() * 3) {
      const tall = 7 + R() * 5;
      w.prop(R() < 0.5 ? 'house' : 'house2', x, 0, -5.5 - R() * 1.5, { height: tall, rotY: (R() - 0.5) * 0.12, dark: 0.72, glow: 0x55606e, glowI: 1.15 });
      // pencere ızgarası: çoğu karanlık, bazıları nabızla yanar
      const cols = 2 + Math.floor(R() * 2), rows = 2 + Math.floor(R() * 2), wx0 = x - (cols - 1) * 0.65;
      for (let ci = 0; ci < cols; ci++) for (let ri = 0; ri < rows; ri++) {
        const lit = R() < 0.4;
        const m = new THREE.Mesh(winGeo, lit ? winMat : winDark);
        const px = wx0 + ci * 1.3, py = tall * 0.3 + ri * 1.25, pz = -3.9 - R() * 0.05;
        m.position.set(px, py, pz); w.scene.add(m);
        // çerçeve + haç + taş denizlik
        box(trimG, px, py + 0.39, pz + 0.03, 0.62, 0.06, 0.08); box(trimG, px, py - 0.39, pz + 0.05, 0.7, 0.07, 0.16);
        box(trimG, px - 0.28, py, pz + 0.03, 0.06, 0.78, 0.08); box(trimG, px + 0.28, py, pz + 0.03, 0.06, 0.78, 0.08);
        box(trimG, px, py + 0.08, pz + 0.02, 0.5, 0.035, 0.04); box(trimG, px, py, pz + 0.02, 0.035, 0.72, 0.04);
        if (lit) spills.push([px, py - 0.1, pz + 0.06, 1.9]);
      }
      // sokak kapısı (girintili) + bazılarının üstünde küçük lamba
      const dx = x + (R() < 0.5 ? -1 : 1) * (0.6 + R() * 0.9);
      box(doorG, dx, 1.0, -3.92, 0.95, 2.0, 0.06);
      box(trimG, dx, 2.06, -3.86, 1.15, 0.12, 0.14); box(trimG, dx - 0.53, 1.0, -3.86, 0.1, 2.1, 0.12); box(trimG, dx + 0.53, 1.0, -3.86, 0.1, 2.1, 0.12);
      box(trimG, dx, 0.06, -3.7, 1.3, 0.12, 0.5); // basamak
      if (R() < 0.45) { box(trimG, dx, 2.35, -3.82, 0.12, 0.16, 0.12); bulbs.push([dx, 2.3, -3.7]); }
      // yağmur borusu
      const gx = x + (R() < 0.5 ? -1 : 1) * (2.0 + R() * 0.6);
      box(trimG, gx, tall * 0.5, -3.85, 0.09, tall * 0.98, 0.09);
    }
    { const tm = new THREE.Mesh(mergeGeometries(trimG), new THREE.MeshStandardMaterial({ color: 0x3e3b38, roughness: 0.9, emissive: 0x2a2f36, emissiveIntensity: 0.5 }));
      tm.receiveShadow = true; w.scene.add(tm);
      const dm = new THREE.Mesh(mergeGeometries(doorG), w.mat('wood', '#2b211a', [1, 2])); w.scene.add(dm);
      // pencere ışığının duvara sızması ve kapı lambaları: tek örnekli (instanced) toplu çizim
      const st = spillTex(), q = new THREE.PlaneGeometry(1, 1), d = new THREE.Object3D();
      const sm = new THREE.MeshBasicMaterial({ map: st, color: 0xffb060, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
      const im = new THREE.InstancedMesh(q, sm, spills.length);
      spills.forEach(([x, y, z, s], i) => { d.position.set(x, y, z); d.scale.set(s, s * 1.15, 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
      im.renderOrder = 6; w.scene.add(im); f.spillMat = sm;
      const bm = new THREE.MeshBasicMaterial({ map: st, color: 0xffc888, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
      const ib = new THREE.InstancedMesh(q, bm, bulbs.length), pm = bm.clone(); pm.opacity = 0.1;
      const ip = new THREE.InstancedMesh(q, pm, bulbs.length);
      bulbs.forEach(([x, y, z], i) => { d.position.set(x, y, z + 0.12); d.scale.set(0.3, 0.3, 1); d.updateMatrix(); ib.setMatrixAt(i, d.matrix); d.position.set(x, y - 0.3, z + 0.3); d.scale.set(1.5, 1.5, 1); d.updateMatrix(); ip.setMatrixAt(i, d.matrix); });
      ib.renderOrder = ip.renderOrder = 6; w.scene.add(ib, ip); }
    // arka sıra: koyu siluet evler + seyrek yanan pencereler (boşluklar düz gri duvar gibi görünmesin)
    const winFar = new THREE.MeshBasicMaterial({ color: 0xd8a860, fog: true });
    const winGeoF = new THREE.PlaneGeometry(0.6, 0.85);
    for (let x = -40; x < 230; x += 9 + R() * 4) {
      const z = -16 - R() * 4, hgt = 12 + R() * 6;
      w.prop(R() < 0.5 ? 'house' : 'house2', x, 0, z, { height: hgt, dark: 0.22, castShadow: false });
      for (let k = 0; k < 4; k++) {
        if (R() < 0.45) continue;
        const m = new THREE.Mesh(winGeoF, R() < 0.5 ? winFar : winDark);
        m.position.set(x + (R() - 0.5) * 3, hgt * (0.25 + R() * 0.45), z + 2.2 + k * 0.03); w.scene.add(m);
      }
    }
    // en arkada şehir silueti: bacalar, çatılar — gökyüzü ile evler arasında düz boşluk kalmasın
    { const pts = []; let px = -40; const R2 = rng(77);
      while (px < 260) { const hh = 9 + R2() * 9; pts.push([px, hh]); px += 3 + R2() * 6; pts.push([px, hh]); if (R2() < 0.3) { pts.push([px, hh + 4 + R2() * 4]); pts.push([px + 0.8, hh + 4 + R2() * 4]); px += 0.8; } }
      w.silhouette(pts, -34, 0x171b20, { base: -2 }); }
    w.updaters.push((dt, ww) => {
      const ph = (ww.time * PULSE) % 1; const beat = Math.exp(-ph * 7) + 0.6 * (ph > 0.22 ? Math.exp(-(ph - 0.22) * 9) : 0);
      const fade = 1 - Math.min(0.55, Math.max(0, (ww.boy?.x ?? 0) / 330));
      winMat.opacity = (0.78 + 0.12 * Math.min(1, beat)) * fade; // şehrin nabzı yalnızca hafifçe hissedilir (bozuk lamba gibi yanıp sönmesin)
      if (f.spillMat) f.spillMat.opacity = winMat.opacity * 0.28;
      for (const L of f.lamps) L.intensity = 34 * fade;
    });
    // afişler (piktogram propaganda)
    const posterWall = (x, img, y = 1.9, z = -2.35, s = 1) => {
      w.deco(x, 2.4, z - 0.15, 3.4, 4.8, 0.3, { tex: 'brick', color: '#5a4c44' });
      w.picture(img, x, y, z + 0.02, 1.15 * s, 1.6 * s);
    };
    posterWall(4, 'poster1'); posterWall(13, 'poster2', 2.0); posterWall(70, 'poster3', 2.1); posterWall(98, 'poster1'); posterWall(126, 'poster2', 2.0);
    w.prop('kiosk', 9, 0, -1.8, { height: 2.6, dark: 0.5 });
    w.prop('streetlamp', 21, 0, -1.6, { height: 4.4 });
    townLamp(21, 4.2, { z: -1.3, range: 5.5 });
    factoryHorizon(w, 250, -80, { scale: 1.6, y: 6 });

    // ---------------- A: arka planda yürüyen gri insanlar ----------------
    for (let i = 0; i < 5; i++) {
      const wk = w.add(new Worker(-6 - i * 1.4, 0, { facing: 1, path: [40 + i * 0.5], speed: 0.75 }));
      wk.z = -3.0; wk.idleAnim = 'shuffle';
    }

    // ---------------- B: ızgara + nabızlı lamba (gölge zamanlaması) ----------------
    const gate1 = w.add(new Door(30, 0, { w: 0.4, h: 3.0, model: 'gate' }));
    gate1.solid.grate = true; gate1.solid.climb = false;
    w.block(26, 3.0, 8.5, 0.4, { mat: 'concrete', tex: 'brick', color: '#4d403a', depth: 1.4, front: 0.6, castShadow: false }); // sığ saçak: arkadaki cephe ay ışığı alsın, altı kara boşluk gibi görünmesin
    w.prop('streetlamp', 31.6, 0, -0.9, { height: 2.95 });
    townLamp(31.6, 2.8, { angle: 0.36, range: 3.7, pulse: 0.92 }); // bulmaca lambası: şehrin nabzıyla söner, gölge karanlıkta geçer // tavan bloğunun (y 3.0) altında: ışık ışınları tavanın içinden başlamasın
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
    w.block(84.5, 4.2, 3.2, 0.35, { mat: 'metal', tex: 'metal', color: '#2e3034', depth: 1.5, front: 0.2, z0: -1.6, z1: -0.2 });
    w.deco(85.2, 2.1, -1.2, 0.15, 4.2, 0.15, { tex: 'metal', color: '#222' }); w.deco(87.0, 2.1, -1.2, 0.15, 4.2, 0.15, { tex: 'metal', color: '#222' });
    const ov = w.add(new Hunter(86.1, 4.55, { facing: -1, ai: false, lamp: false }));
    ov.z = -0.9;
    const OL = f.ol = w.light({ x: 86.1, y: 5.9, z: 0.3, dir: -1.6, angle: 0.12, range: 23, kind: 'soft', color: 0xf2f6ff, intensity: 90, volume: 0.42, glowSize: 0.9, burnShadow: true });
    OL.coneIntensity = 0.42;
    const queue = f.queue = [];
    const qx = [66, 67.6, 69.1, 71, 72.4, 74.3, 76, 77.4, 79.2, 81, 82.6, 84.4, 86.1, 88.0, 89.6, 91.4, 93];
    const FATHER_I = 13;
    for (const [i, x] of qx.entries()) {
      const wk = w.add(new Worker(x, 0, { facing: 1, idle: 'idle', father: i === FATHER_I }));
      if (i === FATHER_I) { wk.setDrain(0.6); f.father = wk; }
      wk.z = -0.65;
      queue.push(wk);
    }
    // kuyruğun sonunda kapı (gri insanları içeri alır)
    w.deco(100.4, 2.0, -2.0, 3.2, 4.0, 0.3, { tex: 'brick', color: '#3f3833' });
    w.deco(99.9, 1.15, -1.8, 1.3, 2.3, 0.2, { color: '#050506' }); // kapı boşluğu
    // ışık süpürmesi + "kıpırdama" kuralı
    f.sweepT = 0; f.lock = 0; f.qT = 0;
    w.updaters.push((dt, ww) => {
      if (ww.cutscene || f.qDone) return;
      f.sweepT += dt;
      const s = 0.5 - 0.5 * Math.cos(f.sweepT * 0.5);
      OL.dir = -2.9 + s * 2.3; // sol-alt ↔ sağ-alt
      const boy = ww.boy; if (!boy || boy.dead) return;
      const lit = boy.x > 62 && (ww.isLitBy(OL, boy.x, boy.y + 0.9) || ww.isLitBy(OL, boy.x, boy.y + 0.3));
      if (lit) boy.fear = Math.min(1, boy.fear + dt * 1.5);
      const moving = Math.abs(boy.vx) > 0.35 || !boy.onGround;
      if (lit && moving) f.lock += dt; else f.lock = Math.max(0, f.lock - dt * 1.5);
      if (f.lock > 0.45 && !f.caught) {
        f.caught = true;
        ww.audio.stinger('shock'); ww.audio.sfx('radio_chatter', { x: 86, y: 5 });
        ov.play('alert', { fade: 0.1 });
        OL.dir = Math.atan2(boy.y + 0.8 - OL.y, boy.x - OL.x); f.qDone = true;
        after(ww, 0.6, () => boy.kill('catch'));
      }
      // kuyruk: ışık üstlerinde değilken bir adım ilerler
      f.qT += dt;
      if (f.qT > 5) {
        f.qT = 0;
        for (const q of queue) if (!q.script && !q.removed) q.walkTo(q.x + 1.25, { speed: 0.8, anim: q.anim.has('shuffle') ? 'shuffle' : 'walk' });
        { let k = 0; for (const q of queue) if (!q.script && !q.removed && k++ < 3) ww.audio.footstep('concrete', q.x, 0, 0.55); }
      }
      // kapıya ulaşan girer
      for (const q of queue) if (!q.removed && q.x > 99.2) { ww.remove(q); }
    });
    f.crowd = w.audio.loop('crowd_shuffle', { x: 78, y: 0 });
    // şapkalı adam bakar
    when(w, () => f.father && !f.father.removed && Math.abs(w.boy.x - f.father.x) < 2.4 && !w.boy.dead, () => fatherLooks(w, game));
    cpTrigger(w, 3, 108);

    // ---------------- E: çatılar ----------------
    w.ladder(112.5, 0, 3.6);
    w.block(113, 3.5, 9, 0.5, { glow: 0x8c98a8, glowI: 1.9, mat: 'wood', tex: 'wood', color: '#3b3028', depth: 4, front: 0.8 });
    w.block(113, 0, 9, 3.5, { glow: 0x8c98a8, glowI: 1.9, mat: 'concrete', tex: 'brick', color: '#4e4039', depth: 4, front: 0.6 });
    w.block(124.2, 0, 8.5, 4.4, { glow: 0x8c98a8, glowI: 1.9, mat: 'concrete', tex: 'brick', color: '#463a34', depth: 4, front: 0.6 });
    w.block(127.6, 4.4, 1.0, 2.85, { glow: 0x8c98a8, glowI: 1.9, mat: 'concrete', tex: 'brick', color: '#3a302b', depth: 1, front: 0.4 }); // baca
    photo(w, 128.1, 7.25, 2); // baca yüksek: parçaya ancak kutuyla ulaşılır
    // kutu bacanın BERİ yanında: baca (2.85 m) tek başına aşılamaz, kutuyu bacaya itip üstüne çık
    w.add(new Crate(126.0, 4.4, { w: 1.0, h: 1.0 }));
    w.block(134.5, 0, 9, 5.6, { glow: 0x8c98a8, glowI: 1.9, mat: 'concrete', tex: 'brick', color: '#4e4039', depth: 4, front: 0.6 });
    // aşağıda devriye gezen avcı (çatıdan düşersen)
    w.block(146.5, 0, 10, 4.2, { glow: 0x8c98a8, glowI: 1.9, mat: 'concrete', tex: 'brick', color: '#463a34', depth: 4, front: 0.6 });
    w.prop('streetlamp', 144.6, 0, -0.8, { height: 3.8 });
    townLamp(144.6, 3.6, { range: 4.4, pulse: 0.85 });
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
    // çatı aralarına düşen çocuk 4–5.6 m duvarlar arasında mahsur kalıyordu: bu dar avlular ölümcül düşüş sayılır
    when(w, () => { const b = w.boy; return b && !b.dead && b.onGround && b.y < 1 && ((b.x > 122 && b.x < 124.2) || (b.x > 132.7 && b.x < 134.5) || (b.x > 143.5 && b.x < 146.5)); },
      () => w.boy.kill('fall', true));
    w.block(160, 0, 4, 2.0, { glow: 0x8c98a8, glowI: 1.9, mat: 'concrete', tex: 'brick', color: '#463a34', depth: 4, front: 0.6 });
    // fabrika avlusuna inen boru
    w.trigger(166, -1, 1, 10, () => toFactory(w, game));

    return {
      at: TOWN.checkpoints[cp],
      onStart: (ww) => { ww.camera.bounds.minX = -9; if (cp === 0 && !game.replay) intro(ww, game); },
    };
  },
};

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
  await game.director.run(async c => {
    w.timeScale = 0.55;
    c.audio.silence?.(3);
    c.camTo({ x: (fa.x + boy.x) / 2, y: 1.5, dist: 5.2, height: 0.25, k: 1.0, fov: 30 });
    await c.wait(0.6);
    const toward = boy.x < fa.x ? -1 : 1;
    fa.face(toward);
    fa.yawOffset = -toward * 0.5; // yarı kameraya, yarı çocuğa
    fa.play(fa.anim.has('look') ? 'look' : 'dumb', { fade: 0.4 });
    await c.wait(1.1);
    c.stinger('dread');
    c.camTo({ x: fa.x, y: 1.65, dist: 2.6, height: 0.05, k: 0.9, fov: 28 });
    await c.wait(2.2);
    boy.face(fa.x > boy.x ? 1 : -1);
    await c.wait(0.8);
    fa.face(1); fa.yawOffset = 0; fa.play('idle', { fade: 0.6 });
    w.timeScale = 1;
    c.camTo({ x: boy.x + 1, y: 1.3, dist: 9.5, height: 0.7, k: 1.0, fov: 32 });
    await c.wait(1.0);
  }, { letterbox: true, lockInput: true });
}

async function toFactory(w, game) {
  await game.director.run(async c => {
    c.camTo({ x: 200, y: 8, dist: 26, height: 2, k: 0.4, fov: 38 });
    c.stinger('reveal');
    await c.wait(4.5);
    c.fade(1, 1.6);
    await c.wait(1.7);
  });
  game.nextLevel();
}
