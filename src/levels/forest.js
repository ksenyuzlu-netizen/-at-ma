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
    const T = f.terrain = new Terrain(w, { seed: 21, x0: -52, x1: 224, rough: 1 });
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
    // kalas çıkış basamağının (x 69-70, y -1.1) üstüne taşmaz: uyanan köpek oradan zıplayıp çıkabilsin (önceden başını
    // kalasın ucuna vurup yerinde zıplıyordu). Çocuk kalasın ucundan 1 m'lik boşluğu atlar ya da basamağa inip çıkar.
    w.block(62.7, -0.2, 6.3, 0.2, { mat: 'wood', tex: 'wood', color: '#5a4834', depth: 0.5, front: 0.45 });
    w.deco(62.9, -0.9, 0, 0.12, 1.6, 0.12, { tex: 'wood', color: '#3a2e24' }); // kalas kazıkları
    w.deco(68.85, -1.05, 0, 0.12, 1.9, 0.12, { tex: 'wood', color: '#3a2e24' }); // (sağdaki çukurun tabanına iner)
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
    // yol setti (menfez tavanı). Kendi-ışığı yok: önceden soluk mavi parlıyordu; ay ışığı ve ağızlardan sızan ışık yeter.
    w.block(134, 0.38, 7, 3.8, { mat: 'concrete', tex: 'concrete', color: '#4d4f4b', depth: 7, front: 1.6 });
    w.block(126.5, 4.18, 20, 0.3, { visual: false, mat: 'concrete' });
    // köprü tabliyesi: kamyonun yolu
    w.deco(132, 3.98, -1.6, 44, 0.36, 3.4, { tex: 'concrete', color: '#45474a', rep: [16, 1] }); // üstü 4.16: setin 4.18'deki üst yüzüyle çakışıp titremesin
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
    T.dressBanks({ skip: x => x > 124 && x < 148 }); // setlerin düz masa silueti: sarkan toprak dudağı, kökler, kaya çıkıntıları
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
    // ön plan ağaçları: ekranda çocuğu (ya da gölgesini) gerçekten örttüğünde saydamlaşır, sinematikte kadrajı
    // kapatıyorsa gizlenir (bkz. fgTreeFade)
    fgTreeFade(w, [-3, 31, 88, 119, 189].map(x => w.prop('deadtree2', x, H(x, 3.6) - 0.35, 3.6, { height: 6.5, dark: 0.16, castShadow: false, rotY: x })));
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
    // devriye ilk kayanın (38.2-39.4) sağında döner: kayanın solunda dibine çömelen çocuğu fener kayanın üstünden
    // göremez (ikinci kayanın solu da avcı geri dönerken siper olur). Önceden devriye iki kayayı da aşıyordu:
    // siper hiçbir yerde işe yaramıyordu, tek yol avcıyı arkadan izlemekti.
    const hp = w.add(new Hunter(44, 0, { path: [41.6, 49.5], speed: 1.0, wait: 2.6, facing: 1 }));
    hp.z = -1.7; // siperlerin arkasından yürür (görsel)
    cpTrigger(w, 1, 55);

    // ---------------- Köpek + kutu ----------------
    // çukur köpeği 1.1 m'lik çıkış basamağını gerçekten aşabilir (6.2 m/sn ile tepe noktası ~0.94 m'de kalıyordu): artık
    // uyanırsa çukurdan çıkıp kovalar. Bu yüzden duyma yarıçapı dar: hendekte koşan çocuk 2 m'lik duvarın ardından
    // uyandırmaz; kalasın üstünde yürüyen uyandırır, çömelerek geçen uyandırmaz.
    w.add(new Hound(65.6, -2.0, { sleeping: true, facing: 1, radius: 5 })).jumpV = 6.9;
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
    culvert(w, game);
    cpTrigger(w, 3, 145.5);

    // ---------------- Projektörlü tarla ----------------
    const sl = f.sl = w.add(new Searchlight(181, 9.5, { a0: -2.86, a1: -1.78, period: 7.5, range: 34, angle: 0.085, z: -1.2, height: 2.6 }));
    searchPool(w, sl, H);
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

    if (cp >= 4) { sl.light.on = false; sl.lethal = false; f.captured = true; moonOnBoy(w, 0.35); }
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
    // iki metreden doğrudan yüzüne tutulan fenerler çocuğu bembeyaz yakmasın
    for (const h of [h1, h2]) if (h.lamp) { c.tween(h.lamp, 'intensity', 16, 0.8); c.tween(h.lamp, 'baseIntensity', 16, 0.8); } // huzme görünür kalır
    boy.play('kneel', { loop: false, clamp: true, fade: 0.3, timeScale: 0.7 });
    await c.wait(1.0);
    // ışık şiddetlenir, gölge gerilip kopar. Pozlama ışıkla birlikte düşer (göz kamaşır, kamera kısar): çocuk
    // bembeyaz bir lekeye dönüşmez, ışığın içinde koyu bir siluet olarak kalır
    c.tween(sl.light, 'intensity', 200, 1.2);
    c.tween(c.post, 'exposure', 0.95, 1.2);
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
    c.tween(c.post, 'exposure', 1.12, 2);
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
    // ışık söndü: çocuğun üstünde bulutların arasından loş bir ay ışığı kalır (gölge düğmesi burada öğretiliyor)
    moonOnBoy(w); c.tween(c.post, 'exposure', FOREST.env.grade.exposure, 3);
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
// Doku 6.4 m'de bir tekrarlar: düzensiz kenar, itilmiş çamurdan açık bir sırt, ıslak koyu oluk, yer yer gökyüzünü
// soluk yansıtan su birikintisi (yayılım haritası) ve ıslak yerlerde düşük pürüzlülük (fenerde/farda parlar).
function trackRuts(w, H, spans) {
  const W = 1024, Hh = 64;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = Hh; return c; };
  const cv = mk(), ce = mk(), cr = mk();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const P = Array.from({ length: 64 }, rnd), vn = t => { const i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f); return P[i & 63] + (P[(i + 1) & 63] - P[i & 63]) * s; };
  const per = (fn, x) => { const u = x / W; return fn(x) * (1 - u) + fn(x - W) * u; }; // dikişsiz tekrar
  const img = cv.getContext('2d').createImageData(W, Hh), em = ce.getContext('2d').createImageData(W, Hh), ro = cr.getContext('2d').createImageData(W, Hh);
  // birikinti: oluğun ortasında, düzensiz kenarlı birkaç uzun leke
  const pud = x => per(t => Math.max(0, vn(t * 0.018 + 3.1) * 1.6 - 0.95) + Math.max(0, vn(t * 0.05 + 11) - 0.82) * 1.2, x);
  for (let x = 0; x < W; x++) {
    const ed = 0.74 + per(t => (vn(t * 0.06) - 0.5) * 0.22 + (vn(t * 0.23 + 5) - 0.5) * 0.1, x); // kenar sınırı (0 orta, 1 dış)
    const pw = Math.min(1, pud(x) * 3); // birikinti şiddeti
    for (let y = 0; y < Hh; y++) {
      const v = Math.abs(y - 31.5) / 32, n = (rnd() - 0.5), i = (y * W + x) * 4;
      const a = 1 - Math.min(1, Math.max(0, (v - ed + 0.2) / 0.2));
      const lip = Math.max(0, 1 - Math.abs(v - ed + 0.1) / 0.11); // kenara itilmiş çamur sırtı
      const trough = 1 - Math.min(1, v / Math.max(0.2, ed - 0.15)); // ortaya doğru ıslak ve koyu
      const tread = (Math.abs(((x * 0.25 + v * 7) % 4) - 2) < 0.55 && v < ed - 0.25) ? 1 : 0; // silik diş izi
      const pm = pw * Math.max(0, 1 - Math.pow(v / (0.25 + 0.3 * pw + (vn(x * 0.11 + y * 0.3) - 0.5) * 0.15), 2)); // birikinti lekesi
      const c = (0.42 + n * 0.12 + lip * 0.22 - trough * 0.08 - tread * 0.04 * (1 - pm)) * (1 - pm * 0.45);
      img.data[i] = 255 * c; img.data[i + 1] = 238 * c; img.data[i + 2] = 212 * c;
      img.data[i + 3] = 255 * a * Math.min(1, 0.78 + lip * 0.25 + pm * 0.3 + n * 0.1);
      const sh = pm * (0.55 + 0.45 * vn(x * 0.04 + y * 0.05 + 40)); // gök yansıması (dalgalı)
      em.data[i] = em.data[i + 1] = em.data[i + 2] = 255 * Math.min(1, sh); em.data[i + 3] = 255;
      const r = Math.min(1, 0.92 - trough * 0.4 - pm * 0.75 + lip * 0.05); // ıslak yer parlak
      ro.data[i] = ro.data[i + 1] = ro.data[i + 2] = 255 * Math.max(0.08, r); ro.data[i + 3] = 255;
    }
  }
  cv.getContext('2d').putImageData(img, 0, 0); ce.getContext('2d').putImageData(em, 0, 0); cr.getContext('2d').putImageData(ro, 0, 0);
  const tx = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const mat = new THREE.MeshStandardMaterial({ map: tx(cv, true), emissiveMap: tx(ce, true), roughnessMap: tx(cr), emissive: 0x2c3a46, emissiveIntensity: 0.55,
    color: 0x5e5244, roughness: 1, metalness: 0, transparent: true, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // değer gürültüsü (1B): izlerin kopukluğu ve yalpalaması için
  const N1 = Array.from({ length: 128 }, rnd), n1 = t => { const i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f); return N1[i & 127] + (N1[(i + 1) & 127] - N1[i & 127]) * s; };
  for (const [zz, ph] of [[0.5, 0], [1.42, 2.1]]) for (const [a, b] of spans) {
    const n = Math.max(2, Math.ceil((b - a) / 0.2)), pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const x = a + (b - a) * i / n;
      // her iz kendi başına yalpalar (iki iz arası sabit değil: ray gibi paralel çizgi okunmasın)
      const zc = zz + (n1(x * 0.16 + ph * 9) - 0.5) * 0.36 + Math.sin(x * 1.3 + ph * 2) * 0.02;
      const hw = 0.17 + 0.07 * n1(x * 0.5 + ph * 5) + 0.02 * Math.sin(x * 3.1); // basınca göre genişlik
      const end = Math.min(1, (x - a) / 1.5, (b - x) / 1.5); // uçlarda silinir
      // kopuk kopuk: sert toprakta/çimende iz kaybolur, çamurda belirginleşir (uzun kesintisiz şerit yok)
      const frag = Math.min(1, Math.max(0, (n1(x * 0.32 + ph * 13) - 0.5) / 0.22)) * (0.45 + 0.55 * n1(x * 1.4 + ph * 3));
      const al = Math.max(0, end) * frag * 0.62;
      for (const s of [-1, 1]) { const z = zc + s * hw; pos.push(x, H(x, z) + 0.008, z); uv.push(x / 6.4 + ph * 0.37, s < 0 ? 0 : 1); col.push(1, 1, 1, al); }
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } // yukarı bakan yüzler (önceden ters: hiç çizilmiyordu)
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = 2; w.scene.add(m);
  }
}

// Ön plan ağaçlarının saydamlaşması: ağacın EKRANDAKİ kapladığı alana göre (gövde x'ine göre değil; tepe 3-4 m yayılır).
// Oynanışta: ağacın ekran kutusu çocuğun/gölgenin ekran kutusuyla kesişirse kameradan çocuğun üstündeki bir ızgaraya
// ışın atılır; dal gerçekten örtüyorsa saydamlaşır (dalların arasından görünüyorsa ağaç olduğu gibi kalır).
// Sinematikte: ağacın kutusu kadrajın orta bölgesinin anlamlı bir kısmını kaplıyorsa tamamen gizlenir (kamera bazlı).
function fgTreeFade(w, trees) {
  const box = new THREE.Box3(), v = new THREE.Vector3(), ray = new THREE.Raycaster(), hits = [];
  const T = trees.map(t => {
    const mats = []; t.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); mats.push(o.material); } });
    t.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(t);
    const pts = []; for (const X of [b.min.x, b.max.x]) for (const Y of [b.min.y, b.max.y]) for (const Z of [b.min.z, b.max.z]) pts.push(new THREE.Vector3(X, Y, Z));
    return { t, mats, pts, a: 1, hold: 0, chk: Math.random() * 0.1 };
  });
  const rect = (pts, cam) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of pts) { v.copy(p).applyMatrix4(cam.matrixWorldInverse); if (v.z > -0.05) return [-1e9, 1e9, -1e9, 1e9]; // kameranın arkasına taşıyor: ekranı kaplar say
      v.applyMatrix4(cam.projectionMatrix); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    return [x0, x1, y0, y1]; };
  const inter = (a, b) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[2], b[2]));
  const actorPts = e => { const h = e.h ?? 1.2, out = []; for (const dx of [-0.3, 0, 0.3]) for (const fy of [0.12, 0.5, 0.88]) out.push(new THREE.Vector3(e.x + dx, e.y + h * fy, e.z ?? 0)); return out; };
  w.updaters.push((dt, ww) => {
    const cam = ww.camera.cam; cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const actors = [ww.boy, ww.shadow].filter(e => e && !e.removed);
    for (const tr of T) {
      const R = rect(tr.pts, cam);
      let to = 1;
      if (inter(R, [-1, 1, -1, 1]) > 0) {
        if (ww.cutscene) { if (inter(R, [-0.8, 0.8, -0.75, 0.75]) > 0.12) to = 0; }
        else {
          tr.chk -= dt;
          if (tr.chk <= 0) { tr.chk = 0.1; // 10 Hz yeter: saydamlaşma zaten yumuşak
            let cov = false;
            for (const e of actors) {
              const P = actorPts(e); if (inter(R, rect(P, cam)) <= 0) continue;
              for (const p of P) { ray.set(cam.position, v.copy(p).sub(cam.position).normalize()); ray.far = cam.position.distanceTo(p); hits.length = 0;
                if (ray.intersectObject(tr.t, true, hits).length) { cov = true; break; } }
              if (cov) break;
            }
            if (cov) tr.hold = 0.6;
          }
          tr.hold -= dt; if (tr.hold > 0) to = 0.28;
        }
      }
      tr.a += (to - tr.a) * Math.min(1, dt * (ww.cutscene ? 4 : 3));
      const a = tr.a;
      tr.t.visible = a > 0.02;
      for (const m of tr.mats) { m.transparent = a < 0.985; m.opacity = a; m.depthWrite = a >= 0.985; }
    }
  });
}

// Projektörün yere değdiği yerde yumuşak, eliptik aydınlık leke. Gerçek spot ışığı uzun otların uçlarını tek tek
// parlatıyor, zemin ise karanlık kalıyordu (lekeli, okunmayan bir havuz). Bu leke huzmenin çarptığı noktayı izler,
// arazinin eğimine oturur (9x9 ızgara), boyu huzmenin açısı ve çarpma mesafesiyle, parlaklığı ışığın o anki
// şiddetiyle ölçeklenir. Huzme setlere/balyalara çarpıyor ya da yere ulaşmıyorsa söner. Yalnızca görsel: oynanış
// (isLitBy) ışığın kendisine bakar.
function searchPool(w, sl, H) {
  const N = 8, cv = document.createElement('canvas'); cv.width = cv.height = 128;
  { const c = cv.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.78)'); g.addColorStop(0.62, 'rgba(255,255,255,0.3)');
    g.addColorStop(0.85, 'rgba(255,255,255,0.07)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(1, 1, N, N); geo.rotateX(-Math.PI / 2);
  const local = geo.attributes.position.array.slice(); // birim kare (x, z ∈ [-0.5, 0.5])
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xdfe7f5, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 3; m.visible = false; w.scene.add(m);
  // huzmenin kesitinden 7 ışın: yere (arazinin üstüne) ulaşanlar lekenin yerini ve boyunu, oranları parlaklığını
  // belirler. Sığ açılı huzme balyalara çarptığında leke balyanın önünde yere değen kısma kayar (arkasındaki gölgeye değil).
  const RAYS = 7, st = { a: 0, x: 0, len: 2 };
  w.updaters.push((dt) => {
    const L = sl.light; if (!L) return;
    const hz = L.z - 0.1, half = Math.min(1.2, L.angle * 1.25);
    let n = 0, xmin = Infinity, xmax = -Infinity, dsum = 0;
    if (L.on && L.level > 0.02) for (let i = 0; i < RAYS; i++) {
      const d = L.dir + half * 0.8 * (i / (RAYS - 1) * 2 - 1), c = Math.cos(d), sn = Math.sin(d);
      if (sn > -0.05) continue;
      // gerçek spot ışığının erimi L.range * 1.4: huzmenin görünür konisi bitse de leke menzil sonrasına kadar sönerek sürer
      const hd = w.rayHit(L.x, L.y, c, sn, L.range * 1.3);
      if (hd >= L.range * 1.3 || !w._rayHitFloor) continue;
      const hx = L.x + c * hd, hy = L.y + sn * hd;
      if (Math.abs(hy - H(hx, hz)) > 0.45) continue; // balya/set üstü: zemin değil
      const wgt = Math.min(1, (L.range * 1.3 - hd) / (L.range * 0.4));
      n += wgt; xmin = Math.min(xmin, hx); xmax = Math.max(xmax, hx); dsum += hd * wgt;
    }
    const r = L.baseIntensity > 0 ? Math.max(0, L.intensity) / L.baseIntensity : 1;
    const want = n > 0.01 ? Math.min(1, 0.35 + 0.65 * n / RAYS) * Math.min(1, n * 2) * Math.min(1.35, r) * L.level * (L._poolK ?? 1) : 0;
    const k = Math.min(1, dt * 12);
    st.a += (want - st.a) * Math.min(1, dt * (want > st.a ? 8 : 5));
    if (n > 0.01) { const cx = (xmin + xmax) / 2, ln = xmax - xmin;
      if (st.a < 0.02) { st.x = cx; st.len = ln; } else { st.x += (cx - st.x) * k; st.len += (ln - st.len) * k; } }
    m.visible = st.a > 0.01; if (!m.visible) return;
    const hd = n > 0.01 ? dsum / n : Math.hypot(st.x - L.x, L.y);
    const wz = Math.max(1.6, 2 * hd * Math.tan(half) * 1.45), wx = Math.min(wz * 3.2, Math.max(wz, st.len * 1.35 + wz * 0.35));
    const P = geo.attributes.position.array;
    for (let i = 0; i < P.length; i += 3) { const x = st.x + local[i] * wx, z = hz + local[i + 2] * wz; P[i] = x; P[i + 1] = H(x, z) + 0.05; P[i + 2] = z; }
    geo.attributes.position.needsUpdate = true;
    mat.opacity = 0.36 * st.a;
  });
}

// Yakalanmadan sonra çocuğun üstünde loş, soğuk ay ışığı: karanlıkta silueti okunur kalsın. Yalnızca görsel ('soft':
// gölgeyi yakmaz, köpeği korkutmaz, avcı ışığı sayılmaz). Çocuğu yumuşakça izler.
function moonOnBoy(w, fadeIn = 3) {
  if (w.flags.moonL) return;
  const b = w.boy ?? FOREST.checkpoints[4], L = w.flags.moonL = w.light({ x: b.x + 0.4, y: b.y + 2.6, z: 1.8, point: true, kind: 'soft', color: 0x9fb4d6, intensity: 0, range: 5.5, glow: false, volume: false, burnShadow: false, scareHound: false, harmBoy: false });
  L.baseIntensity = 4; w.tween(L, 'intensity', 4, fadeIn);
  w.updaters.push((dt, ww) => { const bb = ww.boy; if (!bb) return; const k = Math.min(1, dt * 2.5);
    L.x += (bb.x + 0.4 - L.x) * k; L.y += (bb.y + 2.6 - L.y) * k; });
}

// Menfez: setin altından sürünerek geçiş. Ağızlardan içeri loş ışık sızar; içerideyken kamera alçalıp yaklaşır
// (sürünen çocuk karanlık bir yarıkta kaybolmasın); yağmur beton tavanın altına yağmaz; üstten geçen kamyon kısa bir
// genel çekimle gösterilir (önceden yalnızca sarsıntı ve ses vardı, kamyon hiç kadraja girmiyordu).
function culvert(w, game) {
  const X0 = 134, X1 = 141;
  // ağızlardan sızan soğuk ışık (yalnızca görsel): tavanın hemen altında ve çocuğun arkasında (suya parlak bir
  // ışık noktası yansımasın), kısa menzilli ve loş
  for (const x of [X0 - 0.9, X1 + 0.9])
    w.light({ x, y: 1.1, z: -0.2, point: true, kind: 'soft', color: 0x8ea6c2, intensity: 1.0, range: 5, glow: false, volume: false, burnShadow: false, scareHound: false, harmBoy: false });
  // yağmur, katı örtülerin (set ve köprü tabliyesi) altında görünmesin
  const covers = [{ x0: X0, x1: X1, z0: -5.4, z1: 1.6, y: 4.18 }, { x0: 110, x1: 154, z0: -3.3, z1: 0.1, y: 3.8 }];
  const rain = w.particles.find(p => p.type === 'rain');
  if (rain?.lpos) {
    const up0 = rain.update.bind(rain);
    rain.update = (dt, cx, cy) => {
      up0(dt, cx, cy);
      const P = rain.pos, L = rain.lpos;
      for (let i = 0; i < rain.count; i++) { const j = i * 3, x = P[j], y = P[j + 1], z = P[j + 2];
        for (const c of covers) if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && y < c.y + 0.2) { const k = i * 6; L[k + 1] = L[k + 4] = -1e4; break; } }
    };
  }
  // sürünen çocuğun arkasında (menfezin derinliğinde), tavanın hemen altında loş soğuk bir ışık: sırtının ve başının
  // kenarı ince bir çizgiyle aydınlanır, arkasındaki su hafifçe açılır; çocuk karanlık yarıkta siluet olarak okunur.
  // Kaynağı görünmez (parıltı/koni yok, sudaki yansıması sıkıştırılır), yalnızca içerideyken yanar ve onu izler.
  const rim = w.light({ x: X0, y: 0.34, z: -0.7, point: true, kind: 'soft', color: 0x9db8dc, intensity: 0, range: 2.2, glow: false, volume: false, burnShadow: false, scareHound: false, harmBoy: false });
  rim.on = false;
  // çocuğun hemen arkasında, su yüzünün üstünde soluk, yumuşak kenarlı bir pus: uzak ağızdan sızan ışığın havada
  // dağılması gibi. Çocuk önünde koyu bir siluet olarak okunur; su altındaki kısmı suyun derinliği tarafından örtülür.
  const hz = document.createElement('canvas'); hz.width = hz.height = 64;
  { const c = hz.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64); }
  const hzTex = new THREE.CanvasTexture(hz); hzTex.colorSpace = THREE.SRGBColorSpace;
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: hzTex, color: 0x5d7690, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  haze.scale.set(3.6, 1.0, 1); haze.position.set(X0, 0.02, -1.1); haze.renderOrder = 5; haze.visible = false; w.scene.add(haze);
  // içeride kamera alçalır ve yaklaşır (oynanış kamerası; sinematik geçersiz kılmayı ezmez)
  const cam = w.camera; let base = null, k = 0;
  w.updaters.push((dt, ww) => {
    const b = ww.boy; if (!b) return;
    const inside = b.x > X0 - 1.4 && b.x < X1 + 1.4 && b.y < 0.1;
    const rk = Math.min(1, dt * 2), rIn = b.x > X0 - 0.6 && b.x < X1 + 0.6 && b.y < 0.1;
    rim.intensity += ((rIn ? 1.4 : 0) - rim.intensity) * rk; rim.on = rim.intensity > 0.03;
    rim.x += (Math.min(X1 - 0.3, Math.max(X0 + 0.3, b.x - 0.25 * (b.facing || 1))) - rim.x) * Math.min(1, dt * 4);
    haze.material.opacity += ((rIn ? 0.26 : 0) - haze.material.opacity) * rk; haze.visible = haze.material.opacity > 0.005;
    haze.position.x += (Math.min(X1 - 0.8, Math.max(X0 + 0.8, b.x)) - haze.position.x) * Math.min(1, dt * 4);
    if (!base && !inside) return;
    base ||= { d: cam.distTarget, h: cam.heightTarget, oy: cam.offset.y };
    k += ((inside ? 1 : 0) - k) * Math.min(1, dt * 1.8);
    cam.distTarget = base.d + (7.4 - base.d) * k; cam.heightTarget = base.h + (0.12 - base.h) * k; cam.offset.y = base.oy + (0.62 - base.oy) * k;
    if (!inside && k < 0.002) { cam.distTarget = base.d; cam.heightTarget = base.h; cam.offset.y = base.oy; base = null; k = 0; }
  });
  w.trigger(135.5, -1, 1, 2, () => {
    const t = w.add(new Truck(116, 4.18, -1.0, { facing: 1, lights: true }));
    t.head.harmBoy = false; t.head.burnShadow = false;
    t.driveTo(175, 7).then(() => { if (w.entities.includes(t)) w.remove(t); });
    // kısa genel çekim: setin tamamı, üstte farlarıyla geçen kamyon, altta yarıkta donakalmış çocuk
    game.director.run(async c => {
      c.camTo({ x: 137.5, y: 3.0, dist: 14.5, height: 0.2, k: 2.2, fov: 40 });
      w.boy.fear = Math.max(w.boy.fear || 0, 0.7);
      await c.wait(2.6);
      c.shake(0.18, 1.4); c.sfx('thud', { x: 137, y: 1, gain: 0.8 });
      w.burst.emit(137.5, 0.35, 0.3, 40, { color: 0x6a6052, speed: 0.4, up: 0.1, life: 1.5, gravity: -3 });
      await c.until(() => t.x > X1 + 6, 3);
      await c.wait(0.4);
    }, { letterbox: true });
  });
}
