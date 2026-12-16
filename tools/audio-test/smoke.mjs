// Gerçek zamanlı duman testi: board.html'i başsız Chromium'da açar.
//  1) kilit açılmadan önce tüm API çağrıları atmamalı (kuyruk/no-op)
//  2) unlock sonrası bekleyen durum (ortam/müzik/nefes/döngü) uygulanmalı
//  3) tüm sfx/loop/stinger gerçek zamanlı çalınır; konsol hatası olmamalı; sesler temizlenmeli
// Kullanım: node tools/audio-test/smoke.mjs

import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(execSync('npm root -g').toString().trim() + '/playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 8791;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${m.type()}] ${m.text()}`); });
page.on('response', (r) => { if (r.status() >= 400) errs.push('[http ' + r.status() + '] ' + r.url()); });
page.on('pageerror', (e) => errs.push('[pageerror] ' + e.message));
let code = 0;
try {
  await page.goto(`http://127.0.0.1:${PORT}/tools/audio-test/board.html`);
  await page.waitForFunction(() => window.boardReady, null, { timeout: 20000 });

  const pre = await page.evaluate(() => {
    const E = window.E;
    const out = { threw: [] };
    const tryit = (name, fn) => { try { fn(); } catch (e) { out.threw.push(name + ': ' + e.message); } };
    tryit('ready', () => (out.readyBefore = E.ready));
    tryit('setListener', () => E.setListener(1, 2));
    tryit('setSpace', () => E.setSpace('forest'));
    tryit('setAmbience', () => E.setAmbience('forest'));
    tryit('setAmbienceParam', () => E.setAmbienceParam('rain', 0.5));
    tryit('setHeartbeat', () => E.setHeartbeat(90, 0.3));
    tryit('footstep', () => E.footstep('dirt', 0, 0));
    tryit('land', () => E.land('wood', 0, 0));
    tryit('breath', () => E.breath('calm'));
    tryit('sfx', () => E.sfx('whoosh', { x: 1, y: 0 }));
    tryit('loop', () => { out.loop = E.loop('water_drip', { x: 2, y: 0 }); out.loop.setPos(3, 0); out.loop.setParam('x', 1); out.loop.setGain(0.5); });
    tryit('music', () => E.music('lullaby', { degrade: 0.2 }));
    tryit('musicParam', () => E.musicParam('degrade', 0.3));
    tryit('stinger', () => E.stinger('shock'));
    tryit('silence', () => E.silence(1));
    tryit('restore', () => E.restore());
    tryit('duck', () => E.duck(0.5, 1));
    tryit('setMaster', () => E.setMaster(0.9));
    tryit('setPaused', () => { E.setPaused(true); E.setPaused(false); });
    tryit('bad input', () => { E.sfx('nope'); E.loop('nope').stop(); E.footstep('lava', NaN, undefined, NaN); E.setAmbience('mars'); E.music('polka'); E.stinger('x'); E.setAmbienceParam('wind', NaN); });
    window.__preLoop = out.loop;
    delete out.loop;
    return out;
  });
  console.log('pre-unlock:', JSON.stringify(pre));
  if (pre.threw.length) code = 1;

  await page.tap('#unlock');
  await page.waitForFunction(() => window.E.ready, null, { timeout: 10000 });
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => ({ stats: window.E.stats(), music: !!window.E._music, bed: window.E._bed && window.E._bed.name, breath: window.E._br && window.E._br.state, loopLive: window.__preLoop.playing, profile: window.E.outputProfile, space: window.E._conv && window.E._conv.name }));
  console.log('after unlock:', JSON.stringify(after));
  if (!after.music || after.bed !== 'forest' || after.breath !== 'calm' || !after.loopLive || after.space !== 'forest') { console.log('FAIL: pending state not applied'); code = 1; }

  // her şeyi gerçek zamanlı çal
  await page.evaluate(async () => {
    const E = window.E;
    const { AUDIO_NAMES } = await import('/src/engine/audio.js');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const a of AUDIO_NAMES.ambience) { E.setAmbience(a, 0.3); await wait(250); }
    for (const n of AUDIO_NAMES.sfx) { E.sfx(n, { x: Math.random() * 20 - 10, y: 0 }); await wait(40); }
    const hs = AUDIO_NAMES.loops.map((n) => E.loop(n, { x: 3, y: 0 }));
    for (let i = 0; i < 20; i++) { E.setListener(i, 0); for (const h of hs) h.setPos(i * 0.5, 0); await wait(30); }
    for (const h of hs) h.stop(0.2);
    for (const s of AUDIO_NAMES.surfaces) { E.footstep(s, 0, 0, 1); E.land(s, 0, 0, 1); await wait(30); }
    for (const b of AUDIO_NAMES.breath) { E.breath(b); await wait(150); }
    for (const m of AUDIO_NAMES.music) { E.music(m, { intensity: 0.9 }); await wait(300); }
    for (const k of AUDIO_NAMES.stingers) { E.stinger(k); await wait(100); }
    E.setPaused(true); await wait(200); E.setPaused(false);
    E.breath('none'); E.music('none'); E.setAmbience('none', 0.5); E.setHeartbeat(80, 0);
    window.__pre_stop = E.stats();
  });
  await page.waitForTimeout(9000);
  const end = await page.evaluate(() => ({ during: window.__pre_stop, end: window.E.stats() }));
  console.log('stats:', JSON.stringify(end));
  if (end.end.voices > 6) { console.log('FAIL: voices not cleaned up'); code = 1; }
} catch (e) { console.error(e); code = 2; }
console.log('console errors/warnings:', errs.length); for (const e of errs) console.log('  ', e);
if (errs.length) code = code || 1;
await browser.close(); server.kill();
process.exit(code);
