// Deterministik oynanış testi: node tools/test/sim.mjs "<query>" steps.json out.png
// steps: ["down",key] ["up",key] ["tap",key] ["sim",sec] ["eval",js] ["shot",name] ["tp",x,y]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || 'playwright');
const [,, query, file, out] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
await p.goto('http://localhost:' + (process.env.PORT || 5174) + '/?' + query);
await p.waitForFunction(() => window.__game && window.__game.world && window.__game.world.boy, null, { timeout: 120000 });
await p.waitForTimeout(500);
await p.evaluate(() => { window.__game.manual = true; });
const steps = JSON.parse(fs.readFileSync(file, 'utf8'));
const base = (out || '/tmp/x.png').replace(/\.png$/, '');
const key = (k, down) => p.evaluate(([k, d]) => { const i = window.__game.input; if (d) { i._keys.add(k); const m = { Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyQ: 'shadow', KeyE: 'shadow', ShiftLeft: 'grab', ShiftRight: 'grab', KeyF: 'grab' }[k]; if (m) i._edge[m] = true; } else i._keys.delete(k); }, [k, down]);
for (const st of steps) {
  const [op, a, c] = st;
  if (op === 'down') await key(a, true);
  else if (op === 'up') await key(a, false);
  else if (op === 'tap') { await key(a, true); await p.evaluate(() => window.__game.simulate(1 / 60)); await key(a, false); await p.evaluate(() => window.__game.simulate(1 / 60)); }
  else if (op === 'sim') await p.evaluate(async s => { const g = window.__game; g.simBusy = true; for (let t = 0, n = 0; t < s; t += 1 / 60, n++) { g.simulate(1 / 60); for (let k = 0; k < 12; k++) await null; if (n % 120 === 119) await new Promise(r => setTimeout(r, 0)); } g.simBusy = false; }, a);
  else if (op === 'tp') await p.evaluate(([x, y]) => { const bb = window.__game.world.boy; bb.x = x; bb.y = y; bb.vx = bb.vy = 0; bb.hang = null; window.__game.cam.snap(); }, [a, c]);
  else if (op === 'until') await p.evaluate(async ([js, max]) => { const g = window.__game; const f = new Function('g', 'w', 'return (' + js + ')'); g.simBusy = true; for (let t = 0; t < max; t += 1 / 60) { if (f(g, g.world)) break; g.simulate(1 / 60); for (let k = 0; k < 12; k++) await null; } g.simBusy = false; }, [a, c || 60]);
  else if (op === 'eval') console.log('>', JSON.stringify(await p.evaluate(a)));
  else if (op === 'shot') { await p.evaluate(() => window.__game.simulate(0.05)); await p.waitForTimeout(400); await p.screenshot({ path: `${base}_${a}.png` }); }
  else if (op === 'state') console.log('>', JSON.stringify(await p.evaluate(() => { const w = window.__game.world, b = w.boy, s = w.shadow; return { t: +w.time.toFixed(1), boy: { x: +b.x.toFixed(2), y: +b.y.toFixed(2), a: b.anim.currentName, hang: !!b.hang, dead: b.dead, push: !!b.pushing }, sh: s && { x: +s.x.toFixed(2), y: +s.y.toFixed(2) }, ctrl: w.controlled?.kindName, cut: !!w.cutscene, lvl: window.__game.level.id, cp: window.__game.cp }; })));
}
console.log(errs.slice(0, 10).join('\n') || 'no errors');
await b.close();
