import { PENS } from './data/catalog.js';
import { SoundEngine } from './audio/synth.js';
import { MatchController } from './game/match.js';
import { SaveStore } from './game/save.js';
import { Stage } from './render/stage.js';
import { UI } from './ui/app.js';

const canvas = document.getElementById('game');
const loader = document.getElementById('loader');
const setLoaderText = text => {
  loader.querySelector('.ld-sub').textContent = text;
  return new Promise(r => setTimeout(r, 30));
};

async function boot() {
  try {
    await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]);
  } catch {}

  await setLoaderText('Varnishing the desk…');
  const stage = new Stage(canvas);
  SaveStore.load();
  SoundEngine.setMuted(!SaveStore.data.settings.sound);
  SoundEngine.setRoom(SaveStore.data.settings.room !== false);

  await setLoaderText('Polishing the pens…');
  const ui = new UI(stage, opts => {
    const match = new MatchController(stage, opts);
    document.body.classList.add('in-match');
    return match;
  });

  ui.thumbs = stage.thumbnails(Object.keys(PENS));
  ui.home();

  const params = new URLSearchParams(location.search);
  const joinCode = params.get('join');
  if (joinCode && /^[A-Za-z0-9]{4,8}$/.test(joinCode)) {
    const rule = ['extreme', 'lastpen', 'allin'].includes(params.get('r')) ? params.get('r') : 'straight';
    ui.ex = ui.exFresh(rule);
    ui.ex.allowMods = params.get('m') === '1';
    ui.ex.keeps = params.get('k') === '1' && rule !== 'allin';
    ui.ex.vs = 'online';
    ui.ex.guest = true;
    const owned = Object.keys(SaveStore.data.pens);
    const pool = ui.ex.keeps && owned.length ? owned : ['trimax', 'pilotv5', 'writometer'];
    ui.ex.picks[0] = pool.slice(0, ui.exNeed()).map(id => ({ id, mods: [] }));
    ui.joinCode = joinCode.toUpperCase();
    ui.show('join', ui.joinCode);
  }

  window.__lb = { stage, ui, save: SaveStore };

  document.getElementById('fb-tab').onclick = () => {
    SoundEngine.unlock();
    SoundEngine.ui();
    if (!ui.root.classList.contains('hidden')) ui.act('feedback', { dataset: {} });
  };

  let activePtr = null;
  canvas.addEventListener('pointerdown', e => {
    SoundEngine.unlock();
    const m = ui.match;
    if (m) {
      if (activePtr === null) {
        if (m.pointerDown(e.clientX, e.clientY, e.pointerType === 'touch')) {
          activePtr = e.pointerId;
          canvas.setPointerCapture(e.pointerId);
        }
      } else {
        m.cancelAim();
        activePtr = null;
      }
    } else if (ui.current?.name === 'box') {
      ui.boxTap(e.clientX, e.clientY);
    }
  });

  canvas.addEventListener('pointermove', e => {
    const m = ui.match;
    if (!m || (activePtr !== null && e.pointerId !== activePtr)) return;
    m.pointerMove(e.clientX, e.clientY);
    canvas.style.cursor = m.aim ? 'grabbing' : m.hover ? 'grab' : 'default';
  });

  canvas.addEventListener('pointerup', e => {
    if (activePtr === e.pointerId) {
      activePtr = null;
      ui.match?.pointerUp();
    }
  });

  canvas.addEventListener('pointercancel', () => {
    activePtr = null;
    ui.match?.cancelAim();
  });

  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    activePtr = null;
    ui.match?.cancelAim();
  });

  const byId = id => document.getElementById(id);
  byId('mode-flick').onclick = () => { SoundEngine.unlock(); ui.match?.setMode('flick'); };
  byId('mode-shove').onclick = () => { SoundEngine.unlock(); ui.match?.setMode('shove'); };
  byId('view-toggle').onclick = () => { SoundEngine.unlock(); ui.match?.toggleView(); };
  byId('view-side').onclick = () => { SoundEngine.unlock(); ui.match?.rotateTopView(); };
  byId('btn-react').onclick = e => {
    e.stopPropagation();
    SoundEngine.unlock();
    SoundEngine.ui();
    byId('react-menu').classList.toggle('hidden');
  };
  byId('react-menu').onclick = e => {
    const b = e.target.closest('[data-react]');
    if (!b) return;
    e.stopPropagation();
    SoundEngine.unlock();
    ui.match?.sendReact(b.dataset.react);
  };
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('#react-wrap')) byId('react-menu')?.classList.add('hidden');
  });

  const openPause = () => {
    SoundEngine.unlock();
    const m = ui.match;
    if (!m || m.over || m.paused) return;
    if (!m.online) m.paused = true;
    m.cancelAim();
    ui.current = { name: 'pause' };
    ui.render();
  };
  byId('btn-pause').onclick = openPause;

  window.addEventListener('keydown', e => {
    const m = ui.match;
    if (!m) return;
    SoundEngine.unlock();
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      if (m.aim) m.cancelAim();
      else if (m.paused || (!ui.root.classList.contains('hidden') && ui.current?.name === 'pause')) {
        m.paused = false;
        ui.hide();
      } else {
        openPause();
      }
    } else if (k === '1' || k === 'f') m.setMode('flick');
    else if (k === '2' || k === 's') m.setMode('shove');
    else if (k === 'v') m.toggleView();
    else if (k === 'r') m.rotateTopView();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !(ui.match && ui.match.online)) openPause();
    else if (!document.hidden && SaveStore.data?.settings?.sound) SoundEngine.unlock();
  });

  let prev = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    ui.match?.update(dt);
    stage.render(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  loader.classList.add('done');
  setTimeout(() => loader.remove(), 900);
}

boot();
