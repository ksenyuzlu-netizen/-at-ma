// Başsız Chromium'da tüm sesleri OfflineAudioContext ile işler, tepe/RMS raporu üretir.
// Kullanım:  node tools/audio-test/run.mjs [--filter=metin] [--wav-dir=DIR] [--all-wav] [--fallback] [--no-raw] [--profile=full|speaker]
// Repo kökünden python3 -m http.server ile sunulur (vite gerekmez).

import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(execSync('npm root -g').toString().trim() + '/playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const PORT = +(args.port || 8790);
const WAV_DIR = args['wav-dir'] || '/tmp/claude-0/s/696676138395/scratchpad/audio';
const filter = args.filter ? String(args.filter) : null;

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => consoleErrors.push('[pageerror] ' + e.message));
page.on('requestfailed', (r) => consoleErrors.push('[requestfailed] ' + r.url()));

let exitCode = 0;
try {
  await page.goto(`http://127.0.0.1:${PORT}/tools/audio-test/harness.html`);
  await page.waitForFunction(() => window.harnessReady, null, { timeout: 30000 });
  const list = await page.evaluate(() => window.CASE_LIST);
  mkdirSync(WAV_DIR, { recursive: true });
  const rows = [];
  const f1 = (x) => (x == null ? '   -  ' : Number.isFinite(x) ? x.toFixed(1).padStart(6) : ' -inf ');
  console.log('group   | name                                   |  dur | peak  |  RMS  | maxST | rawPk | ms   | flags');
  for (const c of list) {
    if (filter && !(`${c.group}/${c.name}`).includes(filter)) continue;
    const wav = !!args['all-wav'] || c.wav;
    const r = await page.evaluate(([i, o]) => window.runCase(i, o), [c.i, { wav, raw: !args['no-raw'], fallback: !!args.fallback, profile: args.profile || 'full' }]);
    const flags = [];
    if (r.nan) flags.push('NaN×' + r.nan);
    if (r.silent) flags.push('SILENT');
    if (r.peak > -1) flags.push('CLIP');
    if (r.errors.length) flags.push('ERR');
    if (r.fallback && (r.fallback.silent || r.fallback.nan || r.fallback.errors.length)) flags.push('FALLBACK-BAD');
    if (r.fallback) flags.push(`fb:${r.fallback.peak.toFixed(1)}/${r.fallback.rms.toFixed(1)}`);
    console.log(`${c.group.padEnd(7)} | ${c.name.slice(0, 38).padEnd(38)} | ${String(c.dur).padStart(4)} | ${f1(r.peak)}| ${f1(r.rms)}| ${f1(r.stMax)}| ${f1(r.rawPeak)}| ${String(Math.round(r.ms)).padStart(4)} | ${flags.join(' ')}`);
    if (r.errors.length) console.log('   errors:', r.errors.slice(0, 3).join('\n   '));
    if (r.wav) {
      const fn = `${c.group}__${c.name.replace(/[^a-z0-9_.=-]+/gi, '_')}.wav`;
      writeFileSync(path.join(WAV_DIR, fn), Buffer.from(r.wav, 'base64'));
    }
    if (flags.some((f) => /NaN|SILENT|CLIP|ERR|FALLBACK-BAD/.test(f))) exitCode = 1;
    delete r.wav;
    rows.push({ ...c, ...r });
  }
  writeFileSync(path.join(WAV_DIR, 'report.json'), JSON.stringify(rows, null, 1));
  console.log(`\n${rows.length} cases. console errors/warnings: ${consoleErrors.length}`);
  for (const e of consoleErrors.slice(0, 20)) console.log('  ', e);
  if (consoleErrors.length) exitCode = 1;
} catch (e) {
  console.error(e); exitCode = 2;
} finally {
  await browser.close();
  server.kill();
}
process.exit(exitCode);
