// GİRİŞ — Ev. Mum ışığında gölge oyunu; lambalı kamyon; kâğıttaki fotoğraf (çocuğun!);
// kardeş araya girer, gölgesi kavanoza çekilir; çocuk atkıyı alır ve tepedeki fabrikaya bakar.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Hunter } from '../entities/creatures.js';
import { Jar } from '../entities/objects.js';
import { makeFogLayer } from '../engine/fx.js';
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
    // annenin atkısı askıda (babanınki boş): örgü dokulu, kancanın üstünden katlanıp iki ucu sarkan kumaş
    if (cp === 0) { const sc = hangingScarf(w); sc.position.set(7.6, 1.8, WALLZ + 0.1); w.scene.add(sc); f.hookScarf = sc; }
    const tiny = new THREE.MeshBasicMaterial({ color: 0x0e0b08 });
    for (const [hy, xx] of [[0.82, 8.55], [0.97, 8.55], [1.1, 8.55], [0.7, 8.62], [0.86, 8.62]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.012), tiny); m.position.set(xx, hy, WALLZ + 0.01); w.scene.add(m); }
    // gizli fotoğraf parçası (yatağın altında)
    photo(w, -6.5, 0, 0);
    // mum ışığı
    // titreme yavaş ve küçük: bütün oda nabız gibi pompalamasın (önceden ±%20, 2-5 Hz)
    const flame = w.light({ x: CANDLE.x, y: CANDLE.y + 0.05, z: CANDLE.z + 0.1, kind: 'soft', point: true, color: 0xffa24a, intensity: 11, range: 8, flicker: 0.06, glowSize: 0.3, volume: false });
    w.updaters.push((dt, ww) => { const t = ww.time; flame.intensity = (f.candleK ?? 1) * (11 + Math.sin(t * 2.3) * 0.32 + Math.sin(t * 5.1 + 1.3) * 0.2 + Math.sin(t * 8.7 + 0.4) * 0.1); });
    // ay ışığı penceresi
    moonVolume(w, 4.6, 1.65, 1.3, 1.2);
    // far gelince pencere camı aydınlanır (çerçeve önde kaldığı için kayıtlar karanlık kalır)
    f.winGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.2), new THREE.MeshBasicMaterial({ color: 0xfff0d8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    f.winGlow.position.set(4.6, 1.65, -2.36); w.scene.add(f.winGlow);
    // kamyon farı için ayrılmış spot (ışık sayısı sabit kalsın diye baştan eklenir)
    // far DIŞARIDA (kamyonun önünde): pencereden geçerek içeri düşer; duvar gölge düşürdüğü için ışık pencere
    // biçiminde bir lekedir (önceden odanın içindeki bir spot yere kusursuz beyaz bir oval çiziyordu)
    const head = new THREE.SpotLight(0xfff0d0, 0, 16, 0.24, 0.95, 1.1); // pencereyi kaplayan dar koni: duvar dibinden sızmaz, leke yumuşak
    head.castShadow = true; head.shadow.mapSize.set(512, 512); head.shadow.bias = -0.0015; head.shadow.normalBias = 0.01; head.shadow.camera.near = 0.5;
    head.position.set(4.6, 3.0, -7.2); head.target.position.set(4.6, 0, 1.5); // eksen pencereden geçer (duvarın dibinden sızmaz)
    w.scene.add(head, head.target);
    f.head = head;
    // açık kapıdan içeri süzülen ay ışığı: avcılar gidince odanın sağ yarısı (askı, kapıya giden yol) okunur kalsın
    f.doorMoon = w.light({ on: false, x: 9.35, y: 2.35, z: -0.9, dir: Math.PI + 0.42, angle: 0.62, range: 7, kind: 'soft', color: 0x9db2da, intensity: 0, volume: 0.035, glow: false, burnShadow: false, harmBoy: false, scareHound: false });
    f.doorMoon.baseIntensity = 16;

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
        P.exposure = e0 + k * 0.3 + (f.roomBoost || 0) * (1 - k); P.warmth = w0 * (1 - k); ww.hemi.intensity = h0 + k * 0.28; ww.moon.intensity = m0 + k * 0.6;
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
    // uzak sırt: alçak, düzensiz (cetvel düz değil), fabrikanın ARKASINDA; araya sis girer, fabrika sisli sırtın önünde
    // koyu bir siluet olarak okunur. Fabrika ufukta, başlık çekiminde bantların arasında, kadrajın ortasına yakın.
    { const pts = [];
      for (let x = -40; x <= 190; x += 3) { const y = 4.2 + 2.6 * Math.sin(x * 0.037 + 0.6) + 1.3 * Math.sin(x * 0.097 + 1.7) + 0.5 * Math.sin(x * 0.31 + 0.2) + 0.22 * Math.sin(x * 1.07); pts.push([x, y]); }
      w.silhouette(pts, -112, 0x0b0f15); }
    for (const [z, y, h, op] of [[-64, 2.6, 5, 0.3], [-92, 4.5, 11, 0.34]]) { const fg = makeFogLayer({ w: 240, h, color: 0x55657c, opacity: op, speed: 0.012, scale: 0.05 }); fg.position.set(60, y, z); w.scene.add(fg); }
    factoryHorizon(w, 56, -74, { scale: 0.62, y: 1.2 });
    // yol tekerlek izleri: düzensiz, kesik kesik, düşük kontrastlı çamur oyukları (düz iki şerit tren rayı gibi okunuyordu)
    trackRuts(w, H, [[10.5, 23], [26, 39.5], [43, 55], [58.5, 65.5]]);

    // ---------------- Karakterler ----------------
    const sister = f.sister = w.add(new Sister(cp === 0 ? 0.35 : 2.2, 0, { facing: cp === 0 ? -1 : 1, anim: cp === 0 ? 'sit' : 'collapse', scarf: false }));
    if (cp > 0) sister.play('collapse', { loop: false, clamp: true, startAt: 0.98, fade: 0 });
    const sShadow = f.sShadow = w.add(new WallShadow(sister, { z: WALLZ + 0.02, lightX: CANDLE.x, lightY: CANDLE.y, spread: 0.55, clip: [-7.45, 8.95] }));
    f.bShadowLater = true;
    if (cp > 0) { sister.setDrain(1); sShadow.visible = false; f.openDoor(true); f.doorMoon.on = true; f.doorMoon.intensity = 16; f.roomBoost = 0.18; }

    // kuklalar
    const bird = makePuppet('bird', { scale: 0.9 }); bird.position.set(-0.55, 2.05, WALLZ + 0.03); w.scene.add(bird);
    const rabbit = makePuppet('rabbit', { scale: 0.8 }); rabbit.position.set(0.55, 1.7, WALLZ + 0.03); rabbit.visible = false; w.scene.add(rabbit);
    f.puppet = 0;
    w.updaters.push((dt, ww) => {
      const t = ww.time;
      if (bird.visible) {
        const flap = 0.28 * Math.sin(t * (f.puppet ? 9 : 5)) - 0.04; // eller bilekten çırpar: kanatlar yukarı V'den aşağı sarkığa
        bird.userData.wings[0].rotation.z = -flap; bird.userData.wings[1].rotation.z = flap;
        bird.position.y = 2.05 + Math.sin(t * 1.3) * 0.08; bird.position.x = -0.55 + Math.sin(t * 0.6) * 0.25 + (f.puppet ? Math.sin(t * 1.7) * 0.25 : 0);
        bird.rotation.z = Math.sin(t * 1.1) * 0.12;
      }
      if (rabbit.visible) { rabbit.position.y = (rabbit.userData.baseY ?? 1.62) + Math.abs(Math.sin(t * 3)) * 0.06; rabbit.rotation.z = Math.sin(t * 3) * 0.05; }
    });
    f.bird = bird; f.rabbit = rabbit;

    // gölge oyunu etkileşimi (mumun yanında): çocuk duvara döner, ellerini mumun önüne kaldırır; duvardaki gölgesinin
    // elleri tavşanı yapar (tavşan gölge ellerin ucunda durur). Kamera yandan: çocuğun eller havada profili + duvar.
    const ARM_BONES = ['Shoulder', 'Arm', 'ForeArm', 'Hand'].flatMap(b => ['Left' + b, 'Right' + b]);
    const handsUp = { k: 0 }, _ha = new THREE.Vector3(), _hb = new THREE.Vector3();
    w.updaters.push((dt, ww) => {
      const b = ww.boy; if (!b) return;
      handsUp.k += ((f.puppet ? 1 : 0) - handsUp.k) * Math.min(1, dt * 4);
      if (handsUp.k < 0.01) return;
      const t = ww.time, hop = Math.abs(Math.sin(t * 3)) * 0.05, dirZ = Math.cos(b.yaw), dirX = Math.sin(b.yaw);
      // eller yüz hizasında, öne (duvara/muma doğru) uzanmış, birbirine yakın
      const cx = b.x + dirX * 0.3, cz = b.z + dirZ * 0.3, hy = b.y + 1.02 + hop;
      b.reachHand('Right', cx + 0.045, hy, cz - 0.02, handsUp.k);
      b.reachHand('Left', cx - 0.045, hy - 0.03, cz, handsUp.k);
      // gölge: kol kemiklerini çocuğun pozundan kopyala, tavşanı gölge ellerin ucuna oturt
      const sh = f.boyShadow; if (!sh || !sh.inner) return;
      for (const n of ARM_BONES) { const s0 = b.bone(n); let d = (sh._bones ||= {})[n]; if (d === undefined) { d = null; sh.inner.traverse(o => { if (!d && o.isBone && o.name === n) d = o; }); sh._bones[n] = d; } if (s0 && d) d.quaternion.copy(s0.quaternion); }
      sh.inner.updateMatrixWorld(true);
      const hl = sh._bones.LeftHand, hr = sh._bones.RightHand;
      if (rabbit.visible && hl && hr) { hl.getWorldPosition(_ha); hr.getWorldPosition(_hb); rabbit.position.x = (_ha.x + _hb.x) / 2 + 0.02; rabbit.userData.baseY = Math.max(_ha.y, _hb.y) + 0.2; }
    });
    if (cp === 0) {
      w.add({
        x: 1.0, y: 0, reach: 1.0,
        canInteract: who => who.kindName === 'boy' && !f.puppet && !f.truck,
        interact: (who, ww) => {
          f.puppet = 1; rabbit.visible = true; rabbit.userData.baseY = 1.62;
          who.controlled = false; who.vx = 0; who.play('idle', { fade: 0.3 });
          ww.tween(who, 'yawOffset', Math.PI - who.facing * Math.PI / 2, 0.45);
          ww.audio.sfx('cloth', { x: who.x, y: who.y, gain: 0.4 });
          after(ww, 0.9, () => ww.audio.sfx('giggle', { x: sister.x, y: sister.y + 0.8 }));
          after(ww, 3.2, () => ww.audio.sfx('giggle', { x: sister.x, y: sister.y + 0.8, gain: 0.8 }));
          // kısa bir sinematik: yandan; çocuğun kalkık elleri, mum ve duvardaki tavşan aynı kadrajda
          game.director.run(async c => {
            c.camTo({ x: who.x - 0.55, y: 1.35, z: -1.0, dist: 3.6, height: 0.12, yaw: 0.62, k: 0.9, fov: 34 });
            await c.wait(5.2);
            f.puppetDone = true;
            // kamyon sahnesi buradan başlar: bantlar ve dokunmatik düğmeler arada açılıp kapanmasın
            if (!f.truck) { f.truck = true; truckArrives(ww, game); }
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

// Pencereden süzülen ay ışığı: pencere biçimli, duvardan odaya doğru eğik inen yumuşak bir hacim. Duvara paralel
// ince dilimlerden oluşur (tek çizim): her dilim bir öncekinden biraz aşağıda/önde ve daha sönük, kenarları yumuşak,
// içinde pencere kayıtlarının gölgesi. Önceden tek, sert kenarlı, eğik bir gri plakaydı.
function moonVolume(w, x, y, ww, hh) {
  const N = 16, dz = 0.1, pos = [], uv = [], tt = [], idx = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), z = WALLZ - 0.1 + i * dz + 0.04, sx = 1 + t * 0.35, sy = 1 + t * 0.25;
    const cx = x + i * dz * 0.22, cy = y - i * dz * 0.8, hw = ww * sx / 2, hh2 = hh * sy / 2, b = pos.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(cx + (u * 2 - 1) * hw, cy + (v * 2 - 1) * hh2, z); uv.push(u, v); tt.push(t); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(tt, 1)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(0x8ea2c4) }, intensity: { value: 0.04 }, time: { get value() { return w.time; } } },
    vertexShader: 'attribute float aT; varying vec2 vUv; varying float vT; void main(){ vUv = uv; vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 color; uniform float intensity, time; varying vec2 vUv; varying float vT;
      void main(){
        float soft = 0.16 + vT * 0.22;
        float e = smoothstep(0.0, soft, vUv.x) * smoothstep(1.0, 1.0 - soft, vUv.x) * smoothstep(0.0, soft, vUv.y) * smoothstep(1.0, 1.0 - soft, vUv.y);
        float bar = 1.0 - 0.55 * (1.0 - smoothstep(0.015, 0.05 + vT * 0.08, abs(vUv.x - 0.5))) - 0.55 * (1.0 - smoothstep(0.015, 0.05 + vT * 0.08, abs(vUv.y - 0.5)));
        float fall = pow(1.0 - vT, 1.6) * (0.35 + 0.65 * smoothstep(0.0, 0.15, vT));
        float drift = 0.85 + 0.15 * sin(vUv.y * 6.0 + time * 0.4 + vT * 3.0);
        gl_FragColor = vec4(color * e * max(bar, 0.0) * fall * drift * intensity, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 9; mesh.frustumCulled = false; w.scene.add(mesh);
  return mesh;
}

// Askıdaki atkı: tek parça örgü kumaş şerit. Kancanın üstünden yuvarlak bir kıvrımla katlanır (orada büzülüp daralır,
// kat kat pili olur), iki ucu farklı boyda ve hafif V açarak ayrı ayrı sarkar; uçlarda koyu örgü bantları ve püsküller.
// Önceden iki düz şerit üst üste biniyor, önden tek turuncu tahta/etiket gibi okunuyordu.
function hangingScarf(w) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 512; const c = cv.getContext('2d');
  c.fillStyle = '#bc5c14'; c.fillRect(0, 0, 64, 512);
  // örgü: dikey fitiller (ilmek sütunları) + her sırada küçük V ilmekler; aydınlık/gölge ile kabarık okunur
  for (let x = 0; x < 64; x += 8) {
    c.fillStyle = 'rgba(70,24,4,0.55)'; c.fillRect(x, 0, 2, 512);
    c.fillStyle = 'rgba(255,190,110,0.16)'; c.fillRect(x + 3, 0, 3, 512);
  }
  for (let y = 0; y < 512; y += 6) for (let x = 0; x < 64; x += 8) {
    c.strokeStyle = 'rgba(60,20,2,0.32)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 1, y); c.lineTo(x + 4, y + 4); c.lineTo(x + 7, y); c.stroke();
  }
  // uçlara yakın koyu örgü bantları (iki uçta da)
  for (const y0 of [22, 38, 452, 468]) { c.fillStyle = 'rgba(92,30,8,0.85)'; c.fillRect(0, y0, 64, 9); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide, sheen: 0.8, sheenColor: new THREE.Color(0xd8762a), sheenRoughness: 0.6,
    emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.06 });
  const g = new THREE.Group();
  // merkez çizgisi (yerel: kanca tepesi orijin, z duvardan dışarı): öndeki uç alttan kancaya çıkar, kancanın üstünden
  // y-z düzleminde kıvrılır, arkadaki uç duvara yakın iner. s: yol boyu (m)
  const LF = 0.8, LB = 0.6, R = 0.04;
  const path = [];
  const push = (x, y, z, s) => path.push({ x, y, z, s });
  const NT = 30, NA = 10;
  for (let j = 0; j <= NT; j++) { const q = 1 - j / NT, d = q * LF; push(-0.075 * q * q + Math.sin(d * 4.2 + 0.4) * 0.012 * q, -R * 0.4 - d, R + 0.012 * q + Math.sin(d * 7 + 1) * 0.01 * q, 0); }
  for (let j = 1; j < NA; j++) { const a = j / NA * Math.PI; push(0, -R * 0.4 + Math.sin(a) * R * 1.05, Math.cos(a) * R, 0); }
  for (let j = 0; j <= NT * 0.8; j++) { const q = j / (NT * 0.8), d = q * LB; push(0.1 * q * q + Math.sin(d * 5 + 2) * 0.01 * q, -R * 0.4 - d, -R - 0.004 * q, 0); }
  for (let j = 1; j < path.length; j++) { const A = path[j - 1], B = path[j]; B.s = A.s + Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z); }
  const L = path[path.length - 1].s, sFold0 = LF, sFold1 = L - LB;
  const NW = 8, pos = [], uv = [], idx = [];
  path.forEach((P, j) => {
    // kıvrımdan uzaklık: kancada büzülür (0.07 m), aşağı indikçe açılır (0.15 m)
    const dF = P.s < sFold0 ? sFold0 - P.s : P.s > sFold1 ? P.s - sFold1 : 0, open = Math.min(1, dF / 0.22);
    const W = 0.065 + 0.085 * (open * (2 - open)), pleat = 0.018 * (1 - open) + 0.006;
    const twist = (P.s < sFold0 ? -1 : 1) * 0.35 * Math.max(0, dF - 0.35); // uçlar hafif döner: kumaş, tahta değil
    const cs = Math.cos(twist), sn = Math.sin(twist), out = P.s < sFold0 ? 1 : P.s > sFold1 ? -1 : (P.z >= 0 ? 1 : -1);
    for (let i = 0; i <= NW; i++) {
      const u = i / NW, xw = (u - 0.5) * W;
      const fold = Math.sin(u * Math.PI * 3 + P.s * 6) * pleat + Math.sin(u * Math.PI) * 0.008; // dikey pililer + hafif kabarıklık
      pos.push(P.x + xw * cs, P.y, P.z + xw * sn + out * fold);
      uv.push(u, P.s / L);
    }
    if (j < path.length - 1) for (let i = 0; i < NW; i++) { const a = j * (NW + 1) + i, b = a + NW + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m);
  // püsküller: iki ucun altında, ipliğin rengi
  const fr = new THREE.MeshStandardMaterial({ color: 0x9a4c16, roughness: 1, emissive: 0x3a1404, emissiveIntensity: 0.3 });
  for (const P of [path[0], path[path.length - 1]]) for (let k = 0; k < 7; k++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.07, 0.008), fr);
    t.position.set(P.x + (k / 6 - 0.5) * 0.13, P.y - 0.034, P.z); t.rotation.z = (k - 3) * 0.05 + Math.sin(k * 2.3) * 0.06; g.add(t);
  }
  return g;
}

// Çamurlu tekerlek izleri (ormandakinin aynı yöntemi): zemini izler, her iz kendi başına kıvrılır (iki iz arası açılıp
// daralır), genişliği değişir, uçlarda ve aralarda silikleşir, kenarında itilmiş açık çamur sırtı; koyu değil ıslak.
function trackRuts(w, H, spans) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const g = cv.getContext('2d');
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const img = g.createImageData(256, 64), d = img.data;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) {
    const v = Math.abs(y - 31.5) / 32;
    const edge = 0.74 + 0.14 * Math.sin(x * 0.19) * Math.sin(x * 0.047 + 1) + (rnd() - 0.5) * 0.16;
    const a = 1 - Math.min(1, Math.max(0, (v - edge + 0.22) / 0.22));
    const lip = Math.max(0, 1 - Math.abs(v - edge + 0.1) / 0.12);
    const n = (rnd() - 0.5) * 0.3;
    const c = 0.5 + n + lip * 0.3 - (1 - v) * 0.1;
    const i = (y * 256 + x) * 4; d[i] = 235 * c; d[i + 1] = 222 * c; d[i + 2] = 200 * c; d[i + 3] = 255 * a * (0.8 + n * 0.5);
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, color: 0x6a5c4c, roughness: 0.42, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const [zz, ph] of [[0.62, 0], [1.5, 2.1]]) for (const [a, b] of spans) {
    const n = Math.max(2, Math.ceil((b - a) / 0.2)), pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const x = a + (b - a) * i / n;
      const zc = zz + Math.sin(x * 0.31 + ph) * 0.11 + Math.sin(x * 0.83 + ph * 2) * 0.04;
      const hw = 0.12 + 0.045 * Math.sin(x * 0.7 + ph) + 0.02 * Math.sin(x * 2.3);
      const end = Math.min(1, (x - a) / 1.6, (b - x) / 1.6);
      const gap = Math.min(1, Math.max(0, Math.sin(x * 0.29 + ph * 3) * 1.6 + 0.7)) * (0.55 + 0.45 * Math.sin(x * 1.7 + ph) ** 2);
      const al = Math.max(0, end) * gap;
      for (const s of [-1, 1]) { const z = zc + s * hw; pos.push(x, H(x, z) + 0.008, z); uv.push(x / 1.6, s < 0 ? 0 : 1); col.push(1, 1, 1, al); }
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } // yukarı bakan yüzler
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = 2; w.scene.add(m);
  }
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
// Kamyonu yumuşakça sür: hızlanır, hedefe brakeDist kala sabit ivmeyle yavaşlar (tam hızda tek karede durmaz).
// st.braking yavaşlama başladığında true olur (fren sesi o an çalınır); st.done varınca çözülür.
function driveTruck(w, truck, x1, vmax, { brakeDist = 3.6, accel = 0, v0 = vmax } = {}) {
  const st = { braking: false, v: v0 }, dec = vmax * vmax / (2 * brakeDist);
  st.done = new Promise(res => {
    const fn = (dt) => {
      const end = () => { const i = w.updaters.indexOf(fn); if (i >= 0) w.updaters.splice(i, 1); res(); };
      if (!w.entities.includes(truck)) return end();
      const d = x1 - truck.x, dir = Math.sign(d) || 1, dist = Math.abs(d);
      if (dist <= brakeDist) st.braking = true;
      let v = accel ? Math.min(vmax, st.v + accel * dt) : vmax;
      v = Math.max(0.12, Math.min(v, Math.sqrt(2 * dec * dist))); st.v = v;
      const step = Math.min(dist, v * dt);
      truck.x += dir * step; truck.vx = dir * v;
      if (dist - step < 0.005) { truck.x = x1; truck.vx = 0; end(); }
    };
    w.updaters.push(fn);
  });
  return st;
}

// Koparılan gölgenin duvardan kavanoza akan mürekkep şeridi: A (duvardaki gölge) → C (kemer) → B (kavanoz ağzı)
// eğrisinin [tail, head] aralığı çizilir; kalınlığı dalgalanır, uçları incelir.
function inkRibbon(w, N = 48) {
  const pos = new Float32Array((N + 1) * 6), col = new Float32Array((N + 1) * 8), idx = [];
  for (let i = 0; i < N; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x050407, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  mesh.frustumCulled = false; mesh.renderOrder = 12; mesh.visible = false; w.scene.add(mesh); // hacim konilerinden sonra: fenerin süt gibi hacmi şeridi grileştirmesin
  const P = (A, C, B, s, o) => { const u = 1 - s; return o.set(u * u * A.x + 2 * u * s * C.x + s * s * B.x, u * u * A.y + 2 * u * s * C.y + s * s * B.y, u * u * A.z + 2 * u * s * C.z + s * s * B.z); };
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  return {
    mesh,
    set(A, C, B, tail, head, t, width = 0.42) {
      mesh.visible = head - tail > 0.004;
      for (let i = 0; i <= N; i++) {
        const q = i / N, s = tail + (head - tail) * q;
        P(A, C, B, s, p0); P(A, C, B, Math.min(1, s + 0.01), p1);
        let tx = p1.x - p0.x, ty = p1.y - p0.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        const flut = Math.sin(t * 8 + s * 14) * 0.045 * (1 - s), taper = Math.sin(Math.PI * Math.min(1, q * 1.05)) ** 0.6;
        const wd = width * (1 - 0.55 * s) * (0.78 + 0.22 * Math.sin(t * 11 + s * 20)) * taper;
        const cx = p0.x - ty * flut, cy = p0.y + tx * flut;
        pos.set([cx - ty * wd / 2, cy + tx * wd / 2, p0.z, cx + ty * wd / 2, cy - tx * wd / 2, p0.z], i * 6);
        const a = 0.94 * Math.min(1, q * 6, (1 - q) * 10 + 0.15);
        col.set([1, 1, 1, a, 1, 1, 1, a], i * 8);
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
  };
}

async function truckArrives(w, game) {
  const f = w.flags, sister = f.sister;
  const truck = w.add(new Truck(-30, 0, -9, { facing: 1, lights: false }));
  const drive = driveTruck(w, truck, 4.6, 7, { brakeDist: 3.6 });
  await game.director.run(async c => {
    c.audio.music?.('none', { fade: 3 });
    const b = w.boy, fromPuppet = !!f.puppet;
    b.controlled = true;
    // çocuk olduğu yerde durur; geri yürütülmez (yalnızca kadrajın çok solundaysa pencereye doğru yaklaşır)
    if (!fromPuppet) { b.yawOffset = 0; b.vx = 0; if (b.x < -3) b.walkTo(-2.2, { speed: 1.6 }); }
    // far ışığı: dışarıdaki spot, kamyonun konumunu izler (kamyon yavaşlayınca süpürme de yavaşlar) ve pencereden içeri düşer
    const head = f.head, sweep = { k: 0 };
    const headFn = () => {
      const tx = w.entities.includes(truck) ? truck.x : 1e3, near = Math.max(0, 1 - Math.abs(tx - 4.6) / 11), hx = 4.6 + (tx - 4.6) * 0.75;
      head.intensity = 26 * sweep.k * near; head.position.x = hx; head.target.position.x = hx + 0.5;
      f.winGlow.material.opacity = 0.14 * sweep.k * near;
    };
    w.updaters.push(headFn);
    c.camTo({ x: 2.4, y: 1.4, dist: 7.5, height: 0.4, k: 0.6, fov: 33 });
    c.tween(sweep, 'k', 1, 1.5);
    await c.wait(1.2);
    // gölge oyunu biter: eller iner, çocuk motor sesine (pencereye) döner
    f.puppet = 0; f.rabbit.visible = false;
    if (fromPuppet) c.tween(b, 'yawOffset', 0, 0.6);
    c.tween(f, 'candleK', 0.55, 3);
    await c.wait(1.0);
    // kardeş oturduğu yerden doğrulup kalkar (yatma pozundan geçmez)
    sister.play('idle', { fade: 1.2 });
    f.bird.visible = false;
    await c.wait(1.3);
    sister.face(1); sister.walkTo(Math.max(3.9, w.boy.x + 0.8), { speed: 1.0 }); // pencereye gider ve orada kalır
    w.boy.face(1);
    // fren sesi kamyon yavaşlamaya başladığı anda (duruştan ~1 sn önce)
    await c.until(() => drive.braking, 8);
    c.sfx('brake', { x: truck.x, y: 0, gain: 0.8 });
    await drive.done;
    await c.wait(0.9);
    c.audio.sfx('truck_door', { x: 6, y: 0 });
    c.tween(sweep, 'k', 0.35, 1.5);
    await c.wait(1.4);
    c.audio.footstep('dirt', 10, 0, 0.9); await c.wait(0.5); c.audio.footstep('dirt', 10.4, 0, 0.9); await c.wait(0.5); c.audio.footstep('wood', 9.6, 0, 0.9);
    // sessizlik... sonra kapı
    c.audio.silence?.(2.2);
    await c.until(() => !sister.script, 3);
    sister.play('idle', { fade: 0.4 });
    await c.wait(1.8);
    c.camTo({ x: 6.8, y: 1.3, dist: 6.5, height: 0.3, k: 1.4, fov: 32 });
    f.openDoor(false); c.sfx('door_bang', { x: 9, y: 1 }); c.shake(0.25, 0.4);
    c.audio.restore?.(0.2);
    // dışarıdan soğuk ışık
    const doorL = w.light({ x: 13, y: 1.4, z: 0.7, dir: Math.PI + 0.06, angle: 0.17, range: 12, kind: 'soft', color: 0xdfe6ff, intensity: 22, volume: 0.1, glowSize: 0.25, burnShadow: false }); // kapıdan: duvarı yalamayan dar ışık
    // avcılar girer
    const h1 = w.add(new Hunter(10.8, 0, { facing: -1, ai: false }));
    const h2 = w.add(new Hunter(11.8, 0, { facing: -1, ai: false }));
    h1.lampTilt = -0.3; h2.lampTilt = -0.4;
    for (const h of [h1, h2]) h.update(1e-4, w); // fener ve ışık eklendiği karede ele otursun (sahne başında bir kare görünmesin)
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
    // avuç kâğıdın kenarında, parmaklar kenarı arkadan sarar; başparmak kökü kenarın üstünden öne döner
    const palm = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.105, 0.045, 3, 0.018), gloveM); palm.position.set(0.2, -0.105, -0.018); palm.rotation.z = -0.15; paper.add(palm);
    for (const [fx, fy] of [[0.165, -0.06], [0.16, -0.092], [0.158, -0.122]]) { const fm = new THREE.Mesh(new THREE.CapsuleGeometry(0.0165, 0.04, 4, 8), gloveM); fm.rotation.z = Math.PI / 2 - 0.12; fm.position.set(fx, fy, -0.016); paper.add(fm); }
    const root = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.03, 4, 8), gloveM); root.rotation.x = Math.PI / 2; root.position.set(0.172, -0.138, 0.0); paper.add(root);
    // pocket.k: 0 = göğüs hizasında gösterir, 1 = kalçadaki cebe indirmiş (kâğıt küçülüp elde kaybolur)
    const hold = new THREE.Vector3(), pocket = { k: 0 };
    const holdFn = () => {
      const k = pocket.k;
      h1.reachHand('Right', h1.x - 0.4 + k * 0.26, 1.28 - k * 0.38, 0.34 - k * 0.08, 1);
      h1.handPos('Right', hold);
      paper.position.set(hold.x - 0.15 * (1 - k), hold.y + 0.1 * (1 - k), hold.z + 0.085);
      paper.rotation.set(0.04, 0.12 + k * 0.9, -0.06 - k * 0.7); paper.scale.setScalar(1 - 0.8 * k);
      // açık eldiven kâğıdın önüne taşmasın: el kapanmış gibi küçülür, tutuşu başparmak + parmak uçları anlatır
      const hb = h1.bone('RightHand'); if (hb) { hb.scale.setScalar(0.6 + 0.4 * k); hb.updateMatrixWorld(true); }
    };
    w.updaters.push(holdFn); holdFn();
    c.sfx('paper', { x: h1.x, y: 1.3 });
    // sert kesme ile yakın plan. Kamera kapıdan gelen ışığın konisinin içine düşerdi (duvarda çapraz kara kama):
    // bu çekimde kapı ışığı ve fenerler kısılır, öndeki fener başları gizlenir; geri kesmede hepsi yerine gelir.
    const lampI = [h1.lamp.intensity, h2.lamp.intensity], doorI = doorL.intensity;
    doorL.intensity = 0; h1.lamp.intensity = lampI[0] * 0.3; h2.lamp.intensity = lampI[1] * 0.3; h1.torch.visible = h2.torch.visible = false;
    c.camTo({ x: paper.position.x + 0.04, y: paper.position.y - 0.02, z: paper.position.z, dist: 1.2, height: 0.02, fov: 30, cut: true });
    await c.wait(2.8);
    c.camTo({ x: 4.0, y: 1.2, dist: 7.0, height: 0.3, fov: 32, cut: true });
    doorL.intensity = doorI; h1.lamp.intensity = lampI[0]; h2.lamp.intensity = lampI[1]; h1.torch.visible = h2.torch.visible = true;
    // fener çocuğa döner
    const boy = w.boy;
    const tiltTo = (h, tx, ty) => { const a = Math.atan2(ty - (h.y + 1.35), Math.abs(tx - h.x)); return a; };
    c.tween(h1, 'lampTilt', tiltTo(h1, boy.x, boy.y + 0.9), 0.9);
    await c.wait(0.4);
    boy.fear = 1; c.audio.breath?.('fear');
    // fotoğraf cebe: el aşağı iner, kâğıt elde küçülüp kaybolur (geniş çekimde, tek karede yok olmaz)
    await c.tween(pocket, 'k', 1, 0.7);
    { const i = w.updaters.indexOf(holdFn); if (i >= 0) w.updaters.splice(i, 1); h1.bone('RightHand')?.scale.setScalar(1); }
    paper.parent?.remove(paper);
    await c.wait(0.5);
    // kardeş araya girer: avcıya doğru öne çıkar, çocuğun önüne geçer (geri koşmaz)
    sister.walkTo(Math.max(boy.x + 0.9, Math.min(sister.x + 0.6, h1.x - 1.4)), { speed: 2.2, anim: 'run' });
    await c.wait(0.25);
    c.sfx('cloth', { x: sister.x, y: 0.8 });
    await c.until(() => !sister.script, 3);
    sister.face(1);
    c.tween(h1, 'lampTilt', tiltTo(h1, sister.x, sister.y + 0.9), 0.5);
    // kardeşin duvardaki gölgesi artık avcının fenerinden düşer: mumun yarattığı (avcıların arkasında, pencere boşluğunda
    // kalan) gölge, fenerin ışığıyla pencerenin solundaki temiz duvara kayar ve büyür
    const ws = f.sShadow;
    ws.lightRef = null; // koyuluğu mumun kısılmasına bağlı değil: fenerin önünde tam koyu
    // fenerin duvara düşen ışığı (gölge aydınlık bir lekenin ortasında okunur; karanlık duvarda kara gölge görünmüyordu).
    // Fenerlerin süt gibi hacim konileri bu an için hafifler: duvarın önünü örtmesin.
    const wallKey = w.light({ x: 6.0, y: 1.4, z: -1.15, dir: Math.PI + 0.1, angle: 0.6, range: 7, kind: 'soft', color: 0xfff1d6, intensity: 0, volume: false, glow: false, burnShadow: false, harmBoy: false, scareHound: false });
    wallKey.baseIntensity = 26; c.tween(wallKey, 'intensity', 26, 0.6);
    const coneI = [h1.lamp.coneIntensity, h2.lamp.coneIntensity];
    c.tween(h1.lamp, 'coneIntensity', 0.045, 0.6); c.tween(h2.lamp, 'coneIntensity', 0.05, 0.6);
    c.tween(ws, 'lightX', h1.x - 0.62, 0.6); c.tween(ws, 'lightY', 0.55, 0.6); c.tween(ws, 'spread', 1.0, 0.6);
    c.tween(ws.outer.scale, 'x', 1.2, 0.6); c.tween(ws.outer.scale, 'y', 1.2, 0.6);
    await c.wait(1.0);
    // avcılar birbirine bakar (kolay kaçırılan an)
    h1.face(1); await c.wait(0.9); h1.face(-1);
    h2.play('turn', { loop: false, fade: 0.2 });
    await c.wait(0.6);
    // kavanoz: ikinci avcı onu boştaki eliyle göğüs hizasında tutar (belde fener gibi değil)
    const jar = w.add(new Jar(h2.x - 0.5, 0.98, 0.32, { ribbon: true, height: 0.44 }));
    jar.blob.visible = false; jar.blob2.visible = false;
    const jarHold = () => {
      if (h2.removed || !w.entities.includes(jar)) { const i = w.updaters.indexOf(jarHold); if (i >= 0) w.updaters.splice(i, 1); return; }
      jar.x = h2.x + h2.facing * 0.5;
      h2.reachHand(h2.facing > 0 ? 'Left' : 'Right', jar.x - h2.facing * 0.1, jar.y + 0.2, jar.z, 1);
    };
    w.updaters.push(jarHold); jarHold();
    c.sfx('jar_open', { x: jar.x, y: 1 });
    // kadraj: duvardaki gölge (x≈3.2), kardeş ve kavanoz birlikte
    c.camTo({ x: 5.1, y: 1.3, z: -0.5, dist: 5.4, height: 0.15, k: 1.2, fov: 31 });
    await c.wait(1.2);
    // sessizlik → gölge koparılır
    c.audio.silence?.(3);
    await c.wait(0.9);
    ws.detached = true;
    c.stinger('shock');
    c.sfx('shadow_tear', { x: sister.x, y: 1 });
    c.post.ca = 0.9; c.tween(c.post, 'ca', 0, 2.0); // hafif sarsıntı; fener ışığındaki kavanoz ve kardeş renk saçağına boğulmasın
    c.shake(0.14, 1.0);
    // mürekkep şeridi duvardaki gölgenin göğsünden kopar, kemer çizip kavanozun ağzına akar; gölge duvarda şeride çekilerek söner
    const o = ws.outer, rib = inkRibbon(w);
    const A = new THREE.Vector3(o.position.x, o.position.y + 0.72 * 1.12 * 1.35 * o.scale.y, ws.z + 0.03), B = new THREE.Vector3(), C = new THREE.Vector3();
    const flow = { head: 0, tail: 0 };
    const ribFn = (dt, ww) => {
      B.set(jar.x, jar.y + jar.height * 0.92, jar.z);
      C.set((A.x + B.x) / 2, Math.max(A.y, B.y) + 0.85, (A.z + B.z) / 2);
      rib.set(A, C, B, flow.tail, flow.head, ww.time);
      if (Math.random() < 0.35 && flow.head > 0.05 && flow.tail < 0.95) { const s = flow.tail + Math.random() * (flow.head - flow.tail), u = 1 - s; w.burst.emit(u * u * A.x + 2 * u * s * C.x + s * s * B.x, u * u * A.y + 2 * u * s * C.y + s * s * B.y, u * u * A.z + 2 * u * s * C.z + s * s * B.z, 1, { color: 0x000000, speed: 0.25, up: 0.1, life: 0.6, gravity: 0.2 }); }
    };
    w.updaters.push(ribFn);
    c.tween(o.position, 'z', ws.z + 0.12, 0.5, 'out');
    c.tween(flow, 'head', 1, 1.0, 'inOut');
    await c.wait(0.5);
    c.sfx('suck', { x: jar.x, y: 1 });
    sister.play('collapse', { loop: false, clamp: true, fade: 0.15 });
    // gölge göğsündeki kopma noktasına doğru büzülür (duvardan çekilir)
    c.tween(o.scale, 'y', 0.06, 1.3, 'in'); c.tween(o.scale, 'x', 0.1, 1.3, 'in'); c.tween(o.position, 'y', A.y - 0.05, 1.3, 'in');
    await c.wait(0.6);
    c.tween(flow, 'tail', 1, 1.2, 'in');
    await c.wait(1.2);
    f.sTorn = true; o.visible = false; jar.blob.visible = true;
    { const i = w.updaters.indexOf(ribFn); if (i >= 0) w.updaters.splice(i, 1); rib.mesh.parent?.remove(rib.mesh); }
    c.sfx('jar_close', { x: jar.x, y: 1 });
    w.burst.emit(jar.x, jar.y + jar.height, jar.z, 24, { color: 0x000000, speed: 0.8, up: 0.5, life: 0.7, gravity: 0.5 });
    const dr = { v: 0 }; const drainF = () => sister.setDrain(dr.v); w.updaters.push(drainF);
    c.tween(dr, 'v', 1, 3.5, 'linear');
    c.tween(f, 'candleK', 0.3, 2);
    c.tween(wallKey, 'intensity', 0, 1.5).then(() => { wallKey.on = false; });
    c.tween(h1.lamp, 'coneIntensity', coneI[0], 1.5); c.tween(h2.lamp, 'coneIntensity', coneI[1], 1.5);
    // kavanozun yakın planı: kurdeleli camın içinde kardeşin mürekkep gölgesi (2.5 sn)
    c.camTo({ x: jar.x, y: jar.y + 0.22, z: jar.z, dist: 1.5, height: 0.04, fov: 30, cut: true });
    await c.wait(2.5);
    c.camTo({ x: sister.x - 0.2, y: 0.7, dist: 4.6, height: 0.6, k: 0.9, fov: 30 });
    await c.wait(1.4);
    // avcılar gider, kavanozu alarak
    h1.face(1); h2.face(1); c.tween(h1, 'lampTilt', -0.25, 0.5); c.tween(h2, 'lampTilt', -0.25, 0.5);
    h2.walkTo(12.5, { speed: 1.4 }); await c.wait(0.5); h1.walkTo(12.5, { speed: 1.4 });
    boy.fear = 0.6;
    await c.wait(0.9);
    // çocuk kardeşine koşar, yanına diz çöker, elini tutar
    await boy.walkTo(sister.x - 0.62, { speed: 2.4, anim: 'run' });
    boy.face(1); boy.script = { kind: 'hold' }; boy.vx = 0;
    boy.kneelHold(0.35);
    c.camTo({ x: sister.x - 0.15, y: 0.55, dist: 3.3, height: 0.35, k: 0.9, fov: 30 });
    const grip = { k: 0 }, sh = new THREE.Vector3();
    const gripFn = () => {
      if (grip.k <= 0.001) return;
      sister.handPos('Left', sh); const s2 = sister.handPos('Right', new THREE.Vector3()); if (s2.x < sh.x) sh.copy(s2);
      boy.reachHand('Right', sh.x - 0.02, sh.y + 0.03, sh.z + 0.02, grip.k);
    };
    w.updaters.push(gripFn);
    await c.wait(0.4);
    c.tween(grip, 'k', 1, 0.7);
    c.sfx('cloth', { x: boy.x, y: 0.5, gain: 0.5 });
    await c.wait(0.7);
    h1.setLamp(false); h2.setLamp(false);
    c.sfx('truck_door', { x: 8, y: 0 });
    await c.wait(0.8);
    w.remove(h1); w.remove(h2); w.remove(jar);
    c.tween(sweep, 'k', 0, 3.5);
    for (const L of w.lights) if (L.kind === 'soft' && !L.point && L.x > 12) { c.tween(L, 'intensity', 0, 3).then(() => { L.on = false; }); }
    // kapıdan süzülen ay ışığı odanın sağını okunur tutar
    f.doorMoon.on = true; c.tween(f.doorMoon, 'intensity', 16, 3); c.tween(f, 'roomBoost', 0.18, 3);
    driveTruck(w, truck, 60, 6, { accel: 2.2, v0: 0, brakeDist: 2 });
    await c.wait(2.6);
    // ayağa kalkar
    c.tween(grip, 'k', 0, 0.5);
    await c.wait(0.4);
    { const i = w.updaters.indexOf(gripFn); if (i >= 0) w.updaters.splice(i, 1); }
    boy.script = null; boy.play('idle', { fade: 0.7 });
    c.camTo({ x: sister.x - 0.3, y: 0.8, dist: 5, height: 0.5, k: 0.6, fov: 31 });
    await c.wait(1.2);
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
    await boy.walkTo(7.6, { speed: 1.0 });
    // askının önüne: duvara döner, iki adım duvara yürür (askı 1.8 m'de, duvarın dibinde)
    c.camTo({ x: 7.5, y: 1.55, z: -1.15, dist: 3.1, height: 0.1, yaw: 0.2, k: 1.1, fov: 32 }); // kanca ve atkının katlandığı üst kısım kadrajda
    c.tween(f, 'roomBoost', 0.38, 1.2); c.tween(f.doorMoon, 'intensity', 24, 1.2);
    boy.script = { kind: 'hold' }; boy.vx = 0;
    c.tween(boy, 'yawOffset', Math.PI / 2, 0.45);
    boy.play('walk', { timeScale: 0.75, fade: 0.2 });
    after(w, 0.35, () => c.audio.footstep('wood', boy.x, 0, 0.4)); after(w, 0.85, () => c.audio.footstep('wood', boy.x, 0, 0.4));
    await c.tween(boy, 'z', -1.32, 1.1);
    boy.play('idle', { fade: 0.3 });
    // uzanıp askıdan alır: el atkının ucuna gider, atkı kancadan kalkar ve elle birlikte göğsüne iner
    const sc = f.hookScarf, rch = { k: 0, pull: 0 }, hp = new THREE.Vector3();
    const reachFn = () => {
      if (rch.k <= 0.001) return;
      const p = rch.pull;
      // öndeki ucu ~1.4 m'den tutar, aşağı çeker: atkı kancadan kayar, elde toplanır
      boy.reachHand('Right', 7.56 + (boy.x + 0.06 - 7.56) * p, 1.42 - 0.4 * p, WALLZ + 0.2 + (boy.z + 0.22 - WALLZ - 0.2) * p, rch.k);
      if (p > 0) { boy.handPos('Right', hp); sc.position.set(hp.x + 0.04 * (1 - p), hp.y + 0.38 * (1 - p) + 0.08 * p, hp.z - 0.02); sc.scale.set(1, 1 - 0.5 * p, 1); }
    };
    w.updaters.push(reachFn);
    await c.tween(rch, 'k', 1, 0.6);
    c.sfx('cloth', { x: boy.x, y: 1.5, gain: 0.8 });
    await c.wait(0.25);
    await c.tween(rch, 'pull', 1, 0.8);
    sc.visible = false; boy.addScarf();
    c.audio.music?.('lullaby', { degrade: 0.08, gain: 0.32 });
    await c.tween(rch, 'k', 0, 0.5);
    { const i = w.updaters.indexOf(reachFn); if (i >= 0) w.updaters.splice(i, 1); }
    await c.wait(0.6);
    // atkı boynunda: kameraya dönüp oyun düzlemine geri yürür, kapıya bakar
    c.tween(boy, 'yawOffset', -Math.PI / 2, 0.5);
    await c.wait(0.3);
    boy.play('walk', { timeScale: 0.75, fade: 0.2 });
    after(w, 0.35, () => c.audio.footstep('wood', boy.x, 0, 0.4)); after(w, 0.85, () => c.audio.footstep('wood', boy.x, 0, 0.4));
    await c.tween(boy, 'z', 0, 1.1);
    boy.play('idle', { fade: 0.3 }); boy.z = 0; boy.script = null;
    c.tween(boy, 'yawOffset', 0, 0.5);
    c.tween(f, 'roomBoost', 0.18, 1.5); c.tween(f.doorMoon, 'intensity', 16, 1.5);
    await c.wait(0.6);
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
    showTitle(4.6, game);
    c.audio.music?.('lullaby', { degrade: 0.12, gain: 0.4 });
    await c.wait(6.0);
    c.fade(1, 2.2);
    await c.wait(2.4);
  });
  game.nextLevel();
}

// Başlık kartı oyun saatiyle çalışır (duraklatınca durur ve gizlenir): Game.titleCard
export function showTitle(dur = 4, game) {
  game.titleCard('GÖLGESİZ', dur);
}
