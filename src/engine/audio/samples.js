// İsteğe bağlı CC0 örnekleri (public/audio, kaynak: public/audio/CREDITS.md).
// Tembel yüklenir; yüklenmezse her ses prosedürel yedeğiyle çalışır.

export const SAMPLE_FILES = {
  whoosh_a: 'whoosh_a.mp3',
  whoosh_b: 'whoosh_b.mp3',
  whoosh_c: 'whoosh_c.mp3',
  rwhoosh: 'rwhoosh.mp3',
  rwhoosh_long: 'rwhoosh_long.mp3',
  slam: 'slam.mp3',
  metal_big: 'metal_big.mp3',
  drum_big: 'drum_big.mp3',
  boom: 'boom.mp3',
  rumble: 'rumble.mp3',
  thud: 'thud.mp3',
  thud_deep: 'thud_deep.mp3',
  cloth_a: 'cloth_a.mp3',
  cloth_b: 'cloth_b.mp3',
  paper_a: 'paper_a.mp3',
  paper_b: 'paper_b.mp3',
  glass: 'glass.mp3',
  splash: 'splash.mp3',
  drip: 'drip.mp3',
  applause: 'applause.mp3',
  latch: 'latch.mp3',
  ratchet: 'ratchet.mp3',
  lock: 'lock.mp3',
  shimmer: 'shimmer.mp3',
};

function decode(ctx, ab) {
  // geri çağırma biçimi: eski Safari dahil her yerde çalışır
  return new Promise((res, rej) => {
    try {
      const p = ctx.decodeAudioData(ab, res, rej);
      if (p && p.catch) p.catch(rej);
    } catch (e) { rej(e); }
  });
}

/** Tüm örnekleri paralel yükler; başarısız olanlar sessizce atlanır. */
export async function loadSamples(ctx, base, onEach) {
  const out = {};
  if (typeof fetch !== 'function') return out;
  const b = base.endsWith('/') ? base : base + '/';
  await Promise.all(Object.entries(SAMPLE_FILES).map(async ([key, file]) => {
    try {
      const r = await fetch(b + file);
      if (!r.ok) return;
      const buf = await decode(ctx, await r.arrayBuffer());
      out[key] = buf;
      if (onEach) onEach(key, buf);
    } catch (e) { /* yedek: prosedürel */ }
  }));
  return out;
}
