// Kullanım: node tools/test/play.mjs "<query>" out.png [script.json] [--mobile]
// script: [[ "down","ArrowRight" ], ["wait", 1000], ["up","ArrowRight"], ["shot","name"] ...]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PW || 'playwright');
const [,, query, out, scriptFile] = process.argv;
const mobile = process.argv.includes('--mobile');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const ctx = mobile ? await b.newContext({ ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 }) : await b.newContext({ viewport: { width: 1280, height: 640 } });
const p = await ctx.newPage();
const errs = [];
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', e => errs.push('PAGEERR: ' + e.message + '\n' + e.stack));
await p.goto('http://localhost:5173/?' + query);
await p.waitForFunction(() => window.__game && window.__game.world, null, { timeout: 120000 });
await p.waitForTimeout(+(process.env.WAIT || 2500));
const steps = scriptFile ? JSON.parse(fs.readFileSync(scriptFile, 'utf8')) : [];
const base = out.replace(/\.png$/, '');
for (const [op, a] of steps) {
  if (op === 'down') await p.keyboard.down(a);
  else if (op === 'up') await p.keyboard.up(a);
  else if (op === 'press') await p.keyboard.press(a);
  else if (op === 'wait') await p.waitForTimeout(a);
  else if (op === 'shot') await p.screenshot({ path: `${base}_${a}.png` });
  else if (op === 'eval') console.log('eval:', JSON.stringify(await p.evaluate(a)));
}
await p.screenshot({ path: out });
const info = await p.evaluate(() => { const g = window.__game, w = g.world; const b = w.boy; return { fps: g.renderer.tier, boy: b && { x: +b.x.toFixed(2), y: +b.y.toFixed(2), dead: b.dead, state: b.anim.currentName }, ents: w.entities.length, cut: !!w.cutscene }; });
console.log(JSON.stringify(info));
console.log(errs.slice(0, 15).join('\n'));
await b.close();
