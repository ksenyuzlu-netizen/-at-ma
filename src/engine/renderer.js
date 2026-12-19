// Render hattı: sahne → (yarım çözünürlüklü bloom) → tek geçişli sinematik birleştirme.
// iPhone için: antialias kapalı, powerPreference varsayılan, dinamik kalite.
import * as THREE from 'three';

const FS_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BRIGHT_FRAG = `
uniform sampler2D tDiffuse; uniform float threshold; uniform vec2 srcTexel; varying vec2 vUv;
vec3 tx(vec2 uv){ return texture2D(tDiffuse, uv).rgb; }
// önce geniş bir alanın ortalaması, sonra yumuşak eşik: dokulu yüzeylerde (duvar kâğıdı çizgileri) parlama blok blok kesilmesin
void main(){ vec2 o = srcTexel * 1.5, q = srcTexel * 3.5;
  vec3 c = (tx(vUv + vec2(-o.x, -o.y)) + tx(vUv + vec2(o.x, -o.y)) + tx(vUv + vec2(-o.x, o.y)) + tx(vUv + vec2(o.x, o.y))) * 0.15
         + (tx(vUv + vec2(q.x, 0.0)) + tx(vUv - vec2(q.x, 0.0)) + tx(vUv + vec2(0.0, q.y)) + tx(vUv - vec2(0.0, q.y))) * 0.1;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(threshold - 0.25, threshold + 0.9, l), 1.0); }`;

const BLUR_FRAG = `
uniform sampler2D tDiffuse; uniform vec2 dir; varying vec2 vUv;
void main(){ vec3 s = texture2D(tDiffuse, vUv).rgb * 0.227;
  s += texture2D(tDiffuse, vUv + dir * 1.385).rgb * 0.316; s += texture2D(tDiffuse, vUv - dir * 1.385).rgb * 0.316;
  s += texture2D(tDiffuse, vUv + dir * 3.231).rgb * 0.070; s += texture2D(tDiffuse, vUv - dir * 3.231).rgb * 0.070;
  gl_FragColor = vec4(s, 1.0); }`;

const COMPOSITE_FRAG = `
uniform sampler2D tScene; uniform sampler2D tBloom; uniform float useBloom;
uniform float time; uniform vec2 res;
uniform float exposure, bloom, vignette, grain, ca, letterbox, fade, desat, inkAmt, flash, contrast;
uniform vec3 lift, gain, tint; uniform float warmth;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec2 uv = vUv; vec2 cc = uv - 0.5;
  float r2 = dot(cc, cc);
  vec3 col;
  if (ca > 0.001) {
    // kenarlara doğru artan (r²) ve tavanlı kayma: kadraj ortasındaki parlak kenarlar (fenerler, cam) gökkuşağı
    // saçağına boğulmaz; şok anlarında etki kadraj kenarlarında hissedilir. En fazla ~0.006 UV (telefonda ~5 px).
    vec2 off = cc * min(ca, 1.5) * 0.012 * clamp(r2 * 4.0, 0.0, 1.0);
    off = off * min(1.0, 0.006 / max(length(off), 1e-5));
    col = vec3(texture2D(tScene, uv + off).r, texture2D(tScene, uv).g, texture2D(tScene, uv - off).b);
  } else col = texture2D(tScene, uv).rgb;
  if (useBloom > 0.5) col += texture2D(tBloom, uv).rgb * bloom;
  col *= exposure;
  col = aces(col);
  // renk derecelendirme (lift/gamma/gain benzeri)
  col = col * gain + lift * (1.0 - col);
  col = mix(vec3(dot(col, vec3(0.299,0.587,0.114))), col, 1.0 - desat);
  col *= tint;
  col.r += warmth * 0.03; col.b -= warmth * 0.03;
  col = (col - 0.5) * contrast + 0.5;
  // sRGB
  col = pow(max(col, 0.0), vec3(1.0/2.2));
  // vinyet
  col *= 1.0 - vignette * smoothstep(0.08, 0.55, r2 * 1.6);
  // mürekkep (yakalanma) kenarları
  if (inkAmt > 0.001) {
    float n = noise(uv * vec2(res.x/res.y, 1.0) * 6.0 + time * 0.6) * 0.5 + noise(uv * 18.0 - time) * 0.25;
    float edge = smoothstep(0.55 - inkAmt * 0.55, 0.6 - inkAmt * 0.5, sqrt(r2) * 1.2 + n * 0.25);
    col = mix(col, vec3(0.0), clamp(edge * (0.3 + inkAmt), 0.0, 1.0));
  }
  // film greni
  float g = hash(uv * res + fract(time) * 100.0) - 0.5;
  col += g * grain;
  col += flash;
  // letterbox
  float lb = letterbox * 0.12;
  if (uv.y < lb || uv.y > 1.0 - lb) col = vec3(0.0);
  col *= 1.0 - fade;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Renderer {
  constructor(container) {
    this.r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'default', stencil: false, alpha: false });
    this.r.setClearColor(0x05070a, 1);
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r.toneMapping = THREE.NoToneMapping;
    container.appendChild(this.r.domElement);
    this.isMobile = matchMedia('(pointer:coarse)').matches;
    this.tier = this.isMobile ? 1 : 2; // 2: tam, 1: bloom yok/düşük, 0: post yok
    this.scale = 1;
    this.post = {
      exposure: 1.0, bloom: 0.55, vignette: 0.55, grain: 0.045, ca: 0, letterbox: 0, fade: 1, desat: 0.15, ink: 0, flash: 0, contrast: 1.04,
      lift: new THREE.Vector3(0.02, 0.025, 0.035), gain: new THREE.Vector3(1, 1, 1), tint: new THREE.Vector3(1, 1, 1), warmth: 0,
    };
    this._fsGeom = new THREE.BufferGeometry();
    this._fsGeom.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this._fsGeom.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this._fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mk = (frag, uniforms) => { const m = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false }); const s = new THREE.Scene(); s.add(new THREE.Mesh(this._fsGeom, m)); s.children[0].frustumCulled = false; return { m, s }; };
    this.bright = mk(BRIGHT_FRAG, { tDiffuse: { value: null }, threshold: { value: 0.85 }, srcTexel: { value: new THREE.Vector2(1, 1) } });
    this.blur = mk(BLUR_FRAG, { tDiffuse: { value: null }, dir: { value: new THREE.Vector2() } });
    this.comp = mk(COMPOSITE_FRAG, {
      tScene: { value: null }, tBloom: { value: null }, useBloom: { value: 1 }, time: { value: 0 }, res: { value: new THREE.Vector2() },
      exposure: { value: 1 }, bloom: { value: 0.5 }, vignette: { value: 0.5 }, grain: { value: 0.04 }, ca: { value: 0 }, letterbox: { value: 0 },
      fade: { value: 0 }, desat: { value: 0 }, inkAmt: { value: 0 }, flash: { value: 0 }, contrast: { value: 1 },
      lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) }, tint: { value: new THREE.Vector3(1, 1, 1) }, warmth: { value: 0 },
    });
    const gl = this.r.getContext();
    const half = this.r.capabilities.isWebGL2 && (gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float'));
    this.rtType = half ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this._frameTimes = []; this._tierCooldown = 4; this._fast = 0; this._upFails = 0; this._maxScale = 1;
    this.resize();
    // yeniden boyutlandırma tuvali temizler: çizimle aynı karede, çizimden ÖNCE yapılsın (aradaki kare siyah görünmesin)
    addEventListener('resize', () => { this._needResize = true; });
  }

  resize() {
    this._needResize = false;
    const w = innerWidth, h = innerHeight;
    const dprCap = this.tier === 2 ? 2 : this.tier === 1 ? 1.5 : 1.1;
    const dpr = Math.min(devicePixelRatio || 1, dprCap) * this.scale;
    this.r.setPixelRatio(dpr);
    this.r.setSize(w, h, false);
    this.r.domElement.style.width = w + 'px'; this.r.domElement.style.height = h + 'px';
    const W = Math.max(2, Math.floor(w * dpr)), H = Math.max(2, Math.floor(h * dpr));
    this.W = W; this.H = H;
    const opt = { type: this.rtType, depthBuffer: true, colorSpace: THREE.LinearSRGBColorSpace };
    this.rtScene?.dispose(); this.rtA?.dispose(); this.rtB?.dispose();
    this.rtScene = new THREE.WebGLRenderTarget(W, H, opt);
    const bw = Math.max(2, W >> 2), bh = Math.max(2, H >> 2);
    this.rtA = new THREE.WebGLRenderTarget(bw, bh, { type: this.rtType, depthBuffer: false });
    this.rtB = new THREE.WebGLRenderTarget(bw, bh, { type: this.rtType, depthBuffer: false });
    this.comp.m.uniforms.res.value.set(W, H);
    this.onResize && this.onResize(w, h);
  }

  setTier(t) {
    t = Math.max(0, Math.min(2, t));
    if (t === this.tier) return;
    this.tier = t;
    this.r.shadowMap.enabled = t > 0;
    this._needResize = true; // bir sonraki çizimden hemen önce
  }

  // FPS ölçüp kaliteyi otomatik ayarlar. Kademe (gölge/bloom) yalnızca düşer, asla geri çıkmaz (gidip gelme olmasın);
  // çözünürlük ölçeği ise uzun süre rahat kare hızı görülürse yavaşça geri yükselir. Yükselttikten sonra yine
  // yavaşlarsa o ölçek "denendi, olmadı" sayılır ve bir daha denenmez (salınım yok).
  // Eşik 1/28 sn: iPhone Düşük Güç Modu'nun sabit 30 fps'i "yavaş" sayılmaz. Değişiklikler bir sonraki karenin
  // başında, çizimden önce uygulanır.
  measure(dt) {
    if (dt > 0.1) return; // sekme arka plandaydı / yükleme ya da derleme takılması: pencereye alma
    this._frameTimes.push(dt);
    if (this._frameTimes.length < 150) return;
    const sorted = this._frameTimes.slice().sort((a, b) => a - b);
    const med = sorted[sorted.length >> 1];
    this._frameTimes.length = 0;
    if (this._sinceUp != null && ++this._sinceUp > 6) this._sinceUp = null; // yükseltmeden sonraki ~15 sn izlenir
    if (this._tierCooldown > 0) { this._tierCooldown--; return; }
    const slow = med > 1 / 28, fast = med < 1 / 52;
    this._slow = slow ? (this._slow || 0) + 1 : 0;
    this._fast = fast ? this._fast + 1 : 0;
    if (this._slow >= 2) { // iki ardışık yavaş pencere (~10 sn)
      this._slow = 0; this._fast = 0; this._tierCooldown = 2;
      // az önceki yükseltme kaldırılamadı: bu ölçek bir daha denenmez
      if (this._sinceUp != null) { this._maxScale = this.scale - 0.125; this._upFails++; this._sinceUp = null; }
      if (this.tier === 2) { this.setTier(1); return; }
      if (this.scale > 0.76) { this.scale = Math.max(0.75, this.scale - 0.125); this._needResize = true; }
      return;
    }
    // ~20 sn boyunca rahat (≥52 fps) → ölçeği bir adım geri yükselt (yalnızca daha önce kaldırabildiği düzeye)
    if (this._fast >= 8 && this.scale < Math.min(1, this._maxScale) - 0.01 && this._upFails < 2) {
      this._fast = 0; this._tierCooldown = 2; this._sinceUp = 0;
      this.scale = Math.min(1, this.scale + 0.125); this._needResize = true;
    }
  }

  // Bölüm kurulunca gölgelendiricileri önceden derle (ilk görünüşte oyun içinde takılma olmasın). Sahne çizimiyle
  // aynı durumda (hedef doku, ton eşleme) derlenir ki önbellek anahtarı tutsun.
  precompile(scene, camera) {
    try {
      if (this._needResize) this.resize();
      if (this.tier === 0) { this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.setRenderTarget(null); }
      else { this.r.toneMapping = THREE.NoToneMapping; this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.setRenderTarget(this.rtScene); }
      const p = this.r.compileAsync ? this.r.compileAsync(scene, camera) : this.r.compile(scene, camera);
      p?.catch?.(() => {});
      this.r.setRenderTarget(null);
    } catch (e) { console.warn('precompile', e); }
  }

  render(scene, camera, time) {
    if (this._needResize) this.resize();
    const p = this.post, u = this.comp.m.uniforms;
    if (this.tier === 0) {
      // Post yok: doğrudan ekrana, renderer tonemap ile
      this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = p.exposure;
      this.r.outputColorSpace = THREE.SRGBColorSpace;
      this.r.setRenderTarget(null); this.r.render(scene, camera);
      return;
    }
    this.r.toneMapping = THREE.NoToneMapping; this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r.setRenderTarget(this.rtScene);
    this.r.render(scene, camera);
    const useBloom = this.tier >= 1 && p.bloom > 0.01;
    if (useBloom) {
      this.bright.m.uniforms.tDiffuse.value = this.rtScene.texture;
      this.bright.m.uniforms.srcTexel.value.set(1 / this.rtScene.width, 1 / this.rtScene.height);
      this.r.setRenderTarget(this.rtA); this.r.render(this.bright.s, this._fsCam);
      const bw = this.rtA.width, bh = this.rtA.height;
      for (let i = 0; i < (this.tier === 2 ? 3 : 2); i++) {
        this.blur.m.uniforms.tDiffuse.value = this.rtA.texture; this.blur.m.uniforms.dir.value.set(1 / bw * (1 + i), 0);
        this.r.setRenderTarget(this.rtB); this.r.render(this.blur.s, this._fsCam);
        this.blur.m.uniforms.tDiffuse.value = this.rtB.texture; this.blur.m.uniforms.dir.value.set(0, 1 / bh * (1 + i));
        this.r.setRenderTarget(this.rtA); this.r.render(this.blur.s, this._fsCam);
      }
    }
    u.tScene.value = this.rtScene.texture; u.tBloom.value = this.rtA.texture; u.useBloom.value = useBloom ? 1 : 0;
    u.time.value = time;
    u.exposure.value = p.exposure; u.bloom.value = p.bloom; u.vignette.value = p.vignette; u.grain.value = p.grain;
    u.ca.value = p.ca; u.letterbox.value = p.letterbox; u.fade.value = p.fade; u.desat.value = p.desat; u.inkAmt.value = p.ink;
    u.flash.value = p.flash; u.contrast.value = p.contrast; u.lift.value.copy(p.lift); u.gain.value.copy(p.gain); u.tint.value.copy(p.tint); u.warmth.value = p.warmth;
    this.r.setRenderTarget(null);
    this.r.render(this.comp.s, this._fsCam);
  }
}
