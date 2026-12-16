// Menü sahnesi: karanlık oda, masada titreyen mum, duvarda yanık aile fotoğrafı.
export const MENU = {
  id: 'menu',
  env: {
    fog: 0x07090c, fogDensity: 0.05, bg: 0x040506, hemi: 0.15, sky: 0x40485a, ground: 0x050506, moon: 0.25,
    grade: { exposure: 1.1, bloom: 0.8, desat: 0.25, warmth: 0.6, vignette: 0.75, grain: 0.06 },
    particles: [['dust', 120, { area: { x: 10, y: 6, z: 6 } }]],
    ambience: 'home', space: 'room',
  },
  build(w) {
    w.block(-8, -1, 16, 1, { mat: 'wood', depth: 6, front: 4, tex: 'wood', color: '#2e241c' });
    w.deco(0, 2.4, -2.2, 16, 5, 0.2, { tex: 'wallpaper', color: '#2f3530' });
    w.prop('table', 0.6, 0, -0.6, { height: 0.8 });
    w.prop('chair', -0.6, 0, -0.9, { height: 0.95, rotY: 0.5 });
    w.prop('candle', 0.7, 0.8, -0.5, { height: 0.22 });
    w.picture('photo', -0.9, 1.75, -2.08, 0.55, 0.55);
    const flame = w.light({ x: 0.7, y: 1.06, z: -0.45, kind: 'soft', point: true, color: 0xffa24a, intensity: 3.2, range: 5, flicker: 0.25, glowSize: 0.35, volume: false });
    w.updaters.push((dt, ww) => { flame.intensity = 3 + Math.sin(ww.time * 13) * 0.25 + Math.sin(ww.time * 31) * 0.15; });
    w.camera.setOverride({ x: 0.1, y: 1.25, dist: 4.2, height: 0.25, k: 0.4, fov: 34 });
    w.updaters.push((dt, ww) => { const o = ww.camera.override; if (o) { o.x = 0.1 + Math.sin(ww.time * 0.07) * 0.4; o.dist = 4.2 - Math.sin(ww.time * 0.05) * 0.3; } });
    return { boy: false };
  },
};
