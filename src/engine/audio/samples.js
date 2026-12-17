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
  // Kenney "Impact Sounds" + "RPG Audio" (CC0): gerçek ayak sesi, kumaş, gıcırtı, tahta/yumuşak darbe
  st_dirt0: 'st_dirt0.mp3',
  st_dirt1: 'st_dirt1.mp3',
  st_dirt2: 'st_dirt2.mp3',
  st_dirt3: 'st_dirt3.mp3',
  st_dirt4: 'st_dirt4.mp3',
  st_dirt5: 'st_dirt5.mp3',
  st_dirt6: 'st_dirt6.mp3',
  st_dirt7: 'st_dirt7.mp3',
  st_dirt8: 'st_dirt8.mp3',
  st_dirt9: 'st_dirt9.mp3',
  st_grass0: 'st_grass0.mp3',
  st_grass1: 'st_grass1.mp3',
  st_grass2: 'st_grass2.mp3',
  st_grass3: 'st_grass3.mp3',
  st_grass4: 'st_grass4.mp3',
  st_wood0: 'st_wood0.mp3',
  st_wood1: 'st_wood1.mp3',
  st_wood2: 'st_wood2.mp3',
  st_wood3: 'st_wood3.mp3',
  st_wood4: 'st_wood4.mp3',
  st_conc0: 'st_conc0.mp3',
  st_conc1: 'st_conc1.mp3',
  st_conc2: 'st_conc2.mp3',
  st_conc3: 'st_conc3.mp3',
  st_conc4: 'st_conc4.mp3',
  st_carpet0: 'st_carpet0.mp3',
  st_carpet1: 'st_carpet1.mp3',
  st_carpet2: 'st_carpet2.mp3',
  st_carpet3: 'st_carpet3.mp3',
  st_carpet4: 'st_carpet4.mp3',
  kcloth0: 'kcloth0.mp3',
  kcloth1: 'kcloth1.mp3',
  kcloth2: 'kcloth2.mp3',
  kcloth3: 'kcloth3.mp3',
  kcreak0: 'kcreak0.mp3',
  kcreak1: 'kcreak1.mp3',
  kcreak2: 'kcreak2.mp3',
  plank0: 'plank0.mp3',
  plank1: 'plank1.mp3',
  plank2: 'plank2.mp3',
  plank3: 'plank3.mp3',
  plank4: 'plank4.mp3',
  soft0: 'soft0.mp3',
  soft1: 'soft1.mp3',
  soft2: 'soft2.mp3',
  soft3: 'soft3.mp3',
  soft4: 'soft4.mp3',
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
