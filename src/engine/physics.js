// 2D düzlemde (x yatay, y yukarı) AABB çarpışma.
// Katı kutular: {x, y, w, h} sol-alt köşe. Bayraklar: oneWay, grate (gölge geçer), enabled.
export class Solid {
  constructor(x, y, w, h, o = {}) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.oneWay = !!o.oneWay; this.grate = !!o.grate; this.enabled = o.enabled !== false;
    this.mat = o.mat || 'dirt'; this.climb = o.climb !== false && !o.oneWay; // kenarından tutunulabilir mi
    this.mesh = null; this.tag = o.tag || null; this.dynamic = !!o.dynamic;
    this.blocksLight = o.blocksLight !== false; this.blocksShadow = !o.grate;
  }
  get top() { return this.y + this.h; }
  get right() { return this.x + this.w; }
}

export function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// Gövde: konumu ayak orta noktası (x, y). Kutu = [x-w/2, y] .. [x+w/2, y+h]
export function bodyBox(b, h = b.h) { return { x: b.x - b.w / 2, y: b.y, w: b.w, h }; }

// Gövdeyi hareket ettirir, eksen eksen çarpışma çözer. filter(solid) false dönerse yok sayılır.
export function moveBody(b, dx, dy, solids, filter) {
  const res = { hitX: null, hitY: null, ground: null, ceiling: null };
  // X ekseni
  if (dx !== 0) {
    b.x += dx;
    const box = bodyBox(b);
    for (const s of solids) {
      if (!s.enabled || s.oneWay || (filter && !filter(s))) continue;
      if (!overlap(box, s)) continue;
      if (dx > 0) b.x = s.x - b.w / 2 - 1e-4; else b.x = s.right + b.w / 2 + 1e-4;
      box.x = b.x - b.w / 2;
      res.hitX = s;
    }
  }
  // Y ekseni
  if (dy !== 0) {
    const prevY = b.y;
    b.y += dy;
    const box = bodyBox(b);
    for (const s of solids) {
      if (!s.enabled || (filter && !filter(s))) continue;
      if (!overlap(box, s)) continue;
      if (s.oneWay) {
        if (dy < 0 && prevY >= s.top - 0.02 && !b.dropThrough) { b.y = s.top; box.y = b.y; res.hitY = s; res.ground = s; }
        continue;
      }
      if (dy < 0) { b.y = s.top; res.ground = s; } else { b.y = s.y - b.h - 1e-4; res.ceiling = s; }
      box.y = b.y;
      res.hitY = s;
    }
  }
  return res;
}

// Bir noktanın katı içinde olup olmadığı
export function pointSolid(x, y, solids, filter) {
  for (const s of solids) {
    if (!s.enabled || s.oneWay || (filter && !filter(s))) continue;
    if (x > s.x && x < s.right && y > s.y && y < s.top) return s;
  }
  return null;
}

// Kutu katılarla çakışıyor mu
export function boxFree(box, solids, filter) {
  for (const s of solids) {
    if (!s.enabled || s.oneWay || (filter && !filter(s))) continue;
    if (overlap(box, s)) return false;
  }
  return true;
}

// Doğru parçası (ax,ay)->(bx,by) herhangi bir ışık engelleyen kutuyu kesiyor mu (slab yöntemi)
export function segmentBlocked(ax, ay, bx, by, solids, filter) {
  const dx = bx - ax, dy = by - ay;
  for (const s of solids) {
    if (!s.enabled || !s.blocksLight || s.oneWay || (filter && !filter(s))) continue;
    let t0 = 0, t1 = 1;
    const clip = (p, q) => {
      if (p === 0) return q >= 0;
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
      else { if (r < t0) return false; if (r < t1) t1 = r; }
      return true;
    };
    if (clip(-dx, ax - s.x) && clip(dx, s.right - ax) && clip(-dy, ay - s.y) && clip(dy, s.top - ay)) {
      if (t0 < t1 && t1 > 0.001 && t0 < 0.999) return s;
    }
  }
  return null;
}
