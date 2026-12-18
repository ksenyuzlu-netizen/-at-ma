// BÖLÜM III — Fabrika. Bantlarda kavanozlar. Gölge gri insanların içine girer. Kapılar çocuk
// gelmeden açılır; kameralar izler ama alarm yok. Dikiş makinesi çocuk gölgelerini köpeğe dönüştürür.
// Baba, çocuğun gözü önünde kolu çeker: kardeşin kavanozu derine iner.
import { Hound, Worker } from '../entities/creatures.js';
import { Crate, Lever, Door, Plate, Jar } from '../entities/objects.js';
import { instance } from '../engine/assets.js';
import * as THREE from 'three';
import { makeInkMaterial, applyMaterial, makeShaft } from '../engine/fx.js';
import { photo, cpTrigger, wall, after, watcherCam, rng } from './kit.js';

const FLOOR = '#5a5a58';
let stitchSeen = false; // ölüp tekrar gelince sinematik kısalır
const STITCH_TOP = 2.3; // dikiş bandının kayış üstü

export const FACTORY = {
  id: 'factory',
  env: {
    // telefonda okunur karanlık: ortam/dolgu ve pozlama orta düzeyde yüksek, kenar karartması yumuşak (ruh hâli korunur)
    fog: 0x2e2c2a, fogDensity: 0.026, bg: 0x141312, hemi: 1.15, sky: 0xa8a49c, ground: 0x40392f, moon: 1.3, moonColor: 0xdcd6c8, fill: 2.7, fillColor: 0xb4aea4,
    moonDir: [-0.45, 0.9, 0.55],
    grade: { exposure: 1.2, bloom: 0.7, desat: 0.42, lift: [0.035, 0.032, 0.029], tint: [1.03, 1.0, 0.95], vignette: 0.55, grain: 0.06, contrast: 1.1 },
    particles: [['dust', 260], ['ash', 120, { opacity: 0.4 }]],
    fogLayers: [{ y: 1.0, z: -4, opacity: 0.22, color: 0x8a8278 }, { y: 6, z: -12, opacity: 0.35, color: 0x6a645c, w: 400 }],
    ambience: 'factory', space: 'hall', ambParams: { machine: 0.7, crowd: 0.1 }, surface: 'metal',
  },
  checkpoints: [{ x: 2, y: 0 }, { x: 31, y: 0 }, { x: 57, y: 0 }, { x: 86, y: 0 }, { x: 121, y: 0 }],
  build(w, cp, game) {
    const f = w.flags;
    w.killY = -30;
    const R = rng(31);
    // ---------------- Kabuk: zemin, tavan, arka duvar ----------------
    w.ground(-40, 156, 0, { mat: 'metal', tex: 'concrete', color: FLOOR }); // duvarın ötesine uzar: bölüm kenarında boşluk görünmesin
    w.ground(162, 230, 0, { mat: 'metal', tex: 'concrete', color: FLOOR });
    wall(w, -11.5);
    w.deco(94, 7, -7.5, 220, 16, 0.5, { tex: 'brick', color: '#4a433d', rep: [60, 5] });
    w.deco(94, 12.5, -2, 220, 0.5, 12, { tex: 'metal', color: '#1c1c1c', castShadow: false, rep: [60, 4] });
    for (let x = -8; x < 200; x += 9) {
      w.deco(x, 6, -6.2, 0.6, 12, 0.6, { tex: 'metal', color: '#3a3b3e' });
      w.deco(x, 11.5, -3.5, 0.3, 0.5, 6, { tex: 'metal', color: '#2a2b2c' });
    }
    // çocuğun düzlemine arkadan-üstten yumuşak kenar ışığı: siluet koyu duvardan ayrılır, yürüme yolu hafifçe aydınlanır
    // (yönlü ışık: konumu sabit, gölge düşürmez; ön yüzlere değmez, yalnız üst/arka kenarları ve zemini yalar)
    const rim = new THREE.DirectionalLight(0xd8d2c4, 0.7);
    rim.position.set(-2, 2.6, -9); rim.target.position.set(0, 0, 0); rim.castShadow = false;
    w.scene.add(rim, rim.target);
    // asılı fabrika lambaları (sıcak, zayıf): başlık kadrajın üst kenarında görünür — ışık kaynaksız perde gibi inmez
    const lampM = new THREE.MeshStandardMaterial({ color: 0x2f3a34, roughness: 0.45, metalness: 0.55, side: THREE.FrontSide });
    const lampIn = new THREE.MeshBasicMaterial({ color: 0xb89466, side: THREE.BackSide, fog: false });
    const bulbM = new THREE.MeshBasicMaterial({ color: 0xfff0d0, fog: false });
    const shadeG = new THREE.CylinderGeometry(0.075, 0.33, 0.24, 20, 1, true), capG = new THREE.CylinderGeometry(0.05, 0.075, 0.08, 12), bulbG = new THREE.SphereGeometry(0.075, 12, 8);
    const hang = (x, y = 3.3, o = {}) => {
      w.deco(x, y + 2.75, -0.6, 0.022, 5.2, 0.022, { color: '#111', castShadow: false });
      const g = new THREE.Group(); g.position.set(x, y + 0.14, -0.6);
      const sh = new THREE.Mesh(shadeG, lampM); sh.castShadow = false; g.add(sh);
      const si = new THREE.Mesh(shadeG, lampIn); si.scale.setScalar(0.985); g.add(si);
      const cap = new THREE.Mesh(capG, lampM); cap.position.y = 0.15; g.add(cap);
      const bulb = new THREE.Mesh(bulbG, bulbM); bulb.position.y = -0.08; g.add(bulb);
      w.scene.add(g);
      const L = w.light({ x, y: y - 0.02, z: -0.6, dir: -Math.PI / 2, angle: 0.78, range: y + 1.2, kind: 'soft', color: 0xffe2b0, intensity: 15, volume: 0.12, glowSize: 0.55, flicker: 0.04, burnShadow: false, scareHound: false, ...o });
      L.coneIntensity = 0.1; return L;
    };
    // kutu/dolap tırmanışının (21–25) ve dikiş bandının (86–95) üstünden kaçırıldı
    for (const x of [6, 18.5, 50, 70, 82, 110, 128]) hang(x);
    // yüksek pencereler + toz huzmeleri (soğuk gün işığı): pencerenin alt kısmı kadrajın üstünde görünür,
    // huzme pencereden başlar ve öne-aşağı iner (kaynaksız beyaz perde değil)
    const winM = new THREE.MeshBasicMaterial({ map: grimyGlass(rng(77)), color: 0xffffff, fog: false }); // ayrı tohum: boru dizilimi değişmesin
    const WY = 5.9;
    for (let x = -4; x < 190; x += 18) {
      w.deco(x, WY, -7.2, 3.2, 3.6, 0.1, { material: winM, castShadow: false });
      for (const dx of [-0.8, 0, 0.8]) w.deco(x + dx, WY, -7.1, 0.08, 3.6, 0.1, { color: '#1a1a1a', castShadow: false });
      for (const dy of [-0.6, 0.6]) w.deco(x, WY + dy, -7.1, 3.2, 0.06, 0.1, { color: '#1a1a1a', castShadow: false });
      w.deco(x, WY - 1.86, -7.0, 3.5, 0.14, 0.3, { tex: 'concrete', color: '#5a554e', castShadow: false }); // pencere denizliği
      const sh = makeShaft({ w: 3.0, h: 8.5, color: 0xb0c0d8, intensity: 0.05 });
      sh.position.set(x + 0.5, WY + 0.4, -7.0); sh.rotation.x = -0.62; sh.rotation.z = 0.36; w.scene.add(sh);
    }
    // boru kümeleri: koyu, metalik (bej "heykel" gibi okunmasın); dokudaki beyaz manometre kadranı söndürülür
    const pipeM = pipeMaterial(w);
    for (let x = 0; x < 200; x += 14 + R() * 6) {
      const pp = w.prop('pipes', x, 0.5 + R() * 3, -6.6, { height: 3 + R() * 2, rotY: R() < 0.5 ? 0 : Math.PI });
      pp.traverse(o => { if (o.isMesh) o.material = pipeM; });
    }

    // ---------------- A: kendiliğinden açılan büyük kapı ----------------
    const g0 = w.add(new Door(13, 0, { w: 0.6, h: 4.5, heavy: true, open: cp > 0 }));
    w.block(12.6, 4.5, 1.2, 8, { mat: 'metal', tex: 'metal', color: '#3a3b3e', depth: 4, front: 1 });
    dressDoor(w, g0, { x: 12.6, y: 4.5, w: 1.2, z0: -4, z1: 1 });
    w.trigger(9.6, -1, 0.5, 6, () => g0.open(w));
    watcherCam(w, 16, 5.2);

    // ---------------- B: konveyör + kavanozlar + ele geçirme ----------------
    w.prop('conveyor', 26, 0.0, -3.2, { height: 1.2 });
    w.prop('conveyor', 38, 0.0, -3.2, { height: 1.2 });
    w.prop('conveyor', 50, 0.0, -3.2, { height: 1.2 });
    f.belt = [];
    for (let i = 0; i < 14; i++) f.belt.push(w.add(new Jar(18 + i * 2.6, 1.15, -3.2, { height: 0.42, light: false })));
    w.updaters.push((dt) => { for (const j of f.belt) { j.x += dt * 0.9; if (j.x > 55) j.x -= 37; } });
    w.audio.loop('conveyor', { x: 36, y: 1 });
    for (const [x, a] of [[22, 'push'], [29, 'pull'], [48, 'push']]) { const wk = w.add(new Worker(x, 0, { facing: 1, idle: a })); wk.z = -2.0; }
    // plaka kapıyı açar — çocuk plakadan inince kapanır; gri adam ağırlık olarak kullanılır
    const d1 = w.add(new Door(44, 0, { w: 0.5, h: 3.6 }));
    w.block(43.6, 3.6, 1.0, 9, { mat: 'metal', tex: 'metal', color: '#3a3b3e', depth: 3, front: 0.8 });
    dressDoor(w, d1, { x: 43.6, y: 3.6, w: 1.0, z0: -3, z1: 0.8 });
    w.add(new Plate(40, 0, { w: 1.1, onChange: (down) => { down ? d1.open(w) : d1.close(w); } }));
    w.add(new Worker(35.6, 0, { facing: 1, possessable: true }));
    // gizli parça: dolabın üstünde (kutuyla tırman)
    w.prop('cabinet', 25, 0, -0.6, { height: 2.85, solid: { w: 1.0, h: 2.85, mat: 'metal' } });
    w.add(new Crate(21.5, 0, { w: 1.0, h: 1.0 }));
    photo(w, 25.1, 2.85, 3);
    cpTrigger(w, 1, 30);

    // ---------------- C: önden açılan kapılar, izleyen kameralar ----------------
    for (const [i, x] of [60, 68, 76].entries()) {
      const d = w.add(new Door(x, 0, { w: 0.45, h: 3.4, open: cp >= 3, sound: 'gate_heavy' }));
      w.block(x - 0.5, 3.4, 1.0, 9, { mat: 'metal', tex: 'metal', color: '#3a3b3e', depth: 3, front: 0.8 });
      dressDoor(w, d, { x: x - 0.5, y: 3.4, w: 1.0, z0: -3, z1: 0.8 });
      w.trigger(x - 3.0, -1, 0.4, 6, () => d.open(w));
      watcherCam(w, x + 1.6, 4.6 + (i % 2) * 0.4);
    }
    // ters yönde yürüyen gri insanlar (arka plan)
    f.walkers = [];
    for (let i = 0; i < 6; i++) { const wk = w.add(new Worker(84 + i * 1.5, 0, { facing: -1, path: [40 + i * 1.5], speed: 0.6 })); wk.z = -2.4; f.walkers.push(wk); }
    cpTrigger(w, 2, 56);
    cpTrigger(w, 3, 85);

    // ---------------- D: dikiş makinesi ----------------
    w.prop('stitcher', 96, 0, -3.4, { height: 7.5 });
    f.stitchBelt = stitchBelt(w, 83.4, 95.4, STITCH_TOP, -3.2); // makineye giren konveyör (yürüyen kayış, merdaneler, ayaklar)
    const st = w.light({ x: 96, y: 3.2, z: -1.6, kind: 'soft', point: true, color: 0x6a8cff, intensity: 6, range: 7, glowSize: 0.5, volume: false });
    w.updaters.push((dt, ww) => { const t = ww.time; st.intensity = 5 + Math.sin(t * 9) * 1.5 + Math.max(0, Math.sin(t * 1.7) * Math.sin(t * 5.3) - 0.6) * 9; /* zamana bağlı kıvılcım (tek karelik çakma yok) */ });
    w.trigger(100.2, -1, 0.5, 6, () => stitcherScene(w, game));
    if (cp >= 4) f.stitched = true;
    // kovalamaca parkuru
    w.block(104, 0, 0.8, 0.55, { mat: 'metal', tex: 'metal', color: '#4a4c50', depth: 1.5, front: 0.8 });
    w.block(109.5, 0, 0.8, 0.6, { mat: 'metal', tex: 'metal', color: '#4a4c50', depth: 1.5, front: 0.8 });
    const d2 = w.add(new Door(116, 0, { w: 0.5, h: 3.4, open: cp < 4 }));
    w.block(115.5, 3.4, 1.0, 9, { mat: 'metal', tex: 'metal', color: '#3a3b3e', depth: 3, front: 0.8 });
    dressDoor(w, d2, { x: 115.5, y: 3.4, w: 1.0, z0: -3, z1: 0.8 });
    w.trigger(117.4, -1, 0.4, 6, () => {
      d2.close(w); w.audio.music?.('none', { fade: 3 }); w.boy.exert = Math.max(w.boy.exert, 0.85); w.audio.breath?.('exert');
      after(w, 0.4, () => { const h = f.hound; if (h) { h.mode = 'idle'; h.x = Math.min(h.x, 115.2); } game.checkpoint(4); });
    });

    // ---------------- E: baba, kol ve oluk ----------------
    w.block(138, 3.0, 17.5, 0.3, { mat: 'grate', tex: 'metal', color: '#6a6c70', z0: -1.6, z1: -0.25 }); // podyum (arka planda)
    for (const x of [139, 146, 153]) w.deco(x, 1.5, -0.8, 0.2, 3, 0.2, { tex: 'metal', color: '#2a2b2c' });
    w.prop('conveyor', 147, 3.3, -0.9, { height: 0.7 });
    w.deco(159, -3, 0, 6, 6, 4, { tex: 'metal', color: '#0c0c0c', castShadow: false });
    w.block(162, 0, 0.6, 3.2, { mat: 'metal', tex: 'metal', color: '#3a3b3e', depth: 2, front: 0.6 });
    w.picture('poster3', 165.2, 2.4, -7.2, 1.1, 1.5); // arka duvarda (önceden havada asılı duruyordu)
    const father = f.father = w.add(new Worker(154.2, 3.3, { facing: -1, father: true }));
    father.setDrain(0.6); father.z = -0.8;
    f.fLever = w.add(new Lever(154.9, 3.3, { by: [] }));
    // kurdeleli kavanoz: içinde koyu bir figür olan cam (fener değil) — içteki ışık zayıf ve sıcak, camı parlatmaz
    const JH = 0.62, JY = 4.22; // alt ucu podyumdaki bandın (üstü 4.0) üstünde kalır
    f.sisJar = w.add(new Jar(140, JY, -0.9, { ribbon: true, height: JH, glow: 0xffd8a8 }));
    f.sisJar.glowL.intensity = 1.8; f.sisJar.glowL.range = 0.8; // yalnız camın içini aydınlatır: figür siluet okunur
    // içteki koyu figür camı biraz daha doldursun (dar kavanoz: R≈0.1 m, yüzü kameraya dönük kalır, camdan taşmaz)
    for (const ch of f.sisJar.blob.children) ch.scale.multiplyScalar(1.12);
    // kavanoz podyumun üstünde havada durmasın: tavandaki raydan tel ile asılı, rayda kayar
    w.deco(148, 7.0, -0.9, 20, 0.08, 0.1, { tex: 'metal', color: '#232528', castShadow: false });
    { const wl = 7.0 - JY - JH, wire = new THREE.Mesh(new THREE.BoxGeometry(0.02, wl, 0.02), new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.8 }));
      wire.position.set(0, JH + wl / 2, 0); f.sisJar.group.add(wire); f.sisWire = wire;
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 12), wire.material); hook.position.set(0, JH + 0.03, 0); f.sisJar.group.add(hook); }
    hang(143, 8.2, { intensity: 55, range: 9, angle: 0.6 }); hang(154.5, 8.2, { intensity: 70, range: 9, angle: 0.6, color: 0xfff0d0 });
    w.trigger(133, -1, 0.5, 8, () => fatherScene(w, game));
    w.trigger(156, -9, 6, 3, () => game.nextLevel());

    return {
      at: FACTORY.checkpoints[cp],
      onStart: (ww) => { ww.camera.bounds.minX = -9; if (cp === 0 && !game.replay) intro(ww, game); },
    };
  },
};

async function intro(w, game) {
  await game.director.run(async c => {
    c.camTo({ x: 6, y: 3, dist: 12, height: 1.2, k: 50, fov: 34 });
    await c.wait(0.2);
    c.camTo({ x: 4, y: 1.6, dist: 9.5, height: 0.6, k: 0.4, fov: 32 });
    w.boy.walkTo(3.5, { speed: 1.0 });
    await c.wait(3.0);
  }, { letterbox: true });
}

// Dikiş makinesi: kavanozlardaki çocuk gölgeleri köpek olur
async function stitcherScene(w, game) {
  const f = w.flags;
  if (f.stitched) return;
  f.stitched = true;
  const boy = w.boy, quick = stitchSeen;
  stitchSeen = true;
  await game.director.run(async c => {
    boy.vx = 0; boy.face(-1);
    if (!quick) {
      // ters yönde yürüyen gri işçiler bandın önünden çekilir (kadraj dışındayken; yollarına devam ederler)
      for (const wk of f.walkers || []) if (wk.x > 78 && wk.x < 99) wk.x -= 16;
      // bandın arkasındaki duvar soğuk mavi aydınlanır: mürekkep çocuklar aydınlık zemin önünde siluet okunur
      const back = w.light({ x: 88.6, y: 2.7, z: -5.2, point: true, kind: 'soft', color: 0x9db8ff, intensity: 0, range: 7.5, glow: false, volume: false, burnShadow: false, scareHound: false, owner: 'stitch' });
      back.baseIntensity = 11; c.tween(back, 'intensity', 11, 1.0);
      const belt = f.stitchBelt; belt.speed = 2.1;
      // bandın 4–5 m yakınından, hafif yukarıdan: kayış yüzeyi, kızaklar ve merdaneler okunur; kamera çocukları izler
      c.camTo({ x: 87.8, y: 2.75, z: -3.2, dist: 6.4, height: 1.3, k: 30, fov: 34, cut: true });
      const ov = c.cam.override; ov.k = 3;
      // küçük çocuk gölgeleri bant üstünde makineye çekilir
      const kids = [];
      for (let i = 0; i < 3; i++) {
        const k = instance('boy', { height: 0.9 });
        const m = makeInkMaterial({ opacity: 0.97, wobble: 0.02, glow: 0x3a5aa8, glowAmt: 0.05 });
        applyMaterial(k, m);
        k.position.set(84.2 + i * 1.5, STITCH_TOP, -3.2); k.rotation.y = Math.PI / 2;
        k.userData.m = m; k.userData.s0 = k.scale.x; w.scene.add(k); kids.push(k);
      }
      const ka = { x: 0 };
      await c.wait(0.9);
      c.tween(ka, 'x', 9.5, 4.5, 'linear');
      const upd = (dt, ww) => {
        if (c.cam.override === ov) ov.x = Math.min(93.0, 87.8 + Math.max(0, ka.x - 0.6));
        for (const [i, k] of kids.entries()) {
        k.position.x = 84.2 + i * 1.5 + ka.x; k.position.y = STITCH_TOP + Math.abs(Math.sin(ww.time * 7 + i)) * 0.015; // kayışın titreşimi
        k.rotation.z = Math.sin(ww.time * 2.3 + i * 2) * 0.05 - 0.06; // geri çekilmeye çalışır gibi
        const close = 95.6 - k.position.x;
        if (close < 1.2) { k.scale.setScalar(Math.max(0.01, close / 1.2) * k.userData.s0); k.userData.m.userData.u.flicker.value = 1; }
        k.visible = close > 0.02;
      } };
      w.updaters.push(upd);
      c.sfx('steam_burst', { x: 96, y: 3 });
      await c.wait(2.6);
      c.audio.silence?.(2.4);
      c.camTo({ x: 94.6, y: 2.4, dist: 7, height: 0.2, k: 0.8, fov: 32 });
      await c.wait(2.2);
      w.updaters.splice(w.updaters.indexOf(upd), 1);
      for (const k of kids) w.scene.remove(k);
      belt.speed = 0.5; c.tween(back, 'intensity', 0, 1.5).then(() => { back.on = false; });
    } else {
      c.camTo({ x: 97, y: 1.8, dist: 8, height: 0.3, k: 2, fov: 32 });
      await c.wait(0.6);
    }
    c.sfx('sparks', { x: 96, y: 1.5 }); c.sfx('impact_big', { x: 96, y: 1 });
    c.stinger(quick ? 'dread' : 'shock');
    c.shake(0.3, 0.6); c.flash(0.4, 0.4);
    const h = w.add(new Hound(96.0, 0, { facing: 1 }));
    h.mode = 'scripted';
    h.mat.userData.u.dissolve.value = 1;
    c.tween(h.mat.userData.u.dissolve, 'value', 0, 1.2, 'out');
    w.burst.emit(96.0, 0.6, -0.3, 60, { color: 0x000000, speed: 2, up: 1, life: 1.2, gravity: -2 });
    h.play('alert');
    await c.wait(quick ? 0.8 : 1.6);
    h.play('bark'); c.sfx('hound_snarl', { x: 96.6, y: 0.5 });
    if (!quick) {
      c.camTo({ x: (boy.x + h.x) / 2, y: 1.2, dist: 7.5, height: 0.3, k: 1.5, fov: 30 });
      await c.wait(1.0);
    }
    boy.face(1);
    f.hound = h;
  }, { letterbox: !quick });
  // kovalamaca: köpek ilk saniyelerde biraz yavaş; çocuk durmadan koşarsa kapıya yetişir
  const h = f.hound;
  h.mode = 'chase'; h.radius = 40; h.speed = 2.4; h._growl.setGain(0.9, 0.3);
  w.audio.music?.('chase', { intensity: 0.8 });
  after(w, 1.6, () => { h.speed = 3.3; });
}

// Baba kolu çeker. Çekimler: geniş (çocuk + raydaki kavanoz) → kavanozu izleyen yakın çekim (cam, içinde koyu
// figür) → çocuğun tepkisi → çocuk ve baba aynı kadrajda → babanın yüzü → kol (y≈4: baş bantların içinde) →
// kavanozun yavaş düşüşü (kadrajda) → çocuğun yıkılışı
async function fatherScene(w, game) {
  const f = w.flags, boy = w.boy, fa = f.father, jar = f.sisJar;
  if (f.fatherDone) return;
  f.fatherDone = true;
  const JX = 156.6, JH = jar.height, cam = game.cam;
  let follow = null; // etkin çekimi her karede bir hedefe bağlar (kavanozu izleyen kamera)
  const fu = () => { if (follow && cam.override === follow.ov) follow.fn(follow.ov); };
  w.updaters.push(fu);
  const shot = (o, fn) => { c0.camTo({ k: 30, cut: true, ...o }); const ov = cam.override; ov.k = o.kk ?? 4; follow = fn ? { ov, fn } : null; return ov; };
  let c0 = null;
  try {
    await game.director.run(async c => {
      c0 = c;
      boy.face(1);
      // 1) geniş: çocuk solda, kavanoz rayda yola çıkar
      c.camTo({ x: 139.8, y: 2.6, dist: 12.4, height: 0.5, k: 0.9, fov: 34 });
      const ride = c.tween(jar, 'x', JX, 11.0, 'linear');
      await c.wait(2.2);
      // 2) kavanozu izleyen yakın çekim: cam, kurdele, içinde dizlerini kucaklamış koyu figür
      shot({ x: jar.x, y: jar.y + JH * 0.42, z: jar.z, dist: 2.3, height: 0.24, fov: 30, kk: 6 },
        ov => { ov.x = jar.x + 0.06; ov.y = jar.y + JH * 0.42; });
      c.audio.music?.('lullaby', { degrade: 0.45, gain: 0.5, fade: 2 });
      await c.wait(2.8);
      // 3) çocuğun tepkisi: başını kaldırır, nefesi kesilir
      boy.yawOffset = -0.65; // yüzü yarım kameraya döner
      shot({ x: boy.x + 0.45, y: boy.y + 0.95, dist: 2.9, height: -0.12, fov: 30 });
      boy.play('look', { fade: 0.25 });
      c.sfx('gasp', { x: boy.x, y: boy.y + 1, gain: 0.5 });
      await c.wait(1.0);
      // 4) çocuk koşmaya başlar; çocuk ve baba aynı kadrajda, baba başını çevirir; kavanoz aralarında rayda
      boy.yawOffset = 0;
      boy.walkTo(144.5, { speed: 3.4, anim: 'run' });
      await c.wait(0.45);
      shot({ x: 147.6, y: 3.0, dist: 13, height: 0.45, fov: 34, kk: 1 });
      await c.wait(0.7);
      fa.yawOffset = 0.6;
      fa.play('dumb', { fade: 0.3 });
      await c.wait(2.2);
      // 5) babanın yüzü
      shot({ x: fa.x - 0.25, y: fa.y + 1.45, z: fa.z, dist: 3.0, height: 0.05, fov: 28 });
      c.audio.music?.('none', { fade: 0.5 });
      c.audio.silence?.(2.4);
      await c.wait(1.8);
      // 6) kol: y≈4.3'ten — babanın başı, kol ve gelen kavanoz bantların içinde
      shot({ x: 155.0, y: 4.3, z: -0.85, dist: 5.6, height: 0.15, fov: 32, kk: 1 });
      fa.yawOffset = 0; fa.face(1);
      await c.wait(0.5);
      fa.play('push', { loop: false, clamp: true, fade: 0.15, timeScale: 1.6 });
      c.sfx('lever', { x: fa.x, y: 3.5 });
      w.tween(f.fLever.handle.rotation, 'z', -0.6, 0.35, 'out');
      c.stinger('shock');
      await c.wait(0.55);
      await ride;
      // 7) kavanoz bırakılır: kısa bir sarsıntı, sonra kadrajın içinde yavaşça oluğa düşer
      c.sfx('chain_rattle', { x: JX, y: 3 });
      const y0 = jar.y;
      shot({ x: JX - 0.6, y: y0 - 0.2, z: -0.9, dist: 6.2, height: 0.9, fov: 32, kk: 3 },
        ov => { ov.y = Math.max(0.9, jar.y - 0.2); });
      await c.tween(jar, 'y', y0 + 0.05, 0.12, 'out');
      await c.wait(0.35);
      if (f.sisWire) f.sisWire.visible = false; // tel kopar
      fa.walkTo(139, { speed: 0.9 });
      await c.tween(jar, 'y', -5, 2.6, 'in');
      c.sfx('glass_break', { x: JX, y: -5, gain: 0.3 });
      // 8) çocuğun tepkisi: dizlerinin üstüne çöker
      shot({ x: boy.x + 0.45, y: boy.y + 0.75, dist: 3.4, height: 0.3, fov: 30 });
      boy.play('kneel', { loop: false, clamp: true, fade: 0.3, timeScale: 0.7 });
      boy.exert = Math.max(boy.exert, 0.9); c.audio.breath?.('exert');
      await c.wait(2.2);
      boy.play('idle', { fade: 0.6 }); boy.pant(0.4);
      follow = null;
      c.camTo({ x: boy.x + 2, y: 1.6, dist: 9.5, height: 0.6, k: 0.8, fov: 32 });
      await c.wait(1.0);
    }, { letterbox: true });
  } finally {
    const i = w.updaters.indexOf(fu); if (i >= 0) w.updaters.splice(i, 1);
  }
  // baba podyumun ucuna yürür; kadrajdan çıkınca (ya da en geç 25 sn sonra) kaldırılır — gözün önünde kaybolmaz
  const t0 = w.time, gone = (dt, ww) => {
    if (!ww.entities.includes(fa)) return ww.updaters.splice(ww.updaters.indexOf(gone), 1);
    if (Math.abs(fa.x - ww.camera.focus.x) > 11 || ww.time - t0 > 25) { ww.updaters.splice(ww.updaters.indexOf(gone), 1); ww.remove(fa); }
  };
  w.updaters.push(gone);
}

// Boru propu malzemesi: doku korunur ama koyu çelik tonuna çekilir; parlak/doygunluğu düşük (beyaz kadran) bölgeler
// bastırılır, hafif metalik parlama ışıkları yakalar (çevre haritası yok: metalness ılımlı tutulur)
function pipeMaterial(w) {
  if (w._pipeM) return w._pipeM;
  const src = instance('pipes'); let map = null;
  src.traverse(o => { if (o.isMesh && o.material?.map) map = o.material.map; });
  const m = new THREE.MeshStandardMaterial({ map, color: 0xd6d2cc, roughness: 0.4, metalness: 0.35 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float l = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float sat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        vec3 steel = vec3(l) * vec3(0.78, 0.8, 0.84);
        diffuseColor.rgb = mix(diffuseColor.rgb, steel, 0.6);
        diffuseColor.rgb *= mix(1.0, 0.32, smoothstep(0.42, 0.75, l) * (1.0 - smoothstep(0.05, 0.25, sat))); }`);
  };
  m.customProgramCacheKey = () => 'factoryPipes';
  return (w._pipeM = m);
}

// Fabrika kapısı + lento: perçinli kaburgalar, açık renkli kenar pervazı (kenar parlaması), altta uyarı şeridi
// ve lentonun altında küçük kafesli bir lamba (kapı açılırken yanıp söner). Kapı kutusu kameradan çoğunlukla
// yan yüzüyle görünür (2.5 m derin), bu yüzden ayrıntı yan yüzlere de konur.
function dressDoor(w, door, lin) {
  const M = w._doorMats ??= (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 16;
    const x = c.getContext('2d'); x.fillStyle = '#c99a1e'; x.fillRect(0, 0, 64, 16); x.fillStyle = '#141414';
    for (let i = -16; i < 64; i += 16) { x.beginPath(); x.moveTo(i, 16); x.lineTo(i + 8, 16); x.lineTo(i + 16, 0); x.lineTo(i + 8, 0); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    return {
      rib: new THREE.MeshStandardMaterial({ color: 0x5c6168, roughness: 0.42, metalness: 0.6 }),
      edge: new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.35, metalness: 0.55, emissive: 0x1c1e21 }),
      rivet: new THREE.MeshStandardMaterial({ color: 0x9a9ea4, roughness: 0.3, metalness: 0.7, emissive: 0x141518 }),
      haz: new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, metalness: 0.1 }),
      lamp: new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.5, metalness: 0.6 }),
      bulb: new THREE.MeshBasicMaterial({ color: 0xffc070, fog: false }),
      rivetG: new THREE.SphereGeometry(0.022, 6, 4),
    };
  })();
  const { w: dw, h } = door, D = 2.5, m = door.mesh;
  const box = (sx, sy, sz, x, y, z, mat, par = m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); b.position.set(x, y, z); b.castShadow = false; b.receiveShadow = true; par.add(b); return b; };
  const hazard = (len, x, y, z, ry, par = m) => {
    const g = new THREE.PlaneGeometry(len, 0.2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 0.32);
    const p = new THREE.Mesh(g, M.haz); p.position.set(x, y, z); p.rotation.y = ry; p.receiveShadow = true; par.add(p);
  };
  const rivets = [];
  // kapı kanadı (yerel: x ±dw/2, y 0..h, z ±1.25)
  for (const fy of [0.2, 0.5, 0.8]) {
    box(dw + 0.05, 0.07, D + 0.03, 0, h * fy, 0, M.rib); // kutu yüzleriyle çakışmasın (z-fighting)
    for (let z = -1.1; z <= 1.11; z += 0.27) for (const sx of [-1, 1]) rivets.push([sx * (dw / 2 + 0.026), h * fy + 0.06, z]);
  }
  for (const ez of [-1, 1]) {
    box(dw + 0.04, h + 0.01, 0.09, 0, h / 2, ez * (D / 2 - 0.03), M.edge);
    for (let y = 0.25; y < h - 0.1; y += 0.32) for (const sx of [-1, 1]) rivets.push([sx * (dw / 2 + 0.021), y, ez * (D / 2 - 0.03)]);
  }
  for (const sx of [-1, 1]) hazard(D - 0.14, sx * (dw / 2 + 0.004), 0.14, 0, sx * Math.PI / 2);
  hazard(dw, 0, 0.14, D / 2 + 0.004, 0);
  const ri = new THREE.InstancedMesh(M.rivetG, M.rivet, rivets.length), mx = new THREE.Matrix4();
  rivets.forEach((p, i) => ri.setMatrixAt(i, mx.makeTranslation(p[0], p[1], p[2]))); m.add(ri);
  // lento: alt kenarda perçinli köşebent + ön dikey kenarlarda açık pervaz
  const lg = new THREE.Group(); w.scene.add(lg);
  const lx = lin.x + lin.w / 2, lz = (lin.z0 + lin.z1) / 2, ld = lin.z1 - lin.z0;
  box(lin.w + 0.05, 0.12, ld + 0.05, lx, lin.y + 0.06, lz, M.edge, lg);
  for (const sx of [-1, 1]) box(0.07, 2.4, 0.07, lx + sx * (lin.w / 2 - 0.01), lin.y + 1.2, lin.z1 - 0.01, M.edge, lg);
  const lr = [];
  for (let z = lin.z0 + 0.2; z < lin.z1 - 0.1; z += 0.3) for (const sx of [-1, 1]) lr.push([lx + sx * (lin.w / 2 + 0.028), lin.y + 0.06, z]);
  for (let x = lin.x + 0.12; x < lin.x + lin.w - 0.05; x += 0.22) lr.push([x, lin.y + 0.06, lin.z1 + 0.03]);
  const lri = new THREE.InstancedMesh(M.rivetG, M.rivet, lr.length); lr.forEach((p, i) => lri.setMatrixAt(i, mx.makeTranslation(p[0], p[1], p[2]))); lg.add(lri);
  // lentonun altında, yaklaşma tarafında kafesli lamba (kapı kanadının dışında; çocuğun başının çok üstünde)
  const ax = lin.x + 0.1, ay = lin.y - 0.14, az = Math.min(lin.z1, 1.0) - 0.05;
  box(0.03, 0.1, 0.03, ax, lin.y - 0.05, az, M.lamp, lg);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.14, 10), M.lamp); body.position.set(ax, ay, az); lg.add(body);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), M.bulb); bulb.position.set(ax, ay - 0.09, az); lg.add(bulb);
  for (const r of [0, Math.PI / 2]) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.006, 4, 12, Math.PI), M.lamp); c.position.set(ax, ay - 0.07, az); c.rotation.set(0, r, Math.PI); lg.add(c); }
  const L = w.light({ x: ax - 0.05, y: ay - 0.2, z: az, point: true, kind: 'soft', color: 0xffb468, intensity: 4, range: 4.5, glowSize: 0.32, flicker: 0.03, volume: false, burnShadow: false, scareHound: false });
  // kapı hareket ederken uyarı lambası atar
  w.updaters.push((dt, ww) => {
    const moving = door.offset > 0.03 && door.offset < door.h - 0.22;
    L.intensity = moving ? 4 + 4.5 * Math.max(0, Math.sin(ww.time * 11)) : 4;
  });
}

// Dikiş makinesine giren konveyör: yan raylar, koyu kauçuk kayış üstünde akan kızaklar, uçlarda merdaneler,
// altta merdane sırası ve çaprazlı ayaklar. belt.speed (m/sn) kızakları kaydırır (kayışın döndüğü okunur).
function stitchBelt(w, x0, x1, top, z) {
  const L = x1 - x0, cx = (x0 + x1) / 2, W = 0.82, g = new THREE.Group(); w.scene.add(g);
  const steel = new THREE.MeshStandardMaterial({ color: 0x55595f, roughness: 0.45, metalness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.6, metalness: 0.5 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.85, metalness: 0.0 });
  const cleatM = new THREE.MeshStandardMaterial({ color: 0x6a6b6e, roughness: 0.5, metalness: 0.4 });
  const paint = new THREE.MeshStandardMaterial({ color: 0x8a6d1c, roughness: 0.6, metalness: 0.3 });
  const box = (sx, sy, sz, x, y, zz, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, zz); b.castShadow = true; b.receiveShadow = true; g.add(b); return b; };
  box(L, 0.05, W, cx, top - 0.025, z, rubber);                                   // kayış
  for (const sz of [-1, 1]) {
    box(L + 0.1, 0.2, 0.06, cx, top - 0.02, z + sz * (W / 2 + 0.03), paint);    // boyalı yan ray (kayıştan biraz yüksek)
    box(L + 0.1, 0.05, 0.07, cx, top - 0.14, z + sz * (W / 2 + 0.03), steel);
  }
  const rollG = new THREE.CylinderGeometry(0.13, 0.13, W + 0.04, 16); rollG.rotateX(Math.PI / 2);
  for (const ex of [x0, x1]) { const r = new THREE.Mesh(rollG, steel); r.position.set(ex, top - 0.11, z); g.add(r); }
  // tahrik ucu: motor kutusu + kayış muhafazası (bandın başı bir makine olarak okunur)
  box(0.7, 0.55, 0.5, x0 + 0.1, top - 0.55, z + W / 2 + 0.3, dark);
  box(0.18, 0.5, 0.06, x0 + 0.25, top - 0.25, z + W / 2 + 0.08, paint);
  { const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 16), steel); hub.rotation.x = Math.PI / 2; hub.position.set(x0, top - 0.11, z + W / 2 + 0.08); g.add(hub); }
  const rG = new THREE.CylinderGeometry(0.05, 0.05, W, 10); rG.rotateX(Math.PI / 2);
  for (let x = x0 + 0.5; x < x1 - 0.3; x += 0.55) { const r = new THREE.Mesh(rG, dark); r.position.set(x, top - 0.12, z); g.add(r); }
  box(L, 0.04, W, cx, top - 0.2, z, rubber);                                     // dönüş kayışı (altta)
  for (let x = x0 + 0.4; x < x1; x += 2.6) {
    for (const sz of [-1, 1]) box(0.08, top - 0.2, 0.08, x, (top - 0.2) / 2, z + sz * (W / 2 - 0.02), dark);
    box(0.05, 0.05, W, x, 0.5, z, dark);
    const br = box(0.04, Math.hypot(W, top - 0.9), 0.04, x, (top - 0.2 + 0.5) / 2 + 0.05, z, dark); br.rotation.x = Math.atan2(W, top - 0.9); // çapraz
  }
  // kızaklar: kayış üstünde x boyunca akar
  const N = Math.floor(L / 0.45), cl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.045, W - 0.06), cleatM, N), mx = new THREE.Matrix4();
  g.add(cl);
  const belt = { speed: 0.5, group: g, off: 0 };
  const place = () => { for (let i = 0; i < N; i++) { const x = x0 + ((i * 0.45 + belt.off) % (N * 0.45)); cl.setMatrixAt(i, mx.makeTranslation(x, top + 0.012, z)); } cl.instanceMatrix.needsUpdate = true; };
  place();
  w.updaters.push((dt) => { if (!belt.speed) return; belt.off = (belt.off + belt.speed * dt) % (N * 0.45); place(); });
  return belt;
}

// Yüksek pencerelerin kirli, buzlu camı: yukarısı açık gökyüzü, aşağısı is; düz beyaz pano gibi parlamaz
function grimyGlass(R) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const x = c.getContext('2d'); x.scale(2, 2); const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#9aa6b4'); g.addColorStop(0.55, '#77818c'); g.addColorStop(1, '#4a4f55');
  x.fillStyle = g; x.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(30,28,24,${0.03 + R() * 0.1})`; const s = 0.4 + R() * 1.6; x.fillRect(R() * 64, 30 + R() * 98, s, s * (1 + R() * 6)); } // is lekeleri ve akıntılar
  for (let i = 0; i < 3; i++) { x.fillStyle = 'rgba(20,20,20,0.3)'; x.fillRect(Math.floor(R() * 4) * 16 + 1, Math.floor(R() * 3) * 42 + 1, 14, 40); } // kapalı/boyalı birkaç cam
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
