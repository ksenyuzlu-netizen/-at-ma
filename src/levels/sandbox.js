// Mekanik test odası (?sandbox): zemin, basamak, kenar, kutu, ızgara, kol, kapı, avcı, köpek, lamba.
import { Crate, Lever, Door, Plate } from '../entities/objects.js';
import { Hunter, Hound, Worker } from '../entities/creatures.js';

export const SANDBOX = {
  id: 'sandbox',
  env: {
    fog: 0x1a2129, fogDensity: 0.03, bg: 0x10151b, hemi: 0.5, moon: 1.3,
    sky_gradient: [[0, '#0c1016'], [0.6, '#2a3440'], [1, '#3a4652']],
    particles: [['dust', 200]], fogLayers: [{ y: 1, z: -5, opacity: 0.3 }],
    ambience: 'forest', space: 'forest',
  },
  checkpoints: [{ x: 0, y: 0 }],
  build(w) {
    w.ground(-20, 60, 0, { mat: 'dirt', color: '#3a3b36' });
    w.block(6, 0, 1.2, 0.3, { mat: 'wood' });
    w.block(10, 0, 3, 1.5, { mat: 'concrete' });
    w.block(16, 0, 1, 0.9, { mat: 'concrete', depth: 1 }); // alçak tavan için
    w.block(14, 1.6, 6, 0.6, { mat: 'concrete' });
    w.add(new Crate(23, 0));
    w.block(26, 0, 2, 2.2, { mat: 'concrete' });
    w.block(30, 0.0, 0.6, 3, { grate: true, mat: 'grate' });
    w.add(new Lever(32, 0, { onPull: () => door.open(w) }));
    const door = w.add(new Door(34, 0));
    w.add(new Hunter(40, 0, { path: [38, 46] }));
    w.light({ x: 50, y: 4, dir: -Math.PI / 2, angle: 0.5, range: 6, kind: 'lamp', intensity: 30 });
    w.add(new Hound(55, 0, { sleeping: false, facing: -1 }));
    w.add(new Worker(5, 0, { possessable: true }));
    w.add(new Plate(3, 0, { onChange: (d) => console.log('plate', d) }));
    w.ladder(-4, 0, 3.5); w.block(-6, 3.4, 3, 0.4, { mat: 'wood' });
    w.game.save.shadowUnlocked = true;
    return { at: { x: 0, y: 0 } };
  },
};
