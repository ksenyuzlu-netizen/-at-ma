// Görsel efektler: hacimsel ışık konileri, ışık huzmeleri, sis katmanları,
// parçacıklar (toz, yağmur, kar, kül, kıvılcım), mürekkep (gölge) malzemesi.
import * as THREE from 'three';
import { softDot, markShared } from './textures.js';

const NOISE_GLSL = `
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i+vec3(0,0,0)),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x), f.y), f.z); }`;

export const shared = { time: { value: 0 } };

// ---- Hacimsel ışık konisi ----
// Görüş ışınının koni içinde kat ettiği yol analitik olarak bulunur ve yoğunluk bu yol boyunca birkaç örnekle
// toplanır (ışın-koni kesişimi). Böylece:
//  - huzme ortadan kenara çan biçiminde söner, uzak uca doğru zayıflar (ucu en parlak değildir);
//  - zemine/duvara çarptığı yerde yumuşakça biter (kesik "boru kapağı" yok);
//  - ön yüz yalnızca oyun düzleminin (splitZ) ÖNÜNDEKİ payı, arka yüz ARKASINDAKİ payı çizer: arka pay derinlik
//    testiyle karakterlerin arkasında kalır, karakterin üstüne yalnızca gerçekten önündeki ince sis biner;
//  - kamera koninin içindeyken ya da ön yüz yakın düzlemde kırpılınca arka yüz tüm payı üstlenir (çapraz kara
//    kama yok), merceğe çok yakın sis söner (kadraj sütlü beyaza boğulmaz).
export function makeLightCone({ length = 8, angle = 0.35, color = 0xdfe8ff, intensity = 0.35, segments = 24 } = {}) {
  const r0 = 0.045, r = Math.tan(angle) * length * 1.35; // geometri biraz geniş: yoğunluk eksende toplanır, kenar sise karışarak söner
  // kesik koni: huzme noktadan değil fenerin camından (≈5 cm) başlar
  const g = new THREE.CylinderGeometry(r0, r, length, segments, 1, true);
  g.translate(0, -length / 2, 0);
  g.rotateX(-Math.PI / 2); // uç orijinde, +z yönüne açılır → lookAt (+z hedefe bakar) ile yönlendirilir
  const m = new THREE.ShaderMaterial({
    uniforms: {
      color: { value: new THREE.Color(color) }, intensity: { value: intensity }, len: { value: length }, time: shared.time, flicker: { value: 0 },
      floorY: { value: -1e4 }, hitLen: { value: 1e4 }, r0: { value: r0 }, slope: { value: (r - r0) / length },
      splitZ: { value: 0.1 }, camNear: { value: 0.1 }, camFwd: { value: new THREE.Vector3(0, 0, -1) },
    },
    vertexShader: `varying vec3 vWorld; varying vec3 vApex; varying vec3 vAxis;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz;
        vApex = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vAxis = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 color; uniform float intensity, len, time, flicker, floorY, hitLen, r0, slope, splitZ, camNear; uniform vec3 camFwd;
      varying vec3 vWorld; varying vec3 vApex; varying vec3 vAxis;
      ${NOISE_GLSL}
      void main(){
        vec3 C = cameraPosition, V = vWorld - C; float tf = length(V); vec3 D = V / tf;
        vec3 w0 = C - vApex; float z0 = dot(w0, vAxis), dz = dot(D, vAxis);
        // sonsuz koni: |w|^2 - z^2 - (r0 + slope z)^2 = 0  →  a t^2 + 2 b t + c ; kökler toplamı -2b/a
        float rz = r0 + slope * z0;
        float a = 1.0 - dz * dz * (1.0 + slope * slope);
        float b = dot(w0, D) - z0 * dz - rz * slope * dz;
        float zf = clamp(z0 + tf * dz, 0.0, len), Rf = r0 + slope * zf;
        float other = abs(a) > 0.02 ? -2.0 * b / a - tf : -1e9;
        float tIn, tOut;
        if (gl_FrontFacing) { tIn = tf; tOut = other > tf ? other : tf + 1.6 * Rf; }
        else { tOut = tf; tIn = (other < tf && other > -1e8) ? other : tf - 1.6 * Rf; }
        // eksen boyunca: lambanın camı ile ışığın bittiği yer (duvar) arasında
        float zEnd = min(len, hitLen + 0.25);
        if (abs(dz) > 1e-4) { float ta = (0.0 - z0) / dz, tb = (zEnd - z0) / dz; tIn = max(tIn, min(ta, tb)); tOut = min(tOut, max(ta, tb)); }
        // yakın düzlem: ön yüz kırpıldıysa (ya da kamera koninin içindeyse) arka yüz tüm payı üstlenir
        float tNear = camNear / max(0.05, dot(D, camFwd));
        bool frontLost = tIn < tNear * 1.02;
        tIn = max(tIn, tNear);
        // oyun düzlemi: ön yüz önündeki, arka yüz arkasındaki payı çizer
        float tPlane = D.z < -1e-3 ? (splitZ - C.z) / D.z : 1e9;
        if (gl_FrontFacing) tOut = min(tOut, tPlane);
        else if (!frontLost) tIn = max(tIn, tPlane);
        if (tOut <= tIn) discard;
        float dt = (tOut - tIn) / 5.0, sum = 0.0;
        for (int i = 0; i < 5; i++) {
          float t = tIn + (float(i) + 0.5) * dt;
          vec3 P = C + D * t, q = P - vApex; float z = dot(q, vAxis);
          float R = r0 + slope * max(z, 0.0), u = clamp(z / len, 0.0, 1.0);
          float rq = length(q - vAxis * z) / R;
          float bell = exp(-rq * rq * 3.2) * (1.0 - smoothstep(0.72, 1.0, rq));
          // ışığın ekrandaki yoğunluğu genişlikten bağımsız; kaynaktan uzaklaştıkça zayıflar, uçta yumuşakça biter
          float ax = 1.0 / (1.0 + 9.0 * u * u) * (1.0 - smoothstep(0.7, 1.0, u)) * (1.0 + 1.2 * exp(-z * 3.0));
          ax *= 1.0 - smoothstep(hitLen - 0.15, hitLen + 0.2, z); // duvara çarptığı yerde biter
          float ground = smoothstep(floorY - 0.04, floorY + 0.3, P.y); // zemine kadar iner, yerde yumuşakça biter
          float lens = smoothstep(0.05, 1.1, t); // merceğe çok yakın sis görünmez
          float fogz = exp(-max(0.0, -P.z) * 0.13); // sahnenin derinindeki huzme sise karışır
          sum += bell * ax * ground * lens * fogz / max(R, 0.12);
        }
        vec3 Pm = C + D * (0.5 * (tIn + tOut));
        float n = n3(Pm * 1.1 + vec3(time * 0.22, time * 0.08, 0.0)) * 0.45 + 0.55;
        float fl = 1.0 - flicker * (0.5 + 0.5 * sin(time * 37.0) * sin(time * 13.0));
        // kamera huzmenin içinde/kenarındaysa sis kadrajı süt beyazına boğmasın: içerideyken belirgin biçimde söner
        float qC = sqrt(max(dot(w0, w0) - z0 * z0, 0.0)) / (r0 + slope * clamp(z0, 0.0, len));
        float inside = (1.0 - smoothstep(0.8, 1.4, qC)) * smoothstep(-0.3, 0.3, z0) * (1.0 - smoothstep(len - 0.3, len + 0.3, z0));
        float A = sum * dt * 1.7 * n * intensity * fl * (1.0 - 0.7 * inside);
        gl_FragColor = vec4(color * A, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (r, s, cam) => { m.uniforms.camNear.value = cam.near ?? 0.1; cam.getWorldDirection(m.uniforms.camFwd.value); };
  return mesh;
}

// ---- El feneri ışık deseni (spot ışığı haritası): parlak merkez, reflektör halkası, yumuşak kenar ----
let _cookie = null;
export function flashlightCookie() {
  if (_cookie) return _cookie;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const img = g.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (x + 0.5) / S * 2 - 1, dy = (y + 0.5) / S * 2 - 1, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    let v = 0.42 * Math.exp(-r * r / 0.05) + 0.55 * (1 - smooth(0.55, 0.98, r)) + 0.16 * Math.exp(-((r - 0.62) ** 2) / 0.003) - 0.1 * Math.exp(-((r - 0.38) ** 2) / 0.004);
    v *= 1 + 0.05 * Math.sin(a * 9 + r * 14) + 0.04 * Math.sin(a * 23 - r * 31); // reflektör kusurları
    v = Math.max(0, Math.min(1, v));
    const i = (y * S + x) * 4; d[i] = d[i + 1] = d[i + 2] = Math.round(v * 255); d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  _cookie = markShared(new THREE.CanvasTexture(c)); _cookie.colorSpace = THREE.SRGBColorSpace;
  return _cookie;
  function smooth(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
}

// ---- Düz lamba deseni: halkasız, yumuşak kenarlı daire (tavan/sokak lambaları, far). Haritası olan spotlar arasında
// yalnızca doku nesnesi değişir; program değişmez, shader yeniden derlenmez.
let _soft = null;
export function softCookie() {
  if (_soft) return _soft;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#d8d8d8'); gr.addColorStop(0.8, '#5a5a5a'); gr.addColorStop(1, '#000000');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  _soft = markShared(new THREE.CanvasTexture(c)); _soft.colorSpace = THREE.SRGBColorSpace;
  return _soft;
}

// ---- Pencere ışık huzmesi (düzlem, eğik) ----
export function makeShaft({ w = 1.4, h = 6, color = 0xcfdcff, intensity = 0.25 } = {}) {
  const g = new THREE.PlaneGeometry(w, h, 1, 1);
  g.translate(0, -h / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, intensity: { value: intensity }, time: shared.time },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 color; uniform float intensity, time; varying vec2 vUv; varying vec3 vW; ${NOISE_GLSL}
      void main(){ float e = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        float v = pow(vUv.y, 1.3); float n = n3(vec3(vW.x * 2.0, vW.y * 0.5 - time * 0.1, time * 0.2)) * 0.5 + 0.5;
        gl_FragColor = vec4(color * e * v * n * intensity, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 9; return mesh;
}

// ---- Sis katmanı (yatay kayan gürültü) ----
export function makeFogLayer({ w = 200, h = 14, color = 0x8794a3, opacity = 0.35, speed = 0.03, scale = 0.06 } = {}) {
  const g = new THREE.PlaneGeometry(w, h, 1, 1);
  const m = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, opacity: { value: opacity }, time: shared.time, speed: { value: speed }, scale: { value: scale } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 color; uniform float opacity, time, speed, scale; varying vec2 vUv; varying vec3 vW; ${NOISE_GLSL}
      void main(){ vec3 p = vec3(vW.x * scale + time * speed, vW.y * scale * 2.0, time * 0.02);
        float n = n3(p) * 0.6 + n3(p * 2.3) * 0.3 + n3(p * 5.1) * 0.1;
        float v = smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.45, vUv.y) * smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
        gl_FragColor = vec4(color, clamp(n * v * opacity * 1.6 - 0.1, 0.0, 1.0)); }`,
    transparent: true, depthWrite: false, fog: false,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 5; return mesh;
}

// ---- Parçacıklar ----
export class Particles {
  // type: 'dust' | 'rain' | 'snow' | 'ash' | 'embers'
  constructor(type, count, opts = {}) {
    this.type = type; this.count = count;
    this.area = opts.area || new THREE.Vector3(28, 16, 10);
    this.center = new THREE.Vector3();
    const pos = new Float32Array(count * 3), seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * this.area.x;
      pos[i * 3 + 1] = Math.random() * this.area.y;
      pos[i * 3 + 2] = (Math.random() - 0.5) * this.area.z;
      seed[i] = Math.random();
    }
    this.pos = pos;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const color = new THREE.Color(opts.color ?? (type === 'embers' ? 0xffa040 : type === 'rain' ? 0x9fb0c4 : 0xd9dee6));
    const size = opts.size ?? ({ dust: 0.05, rain: 0.035, snow: 0.07, ash: 0.06, embers: 0.05 }[type]);
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: softDot(32) }, color: { value: color }, size: { value: size }, opacity: { value: opts.opacity ?? (type === 'dust' ? 0.5 : 0.7) }, time: shared.time, stretch: { value: type === 'rain' ? 1 : 0 } },
      vertexShader: `attribute float seed; uniform float size, time, stretch; varying float vSeed; varying float vA;
        void main(){ vSeed = seed; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (300.0 / -mv.z) * (0.6 + seed * 0.8) * (1.0 + stretch * 1.5);
          vA = 0.5 + 0.5 * sin(time * (0.5 + seed * 2.0) + seed * 30.0);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 color; uniform float opacity, stretch; varying float vSeed; varying float vA;
        void main(){ vec2 uv = gl_PointCoord; if (stretch > 0.5) { uv.x = (uv.x - 0.5) * 6.0 + 0.5; }
          float a = texture2D(map, uv).a * opacity * mix(1.0, vA, 0.6);
          if (a < 0.01) discard; gl_FragColor = vec4(color * a, a); }`,
      transparent: true, depthWrite: false, blending: type === 'embers' || type === 'dust' ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    this.wind = opts.wind ?? 0.3;
    if (type === 'rain') {
      // yağmur: kare noktalardan kırık beyaz tireler yerine ince, ucu silik akan çizgiler
      this.len = new Float32Array(count); for (let i = 0; i < count; i++) this.len[i] = 0.35 + seed[i] * 0.55;
      this.lpos = new Float32Array(count * 6); const la = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) { la[i * 2] = 0; la[i * 2 + 1] = 0.45 + seed[i] * 0.55; }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(this.lpos, 3)); lg.setAttribute('a', new THREE.BufferAttribute(la, 1));
      const lm = new THREE.ShaderMaterial({
        uniforms: { color: { value: color }, opacity: { value: (opts.opacity ?? 0.7) * 0.9 } },
        vertexShader: `attribute float a; varying float vA; void main(){ vA = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 color; uniform float opacity; varying float vA; void main(){ float a = vA * opacity; gl_FragColor = vec4(color, a); }`,
        transparent: true, depthWrite: false, fog: false,
      });
      const lines = new THREE.LineSegments(lg, lm); lines.frustumCulled = false; lines.renderOrder = 8;
      this.points = lines; // sahneye eklenen nesne çizgiler olur
    }
  }
  update(dt, camX, camY) {
    const p = this.pos, A = this.area, n = this.count, t = performance.now() / 1000;
    this.center.set(camX, camY - A.y * 0.4, 0);
    const cx = this.center.x, cy = this.center.y;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      let x = p[j], y = p[j + 1];
      switch (this.type) {
        case 'rain': y -= 14 * dt; x += this.wind * 3 * dt; break;
        case 'snow': y -= 0.8 * dt; x += (Math.sin(t + i) * 0.4 + this.wind) * dt; break;
        case 'ash': y -= 0.35 * dt; x += (Math.sin(t * 0.7 + i) * 0.3 + this.wind) * dt; break;
        case 'embers': y += 0.6 * dt; x += Math.sin(t * 2 + i) * 0.4 * dt; break;
        default: y += Math.sin(t * 0.3 + i) * 0.05 * dt; x += (Math.cos(t * 0.2 + i * 1.3) * 0.08 + this.wind * 0.1) * dt;
      }
      // kameraya göre sarmala
      const lx = x - cx, ly = y - cy;
      if (lx < -A.x / 2) x += A.x; else if (lx > A.x / 2) x -= A.x;
      if (ly < 0) y += A.y; else if (ly > A.y) y -= A.y;
      p[j] = x; p[j + 1] = y;
    }
    if (this.lpos) {
      const L = this.lpos, sl = this.wind * 3 / 14;
      for (let i = 0; i < n; i++) { const j = i * 3, k = i * 6, l = this.len[i];
        L[k] = p[j] - sl * l; L[k + 1] = p[j + 1] + l; L[k + 2] = p[j + 2]; L[k + 3] = p[j]; L[k + 4] = p[j + 1]; L[k + 5] = p[j + 2]; }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

// ---- Patlama tipi kıvılcım/mürekkep parçacıkları ----
export class Burst {
  constructor(scene, max = 300) {
    this.max = max; this.items = [];
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.alpha = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: softDot(32) } },
      vertexShader: `attribute vec3 color; attribute float alpha; varying vec3 vC; varying float vA;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = 0.12 * (300.0 / -mv.z) * (0.5 + alpha); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
        void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC, a); }`,
      transparent: true, depthWrite: false, fog: false,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 11;
    scene.add(this.points);
  }
  emit(x, y, z, n, { color = 0x000000, speed = 2, up = 1, life = 1, gravity = -2, spread = 1 } = {}) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      if (this.items.length >= this.max) this.items.shift();
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.items.push({ x, y, z: z + (Math.random() - 0.5) * 0.3, vx: Math.cos(a) * s * spread, vy: Math.abs(Math.sin(a)) * s * up + Math.random() * up, vz: (Math.random() - 0.5) * s * 0.3, life, t: life * (0.6 + Math.random() * 0.4), c, g: gravity });
    }
  }
  update(dt) {
    const it = this.items;
    for (let i = it.length - 1; i >= 0; i--) {
      const p = it[i]; p.t -= dt;
      if (p.t <= 0) { it.splice(i, 1); continue; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 0.98;
    }
    for (let i = 0; i < this.max; i++) {
      const p = it[i];
      if (p) { this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; this.col[i * 3] = p.c.r; this.col[i * 3 + 1] = p.c.g; this.col[i * 3 + 2] = p.c.b; this.alpha[i] = p.t / p.life; }
      else this.alpha[i] = 0;
    }
    const a = this.points.geometry.attributes; a.position.needsUpdate = a.color.needsUpdate = a.alpha.needsUpdate = true;
  }
}

// ---- Mürekkep malzemesi (gölge, gölge köpekleri, anne silueti) ----
// Kenarlar gürültüyle dalgalanır; 'flicker' ışıkta titreme; 'glow' içten parlama rengi.
export function makeInkMaterial({ color = 0x020203, opacity = 0.92, wobble = 0.03, glow = 0x000000, glowAmt = 0 } = {}) {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: true, fog: true });
  m.userData.u = { time: shared.time, wobble: { value: wobble }, flicker: { value: 0 }, glow: { value: new THREE.Color(glow) }, glowAmt: { value: glowAmt }, dissolve: { value: 0 }, clipX: { value: new THREE.Vector2(-1e9, 1e9) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float time, wobble, flicker; varying vec3 vInkP; ${NOISE_GLSL}`)
      .replace('#include <project_vertex>', `
        vec3 inkW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        float inkN = n3(inkW * 3.0 + vec3(0.0, time * 1.3, time * 0.7)) - 0.5;
        transformed += normal * inkN * (wobble + flicker * 0.08) / max(0.001, length(modelMatrix[0].xyz));
        vInkP = inkW;
        #include <project_vertex>`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float time, flicker, glowAmt, dissolve; uniform vec3 glow; uniform vec2 clipX; varying vec3 vInkP; ${NOISE_GLSL}`)
      .replace('#include <dithering_fragment>', `
        float inkD = n3(vInkP * 6.0 + vec3(time * 0.8, -time * 1.6, 0.0));
        float fl = flicker * step(0.5, fract(sin(floor(time * 24.0) * 91.7) * 43758.5));
        if (inkD < dissolve || inkD < fl * 0.7 || vInkP.x < clipX.x || vInkP.x > clipX.y) discard;
        gl_FragColor.rgb += glow * glowAmt * (0.6 + 0.4 * inkD);
        #include <dithering_fragment>`);
  };
  return m;
}

export function applyMaterial(obj, mat) {
  obj.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = false; } });
}
