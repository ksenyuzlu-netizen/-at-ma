// BÖLÜM I — Orman. Tekerlek izlerini takip et; fenerli avcılar, uyuyan mürekkep köpek, kovalamaca,
// menfez, projektörlü tarla. Sonunda projektör çocuğu yakalar: gölgesi yırtılır. Avcılar telsizle
// konuşur ve... geri çekilir. (Neden?)
import * as THREE from 'three';
import { Hunter, Hound, Searchlight, ShadowSelf } from '../entities/creatures.js';
import { Crate, Lever, Door } from '../entities/objects.js';
import { Truck, factoryHorizon, scatter, trunk, hangingShoe, photo, cpTrigger, wall, after, when, shockBeat, rng } from './kit.js';
import { Terrain, grass, stones, log, hayBale } from './nature.js';

const GROUND = '#4b4d42';

export const FOREST = {
  id: 'forest',
  unlocksShadow: 4,
  env: {
    fog: 0x18211f, fogDensity: 0.032, bg: 0x0c1113, hemi: 0.55, sky: 0x6a8090, ground: 0x1a1c16, moon: 1.25, moonColor: 0xa8bcd8, fill: 1.6,
    moonDir: [-0.35, 1, 0.5],
    sky_gradient: [[0, '#070a0c'], [0.5, '#16222a'], [1, '#33424c']],
    grade: { exposure: 1.32, bloom: 0.6, desat: 0.35, lift: [0.02, 0.03, 0.035], tint: [0.94, 1.0, 1.04], vignette: 0.6, grain: 0.05, contrast: 1.08 },
    particles: [['rain', 500, { opacity: 0.35 }], ['dust', 120]],
    coldBreath: { wind: 0 },
    fogLayers: [{ y: 3, z: -22, opacity: 0.16, h: 9, color: 0x3e4b55 }, { y: 8, z: -46, opacity: 0.24, h: 16, color: 0x4a5864 }],
    ambience: 'forest', space: 'forest', ambParams: { wind: 0.5, rain: 0.35 }, surface: 'dirt',
  },
  checkpoints: [{ x: 2, y: 0 }, { x: 57, y: -1.6 }, { x: 112, y: 1.7 }, { x: 145.5, y: 0 }, { x: 192, y: 0 }],
  build(w, cp, game) {
    const f = w.flags;
    w.killY = -9;
    // ---------------- Zemin (arazi: çarpışma kutuları görünmez, görsel bir yükseklik alanıdır) ----------------
    const T = f.terrain = new Terrain(w, { seed: 21, x0: -52, x1: 224 });
    T.ground(-14, 33, 0, { mat: 'dirt' });
    T.ground(-52, -14, 0, { mat: 'dirt' }); // duvarın ötesinde de orman sürsün (bölüm başında boşluk görünmesin)
    wall(w, -13.5);
    w.block(14, 0, 1.8, 0.75, { mat: 'wood', visual: false });                 // devrik kütük
    T.block(20, 0, 6, 1.6, { mat: 'dirt' });                                  // toprak/kaya basamağı
    T.ground(26, 33, 1.6, { mat: 'dirt', thick: 7.6 });
    T.block(33, 0, 1.5, 1.0, { mat: 'dirt' });                                // iniş basamağı
    T.ground(33, 54, 0, { mat: 'dirt' });
    // avcı bölümü siperleri: kaya
    w.block(38.2, 0, 1.2, 0.95, { mat: 'concrete', visual: false });
    w.block(45.6, 0, 1.4, 0.95, { mat: 'concrete', visual: false });
    w.prop('rock', 38.8, -0.08, 0.05, { height: 1.08, rotY: 0.4 });
    w.prop('rock', 38.5, -0.1, -0.9, { height: 0.8, rotY: 2.6 });
    w.prop('rock', 46.3, -0.08, 0.05, { height: 1.08, rotY: 2.2 });
    w.prop('rock', 46.9, -0.1, -1.0, { height: 0.7, rotY: 1.1 });
    // hendek
    T.ground(54, 61, -1.6, { mat: 'dirt' });
    T.block(60.4, -1.6, 0.6, 0.7, { mat: 'dirt' });
    // köpek çukuru + üstünde kalas
    T.ground(61, 63, 0, { mat: 'dirt' });
    T.ground(63, 69, -2.0, { mat: 'dirt', thick: 4 });
    T.ground(69, 70, -1.1, { mat: 'dirt', thick: 4.9 });
    w.block(62.7, -0.2, 6.6, 0.2, { mat: 'wood', tex: 'wood', color: '#5a4834', depth: 0.5, front: 0.45 });
    for (const x of [62.9, 69.1]) w.deco(x, -0.9, 0, 0.12, 1.6, 0.12, { tex: 'wood', color: '#3a2e24' }); // kalas kazıkları
    T.ground(70, 96, 0, { mat: 'dirt' });
    // köpek bölümü: kutu + yüksek toprak set
    T.block(80, 0, 12, 2.85, { mat: 'dirt' }); // kutusuz zıplayıp tutunulamasın (azami erişim ~2.73 m)
    // kovalamaca
    w.block(103, 0, 1.6, 0.8, { mat: 'wood', visual: false });
    T.ground(96, 110, 0, { mat: 'dirt' });
    T.block(110, 0, 15, 1.75, { mat: 'dirt' });
    // nehir + menfez
    T.ground(110, 126, 0, { mat: 'dirt', thick: 6 });
    T.ground(125, 147, -0.35, { mat: 'dirt' });
    w.water(124.6, 147.4, -0.27, { depth: 95, front: 8 }); // sığ dere: menfezde sürünen çocuk suyun altında kaybolmasın
    T.channel(125.3, 146.7, -0.38);
    w.block(134, 0.38, 7, 3.8, { glow: 0x7d8c9c, glowI: 1.1, mat: 'concrete', tex: 'concrete', color: '#4d4f4b', depth: 7, front: 1.6 }); // yol setti (menfez tavanı)
    w.block(126.5, 4.18, 20, 0.3, { visual: false, mat: 'concrete' });
    // köprü tabliyesi: kamyonun yolu
    w.deco(132, 4.0, -1.6, 44, 0.36, 3.4, { tex: 'concrete', color: '#45474a', rep: [16, 1] });
    for (const x of [116, 124, 150]) w.deco(x, 1.6, -1.6, 0.6, 4.4, 0.6, { tex: 'concrete', color: '#3a3c3e' });
    for (let x = 111; x < 154; x += 1.6) w.deco(x, 4.45, -0.05, 0.06, 0.55, 0.06, { tex: 'metal', color: '#2a2c2e' });
    w.deco(132, 4.68, -0.05, 44, 0.05, 0.05, { tex: 'metal', color: '#2a2c2e', castShadow: false });
    T.ground(147, 216, 0, { mat: 'dirt' });
    // tarla siperleri: yuvarlak saman balyaları
    for (const [x, h, wd] of [[154.5, 1.2, 1.5], [160.5, 1.4, 1.2], [166.0, 1.1, 1.6], [171.0, 1.4, 1.3], [175.5, 1.4, 1.2]]) {
      w.block(x, 0, wd, h, { mat: 'wood', visual: false });
      hayBale(w, x, -0.04, wd, h + 0.04);
    }
    wall(w, 215);
    T.build({ zFront: 7, zBack: -85, color: '#6a6250' });
    T.dressSteps({ skip: x => x > 124 && x < 148 });
    // dere kıyıları: arazinin su çizgisi testere dişi gibi görünmesin, kıyı taşlarla örtülsün
    { const r = rng(77);
      for (const [x, s] of [[124.8, 1], [147.2, -1]]) for (let z = -7; z < 7.5; z += 0.55 + r() * 0.5) {
        if (Math.abs(z) < 1.4) continue;
        const h = 0.35 + r() * 0.55, xx = x + s * (r() * 0.5);
        w.prop('rock', xx, T.heightAt(xx, z) - h * 0.35, z, { height: h, rotY: r() * 6.28, dark: 0.55 + r() * 0.2 });
      } }
    const H = (x, z) => T.heightAt(x, z);
    log(w, 14.9, 0, { r: 0.38, len: 3.4, z: -0.3, rotY: 0.1 });
    log(w, 103.8, 0, { r: 0.41, len: 3.0, z: -0.2, rotY: -0.08, color: '#4e4234' });
    const notStrip = (x, z) => (x > 62.6 && x < 69.4 && z > -1.6 && z < 1.6) || (x > 124 && x < 148);
    grass(w, T, { x0: -40, x1: 218, count: 3000, z: [-6, 4.5], h: [0.16, 0.5], seed: 31, skip: notStrip, avoidStrip: 0.35 });
    grass(w, T, { x0: -16, x1: 218, count: 900, z: [-22, -6], h: [0.4, 0.9], seed: 32, skip: notStrip });
    grass(w, T, { x0: 148, x1: 200, count: 900, z: [-14, 4.5], h: [0.35, 0.75], seed: 33, avoidStrip: 0.5 }); // tarla: uzun ot
    stones(w, T, { x0: -16, x1: 218, count: 520, z: [-7, 5], seed: 34 });

    // ---------------- Arka plan ----------------
    const river = x => x > 122.5 && x < 149.5;
    const noTree = x => (x > 36 && x < 50) || (x > 150 && x < 182) || river(x);
    scatter(w, ['deadtree', 'deadtree2'], -44, 215, { step: 5.5, z: [-9, -4], h: [6, 9.5], seed: 11, dark: 0.5, skip: noTree, ground: H });
    scatter(w, ['deadtree', 'deadtree2'], -44, 215, { step: 4.5, z: [-22, -12], h: [8, 12], seed: 12, dark: 0.32, ground: H, skip: river });
    scatter(w, ['deadtree', 'deadtree2'], -44, 215, { step: 6.5, z: [-40, -26], h: [10, 14], seed: 13, dark: 0.2, ground: H, skip: river });
    scatter(w, ['stump', 'rock'], -44, 215, { step: 7, z: [-8, -2.5], h: [0.5, 0.9], seed: 14, dark: 0.7, ground: H, sink: 0.1, skip: river });
    for (let x = -44; x < 215; x += 3.2 + Math.sin(x) * 1.3) { if (river(x)) continue; const zz = -44 - (Math.abs(Math.sin(x * 7)) * 16); trunk(w, x, zz, 16, 0.35, 0x101413, H(x, zz) - 0.5); }
    // ön plan siluetleri (ön yamaçta, kökleri toprağa gömülü)
    // ön plan ağaçları: çocuğun önüne gelince saydamlaşır (oyuncu kaybolmasın)
    for (const x of [-3, 31, 88, 119, 189]) {
      const t = w.prop('deadtree2', x, H(x, 3.6) - 0.35, 3.6, { height: 6.5, dark: 0.16, castShadow: false, rotY: x });
      const mats = []; t.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); mats.push(o.material); } });
      let a = 1;
      // mesafeye göre kademeli (ani değil) saydamlaşma; tamamen opakken normal çizilir
      w.updaters.push((dt, ww) => { const cx = ww.camera.focus.x, bx = ww.boy?.x ?? cx; const d = Math.abs(cx + (x - cx) * 1.6 - bx); /* ön plan perspektifte ~1.6 kat kayar */
        const k = Math.min(1, Math.max(0, (d - 0.8) / 2.4)), to = 0.35 + 0.65 * k * k * (3 - 2 * k);
        a += (to - a) * Math.min(1, dt * 2.5);
        for (const m of mats) { m.transparent = a < 0.985; m.opacity = a; m.depthWrite = a >= 0.985; } });
    }
    w.silhouette([[-20, 6], [20, 10], [60, 8], [100, 13], [150, 10], [200, 14], [240, 11]], -95, 0x0c1215);
    factoryHorizon(w, 280, -110, { scale: 1.2, y: 10 });
    // kamyon tekerlek izleri: çamura basılmış, kenarları düzensiz, desenli, alçak kamera açısında ince çizgiye dönüşmesin diye düşük kontrastlı oluklar.
    // (Önceden dümdüz, eşit genişlikte iki koyu şeritti: tren rayı gibi okunuyordu.)
    trackRuts(w, H, [[-14, 14], [33, 54], [61, 63.5], [70, 80]]);
    // ağaçlardan sarkan çocuk ayakkabıları
    w.prop('deadtree2', 9, H(9, -1.6) - 0.2, -1.6, { height: 7, dark: 0.45 });
    hangingShoe(w, 8.4, 3.6, -1.3, 0x6a3a22); hangingShoe(w, 9.3, 3.9, -1.4, 0x2a3a6a); hangingShoe(w, 9.9, 3.3, -1.2, 0x7a2a2a);
    w.prop('deadtree', 72, H(72, -2) - 0.2, -2.0, { height: 7.5, dark: 0.45 });
    hangingShoe(w, 71.2, 4.1, -1.6, 0x4a4a3a); hangingShoe(w, 72.4, 3.8, -1.7, 0x6a3a22);
    w.prop('stump', 26.8, 1.55, -0.7, { height: 0.6 });
    w.prop('fence', 2, H(2, -2.2) - 0.05, -2.2, { height: 1.0 });
    w.prop('fence', -4, H(-4, -2.4) - 0.05, -2.4, { height: 1.0, rotY: 0.15 });
    // gizli parça: başlangıcın gerisinde, kütüğün dibinde
    w.prop('stump', -9, -0.05, -0.4, { height: 0.7 });
    photo(w, -9.6, 0, 1);

    // ---------------- Avcılar ----------------
    const parked = w.add(new Truck(43, 0, -6.5, { facing: 1, lights: true }));
    parked.head.burnShadow = false;
    const hp = w.add(new Hunter(42, 0, { path: [36.2, 49.5], speed: 1.0, wait: 2.6, facing: 1 }));
    hp.z = -1.7; // siperlerin arkasından yürür (görsel)
    cpTrigger(w, 1, 55);

    // ---------------- Köpek + kutu ----------------
    w.add(new Hound(65.6, -2.0, { sleeping: true, facing: 1 }));
    w.add(new Crate(75, 0, { w: 1.1, h: 1.0 }));
    // kovalamaca köpeği: raf altındaki karanlıktan fırlar
    w.trigger(94.5, -1, 1, 6, () => {
      const h = w.add(new Hound(81.2, 2.85, { sleeping: false, facing: 1, radius: 40 })); // setin üstündeki karanlıktan: 2.3 m'lik duvarın arkasında kalıp boşa koşmasın
      h.wake();
      w.audio.music?.('chase', { intensity: 0.6 });
      f.chaseHound = h;
    });
    when(w, () => f.chaseHound && w.boy.y > 1.6 && w.boy.x > 110, () => { w.audio.music?.('none', { fade: 4 }); game.checkpoint(2); });

    // ---------------- Menfez: üstten kamyon geçer ----------------
    w.trigger(135.5, -1, 1, 2, () => {
      const t = w.add(new Truck(118, 4.18, -1.0, { facing: 1, lights: true }));
      t.head.harmBoy = false; t.head.burnShadow = false;
      t.driveTo(175, 7).then(() => w.remove(t));
      after(w, 2.2, () => { w.camera.shake(0.18, 1.4); w.audio.sfx('thud', { x: 137, y: 1, gain: 0.8 }); w.burst.emit(137.5, 0.35, 0.3, 40, { color: 0x6a6052, speed: 0.4, up: 0.1, life: 1.5, gravity: -3 }); });
    });
    cpTrigger(w, 3, 145.5);

    // ---------------- Projektörlü tarla ----------------
    const sl = f.sl = w.add(new Searchlight(181, 9.5, { a0: -2.86, a1: -1.78, period: 7.5, range: 34, angle: 0.085, z: -1.2, height: 2.6 }));
    sl.t = sl.period / 2; // yüklenince ışık uzak uçta başlar: cp3 (x=145.5, menzil dışı) doğuş noktası ilk saniyelerde taranmaz
    w.deco(181, 3.7, -1.6, 1.2, 7.4, 1.2, { tex: 'metal', color: '#2c2f33' });
    for (const dx of [-1.4, 1.4]) w.deco(181 + dx * 0.5, 3.7, -1.6, 0.12, 7.6, 0.12, { tex: 'metal', color: '#1e2022', rotZ: dx * 0.08 });
    w.trigger(184, -1, 1, 8, () => capture(w, game));

    // ---------------- Son: gölgeyle ilk kapı ----------------
    const gate = f.gate = w.add(new Door(200.5, 0, { w: 0.4, h: 3.2, model: 'gate', sound: 'gate_heavy' }));
    gate.solid.grate = true; gate.solid.climb = false;
    for (const x of [195, 206]) w.prop('fence', x, 0, -0.6, { height: 1.4 });
    w.add(new Lever(202.6, 0, { onPull: () => { gate.open(w); f.gateOpen = true; } }));
    w.trigger(210, -1, 1, 8, () => game.nextLevel());

    if (cp >= 4) { sl.light.on = false; sl.lethal = false; f.captured = true; }
    return {
      at: FOREST.checkpoints[cp],
      onStart: (ww) => {
        ww.camera.bounds.minX = -11;
        if (cp === 0 && !game.replay) intro(ww, game);
        if (cp >= 4) pulseShadowButton(game, true);
      },
    };
  },
};

function pulseShadowButton(game, on) {
  const b = game.input.btn?.shadow; if (!b) return;
  b.classList.toggle('pulse', on);
  if (on) { const w = game.world; when(w, () => !!w.shadow, () => b.classList.remove('pulse')); }
}

async function intro(w, game) {
  await game.director.run(async c => {
    const boy = w.boy;
    c.camTo({ x: 6, y: 2.2, dist: 13, height: 1.2, k: 50, fov: 34 });
    await c.wait(0.2);
    c.camTo({ x: 3, y: 1.4, dist: 9.5, height: 0.7, k: 0.45, fov: 32 });
    boy.walkTo(4.5, { speed: 1.0 });
    await c.wait(3.6);
  }, { letterbox: true });
}

// ---------------- Yakalanma: gölgenin yırtılması ----------------
async function capture(w, game) {
  const f = w.flags, sl = f.sl, boy = w.boy;
  if (f.captured) return;
  f.captured = true;
  await game.director.run(async c => {
    boy.vx = 0;
    sl.lethal = false;
    sl.manual = Math.atan2(boy.y + 0.8 - sl.y, boy.x - sl.x);
    w.updaters.push(() => { if (sl.manual != null) sl.manual = Math.atan2(boy.y + 0.8 - sl.y, boy.x - sl.x); });
    c.stinger('shock');
    c.flash(0.6, 0.5);
    boy.fear = 1; c.audio.breath?.('panic');
    boy.face(-1);
    c.camTo({ x: boy.x, y: 1.5, dist: 7.5, height: 0.6, k: 2, fov: 32 });
    boy.play('look', { fade: 0.2 });
    await c.wait(1.0);
    // kamyon ve avcılar sağdan gelir
    const truck = w.add(new Truck(214, 0, -3.5, { facing: -1, lights: true }));
    truck.head.harmBoy = false; truck.head.burnShadow = false;
    truck.driveTo(196, 6);
    const h1 = w.add(new Hunter(206, 0, { facing: -1, ai: false }));
    const h2 = w.add(new Hunter(208, 0, { facing: -1, ai: false }));
    // kapı açıkmış gibi geçip gelirler: kapıyı geçici aç
    f.gate.open(w, true);
    h1.walkTo(boy.x + 2.2, { speed: 2.4, anim: 'run' }); await c.wait(0.4); h2.walkTo(boy.x + 3.4, { speed: 2.4, anim: 'run' });
    await c.wait(2.2);
    c.camTo({ x: boy.x + 1.5, y: 1.3, dist: 8.5, height: 0.6, k: 1.2, fov: 32 });
    await c.until(() => !h1.script && !h2.script, 6);
    h1.lampTilt = Math.atan2(boy.y + 0.8 - 1.35, Math.abs(boy.x - h1.x)) - 0.0; h2.lampTilt = -0.3;
    boy.play('kneel', { loop: false, clamp: true, fade: 0.3, timeScale: 0.7 });
    await c.wait(1.0);
    // ışık şiddetlenir, gölge gerilip kopar
    c.tween(sl.light, 'intensity', 260, 1.2);
    c.tween(c.post, 'exposure', 1.6, 1.2);
    c.audio.silence?.(1.6);
    c.shake(0.1, 1.6);
    await c.wait(1.4);
    const sh = new ShadowSelf(boy); sh.immune = true;
    sh.x = boy.x - 0.2;
    w.shadow = w.add(sh);
    w.controlled = boy;
    sh.mat.userData.u.flicker.value = 1;
    c.stinger('reveal');
    c.sfx('shadow_tear', { x: boy.x, y: 1, gain: 1 });
    c.post.ca = 2.2; c.tween(c.post, 'ca', 0.3, 2.5);
    c.flash(0.9, 1.2);
    c.tween(c.post, 'exposure', 1.15, 2);
    w.burst.emit(boy.x, 0.8, 0.2, 80, { color: 0x000000, speed: 3, up: 1.2, life: 1.4, gravity: 1 });
    // gölge çocuktan uzağa, avcılara doğru gerilir ve büyür
    sh.face(1);
    c.tween(sh, 'x', boy.x + 1.1, 0.6, 'out');
    sh.holder.scale.set(1.25, 1.25, 1.25);
    await c.wait(1.4);
    c.camTo({ x: (boy.x + h1.x) / 2, y: 1.4, dist: 6.2, height: 0.3, k: 0.8, fov: 31 });
    // avcılar donar, telsiz
    h1.play('alert', { fade: 0.2 }); h2.play('alert', { fade: 0.2 });
    await c.wait(1.6);
    c.sfx('radio_chatter', { x: h1.x, y: 1.4, gain: 0.9 });
    const rs = c.audio.loop('radio_static', { x: h1.x, y: 1.4 });
    await c.wait(2.8);
    rs?.stop(0.5);
    // ...ve geri çekilirler
    h1.face(1); await c.wait(0.6); h2.face(1);
    c.tween(h1, 'lampTilt', -0.5, 0.6); c.tween(h2, 'lampTilt', -0.5, 0.6);
    sl.manual = -1.2; c.tween(sl.light, 'intensity', 0, 2.5).then(() => { sl.light.on = false; });
    h1.walkTo(213, { speed: 1.3 }); await c.wait(0.5); h2.walkTo(214, { speed: 1.3 });
    await c.wait(3.2);
    c.camTo({ x: boy.x, y: 1.2, dist: 7, height: 0.4, k: 0.6, fov: 31 });
    truck.driveTo(240, 5);
    await c.wait(2.0);
    w.remove(h1); w.remove(h2);
    f.gate.close(w, true);
    // gölge döner, çocuk kalkar
    sh.returnToBoy(false);
    sh.holder.scale.set(1, 1, 1);
    await c.until(() => !w.shadow, 3);
    boy.play('idle', { fade: 0.8 });
    w.boy.exert = Math.max(w.boy.exert, 0.8); c.audio.breath?.('exert'); // kontrol dönünce de soluması sürsün
    await c.wait(1.0);
  }, { letterbox: true });
  w.remove(f.sl); f.sl.light.on = false;
  game.save.shadowUnlocked = true; game.persist();
  game.input.showShadowButton(true);
  pulseShadowButton(game, true);
  game.checkpoint(4);
}

// Çamurlu tekerlek izi: zemini izleyen, hafif kıvrılan, genişliği değişen şerit; uçlarda ve aralarda silikleşir.
function trackRuts(w, H, spans) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const g = cv.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const img = g.createImageData(256, 64), d = img.data;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) {
    const v = Math.abs(y - 31.5) / 32; // 0 orta, 1 kenar
    const edge = 0.78 + 0.12 * Math.sin(x * 0.21) * Math.sin(x * 0.053 + 1) + (rnd() - 0.5) * 0.12;
    let a = 1 - Math.min(1, Math.max(0, (v - edge + 0.18) / 0.18)); // düzensiz, yumuşak kenar
    const lip = Math.max(0, 1 - Math.abs(v - edge + 0.08) / 0.1); // kenarda itilmiş çamur sırtı (biraz açık)
    const tread = (Math.abs(((x + Math.abs(y - 31.5) * 0.9) % 16) - 8) < 2.2 && v < 0.62) ? 1 : 0; // diş izleri (ok başı deseni)
    const n = (rnd() - 0.5) * 0.25;
    let c = 0.34 + n - tread * 0.12 + lip * 0.28 - (1 - v) * 0.08;
    const i = (y * 256 + x) * 4; d[i] = 255 * c; d[i + 1] = 235 * c; d[i + 2] = 205 * c; d[i + 3] = 255 * a * (0.85 + n * 0.4);
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, color: 0x5a4a3a, roughness: 0.5, metalness: 0, transparent: true, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const [zz, ph] of [[0.55, 0], [1.45, 2.1]]) for (const [a, b] of spans) {
    const n = Math.max(2, Math.ceil((b - a) / 0.2)), pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const x = a + (b - a) * i / n;
      const zc = zz + Math.sin(x * 0.37 + ph) * 0.07 + Math.sin(x * 1.3 + ph * 2) * 0.025; // tekerlek hafif kıvrılır
      const hw = 0.13 + 0.035 * Math.sin(x * 0.9 + ph) + 0.02 * Math.sin(x * 3.1); // basınca göre genişlik
      const end = Math.min(1, (x - a) / 1.2, (b - x) / 1.2); // uçlarda silinir
      const gap = 0.55 + 0.45 * Math.min(1, Math.max(0, Math.sin(x * 0.23 + ph * 3) * 2 + 1.2)); // yer yer çimen/sert toprakta zayıflar
      const al = Math.max(0, end) * gap;
      for (const s of [-1, 1]) { const z = zc + s * hw; pos.push(x, H(x, z) + 0.008, z); uv.push(x / 1.6, s < 0 ? 0 : 1); col.push(1, 1, 1, al); }
      if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = 2; w.scene.add(m);
  }
}
