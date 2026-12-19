// BÖLÜM IV — Arşiv ve Kalp. Kavanozun peşinde en dibe. Duvarda çocuğun fotoğrafı daire içinde.
// Sessiz ev filmi: annenin gölgesi kendi kendine oynar; uzun kış; anne ışığa yürür, kasaba alkışlar.
// Kapılar arkadan kapanır: kavanoz boştur — yemdi. Dev lambanın içinde, aynı atkıyı takan sönen silüet.
import * as THREE from 'three';
import { Searchlight, Hunter, Worker } from '../entities/creatures.js';
import { Crate, Lever, Door, Jar } from '../entities/objects.js';
import { makeLightCone } from '../engine/fx.js';
import { photo, cpTrigger, wall, after, watcherCam, rng, MotherShade, filmScreen } from './kit.js';

const CORE = { x: 138, y: 10.5, z: -7 };
// kavanoz rayı: [x, y] kırılma noktaları (arşivde alçak, projektör perdesinin üstünden geçerken yüksek)
const RAIL = [[-10, 3.6], [51, 3.6], [54.5, 5.3], [74, 5.3], [77.5, 4.25], [111.6, 4.25]];
const RAIL_Z = -1.7, RAIL_END = 111.5;
// mantar pano (arşiv duvarında): genişlik/yükseklik, boardphoto görselinden kırpılan bölgeyle aynı oranda
const BOARD = { x: 41, y: 2.2, z: -3.94, w: 2.44, h: 2.4, crop: [170, 282, 610, 715] }; // crop: görselde piksel x0,y0,x1,y1 (765x1024)
function railY(x) {
  if (x <= RAIL[0][0]) return RAIL[0][1];
  for (let i = 1; i < RAIL.length; i++) { const [x0, y0] = RAIL[i - 1], [x1, y1] = RAIL[i]; if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return RAIL[RAIL.length - 1][1];
}

export const HEART = {
  id: 'heart',
  env: {
    // telefonda okunur karanlık: ortam/dolgu ve pozlama orta düzeyde yüksek, kenar karartması yumuşak (soğuk, kasvetli ton korunur)
    fog: 0x10161a, fogDensity: 0.028, bg: 0x07090b, hemi: 1.9, sky: 0x8ea2b4, ground: 0x343b42, moon: 1.4, moonColor: 0xb4c8dc, fill: 4.1, fillColor: 0x8ea4c0,
    moonDir: [-0.3, 0.9, 0.6],
    grade: { exposure: 1.45, bloom: 0.7, desat: 0.4, lift: [0.03, 0.038, 0.045], tint: [0.95, 1.0, 1.05], vignette: 0.5, grain: 0.07, contrast: 1.1 },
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
    // ön kenar kameraya yakın (z 7.5): telefon kadrajının altında düz siyah bir bant kalmasın, zemin dokusu ekranın dibine kadar iner
    w.ground(-40, 175, 0, { mat: 'concrete', tex: 'concrete', color: '#4c5256', front: 7.5, depth: 19.5 }); // bölüm kenarında boşluk görünmesin
    // arkadan soğuk kenar ışığı: koyu kıyafetli çocuğun silueti arka plandan ayrılsın
    const rim = new THREE.DirectionalLight(0xa8bcd8, 0.75);
    rim.position.set(-2, 3, -9); rim.target.position.set(0, 0, 0); rim.castShadow = false;
    w.scene.add(rim, rim.target);
    wall(w, -11.5); wall(w, 172);
    w.deco(30, 5.5, -4.2, 90, 11, 0.4, { tex: 'concrete', color: '#3b4247', rep: [24, 3] }); // arşiv arka duvarı
    w.deco(30, 7.2, -1.5, 90, 0.4, 6, { tex: 'concrete', color: '#1e2226', castShadow: false });   // alçak tavan
    w.deco(98, 6, -5, 46, 12, 0.4, { tex: 'brick', color: '#3a3f44', rep: [14, 4] });
    // asılı çıplak ampuller
    const bulb = (x, y = 5.4, o = {}, wire = 1.8) => {
      w.deco(x, y + wire / 2, -0.8, 0.02, wire, 0.02, { color: '#111', castShadow: false });
      const L = w.light({ x, y, z: -0.8, dir: -Math.PI / 2, angle: 0.7, range: 6.5, kind: 'soft', color: 0xd8e4ff, intensity: 22, volume: 0.12, glowSize: 0.22, flicker: 0.06, burnShadow: false, scareHound: false, ...o });
      L.coneIntensity = 0.12; return L;
    };

    // ---------------- A: düşüş + arşiv rafları ----------------
    // kırık kavanoz yığını (çocuk buraya düştü)
    glassShards(w, rng(45));
    for (let i = 0; i < 98; i++) R(); // eski moloz kutularının çektiği sayılar: arkadaki dolap/sandalye dizilimi aynı kalsın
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
    // tavandan kavanoz rayı: kurdeleli kavanoz sağa doğru gider (yolculuğun amacı görünür). Ray oyun kadrajının içinde
    // (arşivde y ≈ 4); projektör odasında perdenin üstünden geçmek için yükselir, kalbin kapısında duvara girip biter
    // (salonda huzmeleri kesen siyah bir çizgi kalmaz).
    railBuild(w);
    const JH = 0.5;
    f.railJar = w.add(new Jar(cp === 0 ? 4 : Math.min(RAIL_END - 1, HEART.checkpoints[cp].x + 5), railY(4) - 0.3 - JH, RAIL_Z, { ribbon: true, height: JH, glow: 0xffa040 }));
    f.railJar.glowL.intensity = 2.5; f.railJar.glowL.range = 2.4;
    { // makara + askı çubuğu: kavanoz raya asılı okunsun
      const mm = new THREE.MeshStandardMaterial({ color: 0x3a3e42, roughness: 0.5, metalness: 0.8, emissive: 0x0c0d0e, emissiveIntensity: 1 });
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 6), mm); rod.position.y = JH + 0.15; f.railJar.group.add(rod);
      const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.1), mm); trolley.position.y = JH + 0.33; f.railJar.group.add(trolley);
      for (const sx of [-0.07, 0.07]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10), mm); wh.rotation.x = Math.PI / 2; wh.position.set(sx, JH + 0.37, 0); f.railJar.group.add(wh); }
    }
    // raydaki kavanoz karanlıkta kaybolmasın: yumuşak turuncu hale (yolculuğun amacı hep görünür)
    { const halo = w.light({ x: f.railJar.x, y: 3.6, z: RAIL_Z + 0.1, point: true, range: 0.1, kind: 'soft', color: 0xffa040, intensity: 0, volume: false, glowSize: 0.8, burnShadow: false, scareHound: false });
      w.updaters.push(() => { const j = f.railJar; halo.x = j.x; halo.y = j.y + 0.25; halo.on = j.group.visible; }); }
    // kavanoz çocuğun ~4 m önünde kalır (telefon kadrajında hep görünür); çocuk ileri fırlarsa yetişir, kapıda duvara girer
    f.jarLead = 4; f.jarHold = cp === 0 && !game.replay;
    w.updaters.push((dt, ww) => {
      const j = f.railJar, bx = ww.boy?.x ?? 0;
      if (!f.jarHold && j.x < RAIL_END) { const gap = bx + f.jarLead - j.x; if (gap > 0) j.x = Math.min(RAIL_END, j.x + dt * (1.6 + Math.max(0, gap - 4) * 0.8)); }
      j.y = railY(j.x) - 0.3 - JH;
      j.group.visible = j.x < RAIL_END - 0.05;
    });
    cpTrigger(w, 1, 32);

    // ---------------- B: pano — daire içine alınmış çocuk ----------------
    corkBoard(w, BOARD);
    // panonun sol üst köşesine kıskaçla tutturulmuş masa lambası: kafası görünür, ışığı panonun ortasına düşer
    const lampP = { x: BOARD.x - BOARD.w / 2 + 0.25, y: BOARD.y + BOARD.h / 2 + 0.42, z: -3.45 };
    deskLamp(w, lampP, Math.atan2(BOARD.y - 0.2 - lampP.y, BOARD.x + 0.2 - lampP.x));
    const desk = w.light({ x: lampP.x + 0.08, y: lampP.y - 0.08, z: lampP.z, dir: Math.atan2(BOARD.y - 0.2 - lampP.y, BOARD.x + 0.2 - lampP.x), angle: 0.62, range: 5, kind: 'soft', color: 0xffe0a8, intensity: 13, volume: 0.12, glowSize: 0.12, burnShadow: false });
    desk.coneIntensity = 0.06;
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
    // film checkpoint(2) ile biter: cp ≥ 2'den devam edince kapı açık, film izlenmiş, projektör kolu çekilmiş sayılır
    const d3 = f.d3 = w.add(new Door(72, 0, { w: 0.5, h: 3.4, open: cp >= 2 }));
    w.block(71.5, 3.4, 1.0, 9, { mat: 'metal', tex: 'metal', color: '#3a3f44', depth: 3, front: 0.8 });
    if (cp >= 2) { f.filmDone = true; f.projector.on = true; f.projector.handle.rotation.z = -0.6; }
    if (cp >= 2) f.boardDone = true;

    // ---------------- D: gölge bulmacası — tarayan ışık ve parmaklık ----------------
    cpTrigger(w, 3, 79);
    // ampuller ve tarayıcı lamba kadrajın içinde (kaynağı görünmeyen ışık perdesi kalmasın); bölümde kamera biraz yükselir
    for (const x of [78, 100]) bulb(x, 4.75, {}, 4.5);
    const gate = w.add(new Door(92, 0, { w: 0.4, h: 3.0, model: 'gate', open: cp >= 4 }));
    gate.solid.grate = true; gate.solid.climb = false;
    w.block(91.6, 3.0, 0.8, 9, { mat: 'metal', tex: 'metal', color: '#33383d', depth: 3, front: 0.8 });
    w.add(new Lever(95.6, 0, { by: ['shadow', 'boy'], onPull: () => { gate.open(w); after(w, 0.5, () => f.sl && (f.sl.speed = 0.4)); } }));
    // tarayıcı lamba alçak bir direğin üstünde: kafası oyun kadrajında. Uç açılar zemindeki tarama aralığını (≈ x 86–102)
    // eskisiyle (y 6.8, a0 -2.45, a1 -0.7) aynı tutar: bulmacanın zamanlaması değişmez
    const SLY = 4.75;
    f.sl = w.add(new Searchlight(94, SLY, { a0: -(Math.PI - Math.atan2(SLY, 8.2)), a1: -Math.atan2(SLY, 8.1), period: 5.2, range: 10, angle: 0.11, lethal: false, height: 1.6, z: -1.2 }));
    { const mm = new THREE.MeshStandardMaterial({ color: 0x2a2e32, roughness: 0.5, metalness: 0.8, emissive: 0x0b0c0d, emissiveIntensity: 1 });
      const base = SLY - 1.6 * 0.8; // modelin tabanı
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, base, 0.14), mm); post.position.set(94, base / 2, -1.2); post.castShadow = true; w.scene.add(post);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.55), mm); plate.position.set(94, base - 0.02, -1.2); w.scene.add(plate);
      for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.02, 0.05), mm); st.position.set(94 + sx * 0.18, base - 0.52, -1.2); st.rotation.z = -sx * 0.28; w.scene.add(st); } }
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
      if (i % 3 === 0) fgPillar(w, x + 1.5);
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
    // tuzak lambaları: salonda karanlık asılı duruyorlar, kapı çarpınca birer birer yanarlar (çekirdeğin önünden geçmezler)
    f.hallLamps = [[114.5, -0.1], [119.5, 0.1], [124.2, -0.12], [130.4, -0.22], [146, 0.18], [151.5, -0.1]].map(([x, tilt]) =>
      ({ x, dir: -Math.PI / 2 + tilt, head: lampHead(w, x, 6.2, -2, { dir: -Math.PI / 2 + tilt, top: 18, r: 0.34, len: 0.42 }) }));
    // kaide + yem kavanozu: içinde kız kardeşin mürekkep gölgesi (çözülünce parıltı söner: "boşmuş")
    w.deco(128, 0.45, -0.6, 1.0, 0.9, 1.0, { tex: 'concrete', color: '#5a6066' });
    f.bait = w.add(new Jar(128, 0.9, -0.6, { ribbon: true, height: 0.6, glow: 0xffa040 }));
    for (const ch of f.bait.blob.children) ch.scale.multiplyScalar(1.25); // dar kavanozda gölge seçilsin
    f.bait.glowL.intensity = 1.6;
    // üstte görünür bir lamba kafası; huzme geniş ve yumuşak (havada sivri beyaz bir külah değil)
    f.baitHead = lampHead(w, 128, 5.3, -0.6, { top: 18, r: 0.3, len: 0.36, lit: 1 });
    f.baitL = w.light({ x: 128, y: 5.25, z: -0.6, dir: -Math.PI / 2, angle: 0.3, range: 7, kind: 'soft', color: 0xffe8c0, intensity: 16, volume: 0.25, glowSize: 0.18, burnShadow: false });
    f.baitL.coneIntensity = 0.11;
    w.trigger(126.2, -1, 0.5, 6, () => trapScene(w, game));
    // Oyun kamerası bölgelere göre (yumuşak geçişli):
    //  - arşiv + pano (x < 47): biraz yukarı bakar → raydaki kavanoz ve panonun lambası kadrajda
    //  - tarayıcı lamba bölümü (77–102): yükselip biraz geri çekilir → lambanın kafası ve ampuller kadrajda
    //  - salon: geri çekilip yukarı bakar (tepedeki dev çekirdek kesik bir disk gibi kalmasın), görüş açısı biraz geniş:
    //    çocuk ekranın dibinde dokunmatik düğmelerin hizasına inmez
    const ramp = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
    w.updaters.push((dt, ww) => {
      const cam = ww.camera, bx = ww.boy?.x ?? 0;
      const kA = 1 - ramp(bx, 47, 50);
      const kD = ramp(bx, 75, 78) * (1 - ramp(bx, 101, 104));
      const kH = ramp(bx, 111, 116) * (bx < 131 ? 1 : 0);
      cam.distTarget = 11 + 2 * kD + 5 * kH;
      cam.offset.y = 0.9 + 0.4 * kA + 0.8 * kD + 2.3 * kH;
      cam.fovTarget = 32 + 6 * kH;
    });

    return {
      at: HEART.checkpoints[cp],
      onStart: (ww) => { ww.camera.bounds.minX = -9; if (cp === 0 && !game.replay) intro(ww, game); },
    };
  },
};

async function intro(w, game) {
  const boy = w.boy, f = w.flags;
  await game.director.run(async c => {
    c.camTo({ x: 0.8, y: 2.3, dist: 9.5, height: 0.9, fov: 36, cut: true }); // düşüş: zemin kadrajda kalsın
    boy.y = 7; boy.vy = -6; boy.onGround = false;
    boy.play('fall');
    await c.until(() => boy.onGround, 3);
    c.sfx('glass_break', { x: 0, y: 0 }); c.sfx('thud', { x: 0, y: 0 });
    c.shake(0.25, 0.4);
    boy.play('kneel', { loop: false, clamp: true, fade: 0.05 });
    c.camTo({ x: 1, y: 1.4, dist: 7.5, height: 0.6, k: 0.6, fov: 34 });
    await c.wait(1.6);
    boy.play('idle', { fade: 0.6 });
    // kavanoz rayda uzaklaşıyor: kamera kavanozla birlikte kayar; çocuk ve kavanoz bantların arasında aynı karede
    boy.face(1);
    f.jarHold = false; f.jarLead = 7;
    const j = f.railJar, shot = () => ({ x: (boy.x + j.x) / 2 + 0.4, y: 2.0, dist: 11.5, height: 0.2, fov: 34 });
    c.camTo({ ...shot(), k: 0.9 });
    const track = () => { const o = game.cam.override; if (!o || !w.cutscene) return w.updaters.splice(w.updaters.indexOf(track), 1); Object.assign(o, shot()); };
    w.updaters.push(track);
    await c.wait(3.2);
    f.jarLead = 4;
  }, { letterbox: true });
  f.jarHold = false; f.jarLead = 4;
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
    c.camTo({ x: 41, y: 2.2, dist: 6, height: 0.1, k: 0.7, fov: 32 });
    await c.wait(2.0);
    c.audio.silence?.(1.6);
    // daire içindeki fotoğraf (panonun ortası) bantların arasında, kırmızı daireyle birlikte tam kadrajda
    c.camTo({ x: BOARD.x, y: BOARD.y + 0.1, dist: 2.9, height: 0.02, k: 0.45, fov: 26 });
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
    // perdeye yaklaş; ilk kare kamera yerine oturduktan ~1 sn sonra gelir. Uzaklık: görüntü bantlara değmesin
    c.camTo({ x: 63.5, y: 3.0, dist: 5.9, height: 0.0, k: 1.3, fov: 34 });
    await c.wait(2.8);
    S.show('film1'); await c.wait(4.2);       // anne bebekle; gölgesi kendi kendine oynuyor
    S.blank(0.45); await c.wait(0.25);
    S.show('film2'); c.audio.musicParam?.('degrade', 0.7); await c.wait(3.6); // uzun kış, kuyruk
    S.blank(0.45); await c.wait(0.25);
    S.show('film3'); c.sfx('applause_distant', { x: 63, y: 3, gain: 0.7 }); await c.wait(4.4); // anne ışığa yürüyor
    S.blank(0.45); await c.wait(0.25);
    S.show('film4'); c.audio.musicParam?.('degrade', 0.85); await c.wait(3.4); // kasaba aydınlık
    // film yanar: kısa, yumuşak bir parlama ve titreyerek sönen perde (dev beyaz dikdörtgen değil)
    c.sfx('film_stop', { x: 58, y: 1 });
    S.blank(0.24); S.k = 1.0; c.flash(0.1, 0.5);
    c.tween(S, 'k', 0.5, 0.3);
    c.camTo({ x: 62.2, y: 2.0, dist: 8.8, height: 0.3, k: 0.9, fov: 34 }); // geri çekil: çocuk ve sönen perde birlikte
    await c.wait(0.4);
    c.audio.music?.('none', { fade: 1.5 });
    c.tween(S, 'k', 0.0, 1.3);
    c.tween(cone.material.uniforms.intensity, 'value', 0, 1.2);
    c.tween(pl, 'intensity', 0, 1.2);
    loop.stop(1.2);
    await c.wait(0.6);
    c.camTo({ x: boy.x + 2, y: 1.8, dist: 9, height: 0.5, k: 0.7, fov: 34 });
    await c.wait(0.8);
    S.on = false; // projektör kapalı: perde dinlenme rengine döner (yanık gri panel kalmaz)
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
    c.camTo({ x: 127.5, y: 1.4, dist: 6, height: 0.3, k: 0.8, fov: 32 });
    await boy.walkTo(127.3, { speed: 1.1 });
    boy.face(1); boy.play('look', { fade: 0.3 });
    await c.wait(0.8);
    c.camTo({ x: 128, y: 1.25, dist: 2.6, height: 0.05, k: 0.7, fov: 28 });
    await c.wait(1.6);
    // kavanozun içindeki gölge... sadece bir boya lekesi gibi çözülür: boş. Parıltısı ve üstteki lamba da söner
    c.tween(jar.inkMat.userData.u.dissolve, 'value', 1, 1.6);
    c.sfx('jar_clink', { x: 128, y: 1 });
    await c.wait(1.2);
    c.tween(f.baitL, 'intensity', 5, 1.2);
    await c.wait(0.8);
    // kapı arkadan çarpar — sert kesme
    c.audio.silence?.(0.6);
    await c.wait(0.6);
    f.dBig.close(w);
    c.stinger('shock'); c.shake(0.4, 0.6);
    boy.face(-1); boy.play('idle');
    c.camTo({ x: 119.5, y: 3.4, dist: 12, height: 0.4, fov: 42, cut: true });
    await c.wait(1.6);
    // ışıklar birer birer yanar (lamba kafaları kadrajda; huzmeler çekirdeğin önünden geçmez)
    for (const lp of f.hallLamps) {
      const L = w.light({ x: lp.x, y: 6.15, z: -2, dir: lp.dir, angle: 0.22, range: 9, kind: 'soft', color: 0xe8f0ff, intensity: 45, volume: 0.3, glowSize: 0.35, burnShadow: false });
      L.coneIntensity = 0.26;
      lp.head.setLit(1);
      c.sfx('light_burst', { x: lp.x, y: 6, gain: 0.6 });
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
    c.camTo({ x: CORE.x, y: CORE.y - 0.1, dist: 5.2, height: 0, fov: 24, cut: true });
    c.audio.music?.('lullaby', { degrade: 0.15, gain: 0.5, fade: 3 });
    await c.wait(2.4);
    c.stinger('reveal');
    await c.wait(1.0);
    // çocuk kendi atkısına dokunur: kameraya yarı dönük, eli göğsünde/atkısında (soluma klibinin başı), nefes alır
    c.camTo({ x: boy.x - 0.15, y: 1.0, dist: 3.2, height: 0.1, fov: 28, cut: true });
    boy.yawOffset = -0.9;
    boy.play('idle', { fade: 0.3 });
    // sağ el (kameraya dönük taraf) boynundaki atkıya gider, orada kalır, sonra iner (kol IK'sı; klip yok)
    const touch = { k: 0 }, nk = new THREE.Vector3();
    const scarfTouch = () => {
      if (w.boy !== boy || touch.k <= 0.001 && touch.done) return w.updaters.splice(w.updaters.indexOf(scarfTouch), 1);
      const n = boy.bone('neck'); if (!n || touch.k <= 0.001) return;
      boy.holder.updateMatrixWorld(true); n.getWorldPosition(nk);
      boy.reachHand('Right', nk.x + Math.sin(boy.yaw) * 0.11, nk.y - 0.09, nk.z + Math.cos(boy.yaw) * 0.11, touch.k);
    };
    w.updaters.push(scarfTouch);
    c.tween(touch, 'k', 1, 0.8);
    after(w, 0.5, () => c.sfx('cloth', { x: boy.x, y: 1.2, gain: 0.5 })); // el atkıya değince kumaş hışırtısı
    await c.wait(2.6);
    touch.done = true; c.tween(touch, 'k', 0, 0.5);
    boy.yawOffset = 0;
    // lamba titrer, söner gibi olur: kasabanın kalbi zayıflıyor
    c.audio.music?.('none', { fade: 1 });
    f.coreL.pulse = 0.95;
    c.sfx('core_crack', { x: CORE.x, y: CORE.y });
    c.camTo({ x: 131, y: 3.2, dist: 14, height: 0.2, fov: 38, cut: true });
    c.tween(M, 'fade', 0.45, 2);
    await c.wait(1.6);
    // avcılar iki yandan
    const h1 = w.add(new Hunter(152, 0, { facing: -1, ai: false }));
    const h2 = w.add(new Hunter(149.5, 0, { facing: -1, ai: false }));
    h1.walkTo(135.5, { speed: 3.2 }); h2.walkTo(133, { speed: 3.2 });
    c.sfx('radio_chatter', { x: 150, y: 1 });
    boy.face(1);
    await c.wait(3.6);
    // geri çekilir: yüzü avcılara dönük, adım adım geri (geri oynatılan yürüyüş; ay yürüyüşü değil)
    boy.walkTo(boy.x - 1.8, { speed: 0.75, anim: 'walk', timeScale: -0.7 });
    boy.face(1);
    await c.wait(2.4);
    // emme: lamba çocuğu ister. Çocuğun fiziği donar, çekilme pozunda ışığa doğru yükselir; beyaz ekran tamamen
    // gelene kadar yükselmeye devam eder (yere düşmez), kamera onu bantların arasında tutar
    boy.script = null; boy.vx = 0; boy.vy = 0; boy.frozen = true;
    c.sfx('whoosh', { x: CORE.x, y: CORE.y }); c.sfx('impact_big', { x: CORE.x, y: 4 });
    const src = { x: CORE.x, y: CORE.y - 2 };
    const beam = w.light({ x: src.x, y: src.y, z: -1, dir: Math.atan2(boy.y + 0.7 - src.y, boy.x - src.x), angle: 0.16, range: 16, kind: 'soft', color: 0xe8f2ff, intensity: 200, volume: 0.4, glowSize: 0.8, burnShadow: false });
    beam.coneIntensity = 0.4;
    c.flash(0.5, 0.4); c.shake(0.5, 1.5);
    boy.play('hang', { fade: 0.6, timeScale: 0.35 }); // kollar ışığa uzanmış, gövde çekiliyor
    const x0 = boy.x, t0 = w.time;
    const lift = (dt) => {
      if (w.boy !== boy) return w.updaters.splice(w.updaters.indexOf(lift), 1);
      const t = w.time - t0, e = 1 - Math.exp(-t * 0.55); // önce yavaş kopar, sonra hızlanarak çekilir
      const comp = 0.64 * Math.min(1, t / 0.6); // 'hang' klibi (0.6 sn geçiş) gövdeyi ~0.64 m yukarı taşır: ayaklar yerden yumuşakça kopsun
      const vy = 3.2 * e * e * (3 - 2 * e) + 0.05 * Math.sin(t * 9) * Math.min(1, t);
      boy.y = Math.max(0, vy - comp);
      boy.x = x0 + 2.2 * e * e;
      beam.dir = Math.atan2(vy + 0.7 - src.y, boy.x - src.x);
      const o = game.cam.override; if (o) { o.x = boy.x + 1.2; o.y = vy + 0.75; }
    };
    w.updaters.push(lift);
    c.camTo({ x: boy.x + 1.2, y: boy.y + 0.75, dist: 7.5, height: 0.2, k: 2.5, fov: 34 });
    await c.wait(1.8);
    await c.tween(c.post, 'flash', 1.0, 1.4);
    // ekran tamamen beyaz: geçişin karartmasında sahne gri olarak yeniden belirmesin (beyaz → siyah düz geçer).
    // Sahne bölüm değişene kadar sürer: kamera ve çocuk yerinde kalır, kontrol geri verilmez
    c.post.exposure = 0; c.post.bloom = 0; c.post.flash = 1; // (yeni bölüm kendi derecelendirmesini yükler)
    game.nextLevel();
    await c.wait(30);
  }, { letterbox: true });
}

// Düşüş yerindeki kırık kavanozlar: ince, parlak cam kırıkları (kavanoz gövdesinden kavisli parçalar, yassı üçgen
// kırıklar, birkaç dip ve kapak). Önceden soluk gri kutular beton molozu gibi okunuyordu.
function glassShards(w, R) {
  const glass = new THREE.MeshStandardMaterial({ color: 0xa9c4d4, roughness: 0.06, metalness: 0.4, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false, emissive: 0x101a22, emissiveIntensity: 1 });
  // cam kenarı bakış açısına göre parlar: kırığın ince kesiti karanlıkta da seçilsin
  const edge = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(0xd8ecff) }, k: { value: 0.55 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 c; uniform float k; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5); gl_FragColor = vec4(c * f * k, 1.0); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const lidM = new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: 0.45, metalness: 0.75, emissive: 0x15130f, emissiveIntensity: 1 });
  const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = false; m.renderOrder = 5; w.scene.add(m); if (mat === glass) { const e = new THREE.Mesh(geo, edge); e.renderOrder = 6; m.add(e); } return m; };
  const spot = () => [-1.6 + R() * 3.4, -1.9 + R() * 2.4];
  // kavanoz gövdesinden kavisli parçalar (yan yatmış, bir kısmı dik duran)
  for (let i = 0; i < 16; i++) {
    const r = 0.1 + R() * 0.05, h = 0.07 + R() * 0.2, th = 0.5 + R() * 1.3;
    const g = new THREE.CylinderGeometry(r, r, h, 10, 1, true, R() * 6, th);
    const [x, z] = spot(), up = R() < 0.3;
    add(g, glass, x, up ? h / 2 : 0.015 + r * 0.25, z, up ? (R() - 0.5) * 0.4 : Math.PI / 2 + (R() - 0.5) * 0.3, R() * 6, (R() - 0.5) * 0.4);
  }
  // yassı üçgen kırıklar
  for (let i = 0; i < 26; i++) {
    const s = 0.05 + R() * 0.12, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, s * (0.6 + R()), 0, s * (R() - 0.5), s * (R() - 0.2), 0, s * (0.5 + R() * 0.8)], 3));
    g.computeVertexNormals();
    const [x, z] = spot();
    add(g, glass, x, 0.012 + R() * 0.02, z, (R() - 0.5) * 0.5, R() * 6, (R() - 0.5) * 0.5);
  }
  // kalın cam dipler ve yuvarlanmış kapaklar
  for (let i = 0; i < 4; i++) { const [x, z] = spot(); add(new THREE.CylinderGeometry(0.1, 0.1, 0.025, 16), glass, x, 0.014, z, (R() - 0.5) * 0.2, 0, (R() - 0.5) * 0.2); }
  for (let i = 0; i < 3; i++) { const [x, z] = spot(), edge = R() < 0.5; add(new THREE.CylinderGeometry(0.085, 0.085, 0.035, 16), lidM, x, edge ? 0.07 : 0.02, z, edge ? Math.PI / 2 - 0.35 : 0.1, R() * 3, 0); }
}

// Kavanoz rayı: eğimli parçalar + tavana (ya da yüksek kirişe) çıkan askılar
function railBuild(w) {
  const m = new THREE.MeshStandardMaterial({ color: 0x2c3034, roughness: 0.45, metalness: 0.85, emissive: 0x0b0c0d, emissiveIntensity: 1 });
  for (let i = 1; i < RAIL.length; i++) {
    const [x0, y0] = RAIL[i - 1], [x1, y1] = RAIL[i], L = Math.hypot(x1 - x0, y1 - y0);
    const b = new THREE.Mesh(new THREE.BoxGeometry(L + 0.02, 0.07, 0.07), m);
    b.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.035, RAIL_Z); b.rotation.z = Math.atan2(y1 - y0, x1 - x0); w.scene.add(b);
  }
  for (let x = -8; x < RAIL_END; x += 6.5) {
    const y = railY(x), top = x < 74 ? 7.0 : 10.5, h = top - y;
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, h, 5), m); r.position.set(x, y + h / 2, RAIL_Z); w.scene.add(r);
  }
}

// Pano: boardphoto görselinin yalnızca mantar pano + iğnelenmiş fotoğraflar kısmı (UV ile kırpılır; odanın kendi lambası,
// dolabı ve perspektifi görünmez), 3B ahşap çerçeve, raptiyeler ve görselin önünde gerilmiş kırmızı ipler.
function corkBoard(w, B) {
  const pic = w.picture('boardphoto', B.x, B.y, B.z, B.w, B.h);
  pic.receiveShadow = false;
  const [x0, y0, x1, y1] = B.crop, IW = 765, IH = 1024, uv = pic.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) ? x1 : x0) / IW, 1 - (uv.getY(i) ? y0 : y1) / IH);
  uv.needsUpdate = true;
  pic.material.roughness = 0.95;
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3e27, roughness: 0.7, metalness: 0.05, emissive: 0x120b06, emissiveIntensity: 1 });
  const fw = 0.09, fd = 0.07;
  for (const [x, y, ww, hh] of [[B.x, B.y + B.h / 2 + fw / 2, B.w + fw * 2, fw], [B.x, B.y - B.h / 2 - fw / 2, B.w + fw * 2, fw], [B.x - B.w / 2 - fw / 2, B.y, fw, B.h], [B.x + B.w / 2 + fw / 2, B.y, fw, B.h]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, fd), wood); m.position.set(x, y, B.z + fd / 2 - 0.02); m.castShadow = true; m.receiveShadow = true; w.scene.add(m);
  }
  // kırmızı ipler: daire içindeki fotoğraftan (pano ortası) çevredeki raptiyelere
  const red = new THREE.MeshStandardMaterial({ color: 0xc0281e, roughness: 0.6, emissive: 0x4a0806, emissiveIntensity: 1 });
  const pin = new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.3, metalness: 0.6 });
  const P = (u, v) => new THREE.Vector3(B.x + (u - 0.5) * B.w, B.y + (0.5 - v) * B.h, B.z + 0.035);
  const hub = P(0.52, 0.215);
  for (const [u, v] of [[0.08, 0.08], [0.93, 0.12], [0.1, 0.86], [0.9, 0.9], [0.06, 0.5]]) {
    const a = P(u, v), d = a.clone().sub(hub), L = d.length();
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, L, 4), red);
    s.position.copy(hub).addScaledVector(d, 0.5); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); w.scene.add(s);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), pin); p.position.copy(a); w.scene.add(p);
  }
  const hp = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), red); hp.position.copy(hub); w.scene.add(hp);
  return pic;
}

// Panoya kıskaçla tutturulmuş metal masa lambası (kol + konik kapak + ampul); dir: ışığın xy düzlemindeki yönü
function deskLamp(w, p, dir) {
  const met = new THREE.MeshStandardMaterial({ color: 0x23272a, roughness: 0.4, metalness: 0.8, emissive: 0x0b0c0d, emissiveIntensity: 1, side: THREE.DoubleSide });
  const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); w.scene.add(g);
  // kıskaç + kol: çerçevenin üst kenarından lamba kafasına
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.16), met); clamp.position.set(0, -0.36, -0.45); g.add(clamp);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.54, 6), met);
  arm.position.set(0, -0.15, -0.22); arm.rotation.x = 0.95; g.add(arm);
  const head = new THREE.Group(); head.rotation.z = dir + Math.PI / 2; g.add(head);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.15, 0.2, 18, 1, true), met); shade.position.y = 0.1; head.add(shade);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12), met); cap.position.y = 0.22; head.add(cap);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff0d0 })); bulb.position.y = 0.06; head.add(bulb);
  return g;
}

// Asılı endüstriyel lamba: tavandan kablo + konik metal kapak + ampul. Işığın kaynağı kadrajda görünsün.
// dir: ışığın xy düzlemindeki yönü (−π/2 = aşağı). setLit(k): ampulün parlaklığı (0 sönük … 1 yanık).
function lampHead(w, x, y, z, { dir = -Math.PI / 2, top = y + 3, r = 0.3, len = 0.36, lit = 0 } = {}) {
  const M = w._hLampMats ||= {
    shade: new THREE.MeshStandardMaterial({ color: 0x30353a, roughness: 0.45, metalness: 0.8, emissive: 0x0b0d0f, emissiveIntensity: 1, side: THREE.DoubleSide }),
    cable: new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.9 }),
  };
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.z = dir + Math.PI / 2; w.scene.add(g);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r, len, 22, 1, true), M.shade); shade.position.y = len / 2; g.add(shade);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.24, r * 0.24, len * 0.25, 12), M.shade); cap.position.y = len * 1.1; g.add(cap);
  const bulbM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 14, 10), bulbM); bulb.position.y = len * 0.3; g.add(bulb);
  // kablo dikey sarkar (kapak eğik olsa da)
  const tipY = y + Math.cos(dir + Math.PI / 2) * len * 1.2, tipX = x - Math.sin(dir + Math.PI / 2) * len * 1.2, cl = top - tipY;
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, cl, 5), M.cable); cable.position.set(tipX, tipY + cl / 2, z); w.scene.add(cable);
  const H = { group: g, setLit(k) { bulbM.color.setRGB(0.12 + 0.95 * k, 0.12 + 0.93 * k, 0.13 + 0.85 * k); } };
  H.setLit(lit);
  return H;
}

// Ön plan kolonu (kameraya yakın, salonun derinliğini verir): çocuğun önüne gelince ve ara sahnelerde ~0.3 sn'de
// saydamlaşıp kaybolur (tek karede belirip kaybolmaz, kesmelerde kadrajı ikiye bölmez)
function fgPillar(w, px) {
  const m = new THREE.MeshStandardMaterial({ color: 0x0a0c0e, roughness: 0.9, transparent: true, opacity: 1 });
  const fg = w.deco(px, 9, 3.4, 0.35, 18, 0.35, { material: m, castShadow: false });
  let a = 1;
  w.updaters.push((dt, ww) => {
    const cp = ww.camera.cam.position, bx = ww.boy?.x ?? 0;
    // kolonun oyun düzlemindeki (z 0) izdüşümü çocuğa yakınsa sakla
    const projX = cp.z > 3.5 ? cp.x + (px - cp.x) * cp.z / (cp.z - 3.4) : px;
    const want = ww.cutscene || Math.abs(projX - bx) < 1.8 ? 0 : 1;
    a += Math.sign(want - a) * Math.min(Math.abs(want - a), dt / 0.3);
    m.opacity = a; m.depthWrite = a > 0.99; fg.visible = a > 0.01;
  });
}
