// BÖLÜM IV — Arşiv ve Kalp. Kavanozun peşinde en dibe. Duvarda çocuğun fotoğrafı daire içinde.
// Sessiz ev filmi: annenin gölgesi kendi kendine oynar; uzun kış; anne ışığa yürür, kasaba alkışlar.
// Kapılar arkadan kapanır: kavanoz boştur — yemdi. Dev lambanın içinde, aynı atkıyı takan sönen silüet.
import * as THREE from 'three';
import { Searchlight, Hunter, Worker } from '../entities/creatures.js';
import { Crate, Lever, Door, Jar } from '../entities/objects.js';
import { makeLightCone } from '../engine/fx.js';
import { photo, cpTrigger, wall, after, watcherCam, rng, MotherShade, filmScreen } from './kit.js';

const CORE = { x: 138, y: 10.5, z: -7 };

export const HEART = {
  id: 'heart',
  env: {
    fog: 0x10161a, fogDensity: 0.03, bg: 0x07090b, hemi: 1.45, sky: 0x8ea2b4, ground: 0x2a3036, moon: 1.3, moonColor: 0xb4c8dc, fill: 3.2, fillColor: 0x8ea4c0,
    moonDir: [-0.3, 0.9, 0.6],
    grade: { exposure: 1.3, bloom: 0.7, desat: 0.4, lift: [0.02, 0.03, 0.035], tint: [0.95, 1.0, 1.05], vignette: 0.65, grain: 0.07, contrast: 1.12 },
    particles: [['dust', 220]],
    fogLayers: [{ y: 0.8, z: -3.5, opacity: 0.25, color: 0x6a7c8a }, { y: 7, z: -14, opacity: 0.35, color: 0x3a4a58, w: 400 }],
    ambience: 'heart', space: 'hall', ambParams: { pulse: 0.5, pulseRate: 0.55, tension: 0.2 }, surface: 'concrete',
  },
  checkpoints: [{ x: 2, y: 0 }, { x: 33, y: 0 }, { x: 51, y: 0 }, { x: 80, y: 0 }, { x: 103, y: 0 }],
  build(w, cp, game) {
    const f = w.flags;
    const R = rng(44);
    w.killY = -20;
    // ---------------- Kabuk ----------------
    w.ground(-40, 175, 0, { mat: 'concrete', tex: 'concrete', color: '#4c5256' }); // bölüm kenarında boşluk görünmesin
    wall(w, -11.5); wall(w, 172);
    w.deco(30, 5.5, -4.2, 90, 11, 0.4, { tex: 'concrete', color: '#3b4247', rep: [24, 3] }); // arşiv arka duvarı
    w.deco(30, 7.2, -1.5, 90, 0.4, 6, { tex: 'concrete', color: '#1e2226', castShadow: false });   // alçak tavan
    w.deco(98, 6, -5, 46, 12, 0.4, { tex: 'brick', color: '#3a3f44', rep: [14, 4] });
    // asılı çıplak ampuller
    const bulb = (x, y = 5.4, o = {}) => {
      w.deco(x, y + 0.9, -0.8, 0.02, 1.8, 0.02, { color: '#111', castShadow: false });
      const L = w.light({ x, y, z: -0.8, dir: -Math.PI / 2, angle: 0.7, range: 6.5, kind: 'soft', color: 0xd8e4ff, intensity: 22, volume: 0.12, glowSize: 0.22, flicker: 0.06, burnShadow: false, scareHound: false, ...o });
      L.coneIntensity = 0.12; return L;
    };

    // ---------------- A: düşüş + arşiv rafları ----------------
    // kırık kavanoz yığını (çocuk buraya düştü)
    for (let i = 0; i < 14; i++) w.deco(-1.5 + R() * 3, 0.08 + R() * 0.15, -0.6 - R() * 1.6, 0.25 + R() * 0.3, 0.12, 0.2 + R() * 0.2, { color: '#7f97a6', castShadow: false, rotY: R() * 3, rotZ: R() - 0.5 });
    const shaftL = w.light({ x: 0, y: 9, z: -0.6, dir: -Math.PI / 2, angle: 0.18, range: 10, kind: 'soft', color: 0xbcd0ff, intensity: 40, volume: 0.35, glowSize: 0.01, burnShadow: false });
    shaftL.coneIntensity = 0.3;
    // dolap sıraları (arka plan)
    for (let x = 4; x < 32; x += 1.15) { if (R() < 0.12) continue; w.prop('cabinet', x, 0, -3.4, { height: 2.0 + (R() < 0.3 ? 0.4 : 0), rotY: 0 }); }
    for (let x = 5; x < 30; x += 1.3) w.prop('cabinet', x, 2.2, -3.6, { height: 1.6 });
    for (const x of [6, 14, 22, 30]) bulb(x);
    // tırmanma: dolap duvarı + kutu
    w.block(12, 0, 3.2, 1.55, { mat: 'metal', tex: 'metal', color: '#4a5056', depth: 1.4, front: 0.6 });
    w.prop('cabinet', 13.6, 1.55, -0.2, { height: 1.2, castShadow: false });
    w.block(21.5, 0, 1.1, 2.85, { mat: 'metal', tex: 'metal', color: '#4a5056', depth: 1.4, front: 0.6 });
    w.add(new Crate(18.5, 0));
    photo(w, 22.0, 2.85, 4);
    // tavandan kavanoz rayı: kurdeleli kavanoz sağa doğru gider (yolculuğun amacı görünür)
    w.deco(80, 6.2, -1.2, 180, 0.08, 0.08, { color: '#2a2e32', castShadow: false });
    f.railJar = w.add(new Jar(cp === 0 ? 4 : 160, 5.4, -1.2, { ribbon: true, height: 0.5, glow: 0xffa040 }));
    f.railJar.glowL.intensity = 2.5; f.railJar.glowL.range = 2.4;
    // raydaki kavanoz karanlıkta kaybolmasın: yumuşak turuncu hale (yolculuğun amacı hep görünür)
    { const halo = w.light({ x: f.railJar.x, y: 5.65, z: -1.1, point: true, range: 0.1, kind: 'soft', color: 0xffa040, intensity: 0, volume: false, glowSize: 1.3, burnShadow: false, scareHound: false });
      w.updaters.push(() => { const j = f.railJar; halo.x = j.x; halo.y = j.y + 0.25; halo.on = j.group.visible; }); }
    if (cp === 0) w.updaters.push((dt) => { const j = f.railJar; if (j.x < w.boy.x + 9) j.x += dt * 1.6; });
    cpTrigger(w, 1, 32);

    // ---------------- B: pano — daire içine alınmış çocuk ----------------
    w.picture('boardphoto', 41, 2.5, -3.975, 2.3, 3.08).receiveShadow = false;
    const desk = w.light({ x: 39.6, y: 4.4, z: -2.6, dir: -0.95, angle: 0.5, range: 5, kind: 'soft', color: 0xffe0a8, intensity: 26, volume: 0.15, glowSize: 0.2, burnShadow: false });
    desk.coneIntensity = 0.1;
    w.prop('table', 38.6, 0, -2.8, { height: 0.85 });
    w.prop('chair', 37.6, 0, -2.2, { height: 0.9, rotY: 0.6 });
    w.picture('boyphoto', 38.7, 0.88, -2.7, 0.36, 0.27, { rotZ: 0.3 });
    w.trigger(39.2, -1, 0.5, 6, () => boardScene(w, game));

    // ---------------- C: projektör odası ----------------
    w.deco(62, 3.2, -3.99, 14, 6.4, 0.1, { tex: 'concrete', color: '#2a2f34' });
    f.screen = filmScreen(w, 63.5, 3.1, -3.9, 4.4, 3.3);
    w.prop('table', 58.2, 0, -0.9, { height: 0.85 });
    w.prop('projector', 58.2, 0.85, -0.9, { height: 0.55, rotY: -0.5 });
    f.projector = w.add(new Lever(58.9, 0, { by: ['boy'], once: true, onPull: () => filmScene(w, game) }));
    f.projector.reach = 1.0;
    bulb(55, 5.2, { intensity: 10 });
    for (let i = 0; i < 7; i++) w.prop('chair', 60 + i * 1.0, 0, -2.6 + (i % 2) * 0.2, { height: 0.9, rotY: Math.PI + (R() - 0.5) * 0.4 });
    const d3 = f.d3 = w.add(new Door(72, 0, { w: 0.5, h: 3.4, open: cp >= 3 }));
    w.block(71.5, 3.4, 1.0, 9, { mat: 'metal', tex: 'metal', color: '#3a3f44', depth: 3, front: 0.8 });
    if (cp >= 3) f.filmDone = true;

    // ---------------- D: gölge bulmacası — tarayan ışık ve parmaklık ----------------
    cpTrigger(w, 3, 79);
    for (const x of [78, 100]) bulb(x, 5.6);
    const gate = w.add(new Door(92, 0, { w: 0.4, h: 3.0, model: 'gate', open: cp >= 4 }));
    gate.solid.grate = true; gate.solid.climb = false;
    w.block(91.6, 3.0, 0.8, 9, { mat: 'metal', tex: 'metal', color: '#33383d', depth: 3, front: 0.8 });
    w.add(new Lever(95.6, 0, { by: ['shadow', 'boy'], onPull: () => { gate.open(w); after(w, 0.5, () => f.sl && (f.sl.speed = 0.4)); } }));
    f.sl = w.add(new Searchlight(94, 6.8, { a0: -2.45, a1: -0.7, period: 5.2, range: 10, angle: 0.11, lethal: false, height: 1.6, z: -1.2 }));
    watcherCam(w, 90, 4.6);
    // iki yanda başı eğik bekleyen gri insanlar
    for (let i = 0; i < 6; i++) { const wk = w.add(new Worker(81 + i * 1.6, 0, { facing: i % 2 ? -1 : 1, idle: 'idle' })); wk.z = -2.6; wk.yawOffset = (i % 2 ? -1 : 1) * 0.9; }
    cpTrigger(w, 4, 102);

    // ---------------- E: kalp — tuzak ----------------
    const hall = new THREE.Group();
    // katedral benzeri kaburgalar
    for (let i = 0; i < 9; i++) {
      const x = 116 + i * 5;
      w.deco(x, 9, -9, 0.7, 18, 0.7, { tex: 'concrete', color: '#2c3238' });
      if (i % 3 === 0) { const px = x + 1.5, fg = w.deco(px, 9, 3.4, 0.35, 18, 0.35, { color: '#0a0c0e', castShadow: false });
        // ön plan kolonu kamera tam arkasına gelince görüntüyü ikiye bölmesin
        w.updaters.push((dt, ww) => { fg.visible = Math.abs(ww.camera.focus.x - px) > 2.6; }); }
    }
    w.deco(140, 9, -11, 70, 18, 0.5, { tex: 'concrete', color: '#22282d', rep: [18, 5] });
    const dBig = f.dBig = w.add(new Door(112, 0, { w: 0.8, h: 6.0, heavy: true, open: false }));
    w.block(111.6, 6.0, 1.2, 12, { mat: 'metal', tex: 'metal', color: '#2c3136', depth: 4, front: 1 });
    w.trigger(108.5, -1, 0.5, 6, () => { dBig.open(w); w.audio.setSpace?.('cathedral', 3); });
    // çekirdek (dev lamba) + içindeki anne silüeti
    f.core = w.prop('core', CORE.x, CORE.y - 6, CORE.z, { height: 11, castShadow: false });
    // kabuk yarı saydam: içteki silüet görünsün
    f.core.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.42; o.material.depthWrite = false; o.material.emissive?.set(0x4a6a96); o.material.emissiveIntensity = 0.5; o.renderOrder = 4; } });
    const inner = new THREE.Sprite(new THREE.SpriteMaterial({ map: w._glowTex, color: 0xdce8ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.9 }));
    inner.scale.set(7, 8, 1); inner.position.set(CORE.x, CORE.y - 0.4, CORE.z + 0.2); w.scene.add(inner); f.inner = inner;
    w.updaters.push((dt, ww) => { inner.material.opacity = 0.55 + 0.35 * f.coreL.level; });
    f.coreL = w.light({ x: CORE.x, y: CORE.y, z: CORE.z + 2.5, point: true, kind: 'soft', color: 0xcfe0ff, intensity: 18, range: 30, glowSize: 2.8, volume: false, pulse: 0.35, pulseRate: 0.55 });
    f.mother = w.add(new MotherShade(CORE.x, CORE.y - 1.4, { z: CORE.z + 1.4, height: 2.3, facing: 1 }));
    f.mother.yawOffset = -Math.PI / 2 - 0.15; // kameraya dönük
    f.mother.fade = 0.25;
    // kaide + boş kavanoz
    w.deco(128, 0.45, -0.6, 1.0, 0.9, 1.0, { tex: 'concrete', color: '#5a6066' });
    f.bait = w.add(new Jar(128, 0.9, -0.6, { ribbon: true, height: 0.5, glow: 0xffa040 }));
    f.baitL = w.light({ x: 128, y: 8, z: -0.6, dir: -Math.PI / 2, angle: 0.13, range: 9, kind: 'soft', color: 0xffe8c0, intensity: 60, volume: 0.4, glowSize: 0.01, burnShadow: false });
    f.baitL.coneIntensity = 0.35;
    w.trigger(126.2, -1, 0.5, 6, () => trapScene(w, game));
    // salona girince kamera geri çekilip yukarı bakar: tepedeki dev çekirdek kadrajın üstünde kesik bir disk gibi kalmasın
    w.updaters.push((dt, ww) => {
      const cam = ww.camera, bx = ww.boy?.x ?? 0;
      const k = Math.max(0, Math.min(1, (bx - 111) / 5)) * (bx < 131 ? 1 : 0);
      cam.distTarget = 11 + 6.5 * k; cam.offset.y = 0.9 + 3.2 * k;
    });

    return {
      at: HEART.checkpoints[cp],
      onStart: (ww) => { ww.camera.bounds.minX = -9; if (cp === 0 && !game.replay) intro(ww, game); },
    };
  },
};

async function intro(w, game) {
  const boy = w.boy;
  await game.director.run(async c => {
    c.camTo({ x: 0.8, y: 2.3, dist: 9.5, height: 0.9, k: 50, fov: 36 }); // düşüş: zemin kadrajda kalsın
    boy.y = 7; boy.vy = -6; boy.onGround = false;
    boy.play('fall');
    await c.until(() => boy.onGround, 3);
    c.sfx('glass_break', { x: 0, y: 0 }); c.sfx('thud', { x: 0, y: 0 });
    c.shake(0.25, 0.4);
    boy.play('kneel', { loop: false, clamp: true, fade: 0.05 });
    c.camTo({ x: 1, y: 1.4, dist: 7.5, height: 0.6, k: 0.6, fov: 34 });
    await c.wait(1.6);
    boy.play('idle', { fade: 0.6 });
    // kavanoz rayda, yukarıda uzaklaşıyor
    c.camTo({ x: 6.6, y: 3.4, dist: 13, height: 0.3, k: 0.7, fov: 34 }); // çocuk + raydaki kavanoz aynı karede
    await c.wait(1.8);
  }, { letterbox: true });
}

// Pano: daire içine alınmış fotoğraf — çocuğun kendisi
async function boardScene(w, game) {
  const f = w.flags, boy = w.boy;
  if (f.boardDone) return; f.boardDone = true;
  await game.director.run(async c => {
    boy.vx = 0;
    await boy.walkTo(40.4, { speed: 1.0 });
    boy.face(1); boy.yawOffset = Math.PI / 2; // duvara bak
    boy.play('look', { fade: 0.3 });
    c.camTo({ x: 41, y: 2.6, dist: 6, height: 0.1, k: 0.7, fov: 32 });
    await c.wait(2.0);
    c.audio.silence?.(1.6);
    c.camTo({ x: 41.05, y: 2.95, dist: 2.2, height: 0.02, k: 0.45, fov: 26 });
    await c.wait(2.4);
    c.stinger('reveal');
    c.sfx('heartbeat_single', { x: 41, y: 2 });
    c.post.ca = 0.8; c.tween(c.post, 'ca', 0, 1.5);
    await c.wait(2.0);
    boy.yawOffset = 0;
    c.camTo({ x: 43, y: 1.6, dist: 9, height: 0.6, k: 0.8, fov: 34 });
    await c.wait(0.8);
  }, { letterbox: true });
}

// Sessiz ev filmi
async function filmScene(w, game) {
  const f = w.flags, boy = w.boy, S = f.screen;
  if (f.filmDone) return; f.filmDone = true;
  const cone = makeLightCone({ length: 6.6, angle: 0.2, color: 0xe8eeff, intensity: 0.22 });
  cone.position.set(58.0, 1.1, -0.9); w.scene.add(cone);
  cone.lookAt(63.5, 3.1, -3.9);
  cone.material.uniforms.intensity.value = 0;
  const pl = w.light({ x: 63.5, y: 3.1, z: -2.5, point: true, kind: 'soft', color: 0xdfe6ff, intensity: 0, range: 7, glow: false, volume: false });
  await game.director.run(async c => {
    boy.vx = 0;
    c.sfx('film_start', { x: 58, y: 1 });
    const loop = w.audio.loop('projector', { x: 58, y: 1 });
    S.on = true; S.blank(0.5);
    c.tween(cone.material.uniforms.intensity, 'value', 0.22, 0.6);
    c.tween(pl, 'intensity', 4, 0.6);
    c.audio.music?.('lullaby', { degrade: 0.55, gain: 0.55, fade: 2 });
    await boy.walkTo(60.6, { speed: 1.0 });
    boy.face(1); boy.play('idle');
    c.camTo({ x: 62.2, y: 2.4, dist: 8.5, height: 0.3, k: 0.8, fov: 34 });
    await c.wait(1.6);
    c.camTo({ x: 63.5, y: 3.1, dist: 4.6, height: 0.0, k: 0.5, fov: 34 });
    S.show('film1'); await c.wait(4.2);       // anne bebekle; gölgesi kendi kendine oynuyor
    S.blank(0.45); await c.wait(0.25);
    S.show('film2'); c.audio.musicParam?.('degrade', 0.7); await c.wait(3.6); // uzun kış, kuyruk
    S.blank(0.45); await c.wait(0.25);
    S.show('film3'); c.sfx('applause_distant', { x: 63, y: 3, gain: 0.7 }); await c.wait(4.4); // anne ışığa yürüyor
    S.blank(0.45); await c.wait(0.25);
    S.show('film4'); c.audio.musicParam?.('degrade', 0.85); await c.wait(3.4); // kasaba aydınlık
    // film yanar
    c.sfx('film_stop', { x: 58, y: 1 });
    S.k = 1.6; S.blank(1); c.flash(0.25, 0.6);
    await c.wait(0.5);
    c.audio.music?.('none', { fade: 1.5 });
    c.tween(S, 'k', 0.05, 1.5);
    c.tween(cone.material.uniforms.intensity, 'value', 0, 1.2);
    c.tween(pl, 'intensity', 0, 1.2);
    loop.stop(1.2);
    c.camTo({ x: boy.x + 2, y: 1.8, dist: 9, height: 0.5, k: 0.7, fov: 34 });
    await c.wait(1.4);
    // kapı kendiliğinden açılır — çağrılıyor
    f.d3.open(w);
    await c.wait(1.2);
  }, { letterbox: true });
  S.on = false;
  game.checkpoint(2);
}

// Tuzak: kavanoz boş, kapılar kapanır, dev lambanın içinde anne
async function trapScene(w, game) {
  const f = w.flags, boy = w.boy, jar = f.bait, M = f.mother;
  if (f.trapped) return; f.trapped = true;
  await game.director.run(async c => {
    boy.vx = 0;
    c.camTo({ x: 127.5, y: 1.4, dist: 6, height: 0.3, k: 0.8, fov: 32 });
    await boy.walkTo(127.3, { speed: 1.1 });
    boy.face(1); boy.play('look', { fade: 0.3 });
    await c.wait(0.8);
    c.camTo({ x: 128, y: 1.2, dist: 2.4, height: 0.05, k: 0.7, fov: 28 });
    await c.wait(1.4);
    // kavanozun içindeki gölge... sadece bir boya lekesi gibi çözülür: boş
    c.tween(jar.inkMat.userData.u.dissolve, 'value', 1, 1.6);
    c.sfx('jar_clink', { x: 128, y: 1 });
    await c.wait(2.0);
    // kapı arkadan çarpar
    c.audio.silence?.(0.6);
    await c.wait(0.6);
    f.dBig.close(w);
    c.stinger('shock'); c.shake(0.4, 0.6);
    boy.face(-1); boy.play('idle');
    c.camTo({ x: 118, y: 2.4, dist: 11, height: 0.6, k: 2.2, fov: 36 });
    await c.wait(1.6);
    // ışıklar birer birer yanar
    for (let i = 0; i < 6; i++) {
      const x = 117 + i * 5.5;
      const L = w.light({ x, y: 10, z: -2, dir: -Math.PI / 2 - 0.15 + (i % 2) * 0.3, angle: 0.22, range: 12, kind: 'soft', color: 0xe8f0ff, intensity: 60, volume: 0.35, glowSize: 0.6, burnShadow: false });
      L.coneIntensity = 0.3;
      c.sfx('light_burst', { x, y: 8, gain: 0.6 });
      await c.wait(0.35);
    }
    // yukarı: dev lamba
    boy.face(1);
    c.camTo({ x: CORE.x - 4, y: 6.5, dist: 16, height: -2.0, k: 0.45, fov: 40 });
    w.audio.loop('core_hum', { x: CORE.x, y: CORE.y });
    await c.wait(3.0);
    c.camTo({ x: CORE.x, y: CORE.y - 0.2, dist: 7, height: 0, k: 0.4, fov: 30 });
    c.tween(M, 'fade', 0.0, 3);
    await c.wait(3.2);
    // atkı yakın plan
    c.camTo({ x: CORE.x, y: CORE.y - 0.1, dist: 5.2, height: 0, k: 50, fov: 24 });
    c.audio.music?.('lullaby', { degrade: 0.15, gain: 0.5, fade: 3 });
    await c.wait(2.4);
    c.stinger('reveal');
    await c.wait(1.0);
    // çocuk kendi atkısına dokunur
    c.camTo({ x: boy.x - 0.2, y: 1.25, dist: 3.4, height: 0.1, k: 50, fov: 28 });
    boy.yawOffset = -0.9;
    boy.play('breath', { fade: 0.3 });
    await c.wait(2.4);
    boy.yawOffset = 0;
    // lamba titrer, söner gibi olur: kasabanın kalbi zayıflıyor
    c.audio.music?.('none', { fade: 1 });
    f.coreL.pulse = 0.95;
    c.sfx('core_crack', { x: CORE.x, y: CORE.y });
    c.camTo({ x: 131, y: 4, dist: 14, height: 0.2, k: 50, fov: 38 });
    c.tween(M, 'fade', 0.45, 2);
    await c.wait(1.6);
    // avcılar iki yandan
    const h1 = w.add(new Hunter(152, 0, { facing: -1, ai: false }));
    const h2 = w.add(new Hunter(149.5, 0, { facing: -1, ai: false }));
    h1.walkTo(135.5, { speed: 3.2 }); h2.walkTo(133, { speed: 3.2 });
    c.sfx('radio_chatter', { x: 150, y: 1 });
    boy.face(1);
    await c.wait(3.6);
    boy.walkTo(boy.x - 3, { speed: 1.2, anim: 'walk' });
    boy.face(1);
    await c.wait(2.0);
    // emme: lamba çocuğu ister
    c.sfx('whoosh', { x: CORE.x, y: CORE.y }); c.sfx('impact_big', { x: CORE.x, y: 4 });
    const beam = w.light({ x: CORE.x, y: CORE.y - 2, z: -1, dir: Math.atan2(1.0 - (CORE.y - 2), boy.x - CORE.x), angle: 0.16, range: 16, kind: 'soft', color: 0xe8f2ff, intensity: 200, volume: 0.4, glowSize: 0.8, burnShadow: false });
    beam.coneIntensity = 0.4;
    c.flash(0.5, 0.4); c.shake(0.5, 1.5);
    boy.play('fall', { fade: 0.2 });
    c.tween(boy, 'y', 1.4, 1.6, 'inOut');
    c.camTo({ x: boy.x + 2, y: 2.4, dist: 7, height: 0.2, k: 1.4, fov: 32 });
    await c.wait(1.6);
    c.tween(c.post, 'flash', 1.0, 1.4);
    await c.wait(1.6);
  }, { letterbox: true });
  game.nextLevel();
}
