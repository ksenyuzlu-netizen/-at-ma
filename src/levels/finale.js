// FİNAL — Çekirdeğin içi. Emme dalgaları; annenin sönen gölgesi. Baba atkıyı görünce kendine gelir,
// makinenin frenini tutar. Sözsüz seçim: ışığa yürü (A) ya da gölgeyle salma kolunu çek (B).
import * as THREE from 'three';
import { Worker } from '../entities/creatures.js';
import { Lever } from '../entities/objects.js';
import { moveBody } from '../engine/physics.js';
import { photo, wall, after, rng, MotherShade, Sister, WallShadow, makePuppet, room } from './kit.js';
import { showTitle } from './prologue.js';

const BEAM_X = 66;
const HOME = 400, TOWN = 300; // son sahne setleri (uzakta kurulur)
const WALLZ = -2.08;

export const FINALE = {
  id: 'finale',
  env: {
    fog: 0x8a96a4, fogDensity: 0.017, bg: 0xc8d2dc, hemi: 1.3, sky: 0xdfe8f0, ground: 0x3a4048, moon: 1.6, moonColor: 0xe8f0ff, fill: 2.6, fillColor: 0xc0ccdc,
    moonDir: [0.2, 1, 0.5],
    grade: { exposure: 1.2, bloom: 1.0, desat: 0.55, lift: [0.04, 0.045, 0.05], tint: [0.97, 1.0, 1.04], vignette: 0.7, grain: 0.07, contrast: 1.18 },
    particles: [['ash', 260, { opacity: 0.55 }], ['dust', 200]],
    fogLayers: [{ y: 1.2, z: -3, opacity: 0.3, color: 0xdde6f0 }, { y: 6, z: -12, opacity: 0.4, color: 0xc8d4e0, w: 400 }],
    ambience: 'heart', space: 'cathedral', ambParams: { pulse: 0.8, pulseRate: 0.5, tension: 0.6, wind: 0.5 }, surface: 'metal',
  },
  checkpoints: [{ x: 3, y: 0 }, { x: 40, y: 0 }, { x: 56, y: 0 }],
  build(w, cp, game) {
    const f = w.flags;
    const R = rng(77);
    w.killY = -20;
    // ---------------- Kabuk: ışık katedrali ----------------
    w.ground(-34, 90, 0, { mat: 'metal', tex: 'metal', color: '#4a525c' }); // zemin beyaz ağzın içine doğru uzar (kenarı havada bitmesin)
    wall(w, 89);
    w.deco(40, 10, -9, 120, 22, 0.4, { tex: 'metal', color: '#7e8894', rep: [30, 6] });
    for (let x = -10; x < 92; x += 6) {
      w.deco(x, 10, -7, 0.5, 22, 0.5, { tex: 'metal', color: '#5a636e' });
      w.deco(x + 3, 4 + R() * 6, -6.5, 0.12, 8 + R() * 6, 0.12, { color: '#3a4048', castShadow: false });
    }
    // sol: emen ağız (beyaz boşluk)
    const maw = new THREE.Mesh(new THREE.PlaneGeometry(10, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false }));
    maw.position.set(-9, 6, -1); maw.rotation.y = 0.9; w.scene.add(maw); f.maw = maw;
    f.mawL = w.light({ x: -6, y: 3, z: 0.5, point: true, kind: 'soft', color: 0xe8f0ff, intensity: 25, range: 14, glowSize: 2.2, volume: false });

    // ---------------- A: emme dalgaları + siperler ----------------
    const covers = [8, 14.5, 21, 27.5, 34];
    for (const [i, x] of covers.entries()) {
      w.block(x, 0, 0.9, i % 2 ? 1.45 : 1.3, { mat: 'metal', tex: 'metal', color: '#3c434b', depth: 1.4, front: 0.7 });
    }
    f.pulse = 0; f.pulseOn = cp === 0; f.t = 6; // ilk çekişten önce oyuncuya siperlere ulaşacak zaman
    f.windLoop = w.audio.loop('wind_gust', { x: 0, y: 2 });
    f.windLoop.setGain(0.15);
    w.updaters.push((dt, ww) => {
      if (!f.pulseOn) { f.pulse += (0 - f.pulse) * Math.min(1, dt * 2); f.windLoop.setGain(0.1, 0.5); return; }
      f.t -= dt;
      // döngü: 3.6 sn sakin → 0.9 sn uyarı → 2.2 sn emme
      if (f.t <= 0) { f.phase = f.phase === 'pull' ? 'calm' : f.phase === 'warn' ? 'pull' : 'warn'; f.t = f.phase === 'calm' ? 3.6 : f.phase === 'warn' ? 0.9 : 2.2;
        if (f.phase === 'warn') { ww.audio.sfx('heartbeat_single', { x: ww.boy.x, y: 2 }); ww.camera.shake(0.08, 0.9); }
        if (f.phase === 'pull') { f.pullN = (f.pullN || 0) + 1; ww.audio.sfx('whoosh', { x: ww.boy.x - 4, y: 2 }); ww.camera.shake(0.22, 2.2); } }
      const target = f.phase === 'pull' ? 1 : f.phase === 'warn' ? 0.15 : 0;
      f.pulse += (target - f.pulse) * Math.min(1, dt * 5);
      f.windLoop.setGain(0.15 + f.pulse * 0.85, 0.2); f.windLoop.setPos(ww.boy.x - 3, 2);
      f.mawL.intensity = 25 + f.pulse * 60;
      const b = ww.boy;
      if (f.pulse > 0.3 && b && !b.dead && !ww.cutscene) {
        if (Math.random() < 0.7) ww.burst.emit(b.x + 6 + Math.random() * 4, 0.3 + Math.random() * 3, 0.4, 2, { color: 0xffffff, speed: 0.4, life: 0.8, gravity: 0, up: 0 });
        const sheltered = ww.solids.some(s => s.enabled !== false && s.x >= b.x - 0.05 && s.x <= b.x + 1.4 && s.top >= b.y + 0.95 && s.y <= b.y + 0.2);
        if (!sheltered && !b.hang) {
          moveBody(b, -5.2 * f.pulse * dt, 0, ww.solids);
          b.fear = Math.min(1, (b.fear || 0) + dt * 2);
          if (b.x < 1.0) { if (f.pullN === 1) b.x = 1.0; else b.kill('fall'); } // ilk çekiş öldürmez: kenara kadar sürükler, uyarır
        } else if (sheltered) b.fear = Math.min(1, (b.fear || 0) + dt * 0.5);
      }
    });
    photo(w, 30.8, 0, 5);
    w.deco(30.8, 0.03, -0.3, 0.5, 0.06, 0.4, { color: '#3a3f44' });

    // ---------------- B: baba ve fren ----------------
    w.deco(48.6, 1.3, -0.9, 0.5, 2.6, 0.5, { tex: 'metal', color: '#3a4048' });
    const brake = f.brake = w.add(new Lever(48.6, 0.9, { by: [] }));
    const fa = f.father = w.add(new Worker(cp >= 2 ? 48.1 : 50.5, 0, { facing: -1, father: true }));
    fa.setDrain(0.7); fa.z = -0.6;
    if (cp >= 2) { f.pulseOn = false; fa.face(1); fa.play('push', { loop: true, timeScale: 0.3 }); fa.setDrain(0.35); f.held = true; brake.handle.rotation.z = -0.6; }
    w.trigger(43.5, -1, 0.5, 6, () => fatherScene(w, game));

    // ---------------- C: seçim ----------------
    // ışık sütunu
    f.beam = w.light({ x: BEAM_X, y: 16, z: -0.3, dir: -Math.PI / 2, angle: 0.085, range: 17, kind: 'soft', color: 0xf4f8ff, intensity: 120, volume: 0.9, glowSize: 0.01, burnShadow: false, pulse: 0.25, pulseRate: 0.5 });
    f.beam.coneIntensity = 0.45;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.1, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(BEAM_X, 0.02, -0.3); w.scene.add(pool);
    const colM = new THREE.MeshBasicMaterial({ color: 0xf2f6ff, transparent: true, opacity: 0.38, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 18, 24, 1, true), colM);
    col.position.set(BEAM_X, 9, -0.3); w.scene.add(col); f.col = col;
    w.updaters.push((dt, ww) => { const bk = Math.min(1, f.beam.intensity / 120) * (f.beam.on ? 1 : 0); colM.opacity = (0.24 + 0.07 * Math.sin(ww.time * 3.1)) * bk; pool.material.opacity = 0.55 * bk; pool.visible = bk > 0.01; });
    // seçim odası: arka plan kararır (ışık sütunu öne çıksın)
    w.deco(72, 10, -8.6, 34, 22, 0.3, { tex: 'metal', color: '#1c2026', castShadow: false });
    // annenin sönen gölgesi: ışıkla kol arasında
    f.mother = w.add(new MotherShade(70.5, 0, { z: -1.6, height: 1.95, facing: -1 }));
    f.mother.fade = 0.45;
    // yüksek salma kolu (yalnız gölge ulaşır)
    w.block(74.5, 0, 2.2, 6.0, { mat: 'metal', tex: 'metal', color: '#353c44', depth: 2, front: 0.6, climb: false, glow: 0x6a7686, glowI: 0.55 });
    // kule okunsun: ışığa bakan kenarlarda ince parlak çizgi + perçin şeritleri
    for (const [x, y, sw, sh] of [[74.52, 3.0, 0.05, 6.0], [76.68, 3.0, 0.05, 6.0], [75.6, 5.98, 2.2, 0.05], [75.6, 2.0, 2.16, 0.07], [75.6, 4.0, 2.16, 0.07]]) w.deco(x, y, 0.66, sw, sh, 0.04, { material: new THREE.MeshBasicMaterial({ color: x < 75 ? 0x5e6874 : 0x3c434c, fog: true }), castShadow: false }); // hafif kenar (beyaz çizgi taslak gibi duruyordu)
    f.release = w.add(new Lever(75.6, 6.0, { by: ['shadow'], onPull: () => endingB(w, game) }));
    const rl = w.light({ x: 75.6, y: 7.4, z: 0.2, point: true, kind: 'soft', color: 0xff4a2a, intensity: 3, range: 3, glowSize: 0.5, volume: false });
    rl.pulse = 0.5; rl.pulseRate = 0.5;
    w.deco(80, 5, -1, 6, 10, 2, { tex: 'metal', color: '#2e343a', glow: 0x5d6878, glowI: 0.5 });
    for (let yy = 1.2; yy < 10; yy += 1.6) w.deco(80, yy, 0.02, 5.8, 0.08, 0.06, { tex: 'metal', color: '#4a525c', castShadow: false }); // panel ekleri
    w.deco(77.02, 5, 0.02, 0.05, 10, 0.06, { material: new THREE.MeshBasicMaterial({ color: 0x4e5660, fog: true }), castShadow: false });
    w.trigger(BEAM_X - 0.35, -1, 0.7, 8, () => endingA(w, game));
    w.noShadow = !(cp >= 2);

    buildEpilogueSets(w);
    return {
      at: FINALE.checkpoints[cp],
      onStart: (ww) => {
        ww.camera.bounds.minX = -4; ww.camera.bounds.maxX = 84;
        if (!game.replay) { game.renderer.post.flash = 1; ww.tween(game.renderer.post, 'flash', 0, 3); } // ölüp dönünce her seferinde beyaz patlama olmasın
        if (cp === 0 && !game.replay) intro(ww, game);
      },
    };
  },
};

async function intro(w, game) {
  const boy = w.boy, f = w.flags;
  f.pulseOn = false;
  await game.director.run(async c => {
    c.camTo({ x: 3, y: 1.4, dist: 6, height: 0.6, k: 50, fov: 32 });
    boy.play('kneel', { loop: false, clamp: true, fade: 0 });
    await c.wait(2.2);
    boy.play('idle', { fade: 0.8 });
    c.camTo({ x: 16, y: 3, dist: 16, height: 0.8, k: 0.5, fov: 38 });
    await c.wait(2.6);
  }, { letterbox: true });
  f.pulseOn = true; f.phase = 'calm'; f.t = 6;
  game.checkpoint(0);
}

// Baba: atkıyı görür, hatırlar, freni tutar
async function fatherScene(w, game) {
  const f = w.flags, boy = w.boy, fa = f.father;
  if (f.held) return; f.held = true;
  game.checkpoint(1);
  await game.director.run(async c => {
    f.pulseOn = false;
    boy.vx = 0; boy.face(1);
    c.camTo({ x: 47, y: 1.6, dist: 8, height: 0.4, k: 1.0, fov: 32 });
    await boy.walkTo(45.6, { speed: 1.0 });
    fa.face(-1);
    await c.wait(1.0);
    // yakın plan: babanın gözü atkıda
    c.camTo({ x: fa.x - 0.2, y: 1.6, dist: 2.6, height: 0.05, k: 50, fov: 28 });
    fa.play('dumb', { fade: 0.3 });
    await c.wait(1.8);
    c.camTo({ x: boy.x + 0.1, y: 1.0, dist: 1.9, height: 0.05, k: 50, fov: 26 }); // atkı
    c.audio.music?.('lullaby', { degrade: 0.0, gain: 0.55, fade: 1.5 });
    await c.wait(2.2);
    c.camTo({ x: fa.x - 0.3, y: 1.6, dist: 3.0, height: 0.05, k: 50, fov: 28 });
    fa.play('headache', { fade: 0.2 });
    c.sfx('gasp', { x: fa.x, y: 1.6 });
    c.tween(fa, '_dr', 0.25, 3);
    await c.wait(2.6);
    fa.play('stagger', { loop: false, fade: 0.2 });
    await c.wait(1.0);
    // makine yeniden emmeye başlar — baba freni tutar
    c.camTo({ x: 47.5, y: 1.8, dist: 9, height: 0.4, k: 2, fov: 34 });
    c.sfx('impact_big', { x: 40, y: 2 }); c.shake(0.4, 1.2);
    await fa.walkTo(48.1, { speed: 2.4, anim: 'walk' });
    fa.face(1);
    fa.play('push', { fade: 0.15, timeScale: 0.35 });
    c.sfx('lever', { x: 48.6, y: 1 }); c.sfx('metal_clank', { x: 48.6, y: 1 });
    w.tween(f.brake.handle.rotation, 'z', -0.6, 0.6, 'out');
    c.stinger('release');
    c.audio.music?.('none', { fade: 3 });
    await c.wait(1.6);
    // babanın bakışı: git
    fa.yawOffset = -0.8;
    c.camTo({ x: fa.x - 0.2, y: 1.6, dist: 2.8, height: 0.05, k: 50, fov: 28 });
    await c.wait(1.8);
    fa.yawOffset = 0;
    c.camTo({ x: 60, y: 3.5, dist: 15, height: 0.6, k: 0.8, fov: 38 });
    await c.wait(2.0);
  }, { letterbox: true });
  w.noShadow = false;
  game.checkpoint(2);
  // baba zorlanıyor: buhar ve titreme
  w.updaters.push((dt, ww) => { if (Math.random() < dt * 0.16) ww.audio.sfx('steam_burst', { x: 49, y: 2, gain: 0.2 }); });
}

// ================= SON A: ışığa yürü =================
async function endingA(w, game) {
  const f = w.flags, boy = w.boy, M = f.mother;
  if (f.ending) return; f.ending = 'A';
  if (w.shadow) game.shadowReturned();
  game.save.ending = 'A'; game.persist();
  await game.director.run(async c => {
    boy.vx = 0;
    c.camTo({ x: BEAM_X, y: 2.2, dist: 7, height: 0.4, k: 1.0, fov: 32 });
    boy.play('idle');
    await c.wait(1.2);
    c.audio.silence?.(1.6);
    await c.wait(1.4);
    // gölge yukarı çekilir
    c.sfx('shadow_tear', { x: BEAM_X, y: 1 }); c.stinger('reveal');
    for (let i = 0; i < 6; i++) w.burst.emit(BEAM_X, 0.4 + i * 0.25, 0, 18, { color: 0x000000, speed: 1.2, up: 4, life: 2.2, gravity: -3 });
    c.tween(boy, '_dr', 0.9, 2.5);
    boy.play('kneel', { loop: false, clamp: true, fade: 0.3 });
    c.tween(f.beam, 'intensity', 600, 2.5);
    c.audio.music?.('final', { gain: 0.6, fade: 2 });
    await c.wait(2.6);
    // anne serbest: ışığa karışır
    c.camTo({ x: 70, y: 1.6, dist: 6, height: 0.2, k: 50, fov: 30 });
    M.face(-1); M.yawOffset = -0.6;
    c.tween(M, 'fade', 1, 4);
    await c.wait(3.6);
    c.tween(c.post, 'flash', 1, 2.2);
    await c.wait(2.4);
    // ---- gri çocuk, kuyrukta ----
    toSet(w, game, TOWN + 4, 0);
    c.post.flash = 0; c.post.fade = 1; c.tween(c.post, 'fade', 0, 1.6);
    boy.setDrain(0.85); boy.face(1);
    f.townSet.forEach(k => { k.walkTo(k.x + 14, { speed: 0.6, anim: 'shuffle' }); });
    boy.walkTo(TOWN + 18, { speed: 0.6, anim: 'walk', timeScale: 0.7 });
    c.camTo({ x: TOWN + 8, y: 1.4, dist: 10, height: 0.5, k: 50, fov: 34 });
    c.audio.music?.('none', { fade: 2 });
    w.audio.setAmbience?.('town', 2); w.audio.setSpace?.('street', 1.5);
    await c.wait(5.5);
    c.camTo({ x: TOWN + 9, y: 1.5, dist: 3.4, height: 0.05, k: 0.4, fov: 28 }); // atkı hâlâ kehribar
    await c.wait(3.5);
    await c.fade(1, 1.5);
    // ---- ev: kardeş uyanır ----
    homeScene(w, game, 'A');
  }, { letterbox: true });
}

// ================= SON B: anneyi serbest bırak =================
async function endingB(w, game) {
  const f = w.flags, boy = w.boy, M = f.mother;
  if (f.ending) return; f.ending = 'B';
  game.save.ending = 'B'; game.persist();
  await game.director.run(async c => {
    c.sfx('lever', { x: 75.6, y: 6 });
    c.camTo({ x: BEAM_X + 2, y: 4, dist: 14, height: 0.4, k: 1.0, fov: 38 });
    await c.wait(0.8);
    if (w.shadow) game.shadowReturned();
    c.sfx('core_crack', { x: BEAM_X, y: 8 }); c.shake(0.5, 2);
    await c.wait(1.2);
    c.sfx('core_shatter', { x: BEAM_X, y: 8 });
    c.stinger('release');
    c.tween(f.beam, 'intensity', 0, 1.2); f.beam.pulse = 0;
    for (const L of w.lights) if (L !== f.beam && L.kind === 'soft' && L.x < 100) c.tween(L, 'intensity', 0, 2.5);
    f.envI = { h: w.hemi.intensity, m: w.moon.intensity };
    c.tween(w.hemi, 'intensity', 0.32, 3); c.tween(w.moon, 'intensity', 0.22, 3);
    const dark = new THREE.Color(0x3a4352);
    f.envI.p = c.post.exposure;
    c.tween(c.post, 'exposure', 0.85, 3.5); c.tween(w.fill, 'intensity', 0.9, 3);
    f.maw.material.toneMapped = true;
    f.darkFn = (dt, ww) => {
      const k = Math.min(1, dt * 0.8); ww.scene.fog?.color.lerp(dark, k); if (ww.scene.background?.isColor) ww.scene.background.lerp(dark, k);
      f.maw.material.color.lerp(dark, k);
      if (!f.fogMats) { f.fogMats = []; ww.scene.traverse(o => { const u = o.material?.uniforms; if (u?.color && u.speed && u.scale) f.fogMats.push(u.color.value); }); }
      for (const col of f.fogMats) col.lerp(dark, k);
    };
    w.updaters.push(f.darkFn);
    w.audio.setAmbience?.('silence', 3);
    await c.wait(2.4);
    // gölgeler yağar
    w.updaters.push((dt, ww) => { for (let i = 0; i < 3; i++) ww.burst.emit(BEAM_X - 12 + Math.random() * 24, 9 + Math.random() * 3, -1 + Math.random() * 2, 1, { color: 0x000000, speed: 0.3, up: -1, life: 3, gravity: -2 }); });
    c.audio.music?.('final', { gain: 0.55, fade: 3 });
    // anne gelir, çocuğa sarılır, gider
    f.hugL = w.light({ x: boy.x + 0.4, y: boy.y + 1.4, z: 0.9, point: true, kind: 'soft', color: 0xffb468, intensity: 0, range: 6, volume: false, glowSize: 0, burnShadow: false });
    f.hugBack = w.light({ x: boy.x + 0.45, y: boy.y + 1.3, z: -1.7, point: true, kind: 'soft', color: 0xc9a27a, intensity: 0, range: 3, volume: false, glowSize: 0.45, burnShadow: false });
    c.tween(f.hugL, 'intensity', 7, 2.5); c.tween(f.hugBack, 'intensity', 4, 2.5);
    c.camTo({ x: boy.x + 0.45, y: boy.y + 1.0, dist: 5.8, height: 0.2, k: 0.8, fov: 30 }); // ikisi de kadrajda, ayaklar kesilmesin
    c.tween(M, 'fade', 0, 2);
    await M.walkTo(boy.x + 0.7, { speed: 0.8 });
    M.face(-1); M.kneelHold(0.7);
    boy.face(1); boy.play('look', { fade: 0.3 });
    await c.wait(1.6);
    c.sfx('sob', { x: boy.x, y: 1, gain: 0.6 });
    await c.wait(1.4);
    c.tween(M, 'fade', 1, 3.5);
    for (let i = 0; i < 4; i++) w.burst.emit(M.x, 0.5 + i * 0.4, -1.4, 14, { color: 0x000000, speed: 0.6, up: 1.5, life: 2.5, gravity: -1 });
    await c.wait(3.8);
    await c.fade(1, 1.6);
    // ---- kasaba uyanır ----
    toSet(w, game, TOWN + 12, 0);
    c.tween(c.post, 'fade', 0, 1.6);
    boy.setDrain(0); boy.face(1);
    c.camTo({ x: TOWN + 7, y: 1.6, dist: 12, height: 0.5, k: 50, fov: 36 });
    w.audio.setAmbience?.('town', 2); w.audio.setSpace?.('street', 1.5);
    for (const [i, k] of f.townSet.entries()) {
      after(w, 0.6 + i * 0.35, () => { w.tween(k, '_dr', 0.05, 2.5); k.play(i % 3 === 0 ? 'stagger' : 'look', { fade: 0.4 }); if (i % 2) w.audio.sfx('sob', { x: k.x, y: 1.5, gain: 0.35 }); });
    }
    await c.wait(4.0);
    const fa = f.townFather;
    c.camTo({ x: fa.x, y: 1.3, dist: 4.2, height: 0.1, k: 0.6, fov: 30 });
    w.tween(fa, '_dr', 0.0, 2);
    fa.kneelHold(0.8);
    w.audio.sfx('sob', { x: fa.x, y: 1.2, gain: 0.6 });
    await c.wait(3.6);
    await c.fade(1, 1.6);
    homeScene(w, game, 'B');
  }, { letterbox: true });
}

// Son setleri: kasaba sokağı + ev (mum ışığı)
function buildEpilogueSets(w) {
  const f = w.flags;
  // kasaba
  w.ground(TOWN - 10, TOWN + 40, 0, { mat: 'concrete', tex: 'concrete', color: '#57544e' });
  w.deco(TOWN + 15, 5, -6, 60, 10, 0.4, { tex: 'brick', color: '#3e3a36' });
  for (const x of [TOWN - 4, TOWN + 8, TOWN + 20, TOWN + 32]) w.prop(x % 2 ? 'house' : 'house2', x, 0, -4.5, { height: 6.5 });
  f.townLamp = w.light({ x: TOWN + 9, y: 5, z: -0.5, dir: -Math.PI / 2, angle: 0.6, range: 7, kind: 'soft', color: 0xffd9a0, intensity: 30, volume: 0.2, glowSize: 0.3 });
  f.townSet = [];
  for (let i = 0; i < 9; i++) {
    const k = w.add(new Worker(TOWN + i * 1.5 - 2, 0, { facing: 1, idle: 'idle' }));
    k.z = -0.9 - (i % 3) * 0.5; f.townSet.push(k);
  }
  f.townFather = w.add(new Worker(TOWN + 13.5, 0, { facing: -1, father: true }));
  f.townFather.setDrain(0.7); f.townFather.z = -0.4;
  // ev
  room(w, HOME - 4, HOME + 6, { h: 3.2, wallColor: '#3a3f37', windows: [{ x: HOME + 4.9, y: 1.05, w: 1.0, h: 1.1 }] });
  w.prop('table', HOME + 1.2, 0, -0.85, { height: 0.78 });
  w.prop('candle', HOME + 1.25, 0.78, -0.75, { height: 0.22 });
  w.prop('bed', HOME - 2.4, 0, -1.3, { height: 0.75 });
  f.homeFlame = w.light({ x: HOME + 1.25, y: 1.05, z: -0.65, kind: 'soft', point: true, color: 0xffa24a, intensity: 20, range: 9, flicker: 0.2, glowSize: 0.3, volume: false });
}

// Aktörleri bir sete taşı (kamera anında)
function toSet(w, game, x, y) {
  const boy = w.boy;
  boy.x = x; boy.y = y; boy.vx = 0; boy.yawOffset = 0; boy.play('idle', { fade: 0 });
  w.noShadow = true;
  for (const L of w.lights) if (L === w.flags.beam || L === w.flags.mawL || L === w.flags.hugL || L === w.flags.hugBack) L.on = false;
  w.flags.pulseOn = false; w.flags.windLoop?.setGain(0, 0.5);
  const e = w.flags.envI; if (e) { w.hemi.intensity = e.h * 0.8; w.moon.intensity = e.m * 0.8; if (e.p) game.renderer.post.exposure = e.p * 0.95; w.fill.intensity = 2.0; }
  if (w.flags.darkFn) { const i = w.updaters.indexOf(w.flags.darkFn); if (i >= 0) w.updaters.splice(i, 1); w.scene.fog?.color.set(0x2a2e34); if (w.scene.background?.isColor) w.scene.background.set(0x101214); }
  game.cam.bounds = { minX: -1e9, maxX: 1e9, minY: -1e9, maxY: 1e9 };
  game.cam.snap?.();
}

// Ev: kardeş, mum, duvardaki gölgeler
async function homeScene(w, game, kind) {
  const f = w.flags, boy = w.boy;
  await game.director.run(async c => {
    w.audio.setAmbience?.('home', 1.5); w.audio.setSpace?.('room', 1);
    c.post.exposure = 1.25;
    const sis = w.add(new Sister(HOME + 0.3, 0, { facing: 1, anim: kind === 'A' ? 'lie' : 'sit', scarf: false }));
    const sShadow = w.add(new WallShadow(sis, { z: WALLZ + 0.02, lightX: HOME + 1.25, lightY: 1.0, spread: 0.55 }));
    c.camTo({ x: HOME + 0.8, y: 1.4, dist: 6.5, height: 0.3, k: 50, fov: 32 });
    if (kind === 'A') {
      // çocuk yok. kardeş uyanır, tek başına gölge oyunu oynar
      boy.script = null; boy.x = HOME + 200; boy.y = 0; boy.vx = boy.vy = 0; boy.frozen = true; boy.holder.visible = false; w.audio.breath?.('none'); // zeminsiz yere düşüp "ölmesin"
      sis.play('wake', { loop: false, clamp: true, fade: 0 });
      c.tween(c.post, 'fade', 0, 2.2);
      await c.wait(3.2);
      sis.play('sit', { fade: 0.6 });
      await c.wait(1.2);
      const rabbit = makePuppet('rabbit', { scale: 0.8 }); rabbit.position.set(HOME + 0.9, 1.75, WALLZ + 0.03); w.scene.add(rabbit);
      c.sfx('sister_giggle', { x: HOME, y: 1, gain: 0.9 });
      c.audio.music?.('lullaby', { degrade: 0.0, gain: 0.45, fade: 2 });
      c.camTo({ x: HOME + 1.2, y: 1.8, dist: 4.2, height: 0.1, k: 0.4, fov: 30 });
      await c.wait(3.4);
      // ikinci bir el gölgesi — kimin?
      const hand = makePuppet('hand', { scale: 0.75 }); hand.position.set(HOME + 2.0, 1.55, WALLZ + 0.03); hand.rotation.z = 0.25;
      hand.userData.mat.userData.u.dissolve.value = 1; w.scene.add(hand);
      c.audio.silence?.(3);
      c.tween(hand.userData.mat.userData.u.dissolve, 'value', 0, 2.5);
      await c.wait(3.0);
      c.tween(hand.position, 'x', HOME + 1.5, 2.5);
      await c.wait(2.6);
      c.stinger('dread');
    } else {
      // üç kişi, dört gölge
      boy.script = null; boy.x = HOME + 2.2; boy.y = 0; boy.face(-1); boy.holder.visible = true; boy.setDrain(0);
      const bShadow = w.add(new WallShadow(boy, { z: WALLZ + 0.025, lightX: HOME + 1.25, lightY: 1.0, spread: 0.55 }));
      const fa = w.add(new Worker(HOME - 0.55, 0, { facing: 1, father: true })); fa.setDrain(0); fa.kneelHold(0);
      const fShadow = w.add(new WallShadow(fa, { z: WALLZ + 0.02, lightX: HOME + 1.25, lightY: 1.0, spread: 0.55 }));
      // dördüncü: kimsenin olmayan gölge
      const ghost = w.add(new MotherShade(HOME + 0.8, 0, { z: -3.5, height: 1.9, facing: 1 }));
      const gShadow = w.add(new WallShadow(ghost, { z: WALLZ + 0.02, lightX: HOME + 1.25, lightY: 1.0, spread: 0.1, opacity: 0.0 }));
      c.tween(c.post, 'fade', 0, 2.2);
      c.audio.music?.('lullaby', { degrade: 0.0, gain: 0.45, fade: 2 });
      await c.wait(3.2);
      c.sfx('sister_giggle', { x: HOME, y: 1, gain: 0.8 });
      c.camTo({ x: HOME + 0.7, y: 1.45, dist: 6.0, height: 0.1, k: 0.3, fov: 32 });
      await c.wait(2.4);
      c.tween(gShadow.mat, 'opacity', 0.75, 3.5);
      await c.wait(4.0);
      c.audio.silence?.(2);
      await c.wait(1.6);
    }
    await c.fade(1, 2.5);
    await c.wait(0.6);
    // altı parça toplandıysa: tam fotoğraf (beşinci silüet)
    if (game.save.photos.length >= 6) await showPhoto(c);
    showTitle(5, game);
    await c.wait(8); // başlık tamamen sönmeden menüye geçilmesin (üst üste binmesin)
  }, { letterbox: true });
  game.nextLevel();
}

async function showPhoto(c) {
  const el = document.createElement('div');
  el.className = 'photocard';
  const im = document.createElement('img'); im.src = 'assets/img/photofull.jpg'; im.alt = ''; el.appendChild(im);
  document.body.appendChild(el);
  c.sfx('photo_piece', { x: 0, y: 0 });
  requestAnimationFrame(() => el.classList.add('on'));
  await c.wait(7);
  el.classList.remove('on');
  await c.wait(1.5);
  el.remove();
}
