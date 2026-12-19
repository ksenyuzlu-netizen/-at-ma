// Oyun dünyası: sahne, ortam, katılar, varlıklar, ışık kaynakları, tetikleyiciler, kontrol noktaları.
import * as THREE from 'three';
import { Solid, segmentBlocked, overlap } from '../engine/physics.js';
import { makeTexture, gradientTexture, sharedTextures } from '../engine/textures.js';
import { pbrMaterial, worldUV, pbrTile, hasPBR } from '../engine/pbr.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { instance, image } from '../engine/assets.js';
import { makeLightCone, makeShaft, makeFogLayer, Particles, Burst, shared, flashlightCookie, softCookie } from '../engine/fx.js';
import { BreathVapor } from '../entities/breathing.js';

const SPOT_POOL = 4, POINT_POOL = 4, SPOT_SHADOWS = 2;
const LONG_RANGE = 16, REF_D = 4; // uzun menzilli ışık eşiği ve zemin lekesinin telafi edildiği başvuru mesafesi (m)
const ignored = (L, s) => !!L.ignoreSolid && (s === L.ignoreSolid || (Array.isArray(L.ignoreSolid) && L.ignoreSolid.includes(s)));

// Doku tekrarını kır: dünya konumuna bağlı geniş ölçekli ton değişimi + dokunun döndürülmüş ikinci örneği
function macroVariation(sh) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMacroW;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMacroW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vMacroW;
float mHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mHash(i), mHash(i + vec2(1.0, 0.0)), f.x), mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0, 1.0)), f.x), f.y); }`)
    .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D(map, vMapUv);
  vec2 mq = vMapUv * 0.43 + vec2(0.31, 0.57); mq = vec2(mq.x * 0.8 - mq.y * 0.6, mq.x * 0.6 + mq.y * 0.8);
  vec2 mw = vMacroW.xz + vec2(vMacroW.y * 0.6, vMacroW.y * 0.3);
  float mn = mNoise(mw * 0.21) * 0.65 + mNoise(mw * 0.53 + 7.0) * 0.35;
  sampledDiffuseColor = mix(sampledDiffuseColor, texture2D(map, mq), 0.3 + 0.4 * smoothstep(0.3, 0.7, mn));
  sampledDiffuseColor.rgb *= 0.8 + 0.34 * mNoise(mw * 0.06 + 13.0);
  diffuseColor *= sampledDiffuseColor;
#endif`);
}

// PBR dokular için: desen bozulmasın (normal haritası ile uyumlu kalsın), yalnızca geniş ölçekli ton,
// leke ve duvarlarda yağmur izi gibi dikey kirlenme
function macroPBR(sh) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMacroW;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMacroW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vMacroW;
float mHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mHash(i), mHash(i + vec2(1.0, 0.0)), f.x), mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0, 1.0)), f.x), f.y); }`)
    .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D(map, vMapUv);
  // fotoğraf dokularındaki koyu lekeleri yumuşat (leopar deseni olmasın): ayrıntı kalır, kontrast düşer
  sampledDiffuseColor.rgb = mix(texture2D(map, vMapUv, 7.0).rgb, sampledDiffuseColor.rgb, 0.62);
  vec2 mw = vMacroW.xz + vec2(vMacroW.y * 0.6, vMacroW.y * 0.3);
  float tone = 0.8 + 0.36 * mNoise(mw * 0.06 + 13.0);
  float blot = mNoise(mw * 0.33) * 0.6 + mNoise(mw * 1.07 + 3.0) * 0.4;
  float streak = mNoise(vec2((vMacroW.x + vMacroW.z) * 1.9, vMacroW.y * 0.11));
  sampledDiffuseColor.rgb *= tone * (0.93 + 0.1 * blot) * (0.92 + 0.1 * streak);
  diffuseColor *= sampledDiffuseColor;
#endif`);
}

// Kenarları hafifçe yuvarlatılmış kutu: köşeler ışığı yakalar, "dijital küp" hissi kalkar
function boxGeo(w, h, d, round, bevel) {
  const r = Math.min(bevel ?? 0.035, w * 0.2, h * 0.2, d * 0.2);
  if (!round || r < 0.006) return new THREE.BoxGeometry(w, h, d);
  return new RoundedBoxGeometry(w, h, d, 2, r);
}

export class World {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.solids = [];
    this.entities = [];
    this.lights = [];       // oynanış ışık kaynakları
    this.triggers = [];
    this.tweens = [];
    this.particles = [];
    this.updaters = [];     // seviyeye özel her kare fonksiyonları
    this.covers = [];
    this.waters = [];
    this.ladders = [];
    this.surfaces = [];     // {x0,x1,y,mat} adım sesi için katı dışı yüzeyler
    this.time = 0;
    this.timeScale = 1;
    this.boy = null; this.shadow = null; this.controlled = null;
    this.flags = {};
    this._buildLights();
    this.burst = new Burst(this.scene, 400);
  }

  get audio() { return this.game.audio; }
  get input() { return this.game.input; }
  get camera() { return this.game.cam; }
  get post() { return this.game.renderer.post; }

  // ---------------- Ortam ----------------
  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0x8090a8, 0x101418, 0.6);
    this.scene.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0xb8c8e8, 1.2);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(1024, 1024);
    const sc = this.moon.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 12; sc.bottom = -8; sc.near = 1; sc.far = 80;
    this.moon.shadow.bias = -0.0008; this.moon.shadow.normalBias = 0.03;
    this.moonDir = new THREE.Vector3(-0.4, 1, 0.55).normalize();
    this.scene.add(this.moon, this.moon.target);
    // karakter dolgu ışığı: kameraya yakın, odağı izler (ışık sayısı sabit)
    this.fill = new THREE.PointLight(0x9aa8c8, 0, 14, 1.2); this.scene.add(this.fill);
    this.spots = []; this.points = [];
    for (let i = 0; i < SPOT_POOL; i++) {
      const s = new THREE.SpotLight(0xffffff, 0, 12, 0.4, 0.5, 1.6);
      // en yakın iki spot gerçek gölge düşürür + fener deseni (ışık duvarı geçmez, çocuğun gölgesi duvara düşer).
      // Program değişip shader yeniden derlenmesin diye bu ayar hep sabit kalır.
      s.map = flashlightCookie(); s.penumbra = 0.3; // hepsi aynı görünür: yuva değişince ışığın deseni/şiddeti zıplamaz
      if (i < SPOT_SHADOWS) {
        s.castShadow = true;
        // mobilde 512: isMobile açıkça oyundan okunur (çıplak `game` sayfadaki <div id=game> öğesine çözülüyordu)
        const mob = !!this.game?.renderer?.isMobile; s.shadow.mapSize.set(mob ? 512 : 1024, mob ? 512 : 1024);
        s.shadow.bias = -0.0006; s.shadow.normalBias = 0.035; s.shadow.camera.near = 0.15;
      } else s.castShadow = false;
      this.scene.add(s, s.target); this.spots.push(s);
    }
    for (let i = 0; i < POINT_POOL; i++) {
      const p = new THREE.PointLight(0xffaa55, 0, 8, 1.8); this.scene.add(p); this.points.push(p);
    }
  }

  setEnv(env) {
    this.env = env;
    const s = this.scene;
    s.fog = new THREE.FogExp2(new THREE.Color(env.fog ?? 0x1a2028), env.fogDensity ?? 0.035);
    s.background = new THREE.Color(env.bg ?? env.fog ?? 0x0a0d12);
    this.hemi.color.set(env.sky ?? 0x8090a8); this.hemi.groundColor.set(env.ground ?? 0x101418); this.hemi.intensity = env.hemi ?? 0.6;
    this.moon.color.set(env.moonColor ?? 0xb8c8e8); this.moon.intensity = env.moon ?? 1.2;
    if (env.moonDir) this.moonDir.set(...env.moonDir).normalize();
    this.fill.intensity = env.fill ?? 2.0; if (env.fillColor) this.fill.color.set(env.fillColor);
    if (env.sky_gradient) {
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(900, 160), new THREE.MeshBasicMaterial({ map: gradientTexture(env.sky_gradient), fog: false, depthWrite: false }));
      sky.position.set(0, 30, -120); sky.renderOrder = -10;
      this.sky = sky; s.add(sky);
    }
    const P = this.post, g = env.grade || {};
    P.exposure = g.exposure ?? 1.0; P.bloom = g.bloom ?? 0.55; P.desat = g.desat ?? 0.2; P.contrast = g.contrast ?? 1.05;
    P.lift.set(...(g.lift || [0.02, 0.025, 0.035])); P.gain.set(...(g.gain || [1, 1, 1])); P.tint.set(...(g.tint || [1, 1, 1])); P.warmth = g.warmth ?? 0;
    P.vignette = g.vignette ?? 0.55; P.grain = g.grain ?? 0.045;
    for (const [type, n, o] of env.particles || []) this.addParticles(type, n, o);
    if (env.coldBreath) this.vapor = new BreathVapor(this.scene, { wind: env.coldBreath.wind || 0 }); // soğukta nefes buharı
    for (const f of env.fogLayers || []) this.fogLayer(f);
    const a = this.audio;
    if (env.ambience) a.setAmbience(env.ambience, 3);
    if (env.space) a.setSpace(env.space);
    for (const [k, v] of Object.entries(env.ambParams || {})) a.setAmbienceParam(k, v);
  }

  addParticles(type, n, o = {}) {
    const q = this.game.renderer.isMobile ? 0.55 : 1;
    const p = new Particles(type, Math.floor(n * q), o);
    this.scene.add(p.points); this.particles.push(p); return p;
  }

  fogLayer(o) {
    // kamerayı izler (gürültü dünya koordinatında olduğu için sis kaymaz); kenarları yumuşak
    const m = makeFogLayer({ ...o, w: Math.max(o.w ?? 0, 120 + Math.abs(o.z ?? -6) * 3) }); m.position.set(o.x ?? 0, o.y ?? 2, o.z ?? -6); this.scene.add(m);
    if (o.follow !== false) (this._fogFollow ||= []).push(m);
    return m;
  }

  // ---------------- Yapı yardımcıları ----------------
  mat(kind, color, rep = [1, 1]) {
    if (hasPBR(kind)) {
      const m = pbrMaterial(kind, color, rep); m.onBeforeCompile = macroPBR; m.customProgramCacheKey = () => 'macroPBR';
      return m;
    }
    const tex = makeTexture(kind, { color }).clone();
    tex.needsUpdate = true; tex.repeat.set(rep[0], rep[1]);
    const m = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.95, metalness: kind === 'metal' ? 0.35 : 0.0 });
    if (kind !== 'wallpaper') { m.onBeforeCompile = macroVariation; m.customProgramCacheKey = () => 'macro'; }
    return m;
  }

  // Katı blok: oynanış kutusu + görsel kutu (z yönünde derinlik)
  block(x, y, w, h, o = {}) {
    const s = new Solid(x, y, w, h, o);
    this.solids.push(s);
    if (o.visual !== false) {
      const z0 = o.z0 ?? -(o.depth ?? 3), z1 = o.z1 ?? (o.front ?? 1.2);
      const d = z1 - z0;
      const kind = o.tex || ({ dirt: 'dirt', grass: 'dirt', wood: 'wood', metal: 'metal', grate: 'metal', concrete: 'concrete', snow: 'snow', carpet: 'wallpaper' }[s.mat] || 'concrete');
      const pbr = hasPBR(kind);
      let mm = this.mat(kind, o.color || '#4a4e54', pbr ? [1, 1] : [Math.max(1, w / 2), Math.max(1, h / 2)]);
      if (o.glow) { mm.emissive = new THREE.Color(o.glow); mm.emissiveMap = mm.map; mm.emissiveIntensity = (o.glowI ?? 0.5) * (pbr ? 0.55 : 1); } // arkadan aydınlanan yüzler simsiyah kalmasın
      let mesh;
      if (o.grate) {
        mesh = new THREE.Group();
        const barM = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.6, metalness: 0.6 });
        const n = Math.max(2, Math.round(w / 0.16));
        for (let i = 0; i <= n; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, 0.04), barM); b.position.set(x + (i / n) * w, y + h / 2, 0.2); b.castShadow = true; mesh.add(b); }
        for (const yy of [y + 0.05, y + h - 0.05]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.06), barM); b.position.set(x + w / 2, yy, 0.2); mesh.add(b); }
      } else {
        const pos = { x: x + w / 2, y: y + h / 2, z: (z0 + z1) / 2 };
        mesh = new THREE.Mesh(boxGeo(w, h, d, pbr, o.bevel), mm);
        if (pbr) worldUV(mesh.geometry, pbrTile(kind), pos);
        mesh.position.set(pos.x, pos.y, pos.z);
        mesh.castShadow = o.castShadow !== false; mesh.receiveShadow = true;
      }
      this.scene.add(mesh); s.mesh = mesh;
    }
    return s;
  }

  ground(x0, x1, y = 0, o = {}) {
    const o2 = { depth: 14, front: 2.5, ...o }, thick = o.thick ?? 6;
    const r = this.block(x0, y - thick, x1 - x0, thick, o2);
    // zeminin kameraya bakan kesit yüzü sahne dekoru gibi durmasın: üstten aşağı koyulaşan ön plan gölgesi
    if (o.visual !== false) {
      this._fgTex ||= (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d');
        const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.12, 'rgba(0,0,0,0.6)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.92)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
        g.fillStyle = gr; g.fillRect(0, 0, 4, 64); const t = new THREE.CanvasTexture(c); return t; })();
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, thick), new THREE.MeshBasicMaterial({ map: this._fgTex, transparent: true, depthWrite: false, fog: false }));
      m.position.set((x0 + x1) / 2, y - thick / 2 - 0.02, o2.front + 0.02); m.renderOrder = 4; this.scene.add(m);
    }
    return r;
  }

  // Görsel kutu (çarpışmasız)
  deco(x, y, z, w, h, d, o = {}) {
    const kind = o.tex || 'concrete', pbr = !o.material && hasPBR(kind) && !o.rep;
    let mm = o.material || this.mat(kind, o.color || '#3b3f44', pbr ? [1, 1] : (o.rep || [Math.max(1, w / 2), Math.max(1, h / 2)]));
    if (o.glow && !o.material) { mm.emissive = new THREE.Color(o.glow); mm.emissiveMap = mm.map; mm.emissiveIntensity = (o.glowI ?? 0.5) * (pbr ? 0.55 : 1); } // karanlıkta dümdüz siyah delik gibi görünmesin
    const m = new THREE.Mesh(boxGeo(w, h, d, pbr && !o.rotY && !o.rotZ, o.bevel), mm);
    if (pbr) worldUV(m.geometry, pbrTile(kind), (o.rotY || o.rotZ) ? { x: 0, y: 0, z: 0 } : { x, y, z });
    m.position.set(x, y, z); m.castShadow = o.castShadow ?? true; m.receiveShadow = true;
    if (o.rotY) m.rotation.y = o.rotY; if (o.rotZ) m.rotation.z = o.rotZ;
    this.scene.add(m); return m;
  }

  // Meshy modeli yerleştir
  prop(name, x, y, z, o = {}) {
    const p = instance(name, o);
    p.position.set(x, y, z);
    if (o.rotY != null) p.rotation.y = o.rotY;
    if (o.rotZ != null) p.rotation.z = o.rotZ;
    if (o.flip) p.scale.x = -1;
    if (o.castShadow === false) p.traverse(m => { if (m.isMesh) m.castShadow = false; });
    this.scene.add(p);
    if (o.solid) { const sz = p.userData.size; this.block(x - (o.solid.w ?? sz.x) / 2, y, o.solid.w ?? sz.x, o.solid.h ?? sz.y, { visual: false, mat: o.solid.mat || 'wood', ...o.solid }); }
    return p;
  }

  // Görsel (poster, fotoğraf, film karesi) düzlemi
  picture(name, x, y, z, w, h, o = {}) {
    const t = image(name);
    const m = new THREE.MeshStandardMaterial({ map: t, color: t ? 0xffffff : 0x777777, roughness: 0.9, emissive: o.emissive ? 0xffffff : 0x000000, emissiveMap: o.emissive ? t : null, emissiveIntensity: o.emissive || 0 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z); if (o.rotY) mesh.rotation.y = o.rotY; if (o.rotZ) mesh.rotation.z = o.rotZ;
    mesh.receiveShadow = true;
    this.scene.add(mesh); return mesh;
  }

  // Siluet arka plan katmanı (uzaktaki tepe/orman/şehir)
  silhouette(points, z, color, o = {}) {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], o.base ?? -20);
    for (const [x, y] of points) shape.lineTo(x, y);
    shape.lineTo(points[points.length - 1][0], o.base ?? -20);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, fog: o.fog ?? true }));
    m.position.z = z; this.scene.add(m); return m;
  }

  water(x0, x1, y, o = {}) {
    const w = { x0, x1, y, deep: o.deep || 0 };
    this.waters.push(w);
    // su: hafif şeffaf, gökyüzünü soluk yansıtan (sahte yansıma, Fresnel), ay ışığında yer yer parlayan, yağmur
    // halkalarıyla kıpırdayan yüzey; uzak kenarı sise karışır. Tek geçiş, dokusuz: telefonda ucuz.
    const front = o.front ?? 2, depth = o.depth ?? 10;
    const rain = o.rain ?? this.particles.some(p => p.type === 'rain');
    const sky = new THREE.Color(this.hemi.color).multiplyScalar(this.hemi.intensity * 0.16).lerp(this.scene.fog?.color ?? new THREE.Color(0x1a2028), 0.35);
    const glint = new THREE.Color(this.moon.color).multiplyScalar(Math.min(2.5, this.moon.intensity * 1.6));
    // pürüzlülük orta: yakın nokta ışıkları (menfez ağızları, fenerler) suda keskin, dikey uzamış parlak çizgiler bırakmasın
    const mat = new THREE.MeshStandardMaterial({ color: 0x1b2a35, roughness: 0.5, metalness: 0.1, transparent: true, opacity: 0.88 });
    const U = { time: shared.time, wRain: { value: rain ? 1 : 0 }, wFar: { value: -depth }, wFade: { value: Math.min(6, depth * 0.35) }, wSky: { value: sky }, wGlint: { value: glint } };
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float time, wRain, wFar, wFade; uniform vec3 wSky, wGlint; varying vec3 vWp;
float wH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wH(i), wH(i + vec2(1.0, 0.0)), f.x), mix(wH(i + vec2(0.0, 1.0)), wH(i + vec2(1.0, 1.0)), f.x), f.y); }
// tek hücrelik yağmur halkası: (yükseklik türevi xz, parlaklık)
vec3 wRing(vec2 p, float cell, float rate, float seed) {
  vec2 c = floor(p / cell); float h = wH(c + seed), cyc = time * rate + h, ph = fract(cyc);
  float on = step(0.55, wH(c + seed + floor(cyc) * 1.7)); // her turda hücrelerin ancak bir kısmına damla düşer
  vec2 ctr = (c + 0.25 + 0.5 * vec2(h, wH(c + seed + 7.3))) * cell; vec2 d = p - ctr; float r = length(d), R = ph * cell * 0.42;
  float band = on * exp(-pow((r - R) / (0.022 + 0.03 * ph), 2.0)) * (1.0 - ph) * (1.0 - ph);
  return vec3(d / max(r, 1e-3) * band, band); }`)
        // ay pırıltısının "doğrudan ışık alıyor mu" ölçüsü yalnızca aydan (yönlü ışıklardan) gelsin: menfez altındaki loş
        // nokta ışıkları suyu kıpır kıpır parlatmasın. Nokta/spot ışıklarının yansıması yumuşakça sıkıştırılır: suda koyu,
        // hafif bir parıltı kalır, göz alan beyaz çizgiler kalmaz.
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin
          .replace('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', `vec3 wPreDirS = reflectedLight.directSpecular; reflectedLight.directSpecular = wPreDirS * 0.35 / (1.0 + wPreDirS * 6.0);
vec3 wPreDir = reflectedLight.directDiffuse;
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`))
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 wp = vWp.xz; float wv = sin(wp.x * 3.1 + time * 1.3) * 0.5 + sin(wp.y * 2.3 - time * 0.9 + wp.x) * 0.5 + sin((wp.x + wp.y) * 7.0 + time * 2.7) * 0.25;
          float wz = cos(wp.y * 3.4 + time * 1.1) * 0.5 + cos(wp.x * 2.6 + time * 0.7 - wp.y) * 0.5;
          vec3 rg = wRain * (wRing(wp, 0.9, 0.9, 0.0) + wRing(wp + 0.45, 1.3, 0.7, 3.1));
          vec2 wg = vec2(wv, wz) * 0.06 + rg.xy * 0.28;
          normal = normalize(normal + vec3(wg.x, 0.0, wg.y));`)
        .replace('#include <opaque_fragment>', `
          { // sahte yansıma: göğün/sisin soluk rengi, bakış açısı yataylaştıkça güçlenir (Fresnel); ay pırıltıları
            vec3 Nw = normalize(vec3(-wg.x, 1.0, -wg.y)), Vw = normalize(cameraPosition - vWp);
            float fres = 0.02 + 0.98 * pow(1.0 - max(dot(Nw, Vw), 0.0), 5.0);
            vec3 Rw = reflect(-Vw, Nw);
            outgoingLight += wSky * fres * (0.75 + 0.5 * smoothstep(-0.2, 0.6, Rw.y));
            // ay pırıltısı: ince, kıpır kıpır dalgacıkların ışığı kameraya yansıttığı yerlerde; yalnızca doğrudan ışık
            // alan (gölgede/menfez altında olmayan) yüzeyde, seyrek yamalar halinde
            vec2 gp = vWp.xz * vec2(7.0, 15.0);
            float g1 = wN(gp + vec2(time * 1.7, time * 0.6)) - 0.5, g2 = wN(gp * 1.9 + vec2(-time * 2.3, 11.0 + time)) - 0.5;
            vec3 Ng = normalize(Nw + vec3(g1 * 0.5 + g2 * 0.25, 0.0, g2 * 0.5 - g1 * 0.2));
            float gl = pow(max(dot(reflect(-Vw, Ng), normalize(vec3(0.15, 0.62, -0.77))), 0.0), 90.0);
            vec2 mp = vWp.xz * 0.45 + vec2(time * 0.04, 0.0); vec2 mi = floor(mp), mf = fract(mp); mf = mf * mf * (3.0 - 2.0 * mf);
            float wPat = mix(mix(wH(mi), wH(mi + vec2(1.0, 0.0)), mf.x), mix(wH(mi + vec2(0.0, 1.0)), wH(mi + vec2(1.0, 1.0)), mf.x), mf.y);
            float lit = clamp(dot(reflectedLight.directDiffuse - wPreDir, vec3(0.333)) / max(dot(diffuseColor.rgb, vec3(0.333)), 1e-3) * 0.6, 0.0, 1.0);
            outgoingLight += wGlint * (gl * smoothstep(0.45, 0.85, wPat) * lit * 0.65 + rg.z * 0.1 * fres);
            diffuseColor.a = mix(diffuseColor.a, 1.0, fres * 0.5);
            diffuseColor.a *= smoothstep(wFar, wFar + wFade, vWp.z); // uzak kenar sise karışır (keskin çizgi yok)
          }
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'water2';
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, depth + front, 1, 1), mat);
    m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (front - depth) / 2); m.receiveShadow = true; m.renderOrder = 4;
    this.scene.add(m); w.mesh = m;
    return w;
  }

  cover(x0, x1, h) { const c = { x0, x1, h }; this.covers.push(c); return c; }
  ladder(x, y0, y1) { const l = { x, y0, y1 }; this.ladders.push(l);
    const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0x3a3226, roughness: 0.9 });
    for (const dx of [-0.25, 0.25]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, y1 - y0, 0.05), m); r.position.set(x + dx, (y0 + y1) / 2, -0.35); g.add(r); }
    for (let yy = y0 + 0.2; yy < y1; yy += 0.32) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.04), m); r.position.set(x, yy, -0.35); g.add(r); }
    g.traverse(o => { o.castShadow = true; }); this.scene.add(g); return l; }

  add(e) { this.entities.push(e); e.world = this; e.init && e.init(this); return e; }
  remove(e) { const i = this.entities.indexOf(e); if (i >= 0) this.entities.splice(i, 1); e.dispose && e.dispose(); }

  trigger(x, y, w, h, fn, o = {}) {
    const t = { x, y, w, h, fn, once: o.once !== false, by: o.by || 'boy', fired: false, inside: false, onExit: o.onExit };
    this.triggers.push(t); return t;
  }

  // ---------------- Işık kaynakları (oynanış) ----------------
  // kind: 'hunter' (çocuğu öldürür, gölgeyi yakar), 'search', 'lamp' (gölgeyi yakar, köpekleri korkutur), 'soft' (sadece görsel)
  light(o) {
    const L = {
      x: o.x, y: o.y, z: o.z ?? 0.3, dir: o.dir ?? -Math.PI / 2, angle: o.angle ?? 0.4, range: o.range ?? 8,
      on: o.on !== false, kind: o.kind || 'lamp', color: new THREE.Color(o.color ?? 0xe8eeff), intensity: o.intensity ?? 30,
      point: !!o.point, cone: null, flicker: o.flicker || 0, pulse: o.pulse || 0, pulseRate: o.pulseRate || 0, level: 1, owner: o.owner || null,
      harmBoy: o.harmBoy ?? (o.kind === 'hunter' || o.kind === 'search'),
      burnShadow: o.burnShadow ?? (o.kind !== 'soft'),
      scareHound: o.scareHound ?? (o.kind === 'lamp' || o.kind === 'search'),
      poolRef: o.poolRef, // uzun menzilli ışığın zemin lekesi telafisinin başvuru mesafesi (varsayılan REF_D)
      ignoreSolid: o.ignoreSolid ?? null, // ışığın içinden geçtiği katı(lar): lambanın kendi platformu vb. (tek katı ya da dizi)
    };
    L.baseIntensity = L.intensity; // görünür koni, ışığın o anki şiddetini bu değere oranla izler
    if (o.volume !== false && !L.point) {
      L.cone = makeLightCone({ length: L.range, angle: L.angle, color: L.color, intensity: o.volume ?? 0.35 });
      // tasarlanan hacim yoğunluğu kullanılsın (önceden hep 0.35'e eziliyordu: kapıdan sızan ışık katı bir mercek gibiydi)
      if (typeof o.volume === 'number') L.coneIntensity = Math.min(0.35, o.volume);
      this.scene.add(L.cone);
    }
    if (o.glow !== false) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._glowTex || (this._glowTex = makeGlowTex()), color: L.color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
      s.scale.setScalar(o.glowSize ?? 0.9); L.sprite = s; this.scene.add(s);
    }
    this.lights.push(L);
    return L;
  }

  // Bir nokta belirli bir ışık tarafından aydınlatılıyor mu (koni + engel)
  isLitBy(L, px, py) {
    if (!L.on || L.level < 0.35) return false;
    const dx = px - L.x, dy = py - L.y, d = Math.hypot(dx, dy);
    if (L.point) { if (d > L.range) return false; }
    else {
      if (d > L.range || d < 0.01) return false;
      let a = Math.atan2(dy, dx) - L.dir; a = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(a) > L.angle) return false;
    }
    return !segmentBlocked(L.x, L.y, px, py, this.solids, s => !s.grate && !ignored(L, s));
  }

  // 2B ışın: (x,y)'den (dx,dy) yönünde ilk katıya uzaklık (yoksa maxLen)
  // Son çağrıda en yakın çarpma yatay bir yüze (zemin/tavan) mi oldu: this._rayHitFloor
  rayHit(x, y, dx, dy, maxLen, pred) {
    let best = maxLen; this._rayHitFloor = false;
    for (const s of this.solids) {
      if (s.enabled === false || s.oneWay || s.grate || (pred && !pred(s))) continue;
      let t0 = 0, t1 = best, horiz = false;
      if (Math.abs(dx) < 1e-6) { if (x < s.x || x > s.x + s.w) continue; } else { let a = (s.x - x) / dx, b = (s.x + s.w - x) / dx; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
      if (Math.abs(dy) < 1e-6) { if (y < s.y || y > s.y + s.h) continue; } else { let a = (s.y - y) / dy, b = (s.y + s.h - y) / dy; if (a > b) [a, b] = [b, a]; if (a >= t0) horiz = true; t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
      if (t0 <= t1 && t0 > 0.02 && t0 < best) { best = t0; this._rayHitFloor = horiz && dy < 0; }
    }
    return best;
  }

  litBy(px, py, pred) {
    for (const L of this.lights) { if (pred && !pred(L)) continue; if (this.isLitBy(L, px, py)) return L; }
    return null;
  }

  _updateLightVisuals(dt) {
    const cx = this.camera.focus.x;
    for (const L of this.lights) {
      let lvl = L.on ? 1 : 0;
      if (L.flicker && L.on) { // kare hızından bağımsız titreme (saniyede 12 örnek, ışığa özgü tohum)
        L._id ??= Math.random() * 1000; const k = Math.floor(this.time * 12) + L._id, h = f => { const v = Math.sin(f * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
        lvl *= 1 - L.flicker * (h(k) < 0.08 ? h(k + 0.5) : 0); }
      if (L.pulse && L.on) { const ph = (this.time * (L.pulseRate || 1.1)) % 1; const beat = Math.exp(-ph * 7) + 0.6 * Math.exp(-Math.max(0, ph - 0.22) * 9) * (ph > 0.22 ? 1 : 0); lvl *= (1 - L.pulse) + L.pulse * Math.min(1, beat * 1.2); }
      L.level += (lvl - L.level) * Math.min(1, dt * 20);
      // huzme ekseninde ilk çarptığı katı: koni orada biter, uzun menzilli ışığın zemin lekesi bu mesafeye göre telafi edilir
      const longRange = L.range >= LONG_RANGE;
      if ((L.cone || longRange) && !L.point && L.level > 0.02) {
        const hit = this.rayHit(L.x, L.y, Math.cos(L.dir), Math.sin(L.dir), L.range, s => !ignored(L, s)), floorHit = this._rayHitFloor;
        L._hitD = L._hitD == null ? hit : L._hitD + (hit - L._hitD) * (1 - Math.exp(-dt * 8));
        if (L.cone) {
          // her karede hesaplanır ve yumuşatılır (önceden 0.25 sn'de bir atlıyordu: huzme bir karede yok olup boy değiştiriyordu)
          // zemine çarpan huzme eksene dik bir düzlemle havada kesilmez (küt "boru kapağı"): zemin yüksekliğinde biter
          const U = L.cone.material.uniforms, hl = floorHit ? L.range : hit, ka = 1 - Math.exp(-dt * (hl < U.hitLen.value ? 14 : 6));
          U.hitLen.value = L._hitInit ? U.hitLen.value + (hl - U.hitLen.value) * ka : hl;
          // zemin yüksekliği: huzmenin yere değdiği noktanın altındaki zemin (orta noktadan değil)
          const ex = L.x + Math.cos(L.dir) * Math.min(hit, L.range * 0.9); let fy = -1e4;
          for (const s of this.solids) if (s.enabled !== false && !s.oneWay && !ignored(L, s) && ex >= s.x && ex <= s.x + s.w && s.y + s.h <= L.y + 0.05 && s.y + s.h > fy) fy = s.y + s.h;
          U.floorY.value = L._hitInit ? U.floorY.value + (fy - U.floorY.value) * (1 - Math.exp(-dt * 6)) : fy; L._hitInit = true;
        }
      }
      if (L.sprite) { L.sprite.position.set(L.x, L.y, L.z + 0.05); L.sprite.material.opacity = L.level; }
      L._poolK = 0;
    }
    // Havuzlar: ışıklar kameraya en yakın olanlardan seçilir ama YAPIŞKAN ve YUMUŞAK: atanmış ışık yerini kolay
    // kaptırmaz (histerezis), çıkan ışık sönerek gider, giren ışık yanarak gelir. Önceden her karede yeniden
    // sıralanıp anında değişiyordu: kamera 40 cm kayınca ekranın yarısı birden kararıyordu.
    this._assignPool(this.spots, this.lights.filter(l => !l.point && l.level > 0.02), cx, dt, (s, L, k) => {
      s.position.set(L.x, L.y, L.z); s.target.position.set(L.x + Math.cos(L.dir) * 4, L.y + Math.sin(L.dir) * 4, L.z - 0.2);
      const torch = L.owner || L.kind === 'hunter' || L.kind === 'search';
      s.map = torch ? flashlightCookie() : softCookie(); s.penumbra = torch ? 0.3 : 0.85;
      // uzun menzilli ışık (projektör, gözcü lambası, finalin huzmesi): sönüm 1.6 ile 16 m'deki zemin lekesi 3 m'deki bir
      // el fenerininkinden sönüktü. Lekenin parlaklığı, çarptığı mesafe REF_D'den uzaksa o mesafeye göre telafi edilir.
      // (L.poolRef: ışığa özel başvuru mesafesi; büyüdükçe leke sönükleşir, Infinity telafiyi kapatır)
      const ref = L.poolRef ?? REF_D, comp = L.range >= LONG_RANGE && L._hitD > ref ? Math.min(16, Math.pow(L._hitD / ref, s.decay)) : 1;
      s.color.copy(L.color); s.intensity = L.intensity * L.level * 1.25 * k * comp; s.angle = Math.min(1.2, L.angle * 1.25); s.distance = L.range * 1.4;
      // projektörün/lambanın kendi gövdesi (ışık modelin başının içinde) zemin lekesini gölgede bırakmasın
      if (s.castShadow) { const near = L.shadowNear ?? (L.kind === 'search' || L.range >= LONG_RANGE ? 1.2 : 0.15), sc = s.shadow.camera;
        if (sc.near !== near) { sc.near = near; sc.updateProjectionMatrix(); } }
      L._poolK = k;
    }, s => { s.intensity = 0; s.distance = 0.05; s.position.set(cx, -500, 0); s.target.position.set(cx, -501, 0); }, SPOT_SHADOWS);
    this._assignPool(this.points, this.lights.filter(l => l.point && l.level > 0.02), cx, dt, (p, L, k) => {
      p.position.set(L.x, L.y, L.z); p.color.copy(L.color); p.intensity = L.intensity * L.level * k; p.distance = L.range * 1.6;
    }, p => { p.intensity = 0; });
    // Görünür koni: ışığın gerçek durumunu izler. Seviye (açık/kapalı, titreme, nabız) × şiddetin tasarlanan değere oranı
    // (şiddeti 0'a inen ışığın konisi de söner) × havuz ağırlığı (yerde ışığı olmayan, havuza giremeyen ışığın konisi yok).
    for (const L of this.lights) {
      if (!L.cone) continue;
      const r = L.baseIntensity > 0 ? Math.max(0, L.intensity) / L.baseIntensity : 1;
      const vis = r <= 1 ? r : Math.min(2, 1 + 0.35 * Math.log2(r));
      const a = (L.coneIntensity ?? 0.35) * L.level * vis * L._poolK;
      L.cone.visible = a > 0.002;
      L.cone.material.uniforms.intensity.value = a;
      if (L.cone.visible) {
        L.cone.position.set(L.x, L.y, L.z);
        L.cone.rotation.set(0, 0, 0);
        L.cone.lookAt(L.x + Math.cos(L.dir), L.y + Math.sin(L.dir), L.z);
      }
    }
  }

  // shadowSlots: havuzun ilk N yuvası gölge düşürür; gölgenin en çok önemli olduğu ışıklar (çocuğun gölgesini duvara düşüren
  // avcı/fener/projektör, yakındaki lamba) bu yuvalara alınır. Yuva değiştirmek ışığı oynatmaz: yalnızca gölgesi el değiştirir.
  _assignPool(pool, cands, cx, dt, apply, idle, shadowSlots = 0) {
    const score = L => Math.abs(L.x - cx) - (pool.some(s => s.userData.L === L) ? 2.5 : 0) - (L.owner ? 3 : 0) - (L.kind === 'search' ? 2 : 0);
    const want = cands.sort((a, b) => score(a) - score(b)).slice(0, pool.length);
    for (const s of pool) {
      const u = s.userData; u.k ??= 0;
      const keep = u.L && want.includes(u.L);
      u.k = keep ? Math.min(1, u.k + dt * 4) : Math.max(0, u.k - dt * 5);
      if (!keep && u.k <= 0) u.L = null;
    }
    const shPri = L => Math.abs(L.x - cx) - (L.owner || L.kind === 'hunter' ? 5 : 0) - (L.harmBoy ? 3 : 0) - (L.burnShadow ? 1.5 : 0) + (L.kind === 'soft' && !L.burnShadow ? 3 : 0);
    // boş yuvalara yeni ışık: gölge önceliği yüksek ışık önce gölgeli yuvaya, düşük olan önce gölgesiz yuvaya
    for (const L of want) {
      if (pool.some(s => s.userData.L === L)) continue;
      const free = pool.filter(s => !s.userData.L);
      if (!free.length) break;
      const sh = free.filter(s => pool.indexOf(s) < shadowSlots), ns = free.filter(s => pool.indexOf(s) >= shadowSlots);
      const s = (shPri(L) < 4 ? sh[0] || ns[0] : ns[0] || sh[0]);
      s.userData.L = L; s.userData.k = this.time < 0.5 ? 1 : 0;
    }
    // gölgesiz yuvadaki ışık, gölgeli yuvadakinden belirgin biçimde daha önemliyse yer değiştirirler (histerezisli)
    for (let i = 0; i < shadowSlots; i++) {
      const a = pool[i].userData;
      let best = -1, bp = a.L ? shPri(a.L) - 2 : 1e9;
      for (let j = shadowSlots; j < pool.length; j++) { const b = pool[j].userData; if (b.L && b.k > 0.5 && shPri(b.L) < bp) { bp = shPri(b.L); best = j; } }
      if (best >= 0) { const b = pool[best].userData; [a.L, b.L] = [b.L, a.L]; [a.k, b.k] = [b.k, a.k]; }
    }
    for (const s of pool) { const u = s.userData; if (u.L && u.k > 0) apply(s, u.L, u.k * u.k * (3 - 2 * u.k)); else idle(s); }
  }

  // ---------------- Tween ----------------
  tween(obj, key, to, dur, ease = 'inOut') {
    return new Promise(res => {
      // aynı özelliğe yeni tween gelince eskisini bekleyen (await) askıda kalmasın: sözünü yerine getir
      this.tweens = this.tweens.filter(t => { if (t.obj === obj && t.key === key) { t.res(); return false; } return true; });
      this.tweens.push({ obj, key, from: obj[key] ?? 0, to, dur: Math.max(0.0001, dur), t: 0, ease, res });
    });
  }

  // ---------------- Güncelleme ----------------
  update(dt) {
    const sdt = dt * this.timeScale;
    this.time += sdt;
    shared.time.value = this.time;
    for (const e of this.entities) if (e.update && !e.removed) e.update(sdt, this);
    for (const e of this.entities) if (e.breathRig && !e.removed) e.breathRig.update(sdt, this); // görünür nefes (klip güncellemesinden sonra)
    for (const f of [...this.updaters]) f(sdt, this);
    this._updateTriggers();
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const t = this.tweens[i]; t.t += dt;
      let k = Math.min(1, t.t / t.dur);
      const e = t.ease === 'in' ? k * k : t.ease === 'out' ? 1 - (1 - k) * (1 - k) : t.ease === 'linear' ? k : k * k * (3 - 2 * k);
      t.obj[t.key] = t.from + (t.to - t.from) * e;
      if (k >= 1) { this.tweens.splice(i, 1); t.res(); }
    }
    this._updateLightVisuals(sdt);
    const f = this.camera.focus;
    for (const p of this.particles) p.update(sdt, f.x, f.y);
    this.burst.update(sdt);
    this.vapor?.update(sdt);
    // ay ışığı gölge kamerası odağı takip eder
    // gölge kamerası doku pikseline oturtulur: kamera yürürken ay gölgeleri kıpırdamasın
    const q = this._moonQ ??= new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(this.moonDir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
    // doku pikseli her eksende ayrı: gölge alanı 32 m geniş ama 20 m yüksek (iki eksende de 32/1024 kenarları kıpırdatıyordu)
    const qi = this._moonQi ??= q.clone().invert(), sc = this.moon.shadow.camera, ms = this.moon.shadow.mapSize;
    const texX = (sc.right - sc.left) / ms.x, texY = (sc.top - sc.bottom) / ms.y;
    const v = (this._moonV ??= new THREE.Vector3()).set(f.x, f.y - 1, 0).applyQuaternion(qi);
    v.x = Math.round(v.x / texX) * texX; v.y = Math.round(v.y / texY) * texY; v.applyQuaternion(q);
    this.moon.target.position.copy(v);
    this.moon.position.copy(this.moon.target.position).addScaledVector(this.moonDir, 30);
    this.fill.position.set(f.x, f.y + 1.2, 3.2);
    if (this.sky) this.sky.position.x = f.x * 0.9;
    for (const m of this._fogFollow || []) m.position.x = f.x;
    for (const bg of this._parallax || []) bg.m.position.x = bg.x0 + f.x * bg.k;
    this.audio.setListener(f.x, f.y);
  }

  parallax(mesh, k) { (this._parallax ||= []).push({ m: mesh, x0: mesh.position.x, k }); }

  _updateTriggers() {
    for (const t of this.triggers) {
      if (t.fired && t.once) continue;
      const who = t.by === 'any' ? [this.boy, this.shadow, this.controlled] : t.by === 'controlled' ? [this.controlled] : [this[t.by]];
      let inside = false;
      for (const e of who) {
        if (!e || e.hidden || e.dead) continue;
        if (overlap({ x: e.x - e.w / 2, y: e.y, w: e.w, h: e.h }, t)) { inside = true; break; }
      }
      if (inside && !t.inside) { t.inside = true; if (!(t.fired && t.once)) { t.fired = true; t.fn(this); } }
      else if (!inside && t.inside) { t.inside = false; t.onExit && t.onExit(this); }
    }
  }

  // Ayak altındaki yüzey türü
  surfaceAt(x, y, ground) {
    for (const w of this.waters) if (x > w.x0 && x < w.x1 && y <= w.y + 0.05) return 'water';
    for (const s of this.surfaces) if (x > s.x0 && x < s.x1 && Math.abs(y - s.y) < 0.2) return s.mat;
    return ground?.mat || this.env?.surface || 'dirt';
  }

  // Bölüm kapanırken (ölüm, yeniden başlatma, bölüm geçişi) GPU kaynaklarını açıkça serbest bırakır: ışıkların gölge
  // haritaları hemen; geometri, malzeme ve dokular ise yeni bölüm en az bir kez çizildikten SONRA ve yalnızca yeni
  // sahnede kullanılmıyorlarsa. Böylece ortak gölgelendirici programları ve aynı kaynaktan (Source) gelen GPU dokuları
  // yeni bölümde yeniden derlenip yüklenmez; önbellekteki paylaşılan dokular (PBR, fener deseni, parçacık lekesi) hiç
  // bırakılmaz.
  dispose() {
    const geos = new Set(), mats = new Set(), skels = new Set();
    // önce topla, sonra varlıkları kapat: varlıklar kendi meshlerini sahneden çıkarabiliyor
    this.scene.traverse(o => {
      if (o.isLight && o.shadow?.map) o.shadow.dispose();
      if (o.isSkinnedMesh) skels.add(o.skeleton); // her klonun kendi kemik dokusu var (DataTexture)
      if (o.geometry) geos.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) mats.add(m);
    });
    const texOf = (m, out) => {
      for (const v of Object.values(m)) if (v?.isTexture) out.add(v);
      for (const u of Object.values(m.uniforms || {})) { const v = u?.value; if (v?.isTexture) out.add(v); else if (Array.isArray(v)) for (const t of v) if (t?.isTexture) out.add(t); }
      return out;
    };
    for (const e of this.entities) e.dispose && e.dispose();
    this.scene.traverse(o => { if (o.isLight && o.shadow?.map) o.shadow.dispose(); }); // varlıkların eklediği son ışıklar
    const texs = new Set(); for (const m of mats) texOf(m, texs);
    if (this.scene.background?.isTexture) texs.add(this.scene.background);
    const game = this.game, R = game?.renderer?.r, f0 = R?.info.render.frame ?? 0, t0 = performance.now();
    const free = () => {
      // yeni bölüm henüz çizilmediyse bekle (en fazla ~3 sn)
      if (R && R.info.render.frame < f0 + 2 && performance.now() - t0 < 3000) { setTimeout(free, 60); return; }
      const live = game?.world && game.world !== this ? game.world.scene : null;
      const lg = new Set(), lm = new Set(), lt = new Set(), lk = new Set();
      live?.traverse(o => { if (o.geometry) lg.add(o.geometry); if (o.isSkinnedMesh) lk.add(o.skeleton); for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) { lm.add(m); texOf(m, lt); } });
      if (live?.background?.isTexture) lt.add(live.background);
      for (const k of skels) if (!lk.has(k)) k?.dispose?.();
      for (const g of geos) if (!lg.has(g)) g.dispose?.();
      for (const m of mats) if (!lm.has(m)) m.dispose?.();
      for (const t of texs) if (!lt.has(t) && !sharedTextures.has(t)) t.dispose?.();
    };
    setTimeout(free, 0);
  }
}

function makeGlowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.5)'); g.addColorStop(0.45, 'rgba(255,255,255,.17)'); g.addColorStop(0.7, 'rgba(255,255,255,.04)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
