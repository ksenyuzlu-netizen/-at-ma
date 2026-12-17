// GİRİŞ — Ev. Mum ışığında gölge oyunu; lambalı kamyon; kâğıttaki fotoğraf (çocuğun!);
// kardeş araya girer, gölgesi kavanoza çekilir; çocuk atkıyı alır ve tepedeki fabrikaya bakar.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Hunter } from '../entities/creatures.js';
import { Jar } from '../entities/objects.js';
import { makeShaft } from '../engine/fx.js';
import { Sister, WallShadow, makePuppet, Truck, factoryHorizon, room, wall, photo, scatter, trunk, cpTrigger, after, when } from './kit.js';
import { Terrain, grass, stones } from './nature.js';

const CANDLE = { x: 1.25, y: 1.0, z: -0.75 };
const WALLZ = -2.08;

export const PROLOGUE = {
  id: 'prologue',
  scarf: false,
  env: {
    fog: 0x06080b, fogDensity: 0.022, bg: 0x05070a, hemi: 0.42, sky: 0x55688a, ground: 0x1a120c, moon: 1.1, moonColor: 0x9fb4dc, fill: 1.2,
    moonDir: [0.5, 1, 0.6],
    sky_gradient: [[0, '#05070a'], [0.55, '#121a26'], [1, '#2a3446']],
    grade: { exposure: 1.25, bloom: 0.75, desat: 0.22, warmth: 0.35, vignette: 0.7, grain: 0.055, contrast: 1.08 },
    particles: [['dust', 160, { area: new THREE.Vector3(14, 5, 5) }]],
    ambience: 'home', space: 'room', surface: 'wood',
  },
  checkpoints: [{ x: -2.2, y: 0 }, { x: 3.2, y: 0 }],
  build(w, cp, game) {
    const f = w.flags;
    f.candleK = 1;
    // ---------------- Ev içi ----------------
    room(w, -7.5, 9, { h: 3.2, wallColor: '#3a3f37', windows: [{ x: 4.6, y: 1.05, w: 1.3, h: 1.2 }] });
    wall(w, -7.3);
    w.deco(-7.6, 1.6, -0.5, 0.3, 3.6, 4, { tex: 'wallpaper', color: '#2c302a' });
    w.deco(-10.2, 1.0, -0.4, 5.0, 9, 5.2, { material: new THREE.MeshBasicMaterial({ color: 0x050404 }), castShadow: false }); // evin dışı: kamera sola dayanınca boşluk görünmesin
    // kapı duvarı (x=9): kapı boşluğu 0..2.3
    w.block(8.85, 2.3, 0.35, 1.3, { mat: 'wood', tex: 'wood', color: '#2a211a', depth: 2.4, front: 0.6 });
    const doorPivot = new THREE.Group(); doorPivot.position.set(9.0, 0, 0.55);
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.25, 1.05), w.mat('wood', '#3a2c20', [1, 2]));
    doorMesh.position.set(0, 1.12, -0.52); doorMesh.castShadow = true; doorPivot.add(doorMesh); w.scene.add(doorPivot);
    const doorSolid = w.block(8.85, 0, 0.3, 2.3, { visual: false, mat: 'wood' });
    f.openDoor = (instant) => { doorSolid.enabled = false; if (instant) doorPivot.rotation.y = -1.9; else w.tween(doorPivot.rotation, 'y', -1.9, 0.35, 'out'); };
    // eşyalar
    w.prop('bed', -5.4, 0, -1.25, { height: 0.75, rotY: Math.PI / 2 });
    w.prop('cupboard', -2.9, 0, -1.75, { height: 2.0 });
    w.prop('table', 1.4, 0, -0.95, { height: 0.78 });
    w.prop('chair', 2.25, 0, -1.45, { height: 0.95, rotY: -0.6 });
    w.prop('candle', CANDLE.x, 0.78, CANDLE.z, { height: 0.22 });
    w.prop('cabinet', 6.9, 0, -1.8, { height: 1.1 });
    // aile fotoğrafı (annenin yüzü yanık) + boş askı + boy çizgileri
    w.picture('photo', -1.15, 1.85, WALLZ + 0.02, 0.5, 0.5);
    const frame = w.deco(-1.15, 1.85, WALLZ - 0.01, 0.58, 0.58, 0.03, { color: '#1b1510', tex: 'wood' });
    frame.castShadow = false;
    w.prop('hook', 8.1, 1.55, WALLZ + 0.05, { height: 0.35 });
    w.prop('hook', 7.6, 1.55, WALLZ + 0.05, { height: 0.35 });
    // annenin atkısı askıda (babanınki boş)
    if (cp === 0) {
      const sm = new THREE.MeshStandardMaterial({ color: 0xb86c1c, roughness: 0.95, emissive: 0x3a1400, emissiveIntensity: 0.15 });
      const sc = new THREE.Group();
      for (const [dx, h, rz] of [[-0.06, 0.9, 0.04], [0.07, 0.75, -0.05]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.13, h, 0.03), sm); m.position.set(dx, -h / 2, 0); m.rotation.z = rz; m.castShadow = true; sc.add(m); }
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.03, 6, 10, Math.PI), sm); loop.position.y = 0.02; sc.add(loop);
      sc.position.set(7.6, 1.78, WALLZ + 0.12); w.scene.add(sc); f.hookScarf = sc;
    }
    const tiny = new THREE.MeshBasicMaterial({ color: 0x0e0b08 });
    for (const [hy, xx] of [[0.82, 8.55], [0.97, 8.55], [1.1, 8.55], [0.7, 8.62], [0.86, 8.62]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.012), tiny); m.position.set(xx, hy, WALLZ + 0.01); w.scene.add(m); }
    // gizli fotoğraf parçası (yatağın altında)
    photo(w, -6.5, 0, 0);
    // mum ışığı
    const flame = w.light({ x: CANDLE.x, y: CANDLE.y + 0.05, z: CANDLE.z + 0.1, kind: 'soft', point: true, color: 0xffa24a, intensity: 11, range: 8, flicker: 0.2, glowSize: 0.3, volume: false });
    w.updaters.push((dt, ww) => { flame.intensity = (f.candleK ?? 1) * (11 + Math.sin(ww.time * 13) * 0.9 + Math.sin(ww.time * 31) * 0.5); });
    // ay ışığı penceresi
    const moonShaft = makeWindowShaft(w, 4.6, 2.2);
    // far gelince pencere camı aydınlanır (çerçeve önde kaldığı için kayıtlar karanlık kalır)
    f.winGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.2), new THREE.MeshBasicMaterial({ color: 0xfff0d8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    f.winGlow.position.set(4.6, 1.65, -2.36); w.scene.add(f.winGlow);
    // kamyon farı için ayrılmış spot (ışık sayısı sabit kalsın diye baştan eklenir)
    // far DIŞARIDA (kamyonun önünde): pencereden geçerek içeri düşer; duvar gölge düşürdüğü için ışık pencere
    // biçiminde bir lekedir (önceden odanın içindeki bir spot yere kusursuz beyaz bir oval çiziyordu)
    const head = new THREE.SpotLight(0xfff0d0, 0, 16, 0.42, 0.75, 1.1);
    head.castShadow = true; head.shadow.mapSize.set(512, 512); head.shadow.bias = -0.0015; head.shadow.normalBias = 0.01; head.shadow.camera.near = 0.5;
    head.position.set(4.6, 3.0, -7.2); head.target.position.set(4.6, 0, 1.5); // eksen pencereden geçer (duvarın dibinden sızmaz) w.scene.add(head, head.target);
    f.head = head;

    // ---------------- Dış ----------------
    // zemin: görünmez çarpışma + ormandaki gibi gerçek arazi (toprak, ot, taş; ağaçlar toprağa oturur)
    const T = f.terrain = new Terrain(w, { seed: 9, x0: 8.9, x1: 100 });
    T.ground(9, 98, 0, { mat: 'dirt' });
    wall(w, 66);
    T.build({ zFront: 7, zBack: -70, color: '#5e584a', grassTint: '#c8d6a0' });
    const H = (x, z) => T.heightAt(x, z);
    // dışarı çıkınca mum sıcaklığı söner, ay ışığı toprağı okunur kılar (içerideki ayar korunur)
    { const P = w.post, e0 = P.exposure, w0 = P.warmth, h0 = w.hemi.intensity, m0 = w.moon.intensity; let k = 0;
      w.updaters.push((dt, ww) => {
        const out = (ww.boy?.x ?? 0) > 9.6 ? 1 : 0; k += (out - k) * Math.min(1, dt * 1.5);
        P.exposure = e0 + k * 0.3; P.warmth = w0 * (1 - k); ww.hemi.intensity = h0 + k * 0.28; ww.moon.intensity = m0 + k * 0.6;
        ww.hemi.groundColor.setHex(k > 0.5 ? 0x14161a : 0x1a120c);
      }); }
    grass(w, T, { x0: 10, x1: 96, count: 1150, z: [-6, 4.5], h: [0.14, 0.42], seed: 41, avoidStrip: 0.45 });
    grass(w, T, { x0: 10, x1: 96, count: 520, z: [-20, -6], h: [0.35, 0.8], seed: 42 });
    stones(w, T, { x0: 10, x1: 72, count: 180, z: [-7, 5], seed: 43 });
    // ev dış cephesi (kapının sağı görünmez; arkada çit, ağaçlar)
    w.prop('fence', 16, H(16, -2.5) - 0.05, -2.5, { height: 1.1, rotY: 0 });
    w.prop('fence', 19.5, H(19.5, -2.6) - 0.05, -2.6, { height: 1.0, rotY: 0.1 });
    w.prop('deadtree', 24, H(24, -4) - 0.25, -4, { height: 7, dark: 0.45 });
    w.prop('deadtree2', 33, H(33, -6) - 0.25, -6, { height: 8, dark: 0.45 });
    w.prop('stump', 28, H(28, -1.6) - 0.1, -1.6, { height: 0.5 });
    w.prop('rock', 37, H(37, -1.4) - 0.1, -1.4, { height: 0.6 });
    scatter(w, ['deadtree', 'deadtree2'], 12, 70, { step: 6, z: [-16, -9], h: [6, 10], seed: 3, dark: 0.35, ground: H });
    for (let i = 0; i < 12; i++) { const x = 14 + i * 4.7, z = -20 - (i % 3) * 4; trunk(w, x, z, 10, 0.3, 0x15130f, H(x, z) - 0.4); }
    w.silhouette([[0, -2], [20, 4], [40, 7], [70, 12], [100, 9], [130, 4]], -60, 0x0b0f15);
    factoryHorizon(w, 92, -95, { scale: 1.1, y: 8 });
    // yol tekerlek izleri
    const trackM = new THREE.MeshBasicMaterial({ color: 0x14120f, transparent: true, opacity: 0.6, depthWrite: false });
    for (const zz of [0.6, 1.5]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(56, 0.22), trackM); m.rotation.x = -Math.PI / 2; m.position.set(38, H(38, zz) + 0.012, zz); w.scene.add(m); }

    // ---------------- Karakterler ----------------
    const sister = f.sister = w.add(new Sister(cp === 0 ? 0.35 : 2.2, 0, { facing: cp === 0 ? -1 : 1, anim: cp === 0 ? 'sit' : 'collapse', scarf: false }));
    if (cp > 0) sister.play('collapse', { loop: false, clamp: true, startAt: 0.98, fade: 0 });
    const sShadow = f.sShadow = w.add(new WallShadow(sister, { z: WALLZ + 0.02, lightX: CANDLE.x, lightY: CANDLE.y, spread: 0.55, clip: [-7.45, 8.95] }));
    f.bShadowLater = true;
    if (cp > 0) { sister.setDrain(1); sShadow.visible = false; f.openDoor(true); }

    // kuklalar
    const bird = makePuppet('bird', { scale: 0.9 }); bird.position.set(-0.55, 2.05, WALLZ + 0.03); w.scene.add(bird);
    const rabbit = makePuppet('rabbit', { scale: 0.8 }); rabbit.position.set(0.55, 1.7, WALLZ + 0.03); rabbit.visible = false; w.scene.add(rabbit);
    f.puppet = 0;
    w.updaters.push((dt, ww) => {
      const t = ww.time;
      if (bird.visible) {
        bird.userData.wing.rotation.x = 0; bird.userData.wing.scale.y = 0.6 + 0.4 * Math.sin(t * (f.puppet ? 9 : 5));
        bird.position.y = 2.05 + Math.sin(t * 1.3) * 0.08; bird.position.x = -0.55 + Math.sin(t * 0.6) * 0.25 + (f.puppet ? Math.sin(t * 1.7) * 0.25 : 0);
        bird.rotation.z = Math.sin(t * 1.1) * 0.12;
      }
      if (rabbit.visible) { rabbit.position.y = 1.62 + Math.abs(Math.sin(t * 3)) * 0.12; rabbit.rotation.z = Math.sin(t * 3) * 0.05; }
    });
    f.bird = bird; f.rabbit = rabbit;

    // gölge oyunu etkileşimi (mumun yanında)
    if (cp === 0) {
      w.add({
        x: 1.0, y: 0, reach: 1.0,
        canInteract: who => who.kindName === 'boy' && !f.puppet && !f.truck,
        interact: (who, ww) => {
          f.puppet = 1; rabbit.visible = true;
          who.yawOffset = Math.PI - who.facing * Math.PI / 2;
          who.controlled = false; who.vx = 0;
          ww.audio.sfx('cloth', { x: who.x, y: who.y, gain: 0.4 });
          after(ww, 0.9, () => ww.audio.sfx('giggle', { x: sister.x, y: sister.y + 0.8 }));
          after(ww, 3.2, () => ww.audio.sfx('giggle', { x: sister.x, y: sister.y + 0.8, gain: 0.8 }));
          // kısa bir sinematik çerçeve: kamera duvardaki gölge oyununa yaklaşır (kontrol neden gitti, belli olsun)
          game.director.run(async c => {
            c.camTo({ x: 0.2, y: 1.65, z: WALLZ + 0.1, dist: 4.4, height: 0.1, k: 0.7, fov: 31 });
            await c.wait(5.2);
            who.yawOffset = 0; who.controlled = true; f.puppetDone = true;
          }, { letterbox: true });
        },
      });
    }

    // ---------------- Kontrol noktası 1 sonrası: dışarı ----------------
    w.trigger(30, -2, 1, 10, () => outro(w, game));
    cpTrigger(w, 1, 9.5);

    return {
      at: PROLOGUE.checkpoints[cp],
      onStart: (ww) => {
        f.boyShadow = ww.add(new WallShadow(ww.boy, { z: WALLZ + 0.025, lightX: CANDLE.x, lightY: CANDLE.y, spread: 0.55, clip: [-7.45, 8.95] }));
        ww.updaters.push(() => { f.boyShadow.visible = ww.boy.x < 8.6; f.sShadow.visible = f.sShadow.visible && !f.sTorn; });
        if (cp === 0) intro(ww, game);
        else { ww.boy.addScarf(); ww.camera.bounds.minX = -4.5; }
      },
    };
  },
};

function makeWindowShaft(w, x, y) {
  const mesh = makeShaft({ w: 1.25, h: 3.4, color: 0x8a9bb0, intensity: 0.11 });
  mesh.position.set(x, y, -2.0); mesh.rotation.x = -0.75; mesh.rotation.z = 0.18; w.scene.add(mesh);
  return mesh;
}

// ---------------- Açılış ----------------
async function intro(w, game) {
  const f = w.flags;
  w.camera.bounds.minX = -4.5;
  await game.director.run(async c => {
    c.post.fade = 1;
    c.camTo({ x: -0.3, y: 1.95, z: WALLZ + 0.1, dist: 2.2, height: 0.05, k: 50, fov: 30 });
    c.audio.music?.('lullaby', { degrade: 0, gain: 0.45 });
    await c.wait(0.3);
    c.fade(0, 3.5);
    await c.wait(2.5);
    c.sfx('giggle', { x: 0.3, y: 1 });
    c.camTo({ x: -0.1, y: 1.75, z: WALLZ + 0.1, dist: 3.4, height: 0.1, k: 0.35, fov: 31 });
    await c.wait(4.5);
    c.camTo({ x: 0.2, y: 1.3, dist: 6.5, height: 0.35, k: 0.5, fov: 32 });
    await c.wait(3.0);
  }, { letterbox: true });
  // oyuncuya kontrol; gölge oyunu ya da zaman aşımı → kamyon
  const t0 = w.time;
  // çocuk pencereye/kapıya yürürse sahne hemen başlar (gecikme olursa yürümeye devam edip geri çekiliyordu)
  when(w, () => !f.truck && (f.puppetDone || w.time - t0 > 28 || w.boy.x > 3.4), () => { f.truck = true; const near = w.boy.x > 3.4; if (near) w.boy.vx = 0; after(w, near ? 0.05 : 1.5, () => truckArrives(w, game)); });
}

// ---------------- Kamyon, avcılar, kavanoz ----------------
async function truckArrives(w, game) {
  const f = w.flags, sister = f.sister;
  const outsideTruck = w.add(new Truck(-30, 0, -9, { facing: 1, lights: false }));
  outsideTruck.driveTo(4.6, 7);
  await game.director.run(async c => {
    c.audio.music?.('none', { fade: 3 });
    const b = w.boy; b.yawOffset = 0; b.controlled = true;
    // çocuk olduğu yerde durur; geri yürütülmez (yalnızca kadrajın çok solundaysa pencereye doğru yaklaşır)
    b.vx = 0; if (b.x < -3) b.walkTo(-2.2, { speed: 1.6 });
    // motor sesi yaklaşır, far ışığı pencereden süzülür
    const head = f.head;
    const sweep = { k: 0 };
    w.updaters.push(() => { const hx = 4.6 - (1 - sweep.k) * 7; head.intensity = 60 * sweep.k; head.position.x = hx; head.target.position.x = hx + 0.8; f.winGlow && (f.winGlow.material.opacity = 0.14 * sweep.k); });
    c.camTo({ x: 2.4, y: 1.4, dist: 7.5, height: 0.4, k: 0.6, fov: 33 });
    await c.wait(1.2);
    f.puppet = 0; f.rabbit.visible = false;
    c.tween(sweep, 'k', 1, 3.0, 'in');
    c.tween(f, 'candleK', 0.55, 3);
    await c.wait(1.6);
    // kardeş kalkar ve pencereye bakar
    sister.play('wake', { loop: false, clamp: true, fade: 0.3 });
    f.bird.visible = false;
    await c.wait(1.6);
    sister.face(1); sister.walkTo(Math.max(3.9, w.boy.x + 0.8), { speed: 1.0 }); // pencereye gider ve orada kalır
    w.boy.face(1);
    await c.wait(2.0);
    c.sfx('brake', { x: 4.6, y: 0, gain: 0.8 });
    await c.wait(1.5);
    c.audio.sfx('truck_door', { x: 6, y: 0 });
    c.tween(sweep, 'k', 0.35, 1.5);
    await c.wait(1.4);
    c.audio.footstep('dirt', 10, 0, 0.9); await c.wait(0.5); c.audio.footstep('dirt', 10.4, 0, 0.9); await c.wait(0.5); c.audio.footstep('wood', 9.6, 0, 0.9);
    // sessizlik... sonra kapı
    c.audio.silence?.(2.2);
    // korkudan yarım adım geri (pencereden uzaklaşıp geri yürümez)
    sister.play('idle', { fade: 0.4 });
    await c.wait(1.8);
    c.camTo({ x: 6.8, y: 1.3, dist: 6.5, height: 0.3, k: 1.4, fov: 32 });
    f.openDoor(false); c.sfx('door_bang', { x: 9, y: 1 }); c.shake(0.25, 0.4);
    c.audio.restore?.(0.2);
    // dışarıdan soğuk ışık
    w.light({ x: 13, y: 1.4, z: 0.7, dir: Math.PI + 0.06, angle: 0.17, range: 12, kind: 'soft', color: 0xdfe6ff, intensity: 22, volume: 0.1, glowSize: 0.25, burnShadow: false }); // kapıdan: duvarı yalamayan dar ışık
    // avcılar girer
    const h1 = w.add(new Hunter(10.8, 0, { facing: -1, ai: false }));
    const h2 = w.add(new Hunter(11.8, 0, { facing: -1, ai: false }));
    h1.lampTilt = -0.3; h2.lampTilt = -0.4;
    await c.wait(0.6);
    h1.walkTo(6.4, { speed: 1.1 }); await c.wait(0.8); await h2.walkTo(7.5, { speed: 1.1 });
    h1.play('idle');
    c.camTo({ x: 4.2, y: 1.3, dist: 7.2, height: 0.3, k: 0.9, fov: 32 });
    await c.wait(1.0);
    // kâğıttaki fotoğraf — yakın plan
    // fotoğraf avcının boştaki (sağ) elinde: kâğıt havada asılı durmasın
    const paper = w.picture('boyphoto', h1.x - 0.42, 1.32, 0.42, 0.34, 0.345);
    paper.material.emissive = new THREE.Color(0x222018);
    const backing = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.39), new THREE.MeshStandardMaterial({ color: 0xcfc6b0, roughness: 1 }));
    backing.position.z = -0.003; paper.add(backing);
    // kâğıt avucun ÖNÜNDE: parmaklar arkasında kalır, eldivenli başparmak sağ alt köşeyi önden bastırır (gerçek tutuş)
    const gloveM = new THREE.MeshStandardMaterial({ color: 0x24232b, roughness: 0.75 });
    const thumb = new THREE.Group();
    const th1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.03, 4, 8), gloveM); th1.rotation.z = 0.85; thumb.add(th1);
    const th2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.03, 4, 8), gloveM); th2.position.set(0.032, -0.03, -0.006); th2.rotation.z = 0.4; thumb.add(th2);
    thumb.position.set(0.13, -0.122, 0.014); paper.add(thumb);
    // kâğıdın arkasından taşan iki parmak ucu (köşeyi arkadan kavrar)
    // avuç kâğıdın kenarında, parmaklar kenarı arkadan sarar; başparmak kökü kenarın üstünden öne döner
    const palm = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.105, 0.045, 3, 0.018), gloveM); palm.position.set(0.2, -0.105, -0.018); palm.rotation.z = -0.15; paper.add(palm);
    for (const [fx, fy] of [[0.165, -0.06], [0.16, -0.092], [0.158, -0.122]]) { const fm = new THREE.Mesh(new THREE.CapsuleGeometry(0.0165, 0.04, 4, 8), gloveM); fm.rotation.z = Math.PI / 2 - 0.12; fm.position.set(fx, fy, -0.016); paper.add(fm); }
    const root = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.03, 4, 8), gloveM); root.rotation.x = Math.PI / 2; root.position.set(0.172, -0.138, 0.0); paper.add(root);
    const hold = new THREE.Vector3();
    const holdFn = () => {
      h1.reachHand('Right', h1.x - 0.4, 1.28, 0.34, 1);
      h1.handPos('Right', hold);
      paper.position.set(hold.x - 0.15, hold.y + 0.1, hold.z + 0.085);
      paper.rotation.set(0.04, 0.12, -0.06);
      // açık eldiven kâğıdın önüne taşmasın: el kapanmış gibi küçülür, tutuşu başparmak + parmak uçları anlatır
      const hb = h1.bone('RightHand'); if (hb) { hb.scale.setScalar(0.6); hb.updateMatrixWorld(true); }
    };
    w.updaters.push(holdFn); holdFn();
    c.sfx('paper', { x: h1.x, y: 1.3 });
    c.camTo({ x: paper.position.x + 0.04, y: paper.position.y - 0.02, z: paper.position.z, dist: 1.2, height: 0.02, k: 2.6, fov: 30 });
    await c.wait(2.8);
    { const i = w.updaters.indexOf(holdFn); if (i >= 0) w.updaters.splice(i, 1); h1.bone('RightHand')?.scale.setScalar(1); }
    paper.parent?.remove(paper);
    c.camTo({ x: 4.0, y: 1.2, dist: 7.0, height: 0.3, k: 2.2, fov: 32 });
    // fener çocuğa döner
    const boy = w.boy;
    const tiltTo = (h, tx, ty) => { const a = Math.atan2(ty - (h.y + 1.35), Math.abs(tx - h.x)); return a; };
    c.tween(h1, 'lampTilt', tiltTo(h1, boy.x, boy.y + 0.9), 0.9);
    await c.wait(0.4);
    boy.fear = 1; c.audio.breath?.('fear');
    await c.wait(1.2);
    // kardeş araya girer
    // kardeş avcıya doğru öne çıkar, çocuğun önüne geçer (geri koşmaz)
    sister.walkTo(Math.max(boy.x + 0.9, Math.min(sister.x + 0.6, h1.x - 1.4)), { speed: 2.2, anim: 'run' });
    await c.wait(0.25);
    c.sfx('cloth', { x: sister.x, y: 0.8 });
    await c.until(() => !sister.script, 3);
    sister.face(1);
    c.tween(h1, 'lampTilt', tiltTo(h1, sister.x, sister.y + 0.9), 0.5);
    paper.visible = false;
    await c.wait(1.0);
    // avcılar birbirine bakar (kolay kaçırılan an)
    h1.face(1); await c.wait(0.9); h1.face(-1);
    h2.play('turn', { loop: false, fade: 0.2 });
    await c.wait(0.9);
    // kavanoz
    const jar = w.add(new Jar(h2.x - 0.45, 0.95, 0.35, { ribbon: true, height: 0.42 }));
    jar.blob.visible = false; jar.blob2.visible = false;
    c.sfx('jar_open', { x: jar.x, y: 1 });
    c.camTo({ x: (sister.x + jar.x) / 2, y: 1.4, dist: 6.0, height: 0.15, k: 1.2, fov: 31 });
    await c.wait(1.0);
    // sessizlik → gölge koparılır
    c.audio.silence?.(3);
    await c.wait(1.1);
    const ws = f.sShadow; ws.detached = true;
    c.stinger('shock');
    c.sfx('shadow_tear', { x: sister.x, y: 1 });
    c.post.ca = 1.5; c.tween(c.post, 'ca', 0.2, 2.5);
    c.shake(0.18, 1.2);
    const o = ws.outer;
    c.tween(o.scale, 'x', 1.9, 0.7, 'out'); c.tween(o.scale, 'z', 0.4, 0.7);
    c.tween(o.position, 'z', 0.2, 0.9, 'in');
    await c.wait(0.75);
    c.sfx('suck', { x: jar.x, y: 1 });
    c.tween(o.position, 'x', jar.x, 0.9, 'in'); c.tween(o.position, 'y', 1.0, 0.9, 'in');
    c.tween(o.scale, 'x', 0.05, 0.95, 'in'); c.tween(o.scale, 'y', 0.12, 0.95, 'in');
    sister.play('collapse', { loop: false, clamp: true, fade: 0.1 });
    await c.wait(0.95);
    f.sTorn = true; ws.outer.visible = false; jar.blob.visible = true; jar.blob2.visible = true;
    c.sfx('jar_close', { x: jar.x, y: 1 });
    w.burst.emit(jar.x, 1.2, 0.35, 30, { color: 0x000000, speed: 1.2, up: 0.6, life: 0.8, gravity: 0.5 });
    const dr = { v: 0 }; const drainF = () => sister.setDrain(dr.v); w.updaters.push(drainF);
    c.tween(dr, 'v', 1, 3.5, 'linear');
    c.tween(f, 'candleK', 0.3, 2);
    await c.wait(2.0);
    c.camTo({ x: sister.x, y: 0.7, dist: 4.5, height: 0.6, k: 0.6, fov: 30 });
    await c.wait(2.0);
    // avcılar gider, kavanozu alarak
    w.updaters.push(() => { jar.x = h2.x + h2.facing * 0.4; });
    h1.face(1); h2.face(1); c.tween(h1, 'lampTilt', -0.25, 0.5); c.tween(h2, 'lampTilt', -0.25, 0.5);
    h2.walkTo(12.5, { speed: 1.4 }); await c.wait(0.5); h1.walkTo(12.5, { speed: 1.4 });
    boy.fear = 0.6;
    await c.wait(3.0);
    h1.setLamp(false); h2.setLamp(false);
    c.sfx('truck_door', { x: 8, y: 0 });
    await c.wait(0.8);
    w.remove(h1); w.remove(h2); w.remove(jar);
    c.tween(sweep, 'k', 0, 3.5);
    for (const L of w.lights) if (L.kind === 'soft' && !L.point && L.x > 12) { c.tween(L, 'intensity', 0, 3).then(() => { L.on = false; }); }
    outsideTruck.driveTo(60, 6);
    await c.wait(1.5);
    c.camTo({ x: sister.x - 0.3, y: 0.8, dist: 5, height: 0.5, k: 0.5, fov: 31 });
    await c.wait(2.5);
  });
  f.candleK = 0.45;
  // kapıya giderken askıdaki atkı
  w.trigger(6.9, -1, 0.5, 4, () => takeScarf(w, game));
}

async function takeScarf(w, game) {
  const f = w.flags, boy = w.boy, sister = f.sister;
  await game.director.run(async c => {
    // geri dönmez: kapıya doğru dururken omzunun üstünden kardeşine bakar
    boy.vx = 0; boy.face(1); boy.play('idle', { fade: 0.3 });
    c.tween(boy, 'yawOffset', -1.15, 0.7);
    c.camTo({ x: sister.x + 1.2, y: 0.8, dist: 5.2, height: 0.3, k: 0.8, fov: 30 });
    boy.fear = Math.max(boy.fear, 0.5); c.audio.breath?.('fear');
    await c.wait(2.0);
    c.tween(boy, 'yawOffset', 0, 0.6);
    await c.wait(0.5);
    await boy.walkTo(7.45, { speed: 1.0 });
    c.camTo({ x: 7.6, y: 1.45, dist: 3.4, height: 0.15, k: 1.0, fov: 30 });
    boy.yawOffset = Math.PI - Math.PI / 2;
    boy.play('pickup', { loop: false, clamp: true, fade: 0.2, timeScale: 0.9, startAt: 0.15 });
    await c.wait(1.1);
    c.sfx('cloth', { x: boy.x, y: 1.5, gain: 0.8 });
    f.hookScarf.visible = false;
    boy.addScarf();
    c.audio.music?.('lullaby', { degrade: 0.08, gain: 0.32 });
    await c.wait(1.4);
    boy.yawOffset = 0; boy.play('idle', { fade: 0.5 });
    await c.wait(1.0);
    c.camTo({ x: 9.5, y: 1.3, dist: 7.5, height: 0.4, k: 0.6, fov: 32 });
    { const g = c.audio.loop('wind_gust', { x: 9, y: 1 }); after(w, 3.5, () => g?.stop(2)); }
    await c.wait(1.4);
  }, { letterbox: true });
  game.checkpoint(1);
}

// ---------------- Dışarı: fabrika ufukta, başlık ----------------
async function outro(w, game) {
  await game.director.run(async c => {
    const boy = w.boy;
    boy.walkTo(boy.x + 3.5, { speed: 1.1 });
    c.audio.music?.('none', { fade: 2 });
    c.camTo({ x: 44, y: 5.5, dist: 20, height: 1.5, k: 0.35, fov: 36 });
    await c.wait(3.0);
    c.stinger('reveal');
    await c.wait(1.0);
    showTitle(4.6);
    c.audio.music?.('lullaby', { degrade: 0.12, gain: 0.4 });
    await c.wait(6.0);
    c.fade(1, 2.2);
    await c.wait(2.4);
  });
  game.nextLevel();
}

export function showTitle(dur = 4) {
  const el = document.createElement('div');
  el.className = 'titlecard';
  el.textContent = 'GÖLGESİZ';
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  document.body.classList.add('titleon'); // başlık kartında duraklat düğmesi görünmesin
  setTimeout(() => el.classList.remove('on'), dur * 1000);
  setTimeout(() => { el.remove(); document.body.classList.remove('titleon'); }, dur * 1000 + 2500);
}
