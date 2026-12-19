// FİNAL — Çekirdeğin içi. Emme dalgaları; annenin sönen gölgesi. Baba atkıyı görünce kendine gelir,
// makinenin frenini tutar. Sözsüz seçim: ışıkta dur (A) ya da gölgeyle kuledeki salma kolunu çek (B).
import * as THREE from 'three';
import { Worker } from '../entities/creatures.js';
import { Lever } from '../entities/objects.js';
import { moveBody, overlap } from '../engine/physics.js';
import { shared } from '../engine/fx.js';
import { photo, wall, after, rng, MotherShade, Sister, WallShadow, makePuppet, room } from './kit.js';
import { showTitle } from './prologue.js';

const BEAM_X = 66;
const BEAM_HOLD = 2.0; // A sonu: ışığın içinde bu kadar durmak (yürüyüp geçmek seçmek değildir)
const TOWER = { x: 73.2, w: 2.2, h: 4.4 }; // salma kolunun kulesi (yalnız gölge tırmanır); oynanış kadrajına sığar
const LEVER_X = TOWER.x + TOWER.w / 2;
const HOME = 400, TOWN = 300; // son sahne setleri (uzakta kurulur)
const WALLZ = -2.08;
const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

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
    dressHall(w, R);
    // sol: emen ağız (beyaz boşluk)
    // düz beyaz levha değil: kenarı olmayan, içe doğru akan sisli bir ışık boşluğu (katmanlı radyal parıltı + zemin havuzu)
    f.maw = mawGlow(w);
    f.mawL = w.light({ x: -6, y: 3, z: 0.5, point: true, kind: 'soft', color: 0xe8f0ff, intensity: 25, range: 14, glowSize: 2.2, volume: false });

    // ---------------- A: emme dalgaları + siperler ----------------
    const covers = [[8, 1.3, 'concrete'], [14.5, 1.45, 'machine'], [21, 1.3, 'slab'], [27.5, 1.45, 'crate'], [34, 1.3, 'rust']];
    for (const [x, h, kind] of covers) coverBlock(w, x, h, kind);
    f.pulse = 0; f.pulseOn = cp === 0; f.t = 6; f.exp = 0; f.demo = 0; // ilk çekişten önce oyuncuya siperlere ulaşacak zaman
    f.windLoop = w.audio.loop('wind_gust', { x: 0, y: 2 });
    f.windLoop.setGain(0.15);
    const cues = suctionCues(w, game);
    w.updaters.push((dt, ww) => {
      if (!f.pulseOn) {
        f.pulse += (0 - f.pulse) * Math.min(1, dt * 2); f.warn = 0; f.windLoop.setGain(0.1 + f.demo * 0.6, 0.5);
        releaseDrag(ww); cues(dt, Math.max(f.pulse, f.demo), 0); return;
      }
      f.t -= dt;
      // döngü: 3.6 sn sakin → 0.9 sn uyarı → 2.2 sn emme
      if (f.t <= 0) { f.phase = f.phase === 'pull' ? 'calm' : f.phase === 'warn' ? 'pull' : 'warn'; f.t = f.phase === 'calm' ? 3.6 : f.phase === 'warn' ? 0.9 : 2.2;
        if (f.phase === 'warn') { ww.audio.sfx('heartbeat_single', { x: ww.boy.x, y: 2 }); ww.camera.shake(0.08, 0.9); }
        if (f.phase === 'pull') { f.pullN = (f.pullN || 0) + 1; f.exp = 0; ww.audio.sfx('whoosh', { x: ww.boy.x - 4, y: 2 }); ww.camera.shake(0.22, 2.2); } }
      const target = f.phase === 'pull' ? 1 : f.phase === 'warn' ? 0.15 : 0;
      f.pulse += (target - f.pulse) * Math.min(1, dt * 5);
      f.warn = f.phase === 'warn' ? 1 - f.t / 0.9 : 0;
      f.windLoop.setGain(0.15 + f.pulse * 0.85, 0.2); f.windLoop.setPos(ww.boy.x - 3, 2);
      f.mawL.intensity = 25 + f.pulse * 60;
      cues(dt, f.pulse, f.warn);
      dragBoy(dt, ww);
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
    // baba freni tek eliyle tutarken (yüzü çocuğa dönük) eli kolun topuzunda kalsın
    const knob = new THREE.Vector3();
    w.updaters.push(() => { if (!f.holdBrake) return; brake.handle.children[1].getWorldPosition(knob); fa.reachHand('Left', knob.x, knob.y, knob.z, f.holdBrake); });

    // ---------------- C: seçim ----------------
    // ışık sütunu: yalnızca yumuşak hacim konisi + gerçek zemin lekesi (ek silindir ve beyaz disk yok)
    f.beam = w.light({ x: BEAM_X, y: 13, z: -0.3, dir: -Math.PI / 2, angle: 0.1, range: 28, kind: 'soft', color: 0xf4f8ff, intensity: 120, volume: 0.32, glow: false, burnShadow: false, pulse: 0.25, pulseRate: 0.5 });
    f.beam.coneIntensity = 0.85; // dar ve uzun huzme: hacmi okunsun (kenara doğru kendiliğinden söner)
    f.beam.poolRef = 5; // uzak zemin lekesi telafisi: beyaz bir disk gibi patlamasın
    // seçim odası: arka plan kararır (ışık sütunu öne çıksın)
    w.deco(72, 10, -8.6, 34, 22, 0.3, { tex: 'metal', color: '#1c2026', castShadow: false });
    // annenin sönen gölgesi: ışıkla kule arasında
    f.mother = w.add(new MotherShade(70.2, 0, { z: -1.6, height: 1.95, facing: -1 }));
    f.mother.fade = 0.45;
    // salma kolunun kulesi (yalnız gölge tırmanır): ışıktan etkilenen kenar ve perçin şeritleri; sahne kararınca o da kararır
    const tw = f.tower = w.block(TOWER.x, 0, TOWER.w, TOWER.h, { mat: 'metal', tex: 'metal', color: '#353c44', depth: 2, front: 0.6, climb: false, glow: 0x6a7686, glowI: 0.3 });
    const trimM = f.trimM = new THREE.MeshStandardMaterial({ color: 0x6a737e, roughness: 0.42, metalness: 0.75 });
    const cx = TOWER.x + TOWER.w / 2;
    for (const [x, y, sw, sh] of [[TOWER.x + 0.03, TOWER.h / 2, 0.06, TOWER.h], [TOWER.x + TOWER.w - 0.03, TOWER.h / 2, 0.06, TOWER.h], [cx, TOWER.h - 0.03, TOWER.w + 0.04, 0.06], [cx, 1.5, TOWER.w - 0.04, 0.07], [cx, 3.0, TOWER.w - 0.04, 0.07]])
      w.deco(x, y, 0.64, sw, sh, 0.05, { material: trimM, castShadow: false });
    boltRow(w, TOWER.x + 0.18, TOWER.x + TOWER.w - 0.18, [0.12, 1.5, 3.0, TOWER.h - 0.12], 0.67);
    f.release = w.add(new Lever(LEVER_X, TOWER.h, { by: ['shadow'], onPull: () => endingB(w, game) }));
    // kırmızı ikaz lambası: kafesli küçük gövde + nabız gibi atan ışık (kolu işaret eder)
    const rl = f.rl = w.light({ x: LEVER_X, y: TOWER.h + 1.05, z: 0.2, point: true, kind: 'soft', color: 0xff4a2a, intensity: 4, range: 3.5, glowSize: 0.55, volume: false });
    rl.pulse = 0.5; rl.pulseRate = 0.5;
    const bulbM = new THREE.MeshBasicMaterial({ color: 0xff5030 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), bulbM); bulb.position.set(LEVER_X, TOWER.h + 1.05, 0.05); w.scene.add(bulb);
    w.deco(LEVER_X, TOWER.h + 0.5, -0.15, 0.06, 1.0, 0.06, { material: trimM, castShadow: false });
    w.updaters.push(() => { const k = rl.on ? rl.level * Math.min(1, rl.intensity / 4) : 0; bulbM.color.setRGB(0.25 + 0.75 * k, 0.06 + 0.25 * k, 0.04 + 0.15 * k); });
    // odanın sağ ucu: geride duran koyu makine duvarı (kulenin hemen yanında dev bir kara levha gibi durmasın)
    f.backBlock = w.deco(84, 5, -3.6, 6, 10, 2, { tex: 'metal', color: '#3a4148', glow: 0x5d6878, glowI: 0.3 });
    for (let yy = 1.2; yy < 10; yy += 1.6) w.deco(84, yy, -2.58, 5.8, 0.08, 0.06, { tex: 'metal', color: '#4a525c', castShadow: false }); // panel ekleri
    w.deco(81.02, 5, -2.58, 0.05, 10, 0.06, { material: trimM, castShadow: false });
    choiceRoom(w, game);
    w.noShadow = !(cp >= 2);

    buildEpilogueSets(w);
    return {
      at: FINALE.checkpoints[cp],
      onStart: (ww) => {
        ww.camera.bounds.minX = -4; ww.camera.bounds.maxX = 84;
        // ölüp dönünce her seferinde beyaz patlama olmasın; girişte kısa tutulur (ilk çekim emen ağzı göstersin)
        if (!game.replay) { game.renderer.post.flash = 1; ww.tween(game.renderer.post, 'flash', 0, cp === 0 ? 1.4 : 3); }
        if (cp === 0 && !game.replay) intro(ww, game);
      },
    };
  },
};

// ---------------- yardımcılar: dokular, ışık haleleri ----------------
function canvasTex(w, key, size, draw) {
  const T = (w._finTex ||= {});
  if (T[key]) return T[key];
  const c = document.createElement('canvas'); c.width = size[0]; c.height = size[1];
  draw(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (T[key] = t);
}
// yumuşak, gauss benzeri radyal leke (kenarı basamaksız)
const softTex = w => canvasTex(w, 'soft', [128, 128], (x, W) => {
  const g = x.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
  for (let i = 0; i <= 10; i++) { const r = i / 10; g.addColorStop(r, `rgba(255,255,255,${Math.exp(-r * r * 4.2) * (1 - r * r)})`); }
  x.fillStyle = g; x.fillRect(0, 0, W, W);
});
function halo(w, x, y, z, sx, sy, color, opacity, { additive = true, fog = false, order } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), new THREE.MeshBasicMaterial({ map: softTex(w), color, transparent: true, opacity, depthWrite: false, fog, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
  m.position.set(x, y, z); if (order !== undefined) m.renderOrder = order; w.scene.add(m); return m;
}
// Emen ağız: sert kenarlı geometri yok. Dünya koordinatında eliptik, gauss benzeri düşüşlü parıltı katmanları;
// içinde merkeze doğru akan sis girdapları, zemine yaklaşınca söner (zeminle kesişme çizgisi oluşmaz). Zeminde yumuşak ışık havuzu.
const MAW_VS = `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const MAW_FS = `uniform vec3 color; uniform vec2 center, radius; uniform float time, gain, flow, floorFade, core, swirl, onFloor, wisp, fadeH;
  varying vec3 vW; varying vec2 vUv;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
  void main(){
    vec2 q = (mix(vW.xy, vW.xz, onFloor) - center) / radius; float d = length(q);
    // girdap: açısal + logaritmik yarıçapta akan gürültü (dışarıdan içeri çekilir)
    float a = atan(q.y, q.x), lr = log(max(d, 0.02));
    vec2 sp = vec2(a * 2.2 + lr * 1.6 * swirl, lr * 2.4 + time * flow);
    float n = n2(sp * 1.3) * 0.6 + n2(sp * 2.9 + 7.0) * 0.4;
    float glow = exp(-d * d * 2.6) * core + exp(-d * 1.9) * (1.0 - wisp + wisp * 1.7 * n * n) * (1.0 - core * 0.5);
    float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x) * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
    float fl = mix(1.0, smoothstep(-0.1, fadeH, vW.y), floorFade);
    float al = clamp(glow * gain * edge * fl, 0.0, 1.0);
    vec3 col = mix(color, vec3(1.0), clamp(exp(-d * d * 3.5) * 1.2, 0.0, 1.0));
    gl_FragColor = vec4(col, al); }`;
function glowLayer(g, x, y, z, sw, sh, u, o = {}) {
  const m = new THREE.ShaderMaterial({ vertexShader: MAW_VS, fragmentShader: MAW_FS, transparent: true, depthWrite: false, fog: false,
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { color: { value: new THREE.Color(u.color ?? 0xdfe8f4) }, center: { value: new THREE.Vector2(u.cx, u.cy) }, radius: { value: new THREE.Vector2(u.rx, u.ry) },
      time: shared.time, gain: { value: u.gain }, flow: { value: u.flow ?? -0.35 }, floorFade: { value: u.floorFade ?? 1 }, core: { value: u.core ?? 1 }, swirl: { value: u.swirl ?? 1 },
      onFloor: { value: o.floor ? 1 : 0 }, wisp: { value: u.wisp ?? 0.5 }, fadeH: { value: u.fadeH ?? 1.6 } } });
  m.userData.gain0 = u.gain;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), m); mesh.position.set(x, y, z); mesh.renderOrder = o.order ?? 6;
  if (o.floor) mesh.rotation.x = -Math.PI / 2;
  g.add(mesh); (g.mats ||= []).push(m); return m;
}
function mawGlow(w) {
  const g = new THREE.Group(); g.mats = [];
  const layer = (...a) => glowLayer(g, ...a);
  // derindeki boşluk: arka duvarı ve sütunları yutar
  layer(-12, 7, -6.2, 30, 22, { cx: -12.5, cy: 4.2, rx: 8.5, ry: 8.0, gain: 1.15, core: 1.0, flow: -0.25, wisp: 0.35 });
  // orta katman: oynanış düzleminin hemen arkasında akan sis
  layer(-11, 6, -2.2, 24, 18, { cx: -11.5, cy: 3.4, rx: 6.0, ry: 5.6, gain: 0.75, core: 0.6, flow: -0.45, swirl: 1.4, wisp: 0.95, color: 0xd2dcea });
  // ön perde: kenarları hafif, ışıklı toz (eklemeli)
  layer(-12, 5, 1.6, 22, 16, { cx: -12.5, cy: 3.0, rx: 4.6, ry: 4.4, gain: 0.35, core: 0.4, flow: -0.6, swirl: 1.8, wisp: 1.0, color: 0xc6d2e4 }, { additive: true, order: 9 });
  // zemin havuzu: ağzın ışığı zemine yayılır (dikey katmanlar zemine yaklaşırken söndüğü için birleşme yumuşak)
  layer(-11, 0.03, 0, 30, 20, { cx: -11.5, cy: -0.5, rx: 7.5, ry: 5.0, gain: 0.85, core: 0.8, flow: -0.2, floorFade: 0, color: 0xd6e0ee }, { floor: true, order: 4 });
  w.scene.add(g);
  // emme nabzı: çekişte boşluk parlar ve genişler
  w.updaters.push(() => { const k = Math.max(w.flags.pulse || 0, w.flags.demo || 0); for (const m of g.mats) m.uniforms.gain.value = m.userData.gain0 * (1 + 0.25 * k); });
  return g;
}
const hazardTex = w => canvasTex(w, 'haz', [128, 16], (x, W, H) => {
  x.fillStyle = '#1a1a18'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#b08a2a'; for (let i = -2; i < 10; i++) { x.beginPath(); x.moveTo(i * 16, H); x.lineTo(i * 16 + 8, H); x.lineTo(i * 16 + 16, 0); x.lineTo(i * 16 + 8, 0); x.fill(); }
  x.fillStyle = 'rgba(40,30,20,0.35)'; for (let i = 0; i < 40; i++) x.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 6, 1 + Math.random() * 2);
});

// perçin sıraları (tek InstancedMesh)
function boltRow(w, x0, x1, ys, z, step = 0.32) {
  const M = (w._finBolt ||= new THREE.MeshStandardMaterial({ color: 0x6e767f, roughness: 0.35, metalness: 0.85 }));
  const pts = []; for (const y of ys) for (let x = x0; x <= x1 + 1e-3; x += step) pts.push([x, y]);
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 6, 4), M, pts.length);
  const m4 = new THREE.Matrix4();
  pts.forEach(([x, y], i) => im.setMatrixAt(i, m4.makeTranslation(x, y, z)));
  w.scene.add(im); return im;
}

// ---------------- Salon dekoru: düz gri duvarlar yerine panelli, borulu, ızgaralı bir makine içi ----------------
function dressHall(w, R) {
  // arka duvar: üstte metal paneller, altta beton süpürgelik bandı; yatay derz şeritleri
  w.deco(40, 10, -9, 120, 22, 0.4, { tex: 'metal', color: '#7e8894', rep: [30, 6] });
  w.deco(40, 1.25, -8.7, 120, 2.5, 0.25, { tex: 'concrete', color: '#6d6f70', castShadow: false });
  const seamM = new THREE.MeshStandardMaterial({ color: 0x48505a, roughness: 0.6, metalness: 0.6 });
  for (const y of [2.55, 5.2, 8.6]) w.deco(40, y, -8.72, 120, 0.12, 0.12, { material: seamM, castShadow: false });
  // borular: iki hat + kelepçeler
  const pipeM = new THREE.MeshStandardMaterial({ color: 0x5d646c, roughness: 0.42, metalness: 0.7 });
  const rustM = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.8, metalness: 0.35 });
  for (const [y, r, z, m] of [[3.25, 0.16, -8.25, pipeM], [3.7, 0.09, -8.3, rustM], [6.4, 0.22, -8.15, pipeM]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 124, 12, 1, true), m); p.rotation.z = Math.PI / 2; p.position.set(40, y, z); p.receiveShadow = true; w.scene.add(p);
  }
  const clamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.62, 0.5), seamM, 40), m4 = new THREE.Matrix4();
  for (let i = 0; i < 40; i++) clamps.setMatrixAt(i, m4.makeTranslation(-20 + i * 3.1, 3.45, -8.4));
  w.scene.add(clamps);
  // havalandırma ızgaraları (koyu çerçeve + yatay lameller)
  const ventF = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: 0.7, metalness: 0.5 });
  const slatM = new THREE.MeshStandardMaterial({ color: 0x8a939d, roughness: 0.5, metalness: 0.6 });
  for (let x = -4; x < 90; x += 13 + R() * 4) {
    if (x > 56 && x < 84) continue; // seçim odasının koyu duvarı sade kalsın (huzme öne çıksın)
    w.deco(x, 1.35, -8.5, 1.6, 0.9, 0.08, { material: ventF, castShadow: false });
    for (let k = 0; k < 6; k++) w.deco(x, 1.0 + k * 0.13, -8.44, 1.5, 0.035, 0.06, { material: slatM, castShadow: false, rotZ: 0 });
  }
  // sütunlar: kaide + başlık; aralarında ince çubuklar
  const capM = new THREE.MeshStandardMaterial({ color: 0x4a525c, roughness: 0.5, metalness: 0.7 });
  for (let x = -10; x < 92; x += 6) {
    w.deco(x, 10, -7, 0.5, 22, 0.5, { tex: 'metal', color: R() < 0.3 ? '#646a70' : '#5a636e' });
    w.deco(x, 0.35, -7, 0.8, 0.7, 0.8, { tex: 'concrete', color: '#5e5f60', castShadow: false });
    w.deco(x, 4.6, -6.9, 0.7, 0.18, 0.7, { material: capM, castShadow: false });
    w.deco(x + 3, 4 + R() * 6, -6.5, 0.12, 8 + R() * 6, 0.12, { color: '#3a4048', castShadow: false });
  }
}

// Siperler: hepsi aynı koyu küp değil — beton blok, makine gövdesi, üst üste döşeme, sandık, paslı kazan
function coverBlock(w, x, h, kind) {
  const tex = { concrete: 'concrete', machine: 'metal', slab: 'concrete', crate: 'crate', rust: 'metal' }[kind];
  const color = { concrete: '#5f5c57', machine: '#3e464f', slab: '#4f4c48', crate: '#5d4a36', rust: '#4b3d33' }[kind];
  const s = w.block(x, 0, 0.9, h, { mat: kind === 'crate' ? 'wood' : 'metal', tex, color, depth: 1.4, front: 0.7, bevel: 0.03 });
  const cx = x + 0.45, steel = (w._finSteel ||= new THREE.MeshStandardMaterial({ color: 0x737b84, roughness: 0.38, metalness: 0.85 }));
  const dark = (w._finDark ||= new THREE.MeshStandardMaterial({ color: 0x202428, roughness: 0.7, metalness: 0.4 }));
  if (kind === 'concrete') {
    w.deco(cx, h + 0.03, -0.35, 1.0, 0.06, 2.16, { material: steel, castShadow: false }); // çelik kapak
    w.deco(cx, 0.32, 0.71, 0.9, 0.14, 0.02, { material: new THREE.MeshStandardMaterial({ map: hazardTex(w), roughness: 0.8 }), castShadow: false });
  } else if (kind === 'machine') {
    for (const y of [0.2, h - 0.2]) w.deco(cx, y, 0.71, 0.94, 0.05, 0.03, { material: steel, castShadow: false });
    boltRow(w, x + 0.08, x + 0.82, [0.2, h - 0.2], 0.74, 0.18);
    w.deco(cx, h * 0.55, 0.715, 0.42, 0.3, 0.02, { material: dark, castShadow: false });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd89a3a })); lamp.position.set(cx + 0.12, h * 0.55 + 0.08, 0.73); w.scene.add(lamp);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 10), steel); p.position.set(x + 0.7, h + 0.55, -0.9); w.scene.add(p); // arkadan çıkan boru
  } else if (kind === 'slab') {
    w.deco(cx + 0.06, h - 0.2, -0.3, 1.06, 0.4, 2.1, { tex: 'concrete', color: '#5a5752' }); // kaymış üst döşeme
    const rebar = (w._finRebar ||= new THREE.MeshStandardMaterial({ color: 0x4a3226, roughness: 0.9, metalness: 0.3 }));
    for (const [dx, dz, a] of [[0.15, 0.4, 0.5], [0.7, -0.2, -0.4], [0.4, 0.1, 0.25]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 5), rebar); r.position.set(x + dx, h + 0.2, dz); r.rotation.z = a; w.scene.add(r); }
  } else if (kind === 'crate') {
    for (const dx of [0.03, 0.87]) w.deco(x + dx, h / 2, 0.69, 0.07, h, 0.05, { material: steel, castShadow: false });
    w.deco(cx, h / 2, 0.71, 0.9, 0.07, 0.03, { material: steel, castShadow: false, rotZ: Math.atan2(h, 0.9) * 0 });
  } else {
    w.deco(cx, h * 0.35, 0.71, 0.9, 0.06, 0.03, { material: steel, castShadow: false });
    w.deco(cx, h + 0.06, -0.35, 0.7, 0.12, 1.6, { material: dark, castShadow: false });
    boltRow(w, x + 0.1, x + 0.8, [h * 0.35 + 0.08], 0.74, 0.2);
  }
  return s;
}

// ---------------- Emme ipuçları: sola akan koyu çizgiler, yerden kalkan toz, kararan kenar ----------------
function suctionCues(w, game) {
  const f = w.flags, N = 46;
  // ince, uçları sivrilen hız çizgisi (başı koyu, kuyruğu sağa doğru söner): durağan karede bile tarama çizgisi gibi durmaz
  const tex = canvasTex(w, 'streak', [128, 8], (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.08, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const v = g.getImageData(0, 0, W, H); for (let y = 0; y < H; y++) { const k = Math.sin((y + 0.5) / H * Math.PI); for (let x = 0; x < W; x++) v.data[(y * W + x) * 4 + 3] *= k; } g.putImageData(v, 0, 0);
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0x0c0f13, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const geo = new THREE.PlaneGeometry(1, 1);
  const S = [];
  for (let i = 0; i < N; i++) {
    const m = new THREE.Mesh(geo, mat); m.visible = false; m.renderOrder = 2; w.scene.add(m);
    const low = i % 3 === 0; // üçte biri zemine yakın, çocuğun önünden akan ince toz izleri
    S.push({ m, low, x: (Math.random() - 0.5) * 24, y: low ? 0.05 + Math.random() * 0.35 : 0.4 + Math.random() * 3.4, z: low ? 0.25 + Math.random() * 0.5 : -0.6 - Math.random() * 3.5, len: 1.2 + Math.random() * 3, v: 11 + Math.random() * 9 });
  }
  const post = game.renderer.post;
  let vig0 = null, last = 0;
  return (dt, pulse, warn) => {
    const k = Math.max(pulse, warn * 0.35);
    const fx = w.camera.focus.x;
    mat.opacity = Math.min(0.85, k * 0.9);
    for (const s of S) {
      s.m.visible = k > 0.02;
      if (!s.m.visible) continue;
      s.x -= s.v * (0.25 + k) * dt;
      if (s.x < fx - 14) { s.x = fx + 10 + Math.random() * 6; s.y = s.low ? 0.05 + Math.random() * 0.35 : 0.4 + Math.random() * 3.4; }
      if (s.x > fx + 18) s.x = fx - 12 + Math.random() * 24;
      s.m.position.set(s.x, s.y + Math.sin(s.x * 0.7 + s.len) * 0.06, s.z); s.m.scale.set(s.len * (0.7 + k), 0.06 + 0.06 * k, 1);
    }
    // zeminden kalkıp sola savrulan açık renkli toz (koyu zeminde okunur)
    if (k > 0.2 && Math.random() < dt * 40 * k) w.burst.emit(fx + 4 + Math.random() * 8, 0.05 + Math.random() * 0.25, -0.2 + Math.random() * 0.6, 1, { color: 0xaeb6c0, speed: 1.2, up: 0.25, life: 0.9, gravity: 0.2, spread: 0.4 });
    // kenar nabzı: emme sürerken kadrajın kenarları kararır, uyarıda kalp atışıyla kısa bir kararma
    vig0 ??= post.vignette;
    const kv = Math.max(pulse * 0.28, warn > 0 ? Math.exp(-((warn * 0.9) % 0.45) * 9) * 0.22 : 0);
    if (kv > 0.002 || last > 0.002) post.vignette = vig0 + kv;
    last = kv;
  };
}

// Emme: siperin ardında (rüzgâr altı) olmayan çocuk sürüklenir. Sürüklenirken rüzgâra karşı eğilip direnir (yüzü
// sağa, ayakları kayar); açıkta kalma uzarsa ya da ağza ulaşırsa kopar ve emilir. İlk çekiş öldürmez (öğretir).
function dragBoy(dt, w) {
  const f = w.flags, b = w.boy;
  if (f.torn) { tornStep(dt, w); return; }
  const active = f.pulse > 0.3 && b && !b.dead && !w.cutscene && w.controlled === b;
  if (!active) { releaseDrag(w); return; }
  const sheltered = w.solids.some(s => s.enabled !== false && s.x >= b.x - 0.05 && s.x <= b.x + 1.4 && s.top >= b.y + 0.95 && s.y <= b.y + 0.2);
  if (sheltered || b.hang || b.onLadder || b._lex) { releaseDrag(w); if (sheltered) b.fear = Math.min(1, (b.fear || 0) + dt * 0.5); return; }
  b.fear = Math.min(1, (b.fear || 0) + dt * 2);
  if (!b.onGround) { moveBody(b, -2.6 * f.pulse * dt, 0, w.solids); return; } // havadayken de savrulur (animasyonu zıplama klibi)
  const ax = w.input.axisX, resist = Math.max(0, ax);
  if (!f.drag) {
    f.drag = { t: 0, dust: 0 };
    b._brk?.res?.(); b._brk = null; b.frozen = true; b.vx = 0; b.face(1);
    b.play('push', { fade: 0.12, timeScale: 0.4, startAt: 0.2 });
    w.audio.sfx('cloth', { x: b.x, y: b.y, gain: 0.6 });
  }
  const D = f.drag; D.t += dt;
  // rüzgâra karşı ileri basmak kaymayı yavaşlatır ama durduramaz; sola basmak hızlandırır
  const v = -(4.8 - 2.6 * resist) * f.pulse + Math.min(0, ax) * 1.2;
  const r = moveBody(b, v * dt, 0, w.solids);
  b.vx = r.hitX ? 0 : v * 0.35; // kamera ileri bakışı için (fizik donuk)
  // siperin üstünden sürüklenip kenardan taştıysa: bırak, normal fizik düşürsün (havada asılı kalmasın)
  const probe = { x: b.x - b.w / 2 + 0.04, y: b.y - 0.08, w: b.w - 0.08, h: 0.07 };
  if (!w.solids.some(q => q.enabled !== false && overlap(probe, q))) { releaseDrag(w); b.onGround = false; b.vx = v * 0.6; return; }
  b.face(1);
  b.play('push', { timeScale: resist > 0.1 ? 1.15 : 0.18 });
  // ayaklar kayıyor: toz ve sürtünme
  D.dust -= dt; if (D.dust <= 0) { D.dust = 0.07; w.burst.emit(b.x + 0.15, b.y + 0.05, 0.1, 2, { color: 0xb4bcc6, speed: 1.4, up: 0.3, life: 0.6, gravity: 0.3, spread: 0.6 }); }
  if (Math.random() < dt * 3) w.audio.footstep('metal', b.x, b.y, 0.35);
  // ölüm: açıkta kalma birikir (siperin rüzgâr tarafına yapışmak daha da kötü); ağza ulaşmak
  if ((f.pullN || 0) > 1) {
    f.exp += dt * f.pulse * f.pulse * (r.hitX ? 1.5 : 1);
    if (f.exp > 1.15 || b.x < 1.0) { tear(w); return; }
  } else if (b.x < 1.0) b.x = 1.0; // ilk çekiş: kenara kadar sürükler, uyarır
}
function releaseDrag(w) {
  const f = w.flags, b = w.boy;
  if (!f.drag || f.torn) return;
  f.drag = null;
  if (b && !b.dead) { b.frozen = false; b.vx = 0; b.play('idle', { fade: 0.25 }); }
}
function tear(w) {
  const f = w.flags, b = w.boy;
  f.drag = null; f.torn = { t: 0, x0: b.x, y0: b.y };
  b.kill('fall');
  b.frozen = true; // ölü + donuk: savrulmayı burada çiziyoruz (yerçekimi yok)
  b.play('fall', { fade: 0.12, timeScale: 1.4 });
  w.burst.emit(b.x, b.y + 0.4, 0.1, 18, { color: 0xb4bcc6, speed: 2.2, up: 0.6, life: 0.8, gravity: 0.5 });
}
function tornStep(dt, w) {
  const T = w.flags.torn, b = w.boy;
  T.t += dt;
  const k = Math.min(1, T.t / 1.4);
  b.x -= (5 + 9 * k) * dt;
  b.y = T.y0 + Math.sin(Math.min(1, T.t / 1.1) * Math.PI * 0.55) * 2.2;
  if (Math.random() < 0.5) w.burst.emit(b.x + 0.3, b.y + 0.5, 0.1, 1, { color: 0x1c2229, speed: 0.6, life: 0.6, gravity: 0 });
}

// ---------------- Seçim odası: geniş kadraj + ışıkta durma (A) ----------------
function choiceRoom(w, game) {
  const f = w.flags;
  f.wideK = 0; f.beamT = 0;
  w.updaters.push((dt, ww) => {
    const b = ww.boy, cam = ww.camera; if (!b || f.ending) return;
    // seçim odasına girince kadraj genişler: ışık, anne, kule ve kırmızı ışıklı kol birlikte görünsün
    const tgt = f.held && !ww.cutscene ? ss(55, 60, (ww.controlled || b).x) : 0;
    const prev = f.wideK;
    f.wideK += (tgt - f.wideK) * Math.min(1, dt * 1.4);
    if (f.wideK > 0.001 || prev > 0.001) { cam.distTarget = 9.5 + 3.6 * f.wideK; cam.offset.y = 1.25 + 2.0 * f.wideK; cam.offset.x = 2.6 * f.wideK * ss(76, 72, (ww.controlled || b).x); }
    // A: ışığın içinde durmak (yürüyüp geçmek değil). Işık durdukça büyür; çıkınca söner
    if (ww.cutscene) return;
    const inB = !b.dead && ww.controlled === b && b.onGround && Math.abs(b.x - BEAM_X) < 0.45;
    const still = inB && Math.abs(b.vx) < 0.5;
    f.beamT = inB ? f.beamT + dt * (still ? 1 : 0.2) : Math.max(0, f.beamT - dt * 2.5);
    const k = Math.min(1, f.beamT / BEAM_HOLD);
    f.beam.intensity = 120 * (1 + 1.4 * k * k);
    if (still && f.beamT > 0.6 && !f._beamCue) { f._beamCue = true; ww.audio.sfx('heartbeat_single', { x: b.x, y: 2, gain: 0.5 }); }
    if (!inB) f._beamCue = false;
    if (f.beamT >= BEAM_HOLD) endingA(ww, game);
  });
}

async function intro(w, game) {
  const boy = w.boy, f = w.flags;
  f.pulseOn = false;
  await game.director.run(async c => {
    // önce tehdit: emen beyaz ağız; havadaki toz ve koyu akıntı ona doğru çekiliyor
    boy.play('kneel', { loop: false, clamp: true, fade: 0 });
    f.demo = 0.65;
    c.camTo({ x: -5.2, y: 3.2, dist: 12, height: 0.4, fov: 38, k: 0.35, cut: true });
    c.sfx('whoosh', { x: -4, y: 2, gain: 0.6 });
    await c.wait(1.9);
    // emme yolu boyunca çocuğa kayar
    c.tween(f, 'demo', 0, 2.2);
    c.camTo({ x: 3, y: 1.4, dist: 6, height: 0.6, fov: 32, k: 1.1 });
    await c.wait(2.4);
    boy.play('idle', { fade: 0.8 });
    c.camTo({ x: 16, y: 3, dist: 16, height: 0.8, k: 0.5, fov: 38 });
    await c.wait(2.4);
  }, { letterbox: true });
  f.demo = 0;
  f.pulseOn = true; f.phase = 'calm'; f.t = 6;
  game.checkpoint(0);
}

// Baba: atkıyı görür, hatırlar, freni tutar; "git" der gibi bakar ve kuledeki kolu gösterir
async function fatherScene(w, game) {
  const f = w.flags, boy = w.boy, fa = f.father;
  if (f.held) return; f.held = true;
  game.checkpoint(1);
  // yakın çekimlerde kamera tarafından geçici yüz ışığı (beyaz salonun önünde yüzler kapkara siluet kalmasın)
  const faceL = w.light({ x: fa.x, y: 1.8, z: 1.4, point: true, kind: 'soft', color: 0xf1ead8, intensity: 0, range: 3.2, glow: false, volume: false, burnShadow: false });
  faceL.baseIntensity = 26;
  const face = (c, x, y, z, I) => { faceL.x = x; faceL.y = y; faceL.z = z; c.tween(faceL, 'intensity', I, 0.2); };
  await game.director.run(async c => {
    f.pulseOn = false;
    boy.face(1);
    c.camTo({ x: 47, y: 1.6, dist: 8, height: 0.4, k: 1.0, fov: 32 });
    await boy.walkTo(45.6, { speed: 1.0 });
    fa.face(-1);
    await c.wait(1.0);
    // yakın plan: babanın gözü atkıda
    fa.yawOffset = 0.7; // profilden çok kameraya dönük: yüzü okunsun
    face(c, fa.x - 0.6, 1.8, 0.6, 14);
    c.camTo({ x: fa.x - 0.2, y: 1.6, dist: 2.6, height: 0.05, fov: 28, k: 2, cut: true });
    fa.play('dumb', { fade: 0.3 });
    await c.wait(1.8);
    // atkı: babanın tarafından, atkı kadrajın ortasında
    face(c, boy.x + 0.9, 1.2, 0.9, 4);
    c.camTo({ x: boy.x + 0.13, y: 0.93, dist: 1.45, height: 0.04, yaw: 0.8, fov: 30, k: 2, cut: true });
    c.audio.music?.('lullaby', { degrade: 0.0, gain: 0.55, fade: 1.5 });
    await c.wait(2.2);
    face(c, fa.x - 0.6, 1.8, 0.6, 14);
    c.camTo({ x: fa.x - 0.3, y: 1.6, dist: 3.0, height: 0.05, fov: 28, k: 2, cut: true });
    fa.play('headache', { fade: 0.2 });
    c.sfx('gasp', { x: fa.x, y: 1.6 });
    c.tween(fa, '_dr', 0.25, 3);
    await c.wait(2.6);
    fa.play('stagger', { loop: false, fade: 0.2 });
    await c.wait(1.0);
    // makine yeniden emmeye başlar — baba freni tutar
    c.tween(faceL, 'intensity', 0, 0.6); fa.yawOffset = 0;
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
    // babanın bakışı: git. Freni tek eliyle tutar, yüzünü çocuğa (kameraya) döner
    fa.play('idle', { fade: 0.35 }); c.tween(f, 'holdBrake', 1, 0.35);
    fa.yawOffset = -1.2;
    face(c, fa.x - 0.6, 1.95, 0.9, 8);
    c.camTo({ x: fa.x + 0.05, y: 1.85, dist: 2.7, height: 0.0, fov: 30, k: 2, cut: true });
    await c.wait(1.9);
    // ...sonra başını ileriye, ışığın ve kolun olduğu yere çevirir
    fa.yawOffset = 0.1;
    await c.wait(1.0);
    c.tween(faceL, 'intensity', 0, 0.4);
    // yavaş kamera: ışıktan, annenin yanından, kırmızı ışıklı kola
    c.tween(f.rl, 'intensity', 12, 1.5);
    c.camTo({ x: BEAM_X - 1.5, y: 3.0, dist: 11, height: 0.3, fov: 34, k: 2, cut: true });
    await c.wait(0.9);
    c.camTo({ x: 70.2, y: 2.8, dist: 10, height: 0.3, fov: 34, k: 0.9 });
    await c.wait(1.7);
    c.camTo({ x: LEVER_X - 1.0, y: TOWER.h + 0.2, dist: 7.5, height: 0.1, fov: 32, k: 1.2 });
    c.sfx('heartbeat_single', { x: LEVER_X, y: TOWER.h, gain: 0.6 });
    await c.wait(2.8);
    c.tween(f.rl, 'intensity', 5, 2);
    fa.yawOffset = 0; c.tween(f, 'holdBrake', 0, 0.4);
    fa.play('push', { loop: true, fade: 0.4, timeScale: 0.3 });
    // çocuğa dön (oynanış kadrajı, sert kesme: uzun kayma olmasın)
    c.camTo({ x: boy.x + 0.3, y: boy.y + 1.25, dist: 9.5, height: 0.7, fov: 32, k: 3, cut: true });
    await c.wait(0.3);
  }, { letterbox: true });
  faceL.on = false;
  w.noShadow = false;
  game.checkpoint(2);
  // baba zorlanıyor: buhar ve titreme
  w.updaters.push((dt, ww) => { if (Math.random() < dt * 0.16) ww.audio.sfx('steam_burst', { x: 49, y: 2, gain: 0.2 }); });
}

// ================= SON A: ışıkta dur =================
async function endingA(w, game) {
  const f = w.flags, boy = w.boy, M = f.mother;
  if (f.ending) return; f.ending = 'A';
  if (w.shadow) game.shadowReturned();
  game.save.ending = 'A'; game.persist();
  await game.director.run(async c => {
    await c.brake(0.3); // koşarken başlarsa tek karede durmasın (çoğunlukla zaten durmaktadır)
    c.camTo({ x: BEAM_X, y: 2.2, dist: 7, height: 0.4, k: 1.0, fov: 32 });
    boy.play('look', { fade: 0.5 });
    await c.wait(1.2);
    c.audio.silence?.(1.6);
    await c.wait(1.4);
    // gölge yukarı çekilir: ayaklarının dibinden ışığa doğru süzülen ince, koyu duman (siyah konfeti değil)
    c.sfx('shadow_tear', { x: BEAM_X, y: 1 }); c.stinger('reveal');
    let st = 0; const smoke = (dt) => { st += dt; if (st > 2.6) return w.updaters.splice(w.updaters.indexOf(smoke), 1);
      if (Math.random() < dt * 26) w.burst.emit(BEAM_X + (Math.random() - 0.5) * 0.35, 0.15 + Math.random() * 0.4 + st * 0.5, -0.1, 1, { color: 0x24272d, speed: 0.15, up: 1.6, life: 1.6, gravity: 0.8, spread: 0.3 }); };
    w.updaters.push(smoke);
    c.tween(boy, '_dr', 0.9, 2.5);
    boy.play('kneel', { loop: false, clamp: true, fade: 0.3 });
    c.tween(f.beam, 'intensity', 520, 2.5);
    c.audio.music?.('final', { gain: 0.6, fade: 2 });
    await c.wait(2.6);
    // anne serbest: yumuşakça saydamlaşıp ışığa karışır (atkı gövdeyle birlikte söner)
    // kadraj: anne sağ üçte birde, ışığa (sola) bakar; kule kadraj dışında (19.5:9'da bile). Arkasında kenarsız,
    // radyal düşüşlü soğuk ışık (düz, sert kenarlı levha değil); yakın sis katmanı zeminle kesişip çizgi çizmesin diye inceltilir
    c.camTo({ x: 68.5, y: 1.6, dist: 5.6, height: 0.2, fov: 30, k: 2, cut: true });
    M.face(-1); M.yawOffset = -0.6;
    boy.holder.visible = false; // ışıkta diz çökmüş çocuk bu kesmede kadraj kenarında yarım kalmasın
    const fogNear = w._fogFollow?.[0]?.material.uniforms?.opacity, fog0 = fogNear?.value;
    if (fogNear) fogNear.value = 0.06;
    const bd = new THREE.Group();
    glowLayer(bd, 69, 4, -5.4, 36, 24, { cx: 69.5, cy: 2.3, rx: 5.2, ry: 3.8, gain: 0.75, core: 0.7, flow: -0.06, wisp: 0.3, fadeH: 0.4, color: 0xd8e2ee });
    glowLayer(bd, 69, 0.03, -2.5, 28, 14, { cx: 69.6, cy: -3.8, rx: 5.5, ry: 3.6, gain: 0.55, core: 0.6, flow: -0.05, floorFade: 0, wisp: 0.2, color: 0xcdd8e6 }, { floor: true, order: 4 });
    w.scene.add(bd);
    for (const m of bd.mats) { m.uniforms.gain.value = m.userData.gain0 * 0.6; c.tween(m.uniforms.gain, 'value', m.userData.gain0, 4); }
    c.tween(M, 'fade', 1, 4.2);
    await c.wait(3.8);
    c.tween(c.post, 'flash', 1, 2.2);
    await c.wait(2.4);
    // ---- gri çocuk, kuyrukta (baba kuyrukta değil: o çekirdekte freni tutuyor) ----
    toSet(w, game, TOWN + 4, 0);
    bd.visible = false; if (fogNear) fogNear.value = fog0; boy.holder.visible = true;
    if (f.townFather) { w.remove(f.townFather); f.townFather = null; }
    c.post.flash = 0; c.post.fade = 1; c.tween(c.post, 'fade', 0, 1.6);
    boy.setDrain(0.85); boy.face(1);
    f.townSet.forEach(k => { k.walkTo(k.x + 14, { speed: 0.6, anim: 'shuffle' }); });
    boy.walkTo(TOWN + 18, { speed: 0.6, anim: 'walk', timeScale: 0.7 });
    c.camTo({ x: TOWN + 8, y: 1.4, dist: 10, height: 0.5, fov: 34, k: 2, cut: true });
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
    c.sfx('lever', { x: LEVER_X, y: TOWER.h });
    c.camTo({ x: BEAM_X + 2, y: 3.4, dist: 14, height: 0.4, k: 1.0, fov: 38 });
    await c.wait(0.8);
    if (w.shadow) game.shadowReturned();
    c.sfx('core_crack', { x: BEAM_X, y: 8 }); c.shake(0.5, 2);
    await c.wait(1.2);
    c.sfx('core_shatter', { x: BEAM_X, y: 8 });
    c.stinger('release');
    // makine söner: ışıklar, kulenin ve arka bloğun iç parıltısı birlikte kararır (sahne tümden simsiyah olmaz)
    c.tween(f.beam, 'intensity', 0, 1.2); f.beam.pulse = 0;
    for (const L of w.lights) if (L !== f.beam && L.kind === 'soft' && L.x < 100) c.tween(L, 'intensity', 0, 2.5);
    for (const m of [f.tower.mesh?.material, f.backBlock?.material]) if (m?.emissive) c.tween(m, 'emissiveIntensity', 0.04, 2.5);
    f.envI = { h: w.hemi.intensity, m: w.moon.intensity };
    c.tween(w.hemi, 'intensity', 0.45, 3); c.tween(w.moon, 'intensity', 0.3, 3);
    const dark = new THREE.Color(0x2e3644);
    f.envI.p = c.post.exposure;
    c.tween(c.post, 'exposure', 0.95, 3.5); c.tween(w.fill, 'intensity', 1.0, 3);
    f.darkFn = (dt, ww) => {
      const k = Math.min(1, dt * 0.8); ww.scene.fog?.color.lerp(dark, k); if (ww.scene.background?.isColor) ww.scene.background.lerp(dark, k);
      for (const m of f.maw.mats) m.uniforms.color.value.lerp(dark, k);
      if (!f.fogMats) { f.fogMats = []; ww.scene.traverse(o => { const u = o.material?.uniforms; if (u?.color && u.speed && u.scale) f.fogMats.push(u.color.value); }); }
      for (const col of f.fogMats) col.lerp(dark, k);
    };
    w.updaters.push(f.darkFn);
    w.audio.setAmbience?.('silence', 3);
    await c.wait(2.4);
    // gölgeler yağar (insanlara dönen gölgeler)
    const rain = (dt, ww) => { if (Math.random() < dt * 90) ww.burst.emit(BEAM_X - 12 + Math.random() * 24, 9 + Math.random() * 3, -1 + Math.random() * 2, 1, { color: 0x0c0d10, speed: 0.3, up: -1, life: 3, gravity: -2 }); };
    w.updaters.push(rain); f.rainFn = rain;
    c.audio.music?.('final', { gain: 0.55, fade: 3 });
    // anne gelir, çocuğa sarılır, gider. Arkalarında açık, soğuk bir duvar halesi (mürekkep anne okunur siluet),
    // önden sıcak ana ışık, arkadan kenar ışığı; görünür parıltı yok
    const hx = boy.x + 0.3;
    // hale merkezi yukarıda: duvarın zemine değdiği yerde zaten sönmüş olur (pencere gibi sert alt kenar oluşmaz);
    // zeminde de aynı soğuk ışığın yumuşak bir havuzu ikiliyi arkadan çerçeveler
    f.hugHalo = halo(w, hx, 3.6, -8.3, 16, 12, 0x8aa0bf, 0, { additive: false });
    f.hugPool = halo(w, hx + 0.2, 0.02, -3.2, 9, 7, 0x8aa0bf, 0, { additive: true });
    f.hugPool.rotation.x = -Math.PI / 2;
    c.tween(f.hugHalo.material, 'opacity', 0.6, 3); c.tween(f.hugPool.material, 'opacity', 0.16, 3);
    f.hugL = w.light({ x: boy.x - 0.9, y: boy.y + 1.7, z: 1.6, point: true, kind: 'soft', color: 0xffb468, intensity: 0, range: 6, volume: false, glow: false, burnShadow: false });
    f.hugRim = w.light({ x: boy.x + 0.6, y: boy.y + 2.4, z: -1.4, point: true, kind: 'soft', color: 0xc9d6ee, intensity: 0, range: 4.5, volume: false, glow: false, burnShadow: false });
    f.hugL.baseIntensity = 9; f.hugRim.baseIntensity = 7;
    c.tween(f.hugL, 'intensity', 9, 2.5); c.tween(f.hugRim, 'intensity', 7, 2.5);
    c.camTo({ x: boy.x + 0.35, y: boy.y + 0.95, dist: 5.2, height: 0.15, k: 0.8, fov: 30 }); // ikisi de kadrajda, ayaklar kesilmesin
    c.tween(M, 'fade', 0, 2);
    c.tween(M, 'z', -0.12, 2.6);
    await M.walkTo(boy.x + 0.46, { speed: 0.8 });
    M.face(-1); M.kneelHold(0.6);
    boy.face(1); boy.play('look', { fade: 0.3 });
    // sarılma: annenin kolları çocuğun sırtında, çocuğun kolları annenin boynunda (temas eden poz)
    f.hug = 0; c.tween(f, 'hug', 1, 1.1);
    const hugFn = () => {
      const k = f.hug; if (k <= 0.001) return;
      M.reachHand('Left', boy.x - 0.04, boy.y + 0.82, boy.z - 0.12, k); M.reachHand('Right', boy.x - 0.04, boy.y + 0.82, boy.z + 0.12, k);
      boy.reachHand('Left', M.x - 0.06, M.y + 1.05, M.z - 0.1, k * 0.9); boy.reachHand('Right', M.x - 0.06, M.y + 1.05, M.z + 0.1, k * 0.9);
    };
    w.updaters.push(hugFn);
    c.camTo({ x: boy.x + 0.3, y: boy.y + 0.9, dist: 3.6, height: 0.1, k: 0.5, fov: 30 });
    await c.wait(1.6);
    c.sfx('sob', { x: boy.x, y: 1, gain: 0.6 });
    await c.wait(1.6);
    c.tween(f, 'hug', 0, 1.6);
    c.tween(M, 'fade', 1, 3.5);
    await c.wait(3.8);
    w.updaters.splice(w.updaters.indexOf(hugFn), 1);
    await c.fade(1, 1.6);
    w.updaters.splice(w.updaters.indexOf(rain), 1);
    // ---- kasaba uyanır: renk geri gelir, şafak ışığı, insanlar kıpırdanır ----
    toSet(w, game, TOWN + 12, 0);
    f.hugHalo.visible = false; f.hugPool.visible = false;
    dawn(w, game, c);
    c.tween(c.post, 'fade', 0, 1.6);
    boy.setDrain(0); boy.face(1);
    c.camTo({ x: TOWN + 7, y: 1.6, dist: 12, height: 0.5, fov: 36, k: 2, cut: true });
    w.audio.setAmbience?.('town', 2); w.audio.setSpace?.('street', 1.5);
    // giysilere renk döner (gri kil manken değil): her kişiye kendi kumaş tonu
    const tints = [0xc08060, 0x6f88c0, 0x9a9a5a, 0xb06058, 0x8a74a8, 0x5e9a8e, 0xc8a060, 0x9a7a62, 0x6a84aa];
    for (const [i, k] of f.townSet.entries()) for (const e of k._mats || []) e.c.lerp(new THREE.Color(tints[i % tints.length]), 0.8);
    for (const [i, k] of f.townSet.entries()) {
      after(w, 0.6 + i * 0.35, () => {
        w.tween(k, '_dr', 0.0, 2.5);
        k.play(i % 3 === 0 ? 'stagger' : 'look', { loop: false, clamp: i % 3 !== 0, fade: 0.4 });
        if (i % 2) w.audio.sfx('sob', { x: k.x, y: 1.5, gain: 0.35 });
        // küçük canlanmalar: başını kaldırıp çevresine bakar, bir adım atar, yanındakine döner
        after(w, 1.6 + (i % 4) * 0.3, () => { k.yawOffset = [-0.7, 0.5, -0.3, 0.8, -1.0][i % 5]; k.play('idle', { fade: 0.6, timeScale: 1 }); });
        if (i % 3 === 1) after(w, 2.4, () => k.walkTo(k.x + (i % 2 ? 0.6 : -0.5), { speed: 0.7, anim: 'walk' }));
        if (i === 4) after(w, 3.0, () => { k.face(-1); k.yawOffset = 0.3; });
      });
    }
    await c.wait(4.4);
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

// B sonu kasaba: gece biter, sıcak şafak ışığı; renk insanlara geri döner (gri kuyruk A'da kalır)
function dawn(w, game, c) {
  const f = w.flags, post = game.renderer.post;
  w.scene.fog?.color.set(0x6d6a66); if (w.scene.background?.isColor) w.scene.background.set(0x9a8f84);
  w.hemi.color.set(0xf2e2cc); w.hemi.groundColor.set(0x3a342c);
  w.moon.color.set(0xffd2a0); w.moon.intensity = 0.6; c.tween(w.moon, 'intensity', 1.9, 4);
  w.hemi.intensity = 0.7; c.tween(w.hemi, 'intensity', 1.15, 4);
  post.desat = 0.6; c.tween(post, 'desat', 0.08, 5);
  post.warmth = 0; c.tween(post, 'warmth', 0.18, 5);
  post.exposure = 1.05;
  f.townLamp.intensity = 30;
  f.dawnL = w.light({ x: TOWN + 6, y: 6, z: 2.5, dir: -Math.PI / 2 - 0.35, angle: 0.9, range: 16, kind: 'soft', color: 0xffcf9a, intensity: 0, volume: false, glow: false });
  f.dawnL.baseIntensity = 45; c.tween(f.dawnL, 'intensity', 45, 3);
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
  // ev: oda kadrajdan geniş (kenarlarda dışarısı görünmesin), yan duvarlar koyu
  const back = -2.2;
  room(w, HOME - 8, HOME + 9, { h: 3.2, wall: 'plaster', wallColor: '#4a4439', windows: [{ x: HOME + 4.2, y: 1.05, w: 1.0, h: 1.1 }] });
  for (const x of [HOME - 8, HOME + 9]) w.deco(x, 1.6, -0.6, 0.3, 3.4, 3.4, { color: '#15130f', castShadow: false });
  // pencere: düz beyaz değil, lacivert gece; uzak çatılar, ay ışığı, perde
  nightWindow(w, HOME + 4.2, 1.05, 1.0, 1.1, back);
  w.prop('table', HOME + 1.2, 0, -0.85, { height: 0.78 });
  w.prop('candle', HOME + 1.25, 0.78, -0.75, { height: 0.22 });
  f.bed = { x: HOME - 1.35, z: -1.3, top: 0.47 };
  w.prop('bed', f.bed.x, 0, f.bed.z, { height: 0.75 });
  // mum: kısık, duvardan uzak nokta ışık + duvarda yumuşak sıcak hale + küçük alev parıltısı (mum ve masa patlamasın)
  f.homeFlame = w.light({ x: HOME + 1.25, y: 1.22, z: -0.55, kind: 'soft', point: true, color: 0xffa24a, intensity: 9, range: 6.5, flicker: 0.2, glow: false, volume: false });
  f.homeHalo = halo(w, HOME + 1.2, 1.4, back + 0.14, 5.2, 4.0, 0xff9a48, 0.07);
  f.flameGlow = halo(w, HOME + 1.25, 1.03, -0.7, 0.28, 0.36, 0xffc070, 0.8, { order: 12 });
  w.updaters.push((dt, ww) => { const L = f.homeFlame, k = L.on ? L.level : 0; f.homeHalo.material.opacity = 0.07 * k; f.flameGlow.material.opacity = 0.8 * k; f.flameGlow.scale.y = 1 + Math.sin(ww.time * 9) * 0.06; });
  f.winL = w.light({ x: HOME + 4.2, y: 1.6, z: -1.4, kind: 'soft', point: true, color: 0x6f8fc8, intensity: 1.6, range: 3.5, glow: false, volume: false });
}

function nightWindow(w, x, y, ww, hh, back) {
  const tex = canvasTex(w, 'night', [256, 256], (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0d1830'); gr.addColorStop(0.6, '#1c2d4c'); gr.addColorStop(1, '#2a3a58');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const mg = g.createRadialGradient(W * 0.72, H * 0.26, 0, W * 0.72, H * 0.26, W * 0.3); mg.addColorStop(0, 'rgba(220,230,255,0.9)'); mg.addColorStop(0.12, 'rgba(200,215,245,0.5)'); mg.addColorStop(1, 'rgba(120,150,210,0)');
    g.fillStyle = mg; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e8eeff'; g.beginPath(); g.arc(W * 0.72, H * 0.26, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(230,235,255,0.8)'; for (let i = 0; i < 26; i++) g.fillRect(Math.random() * W, Math.random() * H * 0.55, 1.5, 1.5);
    g.fillStyle = '#080b12'; g.beginPath(); g.moveTo(0, H);
    const roofs = [[0, 0.74], [0.18, 0.74], [0.18, 0.66], [0.3, 0.58], [0.42, 0.66], [0.42, 0.78], [0.6, 0.78], [0.6, 0.7], [0.66, 0.7], [0.66, 0.62], [0.7, 0.62], [0.7, 0.7], [0.86, 0.7], [0.92, 0.64], [1, 0.72], [1, 1]];
    for (const [px, py] of roofs) g.lineTo(px * W, py * H); g.fill();
    g.fillStyle = 'rgba(255,190,110,0.85)'; g.fillRect(W * 0.24, H * 0.7, 6, 8); g.fillRect(W * 0.5, H * 0.82, 5, 7);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ww + 0.6, hh + 0.6), new THREE.MeshBasicMaterial({ map: tex, color: 0x8f9cb8, fog: false }));
  m.position.set(x, y + hh / 2, back - 0.35); w.scene.add(m);
  // perde: bir yanda toplanmış koyu kumaş
  const cur = new THREE.MeshStandardMaterial({ color: 0x3a2220, roughness: 1 });
  w.deco(x - ww / 2 - 0.12, y + hh / 2 + 0.1, back + 0.22, 0.26, hh + 0.5, 0.08, { material: cur, castShadow: false });
  w.deco(x, y + hh + 0.26, back + 0.24, ww + 0.5, 0.05, 0.05, { color: '#2a1d14', castShadow: false });
}

// Aktörleri bir sete taşı (kamera anında)
function toSet(w, game, x, y) {
  const boy = w.boy, f = w.flags;
  boy.x = x; boy.y = y; boy.vx = 0; boy.yawOffset = 0; boy.frozen = false; boy.play('idle', { fade: 0 });
  w.noShadow = true;
  for (const L of w.lights) if (L === f.beam || L === f.mawL || L === f.hugL || L === f.hugRim || L === f.rl) L.on = false;
  f.pulseOn = false; f.windLoop?.setGain(0, 0.5);
  f.wideK = 0; w.camera.distTarget = 9.5; w.camera.offset.y = 1.25; w.camera.offset.x = 0;
  const e = f.envI; if (e) { w.hemi.intensity = e.h * 0.8; w.moon.intensity = e.m * 0.8; if (e.p) game.renderer.post.exposure = e.p * 0.95; w.fill.intensity = 2.0; }
  if (f.darkFn) { const i = w.updaters.indexOf(f.darkFn); if (i >= 0) w.updaters.splice(i, 1); w.scene.fog?.color.set(0x2a2e34); if (w.scene.background?.isColor) w.scene.background.set(0x101214); }
  game.cam.bounds = { minX: -1e9, maxX: 1e9, minY: -1e9, maxY: 1e9 };
  game.cam.snap?.();
}

// Ev: kardeş (yatağında), mum, duvardaki gölgeler
async function homeScene(w, game, kind) {
  const f = w.flags, boy = w.boy;
  await game.director.run(async c => {
    w.audio.setAmbience?.('home', 1.5); w.audio.setSpace?.('room', 1);
    // ev gece: arka plan ve sis koyu (oda kenarlarında açık gri boşluk görünmesin), renk biraz geri gelir
    w.scene.fog?.color.set(0x110f0c); if (w.scene.background?.isColor) w.scene.background.set(0x0b0a09);
    if (w.scene.fog) w.scene.fog.density = 0.02;
    c.post.exposure = 1.3; c.post.contrast = 1.06; c.post.desat = kind === 'B' ? 0.2 : 0.42; c.post.warmth = kind === 'B' ? 0.12 : 0.04;
    w.hemi.intensity = 0.6; w.hemi.color.set(0x8c90a0); w.moon.intensity = 0.25; w.fill.intensity = 0.9;
    const B = f.bed;
    const sis = kind === 'A'
      ? w.add(new Sister(B.x - 0.05, B.top, { facing: 1, anim: 'lie', scarf: false }))
      : w.add(new Sister(HOME + 0.3, 0, { facing: 1, anim: 'sit', scarf: false }));
    if (kind === 'A') sis.z = B.z + 0.08;
    const sShadow = w.add(new WallShadow(sis, { z: WALLZ + 0.02, lightX: HOME + 1.25, lightY: 1.0, spread: 0.45 }));
    if (kind === 'A') {
      // çocuk yok. kardeş yatağında uyanır, tek başına gölge oyunu oynar
      c.camTo({ x: HOME - 0.1, y: 1.35, dist: 6.2, height: 0.3, fov: 32, k: 2, cut: true });
      boy.script = null; boy.x = HOME + 200; boy.y = 0; boy.vx = boy.vy = 0; boy.frozen = true; boy.holder.visible = false; w.audio.breath?.('none'); // zeminsiz yere düşüp "ölmesin"
      sis.play('wake', { loop: false, clamp: true, fade: 0 });
      c.tween(c.post, 'fade', 0, 2.2);
      await c.wait(3.2);
      sis.play('sit', { fade: 0.6 });
      await c.wait(1.2);
      // elleri kalkar: duvarda tavşan
      f.sisHands = 0; c.tween(f, 'sisHands', 1, 0.8);
      const handsFn = () => { const k = f.sisHands; if (k > 0.001) { sis.reachHand('Left', sis.x + 0.32, sis.y + 0.78, sis.z + 0.2, k); sis.reachHand('Right', sis.x + 0.36, sis.y + 0.74, sis.z + 0.26, k); } };
      w.updaters.push(handsFn);
      const rabbit = makePuppet('rabbit', { scale: 0.8 }); rabbit.position.set(HOME - 0.25, 1.85, WALLZ + 0.03); w.scene.add(rabbit);
      c.sfx('sister_giggle', { x: HOME, y: 1, gain: 0.9 });
      c.audio.music?.('lullaby', { degrade: 0.0, gain: 0.45, fade: 2 });
      c.camTo({ x: HOME + 0.1, y: 1.6, dist: 4.6, height: 0.1, k: 0.4, fov: 30 });
      await c.wait(3.4);
      // ikinci bir el gölgesi — kimin?
      const hand = makePuppet('hand', { scale: 0.75 }); hand.position.set(HOME + 1.0, 1.6, WALLZ + 0.03); hand.rotation.z = 0.25;
      hand.userData.mat.userData.u.dissolve.value = 1; w.scene.add(hand);
      c.audio.silence?.(3);
      c.tween(hand.userData.mat.userData.u.dissolve, 'value', 0, 2.5);
      await c.wait(3.0);
      c.tween(hand.position, 'x', HOME + 0.45, 2.5);
      await c.wait(2.6);
      c.stinger('dread');
    } else {
      // üç kişi, dört gölge
      c.camTo({ x: HOME + 0.6, y: 1.4, dist: 6.3, height: 0.3, fov: 32, k: 2, cut: true });
      boy.script = null; boy.x = HOME + 2.2; boy.y = 0; boy.face(-1); boy.holder.visible = true; boy.setDrain(0);
      w.add(new WallShadow(boy, { z: WALLZ + 0.025, lightX: HOME + 1.25, lightY: 1.0, spread: 0.45 }));
      const fa = w.add(new Worker(HOME - 0.55, 0, { facing: 1, father: true })); fa.setDrain(0); fa.kneelHold(0);
      w.add(new WallShadow(fa, { z: WALLZ + 0.02, lightX: HOME + 1.25, lightY: 1.0, spread: 0.45 }));
      // dördüncü: kimsenin olmayan gölge (tek katmanlı düz siluet; çözülerek belirir)
      const ghost = w.add(new MotherShade(HOME + 0.8, 0, { z: -3.5, height: 1.9, facing: 1 }));
      ghost.holder.visible = false; ghost.fade = 1;
      const gShadow = w.add(new WallShadow(ghost, { z: WALLZ + 0.02, lightX: HOME + 1.25, lightY: 1.0, spread: 0.1, opacity: 0.8 }));
      ghost.holder.visible = true; // WallShadow kaynağı görünür saysın; annenin kendisi fade=1 ile çizilmez (duvarın arkasında)
      const gu = gShadow.mat.userData.u; gu.dissolve.value = 1;
      c.tween(c.post, 'fade', 0, 2.2);
      c.audio.music?.('lullaby', { degrade: 0.0, gain: 0.45, fade: 2 });
      await c.wait(3.2);
      c.sfx('sister_giggle', { x: HOME, y: 1, gain: 0.8 });
      c.camTo({ x: HOME + 0.7, y: 1.45, dist: 6.0, height: 0.1, k: 0.3, fov: 32 });
      await c.wait(2.4);
      c.tween(gu.dissolve, 'value', 0, 3.5);
      await c.wait(4.0);
      c.audio.silence?.(2);
      await c.wait(1.6);
    }
    await c.fade(1, 2.5);
    await c.wait(0.6);
    // altı parça toplandıysa: tam fotoğraf (yanık fotoğrafın yanmamış hâli)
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
