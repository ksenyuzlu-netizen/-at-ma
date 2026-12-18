// Girdi: klavye + dokunmatik (iPhone) + gamepad.
// Oyun her karede input.update() çağırır; sonra axisX, jumpPressed vb. okunur.
const ICON = {
  jump: '<svg viewBox="0 0 24 24"><path d="M5 15l7-7 7 7" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  grab: '<svg viewBox="0 0 24 24"><path d="M7 12V7a1.5 1.5 0 013 0v4M10 11V5.5a1.5 1.5 0 013 0V11M13 11V6.5a1.5 1.5 0 013 0V12M16 12v-2.5a1.5 1.5 0 013 0V15a6 6 0 01-6 6h-1a6 6 0 01-5-2.7L4.5 14a1.6 1.6 0 012.5-2" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shadow: '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="2.4" fill="#fff"/><path d="M9 9.5c-2 0-3 1.4-3 3.4V17h2v4h2v-4h2v-4.1c0-2-1-3.4-3-3.4z" fill="#fff"/><circle cx="16" cy="7" r="2.2" fill="none" stroke="#fff" stroke-width="1.4"/><path d="M16 10.3c-1.8 0-2.7 1.2-2.7 3V17h1.8v4h1.8v-4h1.8v-3.7c0-1.8-.9-3-2.7-3z" fill="none" stroke="#fff" stroke-width="1.4"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1" fill="#fff"/><rect x="14" y="5" width="4" height="14" rx="1" fill="#fff"/></svg>',
};

export class Input {
  constructor(uiRoot) {
    this.axisX = 0; this.axisY = 0;
    this.jumpHeld = false; this.grabHeld = false;
    this.jumpPressed = false; this.shadowPressed = false; this.grabPressed = false; this.anyPressed = false;
    this.pausePressed = false;
    this.locked = false; // sinematiklerde oyuncu girdisi kapalı
    this.isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
    this._keys = new Set();
    this._edge = { jump: false, shadow: false, grab: false, any: false, pause: false };
    this._touch = { stickId: null, ox: 0, oy: 0, x: 0, y: 0, jump: false, grab: false };
    this._prevPad = {};
    this.onFirstGesture = null;
    this._bindKeys();
    this._buildTouch(uiRoot);
  }

  _gesture() { if (this.onFirstGesture) { const f = this.onFirstGesture; f(); } }

  _bindKeys() {
    const map = { Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyQ: 'shadow', KeyE: 'shadow', ShiftLeft: 'grab', ShiftRight: 'grab', KeyF: 'grab', Escape: 'pause', KeyP: 'pause' };
    addEventListener('keydown', e => {
      this._gesture();
      if (e.repeat) return;
      this._keys.add(e.code);
      this._edge.any = true;
      const a = map[e.code];
      if (a) { this._edge[a] = true; e.preventDefault(); }
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    addEventListener('keyup', e => this._keys.delete(e.code));
    addEventListener('blur', () => this._keys.clear());
  }

  _buildTouch(root) {
    const wrap = document.createElement('div');
    wrap.className = 'touch';
    root.appendChild(wrap);
    this.touchEl = wrap;
    const stick = document.createElement('div'); stick.className = 'stick'; stick.innerHTML = '<i></i>';
    wrap.appendChild(stick);
    const mk = (cls, icon) => { const b = document.createElement('div'); b.className = 'btn ' + cls; b.innerHTML = ICON[icon]; wrap.appendChild(b); return b; };
    this.btn = { jump: mk('jump', 'jump'), grab: mk('grab', 'grab'), shadow: mk('shadow', 'shadow'), pause: mk('pause', 'pause') };
    this.btn.shadow.classList.add('hidden');
    if (!this.isTouch) for (const k of ['jump', 'grab', 'shadow']) this.btn[k].style.display = 'none';

    const bindBtn = (el, name) => {
      el.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation(); this._gesture();
        el.setPointerCapture?.(e.pointerId);
        el.classList.add('down'); this._edge[name] = true; this._edge.any = true;
        if (name === 'jump') this._touch.jump = true;
        if (name === 'grab') this._touch.grab = true;
      });
      const up = () => { el.classList.remove('down'); if (name === 'jump') this._touch.jump = false; if (name === 'grab') this._touch.grab = false; };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    };
    for (const k of Object.keys(this.btn)) bindBtn(this.btn[k], k);

    // Sol yarı: görünmez sanal analog. Sağ yarı: zıpla/tut/gölge butonları (boş yere dokunmak yalnızca "herhangi bir tuş" sayılır).
    const t = this._touch;
    const surface = document.getElementById('game');
    surface.addEventListener('pointerdown', e => {
      this._gesture(); this._edge.any = true;
      if (e.pointerType === 'mouse') return;
      if (e.clientX < innerWidth * 0.5 && t.stickId === null) {
        t.stickId = e.pointerId; t.ox = t.x = e.clientX; t.oy = t.y = e.clientY;
        stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.classList.add('on');
        stick.firstChild.style.transform = 'translate(0,0)';
      }
    });
    surface.addEventListener('pointermove', e => {
      if (e.pointerId !== t.stickId) return;
      t.x = e.clientX; t.y = e.clientY;
      // merkez parmağı takip eder: parmak 48 px'ten öteye kayınca merkez de sürüklenir, böylece geri dönmek
      // için baştan sona kaydırmak gerekmez (yön değişimi anında)
      const R = 48; let ddx = t.x - t.ox, ddy = t.y - t.oy; const L = Math.hypot(ddx, ddy);
      if (L > R) { const k = (L - R) / L; t.ox += ddx * k; t.oy += ddy * k; ddx = t.x - t.ox; ddy = t.y - t.oy; stick.style.left = t.ox + 'px'; stick.style.top = t.oy + 'px'; }
      stick.firstChild.style.transform = `translate(${ddx}px,${ddy}px)`;
    });
    const end = e => { if (e.pointerId === t.stickId) { t.stickId = null; stick.classList.remove('on'); } };
    surface.addEventListener('pointerup', end); surface.addEventListener('pointercancel', end);
    // iOS: çift dokunma ile yakınlaştırmayı ve kaydırmayı engelle
    document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    document.addEventListener('gesturestart', e => e.preventDefault());
    document.addEventListener('dblclick', e => e.preventDefault());
  }

  // alt adımlı güncellemede tek seferlik girdiler (zıpla/tut/gölge) yalnızca ilk alt adımda okunsun
  consumeEdges() { this.jumpPressed = this.shadowPressed = this.grabPressed = this.anyPressed = this.pausePressed = false; }

  showShadowButton(on) { this.btn.shadow.classList.toggle('hidden', !on); this.shadowUnlocked = on; }
  setTouchVisible(on) { this.touchEl.classList.toggle('fade', !on); }

  update() {
    const k = this._keys;
    let ax = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0);
    let ay = (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0) - (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0);
    // Klavyede varsayılan koşmaktır; Ctrl/Alt basılıysa yürür
    if (ax && (k.has('ControlLeft') || k.has('AltLeft'))) ax *= 0.5;
    let jh = k.has('Space') || k.has('ArrowUp') || k.has('KeyW');
    let gh = k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyF');

    const t = this._touch;
    if (t.stickId !== null) {
      const dx = (t.x - t.ox) / 48, dy = (t.y - t.oy) / 48;
      const mx = Math.max(-1, Math.min(1, dx));
      // ölü bölgeden sonra yeniden ölçekle: küçük hareket yavaş yürüme, sona doğru koşu (kademeli, sıçramasız)
      ax = Math.abs(mx) < 0.12 ? 0 : Math.sign(mx) * Math.min(1, (Math.abs(mx) - 0.12) / 0.8);
      ay = -Math.max(-1, Math.min(1, dy));
      if (Math.abs(ay) < 0.35) ay = 0;
    }
    jh = jh || t.jump; gh = gh || t.grab;

    // Gamepad
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = pads && pads[0];
    if (p) {
      const gx = p.axes[0] || 0, gy = p.axes[1] || 0;
      if (Math.abs(gx) > 0.2) ax = gx;
      if (Math.abs(gy) > 0.5) ay = -gy;
      if (p.buttons[14]?.pressed) ax = -1; if (p.buttons[15]?.pressed) ax = 1; if (p.buttons[13]?.pressed) ay = -1;
      const b = i => !!p.buttons[i]?.pressed;
      const edge = (i, name) => { if (b(i) && !this._prevPad[i]) { this._edge[name] = true; this._edge.any = true; } this._prevPad[i] = b(i); };
      edge(0, 'jump'); edge(2, 'grab'); edge(3, 'shadow'); edge(1, 'shadow'); edge(9, 'pause');
      jh = jh || b(0); gh = gh || b(2) || b(7) || b(5);
    }

    this.axisX = ax; this.axisY = ay; this.jumpHeld = jh; this.grabHeld = gh;
    this.jumpPressed = this._edge.jump; this.shadowPressed = this._edge.shadow; this.grabPressed = this._edge.grab;
    this.anyPressed = this._edge.any; this.pausePressed = this._edge.pause;
    for (const n in this._edge) this._edge[n] = false;
    if (this.locked) { this.axisX = 0; this.axisY = 0; this.jumpHeld = this.grabHeld = false; this.jumpPressed = this.shadowPressed = this.grabPressed = false; }
  }
}
