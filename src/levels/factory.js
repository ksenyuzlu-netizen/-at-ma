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

export const FACTORY = {
  id: 'factory',
  env: {
    fog: 0x2e2c2a, fogDensity: 0.028, bg: 0x141312, hemi: 1.1, sky: 0xa8a49c, ground: 0x3a342e, moon: 1.3, moonColor: 0xdcd6c8, fill: 2.4,
    moonDir: [-0.45, 0.9, 0.55],
    grade: { exposure: 1.15, bloom: 0.7, desat: 0.45, lift: [0.03, 0.028, 0.025], tint: [1.03, 1.0, 0.95], vignette: 0.6, grain: 0.06, contrast: 1.12 },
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
    // asılı fabrika lambaları (sıcak, zayıf)
    const hang = (x, y = 6, o = {}) => {
      w.deco(x, y + 2.5, -0.6, 0.04, 5, 0.04, { color: '#111', castShadow: false });
      w.deco(x, y + 0.08, -0.6, 0.7, 0.16, 0.7, { tex: 'metal', color: '#222', castShadow: false });
      const L = w.light({ x, y, z: -0.6, dir: -Math.PI / 2, angle: 0.55, range: y + 1, kind: 'soft', color: 0xffe2b0, intensity: 30, volume: 0.18, glowSize: 0.25, flicker: 0.05, burnShadow: false, scareHound: false, ...o });
      L.coneIntensity = 0.16; return L;
    };
    for (const x of [6, 24, 50, 70, 86, 110, 128]) hang(x, 6.5);
    // yüksek pencereler + toz huzmeleri (soğuk gün ışığı)
    const winM = new THREE.MeshBasicMaterial({ color: 0xb8c4d0, fog: false });
    for (let x = -4; x < 190; x += 18) {
      const win = w.deco(x, 9, -7.2, 3.2, 3.6, 0.1, { material: winM, castShadow: false });
      for (const dx of [-0.8, 0, 0.8]) w.deco(x + dx, 9, -7.1, 0.08, 3.6, 0.1, { color: '#1a1a1a', castShadow: false });
      w.deco(x, 9, -7.1, 3.2, 0.08, 0.1, { color: '#1a1a1a', castShadow: false });
      const sh = makeShaft({ w: 3.2, h: 12, color: 0xb0c0d8, intensity: 0.04 });
      sh.position.set(x + 2.6, 4.6, -4.2); sh.rotation.x = -0.45; sh.rotation.z = 0.42; w.scene.add(sh);
    }
    for (let x = 0; x < 200; x += 14 + R() * 6) w.prop('pipes', x, 0.5 + R() * 3, -6.6, { height: 3 + R() * 2, rotY: R() < 0.5 ? 0 : Math.PI });

    // ---------------- A: kendiliğinden açılan büyük kapı ----------------
    const g0 = w.add(new Door(13, 0, { w: 0.6, h: 4.5, heavy: true, open: cp > 0 }));
    w.block(12.6, 4.5, 1.2, 8, { mat: 'metal', tex: 'metal', color: '#3a3b3e', depth: 4, front: 1 });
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
      w.trigger(x - 3.0, -1, 0.4, 6, () => d.open(w));
      watcherCam(w, x + 1.6, 4.6 + (i % 2) * 0.4);
    }
    // ters yönde yürüyen gri insanlar (arka plan)
    for (let i = 0; i < 6; i++) { const wk = w.add(new Worker(84 + i * 1.5, 0, { facing: -1, path: [40 + i * 1.5], speed: 0.6 })); wk.z = -2.4; }
    cpTrigger(w, 2, 56);
    cpTrigger(w, 3, 85);

    // ---------------- D: dikiş makinesi ----------------
    w.prop('stitcher', 96, 0, -3.4, { height: 7.5 });
    w.prop('conveyor', 88, 2.4, -3.2, { height: 0.8 });
    for (const lx of [86.6, 89.4]) w.deco(lx, 1.2, -3.2, 0.22, 2.4, 0.22, { tex: 'metal', color: '#2c2d2f' }); // bant havada durmasın: ayaklar
    const st = w.light({ x: 96, y: 3.2, z: -1.6, kind: 'soft', point: true, color: 0x6a8cff, intensity: 6, range: 7, glowSize: 0.5, volume: false });
    w.updaters.push((dt, ww) => { const t = ww.time; st.intensity = 5 + Math.sin(t * 9) * 1.5 + Math.max(0, Math.sin(t * 1.7) * Math.sin(t * 5.3) - 0.6) * 9; /* zamana bağlı kıvılcım (tek karelik çakma yok) */ });
    w.trigger(100.2, -1, 0.5, 6, () => stitcherScene(w, game));
    if (cp >= 4) f.stitched = true;
    // kovalamaca parkuru
    w.block(104, 0, 0.8, 0.55, { mat: 'metal', tex: 'metal', color: '#4a4c50', depth: 1.5, front: 0.8 });
    w.block(109.5, 0, 0.8, 0.6, { mat: 'metal', tex: 'metal', color: '#4a4c50', depth: 1.5, front: 0.8 });
    const d2 = w.add(new Door(116, 0, { w: 0.5, h: 3.4, open: cp < 4 }));
    w.block(115.5, 3.4, 1.0, 9, { mat: 'metal', tex: 'metal', color: '#3a3b3e', depth: 3, front: 0.8 });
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
    f.sisJar = w.add(new Jar(140, 4.0, -0.9, { ribbon: true, height: 0.5, glow: 0xffa040 }));
    f.sisJar.glowL.intensity = 3; f.sisJar.glowL.range = 2.6;
    // kavanoz podyumun üstünde havada durmasın: tavandaki raydan tel ile asılı, rayda kayar
    w.deco(148, 7.0, -0.9, 20, 0.08, 0.1, { tex: 'metal', color: '#232528', castShadow: false });
    { const wire = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.5, 0.02), new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.8 }));
      wire.position.set(0, 0.5 + 1.25, 0); f.sisJar.group.add(wire); }
    hang(143, 8.2, { intensity: 55, range: 9 }); hang(154.5, 8.2, { intensity: 70, range: 9, color: 0xfff0d0 });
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
      c.camTo({ x: 93, y: 3.2, dist: 11, height: 0.6, k: 0.8, fov: 34 });
      await c.wait(1.4);
      // küçük çocuk gölgeleri bant üstünde makineye çekilir
      const kids = [];
      for (let i = 0; i < 3; i++) {
        const k = instance('boy', { height: 0.8 });
        const m = makeInkMaterial({ opacity: 0.95, wobble: 0.02, glow: 0x223366, glowAmt: 0.3 });
        applyMaterial(k, m);
        k.position.set(86 + i * 1.3, 3.2, -3.0); k.rotation.y = Math.PI / 2;
        k.userData.m = m; k.userData.s0 = k.scale.x; w.scene.add(k); kids.push(k);
      }
      const ka = { x: 0 };
      c.tween(ka, 'x', 9.5, 4.5, 'linear');
      const upd = () => { for (const [i, k] of kids.entries()) { k.position.x = 86 + i * 1.3 + ka.x; const close = 96 - k.position.x; if (close < 1.2) { k.scale.setScalar(Math.max(0.01, close / 1.2) * k.userData.s0); k.userData.m.userData.u.flicker.value = 1; } } };
      w.updaters.push(upd);
      c.sfx('steam_burst', { x: 96, y: 3 });
      await c.wait(2.4);
      c.audio.silence?.(2.4);
      c.camTo({ x: 95, y: 2.4, dist: 7, height: 0.2, k: 0.8, fov: 32 });
      await c.wait(2.2);
      w.updaters.splice(w.updaters.indexOf(upd), 1);
      for (const k of kids) w.scene.remove(k);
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

// Baba kolu çeker
async function fatherScene(w, game) {
  const f = w.flags, boy = w.boy, fa = f.father, jar = f.sisJar;
  if (f.fatherDone) return;
  f.fatherDone = true;
  await game.director.run(async c => {
    boy.vx = 0; boy.face(1);
    c.camTo({ x: 143, y: 3.2, dist: 8.5, height: 0.5, k: 0.9, fov: 34 });
    // kurdeleli kavanoz bantta ilerler
    const ride = c.tween(jar, 'x', 155.6, 9.0, 'linear');
    await c.wait(2.0);
    c.camTo({ x: 145, y: 4.1, dist: 3.4, height: 0.15, k: 0.8, fov: 30 });
    c.audio.music?.('lullaby', { degrade: 0.45, gain: 0.5, fade: 2 });
    await c.wait(2.4);
    boy.walkTo(boy.x + 6, { speed: 3.4, anim: 'run' });
    c.camTo({ x: 150, y: 2.8, dist: 10.5, height: 0.5, k: 1.0, fov: 34 });
    await c.wait(1.2);
    // baba çocuğa bakar
    fa.yawOffset = 0.6;
    fa.play('dumb', { fade: 0.3 });
    await c.wait(1.2);
    c.camTo({ x: fa.x - 0.3, y: 4.7, dist: 3.0, height: 0.1, k: 1.1, fov: 28 });
    c.audio.music?.('none', { fade: 0.5 });
    c.audio.silence?.(2.4);
    await c.wait(2.4);
    // ...ve kolu çeker
    fa.yawOffset = 0; fa.face(1);
    fa.play('push', { loop: false, clamp: true, fade: 0.15, timeScale: 1.6 });
    c.sfx('lever', { x: fa.x, y: 3.5 });
    w.tween(f.fLever.handle.rotation, 'z', -0.6, 0.35, 'out');
    c.stinger('shock');
    c.camTo({ x: 153, y: 2.6, dist: 9, height: 0.4, k: 1.4, fov: 32 });
    await ride;
    c.sfx('chain_rattle', { x: 156, y: 3 });
    c.tween(jar, 'y', -8, 1.4, 'in');
    await c.wait(1.5);
    c.sfx('glass_break', { x: 158, y: -5, gain: 0.3 });
    // baba arkasını döner, gider
    fa.walkTo(139, { speed: 0.9 });
    await c.wait(1.6);
    c.camTo({ x: boy.x + 2, y: 1.6, dist: 9.5, height: 0.6, k: 0.8, fov: 32 });
    boy.exert = Math.max(boy.exert, 0.9); boy.pant(0.4); c.audio.breath?.('exert');
    await c.wait(1.0);
  }, { letterbox: true });
  after(w, 12, () => w.remove(fa));
}
