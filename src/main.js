// Giriş noktası: varlıkları yükle, ses motorunu kur, menüyü göster.
import { loadAll } from './engine/assets.js';
import { NullAudio } from './engine/nullaudio.js';
import { AudioEngine, AUDIO_NAMES } from './engine/audio.js';
import { Game } from './game/game.js';
import { LEVELS } from './levels/index.js';
import { MENU } from './levels/menu.js';
import { SANDBOX } from './levels/sandbox.js';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);

// Bölüm betiklerinde kullanılan takma adlar → ses motorundaki gerçek adlar
const SFX_ALIAS = {
  giggle: 'sister_giggle', door_bang: 'door_slam', jar_open: 'jar_clink', jar_close: 'jar_clink', suck: 'whoosh',
  paper: 'paper', brake: 'brake', stomp: 'thud', alarm: 'radio_chatter', creak: 'wood_creak', shatter: 'glass_break',
};
async function makeAudio() {
  try {
    const a = new AudioEngine();
    const sfx = a.sfx.bind(a), warned = new Set();
    a.sfx = (n, o) => {
      const r = SFX_ALIAS[n] || n;
      if (!AUDIO_NAMES.sfx.includes(r)) { if (!warned.has(n)) { warned.add(n); console.warn('bilinmeyen ses:', n); } return null; }
      return sfx(r, o);
    };
    return a;
  } catch (e) { console.warn('Ses motoru açılamadı, sessiz devam:', e); return new NullAudio(); }
}

const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="#e7dcc8"/></svg>',
  photo: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="1.5" fill="none" stroke="#e7dcc8" stroke-width="1.6"/><circle cx="9" cy="10" r="2" fill="#e7dcc8"/><path d="M4 18l5-5 3 3 3-4 5 6" fill="none" stroke="#e7dcc8" stroke-width="1.6"/></svg>',
  phones: '<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0116 0v3" fill="none" stroke="#e7dcc8" stroke-width="1.6"/><rect x="3" y="14" width="4" height="6" rx="1.5" fill="#e7dcc8"/><rect x="17" y="14" width="4" height="6" rx="1.5" fill="#e7dcc8"/></svg>',
  speaker: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="#e7dcc8"/><path d="M15 9.2a4 4 0 010 5.6M17.6 6.8a7.4 7.4 0 010 10.4" fill="none" stroke="#e7dcc8" stroke-width="1.6" stroke-linecap="round"/></svg>',
};
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];

async function boot() {
  const bar = $('#progress');
  const audio = await makeAudio();
  await loadAll(p => { bar.style.width = Math.round(p * 100) + '%'; });
  const game = new Game(audio);
  window.__game = game; // test/hata ayıklama için
  game.start();

  const menu = document.createElement('div');
  menu.id = 'menu';
  document.body.appendChild(menu);

  // ses çıkışı: kulaklık (tam bas) / hoparlör (telefon hoparlörüne göre süzülmüş). Tercih saklanır.
  const HPKEY = 'golgesiz.hp';
  const hpOn = () => { try { return localStorage.getItem(HPKEY) === '1'; } catch { return false; } };
  game.audio.setOutputProfile?.(hpOn() ? 'full' : 'auto');
  const renderMenu = () => {
    const s = game.save;
    const chapters = LEVELS.map((l, i) => `<button data-ch="${i}" ${i > s.maxChapter ? 'disabled' : ''} aria-label="Bölüm ${i}">${i === 0 ? '·' : ROMAN[i] || i}</button>`).join('');
    const photos = s.photos.length ? `<div class="hp">${ICON.photo}<span style="color:#e7dcc8;font:14px Georgia">${s.photos.length}/6</span></div>` : '';
    // ses çıkışı düğmesi yalnızca simge: hoparlör / kulaklık (yazısız menü)
    const hp = `<button class="hpbtn ${hpOn() ? 'on' : ''}" data-hp="1" aria-label="${hpOn() ? 'Kulaklık' : 'Hoparlör'}">${hpOn() ? ICON.phones : ICON.speaker}</button>`;
    menu.innerHTML = `<div class="top"><h1>GÖLGESİZ</h1>
      <div class="row"><button data-a="play" aria-label="Oyna">${ICON.play}</button></div></div>
      <div class="bottom">${s.maxChapter > 0 ? `<div class="chapters">${chapters}</div>` : ''}
      <div class="foot">${hp}${photos}</div></div>`;
  };

  const showMenu = async () => {
    renderMenu();
    menu.classList.remove('hide');
    await game.loadScene(MENU, 0, { fadeIn: 2.5 });
    game.audio.music('lullaby', { degrade: 0.1, gain: 0.5 });
  };
  game.onMenu = async () => { await game.world?.tween(game.renderer.post, 'fade', 1, 1.2); showMenu(); };

  menu.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    game.audio.unlock();
    if (b.dataset.hp) {
      const on = !hpOn(); try { localStorage.setItem(HPKEY, on ? '1' : '0'); } catch {}
      game.audio.setOutputProfile?.(on ? 'full' : 'auto'); renderMenu(); return;
    }
    menu.classList.add('hide');
    game.audio.music('none');
    await game.world?.tween(game.renderer.post, 'fade', 1, 1.2);
    if (b.dataset.a === 'play') await game.loadLevel(game.save.chapter || 0, game.save.cp || 0, { fadeIn: 2 });
    else await game.loadLevel(+b.dataset.ch, 0, { fadeIn: 2 });
  });

  // ses ancak bir dokunuşla açılabilir: sayfanın herhangi bir yerine ilk dokunuşta (menü boşluğu dahil) aç
  const unlock = () => game.audio.unlock();
  for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(ev, unlock, { capture: true, passive: true });

  // Hata ayıklama: ?chapter=N&cp=M doğrudan bölüme gider
  if (params.has('sandbox')) { $('#boot').classList.add('hide'); menu.classList.add('hide'); await game.loadScene(SANDBOX, 0, { fadeIn: 0.3 }); game.state = 'play'; game.input.showShadowButton(true); }
  else if (params.has('chapter')) {
    $('#boot').classList.add('hide');
    menu.classList.add('hide');
    await game.loadLevel(+params.get('chapter'), +(params.get('cp') || 0), { fadeIn: 0.5 });
  } else {
    // ilk açılış: menü arkada hazırlanır, alev "dokun" der; dokununca ses açılır ve ninni menüyle birlikte gelir
    await showMenu();
    const boot = $('#boot');
    if (!(game.audio instanceof NullAudio) && !game.audio.ready) {
      boot.classList.add('ready');
      await new Promise(res => { const go = () => { boot.removeEventListener('pointerup', go); removeEventListener('keydown', go); res(); }; boot.addEventListener('pointerup', go); addEventListener('keydown', go); });
    }
    boot.classList.add('hide');
  }
}

boot();
