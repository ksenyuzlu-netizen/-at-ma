// Test durumları: her biri OfflineAudioContext içinde işlenir.
// run(E, at): E = AudioEngine, at(t, fn) = t saniyesinde fn'i çağır (ctx.suspend ile).

import { AUDIO_NAMES } from '../../src/engine/audio.js';

export const CASES = [];
const add = (group, name, dur, run, extra = {}) => CASES.push({ group, name, dur, run, ...extra });

const LONG_SFX = { gate_heavy: 4.5, engine_start: 5, death_fall: 4.5, core_shatter: 6, core_crack: 4, applause_distant: 6, sob: 3.5, film_start: 3.5, film_stop: 3, possess: 3.5, radio_chatter: 3.5, crowd_gasp: 2.5 };

// --- tek seferlik efektler
for (const n of AUDIO_NAMES.sfx) add('sfx', n, LONG_SFX[n] || 2.5, (E, at) => at(0.05, () => E.sfx(n)));
add('sfx', 'sister_giggle(degraded)', 3, (E, at) => at(0.05, () => E.sfx('sister_giggle', { degraded: true })));
add('sfx', 'impact_big @x=18 (far right)', 3, (E, at) => at(0.05, () => E.sfx('impact_big', { x: 18, y: 2 })));
add('sfx', 'whoosh pitch=0.6', 2, (E, at) => at(0.05, () => E.sfx('whoosh', { pitch: 0.6 })));

// --- döngüler (3 s)
const LOOP_PARAMS = { crate_scrape: { speed: 0.7 }, searchlight_motor: { speed: 0.6 }, truck_engine: { rpm: 0.3 }, light_buzz: { pulse: 0.8, pulseRate: 1.3 } };
for (const n of AUDIO_NAMES.loops) {
  add('loop', n, 3, (E, at) => at(0.0, () => {
    const h = E.loop(n, { x: 1, y: 0 });
    for (const [k, v] of Object.entries(LOOP_PARAMS[n] || {})) h.setParam(k, v);
    at(2.4, () => h.stop(0.5));
  }));
}
add('loop', 'hound_growl moving L→R', 3, (E, at) => at(0, () => {
  const h = E.loop('hound_growl', { x: -15, y: 0, anger: 0.9 });
  for (let i = 1; i <= 25; i++) at(i * 0.1, () => h.setPos(-15 + i * 1.2, 0));
}));

// --- ortamlar (6 s)
const amb = (name, params = {}, space) => (E, at) => at(0, () => {
  if (space) E.setSpace(space, 0.01);
  E.setAmbience(name, 0.3);
  for (const [k, v] of Object.entries(params)) E.setAmbienceParam(k, v);
});
add('amb', 'home', 6, amb('home', {}, 'room'));
add('amb', 'home wind=0.9 rain=0.6', 6, amb('home', { wind: 0.9, rain: 0.6 }, 'room'));
add('amb', 'forest', 6, amb('forest', {}, 'forest'));
add('amb', 'forest rain=0.6 wind=1', 6, amb('forest', { rain: 0.6, wind: 1 }, 'forest'));
add('amb', 'town', 6, amb('town', {}, 'street'));
add('amb', 'town pulse=0.9 rate=1.2 crowd=0.8', 6, amb('town', { pulse: 0.9, pulseRate: 1.2, crowd: 0.8 }, 'street'));
add('amb', 'town lights only pulse=1 rate=1.2', 6, amb('town', { pulse: 1, pulseRate: 1.2, rain: 0, crowd: 0, wind: 0 }, 'street'), { wav: true });
add('amb', 'factory', 6, amb('factory', {}, 'hall'));
add('amb', 'factory machine=1 crowd=0.6', 6, amb('factory', { machine: 1, crowd: 0.6 }, 'hall'));
add('amb', 'heart', 8, amb('heart', {}, 'cathedral'));
add('amb', 'silence', 6, amb('silence', {}, 'room'));
add('amb', 'forest + tension=1', 6, amb('forest', { tension: 1 }, 'forest'));
add('amb', 'crossfade home→town', 6, (E, at) => { at(0, () => E.setAmbience('home', 0.2)); at(2, () => { E.setAmbience('town', 2); E.setSpace('street', 1.5); }); });

// --- nefes
for (const st of ['calm', 'exert', 'fear', 'panic']) add('breath', st, 7, (E, at) => at(0, () => E.breath(st)));
add('breath', 'exert→hold→calm', 7, (E, at) => { at(0, () => E.breath('exert')); at(2.5, () => E.breath('hold')); at(4.5, () => E.breath('calm')); });
add('breath', 'calm→gasp', 5, (E, at) => { at(0, () => E.breath('calm')); at(1.5, () => E.breath('gasp')); });

// --- ayak sesleri: 4 yürüme + 2 koşma adımı, ve iniş
for (const s of AUDIO_NAMES.surfaces) {
  add('step', s, 2.6, (E, at) => {
    for (let i = 0; i < 4; i++) at(0.05 + i * 0.42, () => E.footstep(s, i % 2 ? 0.3 : -0.3, 0, 0.8));
    for (let i = 0; i < 2; i++) at(1.8 + i * 0.26, () => E.footstep(s, 0, 0, 1.5));
  });
  add('land', s, 1.5, (E, at) => at(0.05, () => E.land(s, 0, 0, 1)));
}

// --- kalp atışı
add('heart', 'heartbeat 80bpm', 5, (E, at) => at(0, () => E.setHeartbeat(80, 1)));
add('heart', 'heartbeat 70→150', 6, (E, at) => { at(0, () => E.setHeartbeat(70, 0.8)); at(1, () => E.setHeartbeat(150, 1)); });

// --- müzik
add('music', 'lullaby degrade=0', 14, (E, at) => at(0, () => E.music('lullaby', { degrade: 0, fade: 0.1 })), { wav: true });
add('music', 'lullaby degrade=0.5', 14, (E, at) => at(0, () => E.music('lullaby', { degrade: 0.5, fade: 0.1 })), { wav: true });
add('music', 'lullaby degrade=1', 14, (E, at) => at(0, () => E.music('lullaby', { degrade: 1, fade: 0.1 })), { wav: true });
add('music', 'chase intensity=0.3', 8, (E, at) => at(0, () => E.music('chase', { intensity: 0.3, fade: 0.1 })));
add('music', 'chase intensity=1', 9, (E, at) => at(0, () => E.music('chase', { intensity: 1, fade: 0.1 })), { wav: true });
add('music', 'final', 16, (E, at) => at(0, () => E.music('final', { fade: 0.1 })), { wav: true });
add('music', 'lullaby→chase crossfade', 8, (E, at) => { at(0, () => E.music('lullaby', { fade: 0.1 })); at(3, () => E.music('chase', { intensity: 0.7 })); });

// --- stinger'lar
for (const k of AUDIO_NAMES.stingers) add('stinger', k, 7, (E, at) => at(0.05, () => E.stinger(k)), { wav: true });
add('stinger', 'forest+silence→shock', 7, (E, at) => {
  at(0, () => { E.setSpace('forest', 0.01); E.setAmbience('forest', 0.2); E.music('lullaby', { degrade: 0.4, fade: 0.2 }); });
  at(2, () => E.silence(3));
  at(3.3, () => E.stinger('shock'));
}, { wav: true });

// --- tam karışım (yük testi)
add('mix', 'forest chase scene', 12, (E, at) => {
  at(0, () => {
    E.setSpace('forest', 0.01); E.setAmbience('forest', 0.3); E.setAmbienceParam('rain', 0.4); E.setAmbienceParam('tension', 0.6);
    E.music('chase', { intensity: 0.8, fade: 0.5 }); E.breath('panic'); E.setHeartbeat(140, 0.8);
    const h = E.loop('hound_growl', { x: -10, y: 0 });
    for (let i = 0; i < 100; i++) at(0.1 + i * 0.1, () => { E.setListener(i * 0.35, 0); h.setPos(-10 + i * 0.37, 0); });
  });
  for (let i = 0; i < 40; i++) at(0.2 + i * 0.27, () => E.footstep(i % 3 ? 'dirt' : 'grass', i * 0.35, 0, 1.4));
  at(2, () => E.sfx('hound_bark', { x: -6, y: 0 }));
  at(4, () => E.sfx('flashlight_click', { x: 8, y: 1 }));
  at(4.2, () => E.sfx('radio_chatter', { x: 8, y: 1 }));
  at(6, () => E.land('dirt', 7, 0, 1.2));
  at(8, () => E.sfx('catch'));
  at(8.05, () => E.stinger('shock'));
}, { wav: true });

add('mix', 'factory heart scene', 10, (E, at) => {
  at(0, () => {
    E.setSpace('hall', 0.01); E.setAmbience('factory', 0.3); E.music('lullaby', { degrade: 0.8, fade: 0.3 }); E.breath('fear');
    E.loop('conveyor', { x: 3, y: 0 }); E.loop('steam_leak', { x: -6, y: 1 });
    const c = E.loop('crowd_shuffle', { x: 10, y: 0 }); c.setParam('count', 0.8);
  });
  for (let i = 0; i < 12; i++) at(0.3 + i * 0.5, () => E.footstep(i % 2 ? 'metal' : 'grate', 0, 0, 0.8));
  at(3, () => E.sfx('jar_clink', { x: 2, y: 1 }));
  at(5, () => { E.setSpace('cathedral', 2); E.setAmbience('heart', 3); });
  at(7, () => E.stinger('reveal'));
}, { wav: true });

export const WAV_ALWAYS = new Set(['shadow_tear', 'shadow_return', 'catch', 'hound_bark', 'hound_snarl', 'sister_giggle', 'sister_giggle(degraded)', 'sob', 'gasp', 'core_shatter', 'impact_big', 'door_slam', 'glass_break', 'radio_chatter', 'heart', 'factory', 'town pulse=0.9 rate=1.2 crowd=0.8', 'forest', 'home', 'panic', 'calm', 'exert', 'heartbeat 80bpm', 'wood', 'metal', 'water', 'snow', 'core_hum', 'whisper', 'crowd_gasp', 'applause_distant']);
