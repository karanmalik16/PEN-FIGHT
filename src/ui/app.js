import * as THREE from 'three';
import {
  CANTEEN_PENS,
  DESKS,
  FREE_PERIOD_LINES,
  FREE_PERIOD_POOL,
  MODS,
  PENS,
  RARITIES,
  REGISTER_BIOS,
  RIVALS,
  STARTER_PENS
} from '../data/catalog.js';
import { SoundEngine } from '../audio/synth.js';
import { SaveStore } from '../game/save.js';
import { Room } from '../net/room.js';
import { applyModSpecs, getPenStats } from '../physics/world.js';
import { playFinale, playPrologue, playRivalIntro } from './cinematics.js';
import { AVATAR_OPTIONS, AVATAR_PRESETS, CHARACTER_LOOKS, SKINS, avatarToLook, makeRandomLook, renderPortrait } from './portraits.js';

const PLAYER_COLORS = ['#5fe0a8', '#ff7a6b', '#58b8ff', '#ffd166', '#c49bff'];
const esc = s =>
  String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const pad2 = n => String(n).padStart(2, '0');
const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || Math.min(innerWidth, innerHeight) < 600;

const EX_RULES = {
  straight: { name: 'Straight Fight', line: 'Stock pens. Best of three.', tag: 'Best of 3', size: 1, mods: false, turnLimit: 24 },
  extreme: { name: 'Extreme Rules', line: 'Fit any mod you like. The bell rings late.', tag: 'Mods on · late bell', size: 1, mods: true, turnLimit: 48 },
  lastpen: { name: 'Last Pen Standing', line: 'Three pens each, one at a time. Lose a round, lose that pen.', tag: '3 pens each', size: 3, mods: false, turnLimit: 24 },
  allin: { name: 'All In', line: '3–5 players. Last pen standing wins.', tag: '3–5 players · Last pen standing', size: 1, mods: false, multi: true, perPlayerLimit: 16 }
};

const EX_VS = {
  cpu: { name: 'Computer', line: 'Pick how good it is.' },
  local: { name: 'Friend, same phone', line: 'Pass the phone between flicks.' },
  online: { name: 'Friend, online', line: 'Send a link. Play on two phones.' }
};

const EX_DIFF = {
  easy: { name: 'Easy', who: 'chintu', k: 0.08, line: 'Chintu. Flicks wherever, misses a lot.' },
  normal: { name: 'Normal', who: 'faizan', k: 0.42, line: 'Neeraj. Aims properly, plays it safe.' },
  hard: { name: 'Hard', who: 'simran', k: 0.74, line: 'Ritik. Reads the desk, punishes the edge.' },
  topper: { name: 'Topper', who: 'kabir', k: 1, line: 'Kabir. Never misses. Good luck.' }
};

const EX_AI = k =>
  k >= 1
    ? { samples: 120, angleNoise: 0.04, powerNoise: 0.05, pMin: 0.35, pMax: 1, safety: 0.85, aggression: 0.95, shove: 0.3, think: 1.1 }
    : { samples: Math.round(10 + k * 80), angleNoise: 0.25 - k * 0.2, powerNoise: 0.25 - k * 0.17, pMin: 0.3, pMax: 0.75 + k * 0.25, safety: 0.4 + k * 0.5, aggression: 0.5 + k * 0.4, shove: 0.15, think: 0.8 };

const MOD_SHORT = {
  band: 'Rubber band',
  coin: '₹1 coin',
  wax: 'Candle wax',
  eraser: 'Eraser',
  post: 'Posted cap',
  refill: 'Brass refill'
};

const sortedPenIds = () => Object.keys(PENS).sort((a, b) => PENS[a].mass * PENS[a].control - PENS[b].mass * PENS[b].control);
const exRival = diff => RIVALS.find(r => r.id === EX_DIFF[diff].who);
const exDef = (pick, rule, modsOn = EX_RULES[rule].mods) => ((EX_RULES[rule].mods || modsOn) && pick.mods?.length ? applyModSpecs(pick.id, pick.mods) : PENS[pick.id]);

function allInCpuRivals(diff, need) {
  const lead = exRival(diff);
  const rest = RIVALS.filter(r => r.id !== lead.id).sort((a, b) => Math.abs(b.rank - lead.rank) < 99 ? (diff === 'easy' ? b.rank - a.rank : a.rank - b.rank) : 0);
  const pool = diff === 'easy' ? RIVALS.slice(0, 5) : diff === 'topper' ? RIVALS.slice(-5).reverse() : RIVALS.slice(2, 8);
  const list = [lead, ...pool.filter(r => r.id !== lead.id), ...rest.filter(r => r.id !== lead.id)];
  return list.slice(0, need);
}

function exCpuPicks(rule, diff, modsOn = EX_RULES[rule].mods) {
  const all = sortedPenIds();
  const k = EX_DIFF[diff].k;
  const count = EX_RULES[rule].size;
  const center = Math.round(k * (all.length - 1));
  const chosen = all.filter((_, i) => Math.abs(i - center) <= 3).sort(() => Math.random() - 0.5).slice(0, count);
  const useMods = !!(EX_RULES[rule].mods || modsOn);
  const modPools = k > 0.7 ? [['coin', 'refill'], ['band', 'coin'], ['refill', 'eraser']] : [['band'], ['wax'], ['coin'], []];
  return chosen.map(id => ({ id, mods: useMods ? modPools[(Math.random() * modPools.length) | 0] : [] }));
}

function statBar(label, valText, norm, refNorm) {
  return `<div class="stat"><span>${label}</span><div class="bar"><b style="width:${Math.max(3, Math.min(100, norm * 100))}%"></b>${refNorm == null ? '' : `<i style="left:${Math.max(0, Math.min(100, refNorm * 100))}%"></i>`}</div><em>${valText}</em></div>`;
}

function renderStats(def, refDef) {
  const s = getPenStats(def);
  const r = refDef ? getPenStats(refDef) : null;
  return `<div class="stats">
    ${statBar('Weight', s.mass.toFixed(1) + ' g', s.mass / 27, r && r.mass / 27)}
    ${statBar('Length', s.len.toFixed(1) + ' cm', (s.len - 12) / 6, r && (r.len - 12) / 6)}
    ${statBar('Grip', 'μ ' + s.grip.toFixed(2), (s.grip - 0.12) / 0.45, r && (r.grip - 0.12) / 0.45)}
    ${statBar('Control', Math.round(s.control * 100), (s.control - 0.45) / 0.5, r && (r.control - 0.45) / 0.5)}
    ${statBar('Bounce', 'e ' + s.bounce.toFixed(2), (s.bounce - 0.2) / 0.55, r && (r.bounce - 0.2) / 0.55)}
    ${statBar('Balance', s.balance.toFixed(0) + '% to cap', (s.balance - 35) / 30, r && (r.balance - 35) / 30)}
  </div>
  <div class="facts"><span>${s.roll}</span>${s.curve ? `<span>${s.curve}</span>` : ''}</div>`;
}

const rarityBadge = def => {
  const r = RARITIES[def.rarity];
  return `<span class="rarity" style="--rc:${r.color}">${r.label}</span>`;
};

function generateOffers(data) {
  const prog = (11 - data.rank) / 10;
  const near = FREE_PERIOD_POOL.filter(o => Math.abs(o.skill - (0.25 + prog * 0.55)) < 0.28);
  return (near.length >= 3 ? near : FREE_PERIOD_POOL)
    .slice()
    .sort(() => Math.random() - 0.5)
    .slice(0, 3)
    .map(o => ({
      name: o.name,
      pen: o.pen,
      skill: o.skill,
      desk: ['classic', 'exam', 'library'][(Math.random() * 3) | 0],
      rep: Math.round((80 + o.skill * 220) / 10) * 10,
      coins: Math.round((20 + o.skill * 60) / 5) * 5,
      ai: {
        samples: Math.round(10 + o.skill * 80),
        angleNoise: 0.25 - o.skill * 0.2,
        powerNoise: 0.25 - o.skill * 0.17,
        pMin: 0.3,
        pMax: 0.75 + o.skill * 0.25,
        safety: 0.4 + o.skill * 0.5,
        aggression: 0.5 + o.skill * 0.4,
        shove: 0.15,
        think: 0.8
      }
    }));
}

async function toggleFullscreen(force) {
  const docEl = document.documentElement;
  const active = !!document.fullscreenElement;
  try {
    if ((force === undefined && !active) || force === true) {
      if (!active && docEl.requestFullscreen) await docEl.requestFullscreen({ navigationUI: 'hide' });
      screen.orientation?.lock?.('portrait').catch(() => {});
    } else if (active && document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch {}
}

const nextChallenger = data => RIVALS.find(r => r.rank === data.rank - 1);
const needWinsFor = (data, rival) => (!rival ? 0 : rival.rank <= 6 ? data.recoveryNeed || 0 : rival.wins);
const curWinsFor = (data, rival) => (rival && rival.rank <= 6 ? data.recoveryWins || 0 : data.classWins || 0);
const canChallenge = (data, rival) =>
  !!rival && data.rep >= rival.rep && curWinsFor(data, rival) >= needWinsFor(data, rival);

function padLineup(picks, need) {
  const out = picks.slice(0, need);
  const fallback = ['trimax', 'pilotv5', 'writometer', 'gripper'].filter(id => !out.some(p => p.id === id));
  while (out.length < need) out.push({ id: fallback.shift(), mods: [] });
  return out;
}

export class UI {
  constructor(stage, startMatchCb) {
    this.stage = stage;
    this.startMatchCb = startMatchCb;
    this.root = document.getElementById('ui');
    this.thumbs = {};
    this.stack = [];
    this.match = null;

    this.root.addEventListener('click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn || btn.disabled) return;
      SoundEngine.unlock();
      if (!['focus', 'sel', 'pick', 'modPen', 'toggleMod', 'buyMod', 'buy', 'challenge'].includes(btn.dataset.act)) {
        SoundEngine.ui();
      }
      if (isMobile && !this.fsTried && ['newStory', 'startStory', 'hub', 'friends', 'exhibition', 'box', 'joinRoom'].includes(btn.dataset.act)) {
        this.fsTried = true;
        toggleFullscreen(true);
      }
      this.act(btn.dataset.act, btn);
    });

    this.root.addEventListener('pointerover', e => {
      const btn = e.target.closest('[data-hover]');
      if (btn) this.hover(btn.dataset.hover);
    });

    this.root.addEventListener('pointerout', e => {
      if (!e.target.closest?.('.list, .ex-strip, .picker, [data-hover]')) return;
      if (e.relatedTarget?.closest?.('.list, .ex-strip, .picker, [data-hover]')) return;
      const cur = this.current?.name;
      if (cur === 'loadout') this.exPenShot();
      else {
        const id = this.selectedPenId(cur);
        if (id) this.hover(id);
      }
    });

    this.root.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.id === 'name-input') { SoundEngine.unlock(); this.act('startStory', e.target); }
      else if (e.key === 'Enter' && e.target.id === 'join-code-input') { SoundEngine.unlock(); this.act('joinWithCode', e.target); }
      else if (e.key === 'Enter' && (e.target.id === 'profile-name' || e.target.id === 'profile-tag')) { SoundEngine.unlock(); this.act('saveProfile', e.target); }
    });

    this.root.addEventListener('input', e => {
      if (e.target.id === 'profile-name') {
        SaveStore.data.name = (e.target.value || '').trim().slice(0, 14);
        CHARACTER_LOOKS.you.name = SaveStore.data.name || 'You';
        const nm = this.root.querySelector('.id-card-name');
        if (nm) nm.textContent = SaveStore.data.name || 'You';
      } else if (e.target.id === 'profile-tag') {
        SaveStore.data.benchTag = (e.target.value || '').trim().slice(0, 24);
        const tg = this.root.querySelector('.id-card-tag-txt');
        if (tg) tg.textContent = SaveStore.data.benchTag || 'Where you sit';
      } else if (e.target.id === 'join-code-input') {
        this.joinDraft = e.target.value;
        if (!this.netBusy && this.netStatus) {
          this.netStatus = '';
          this.root.querySelector('.fw-join .err')?.remove();
        }
      }
    });
  }

  img(id, cls) {
    return `<img class="${cls || 'thumb'}" src="${this.thumbs[id] || ''}" alt="${esc(PENS[id].name)}" draggable="false">`;
  }

  show(name, arg, opts = {}) {
    if (!opts.replace && this.current) this.stack.push(this.current);
    this.current = { name, arg };
    this.render();
  }

  back() {
    if (this.current?.name === 'box') {
      if (this._closingBox) return;
      this._closingBox = true;
      this.boxSel = null;
      const screenEl = this.root.querySelector('.screen-box');
      if (screenEl) {
        screenEl.style.pointerEvents = 'none';
        screenEl.style.transition = 'opacity .26s ease-out';
        screenEl.style.opacity = '0';
      }
      const d = this.stage.boxDepth || 18.2;
      this.stage.rig.shot(v3(0, 50 + d * 0.72, 26), v3(0, 1.8, 0.5), { fov: 33, lambda: 2.8 });
      this.stage
        .closeBox(() => SoundEngine.boxClose())
        .then(() => {
          if (this.current?.name !== 'box') return;
          this.stage.rig.shot(v3(-4, 24, 32), v3(-3, 0.8, 1), { fov: 30, lambda: 2.2 });
          return this.stage.dismissBox(0.64, 0.42);
        })
        .then(() => {
          this._closingBox = false;
          if (this.current?.name !== 'box') return;
          this.current = this.stack.pop() || { name: 'title' };
          this.render();
        });
      return;
    }
    if (['online', 'join', 'friends'].includes(this.current?.name) && !this.match) {
      this.net?.close();
      this.net = null;
      this.netBusy = false;
      this.netStatus = '';
    }
    this.current = this.stack.pop() || { name: 'title' };
    this.render();
  }

  home() {
    this._closingBox = false;
    this.stack = [];
    this.current = { name: 'title' };
    this.render();
  }

  goHub() {
    this._closingBox = false;
    this.stack = [{ name: 'title' }];
    this.current = { name: SaveStore.data.needStarter ? 'starter' : 'hub' };
    this.render();
  }

  render() {
    const { name, arg } = this.current;
    const still = this.lastName === name && !this.root.classList.contains('hidden');
    this.lastName = name;
    this.root.innerHTML = `<div class="screen screen-${name} ${still ? 'still' : ''}">${this[name](arg)}</div>`;
    this.root.classList.remove('hidden');

    if (!(still && ['modes', 'opponent', 'friends', 'profile', 'ready', 'online', 'join'].includes(name))) {
      if (still && name === 'loadout') this.exPenShot();
      else this.scene(name, arg);
    }

    if (name === 'result') {
      if (this.fbOpen || !SaveStore.data.fbAsked) this.showFeedback(arg);
    } else {
      this.fbOpen = false;
    }

    const inp = this.root.querySelector('#name-input');
    if (inp) inp.focus();

    const activeChip = this.root.querySelector('.chip-face.on, .chip-face.next, .ex-strip .pick.on');
    if (activeChip) activeChip.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  hide() {
    this.root.classList.add('hidden');
    this.root.innerHTML = '';
    this.lastName = null;
  }

  scene(name, arg) {
    const stage = this.stage;
    const data = SaveStore.data;
    if (name === 'pause' || name === 'result') return;
    const deskId = ['modes', 'opponent', 'friends', 'loadout', 'ready', 'online', 'join'].includes(name) && this.ex?.desk && DESKS[this.ex.desk] ? this.ex.desk : 'classic';
    stage.setDesk(DESKS[deskId], deskId);
    if (name !== 'box' && !stage.boxDismissing) stage.setBox(null);

    if (['modes', 'opponent', 'friends', 'profile', 'loadout', 'ready'].includes(name)) {
      stage.letterbox = false;
      this.exScene(name);
      return;
    }

    stage.letterbox = false;
    const wide = window.innerWidth > 860;
    if (name === 'title' || name === 'howto' || name === 'nameEntry') {
      stage.aperture = 3e-5;
      const owned = Object.keys(data.pens);
      const showcase = [data.prologueDone ? owned[0] || 'reynolds045' : 'montblanc', 'trimax', 'pilotv5', 'natraj'];
      const spots = [
        { x: -14, z: 4, yaw: 0.5, roll: 0.3 },
        { x: 9, z: -3, yaw: -0.9, roll: -0.6 },
        { x: 22, z: 9, yaw: 2.2, roll: 0.2 },
        { x: -4, z: -12, yaw: 0.1, roll: 0 }
      ];
      stage.setShowcase(showcase.map((id, i) => ({ id, ...spots[i] })));
      if (window.innerWidth < window.innerHeight) stage.rig.orbitAround(v3(2, 0, -2), 52, 44, 0.05, 34);
      else stage.rig.orbitAround(v3(2, 0, -1), 62, 22, 0.05, 28);
    } else if (name === 'hub') {
      const r = this.focusRival();
      const myPen = this.bestPen();
      stage.aperture = 6e-5;
      stage.setShowcase([
        { id: myPen, x: -5.5, z: 1.5, yaw: Math.PI / 2 + 0.3, roll: 0.3, def: SaveStore.def(myPen) },
        ...(r ? [{ id: r.pen, x: 6, z: -1, yaw: Math.PI / 2 - 0.25, roll: -0.3 }] : [])
      ]);
      stage.rig.shot(v3(wide ? -10 : 0, 11, wide ? 30 : 46), v3(wide ? -7 : 0, 0.5, wide ? 0 : 6), { fov: 28, lambda: 1.6 });
    } else if (name === 'prematch') {
      const opp = arg.kind === 'list' ? RIVALS.find(r => r.id === arg.id) : arg.offer;
      stage.aperture = 5e-5;
      stage.setShowcase([
        { id: this.pick, x: -3, z: 0, yaw: Math.PI / 2 + 0.2, roll: 0.3, def: SaveStore.def(this.pick) },
        { id: opp.pen, x: 3, z: 0, yaw: Math.PI / 2 - 0.2, roll: -0.3 }
      ]);
      stage.rig.shot(v3(0, 15, 27), v3(0, 0.3, -1), { fov: 30, lambda: 2 });
    } else if (name === 'box') {
      stage.setShowcase([]);
      stage.aperture = 3e-5;
      stage.setBox(this.boxItems(), data.name || 'You');
      const portrait = window.innerWidth < window.innerHeight;
      const d = stage.boxDepth || 18.2;
      if (portrait) stage.rig.shot(v3(0, 70 + d * 0.95, 11), v3(0, 1.8, -1.2), { fov: 36, lambda: 2 });
      else stage.rig.shot(v3(0, 68 + d * 0.88, 10), v3(0, 1.8, -1.2), { fov: 34, lambda: 2 });
      stage.liftBox(null);
    } else if (name === 'starter') {
      stage.aperture = 4e-5;
      this.trio(STARTER_PENS);
    } else if (name === 'classFight') {
      this.trio((data.offers || []).map(o => o.pen));
    } else if (['collection', 'shop', 'local', 'mods', 'boxMod', 'online', 'join'].includes(name)) {
      this.shown = null;
      this.hover(this.selectedPenId(name));
    }
  }

  selectedPenId(name = this.current?.name) {
    if (name === 'mods' || name === 'boxMod') return this.modPen();
    if (name === 'online' || name === 'join') return this.ex?.picks[0][0]?.id || 'trimax';
    if (name === 'shop') return CANTEEN_PENS.includes(this.sel) ? this.sel : 'trimax';
    if (name === 'collection') {
      const firstOwned = Object.keys(SaveStore.data.pens)[0];
      return this.sel && PENS[this.sel] ? this.sel : firstOwned || 'trimax';
    }
    return this.sel || 'trimax';
  }

  hover(id) {
    if (!PENS[id]) return;
    const cur = this.current?.name;
    if (!['collection', 'shop', 'local', 'mods', 'boxMod', 'online', 'join', 'loadout'].includes(cur)) return;
    const def =
      cur === 'loadout'
        ? this.exLoadoutDef()
        : cur === 'mods' || cur === 'boxMod' || cur === 'collection'
          ? SaveStore.def(id)
          : PENS[id];
    const key = id + (def.mods || []).join();
    if (this.shown === key) return;
    this.shown = key;
    const stage = this.stage;
    stage.aperture = 12e-5;
    stage.setShowcase([{ id, def, x: 0, z: 0, yaw: 0, roll: 0, spin: 0.25 }]);
    const wide = window.innerWidth > 860;
    const len = def.len || 14.7;
    const dist = wide ? 30 + len * 0.9 : 34 + len * 1.4;
    const camX = cur === 'boxMod' ? (wide ? -2.2 : 0) : wide ? 1.5 : 0;
    const tgtX = cur === 'boxMod' ? (wide ? -2.2 : 0) : wide ? 1.2 : 0;
    stage.rig.shot(v3(camX, dist * 0.42, dist * 0.9), v3(tgtX, 0.4, wide ? 0 : 4), { fov: 26, lambda: 2.5 });
  }

  trio(ids) {
    const stage = this.stage;
    stage.aperture = 4e-5;
    if (window.innerWidth < window.innerHeight) {
      stage.setShowcase(ids.map((id, i) => ({ id, x: (i - 1) * 2, z: (i - 1) * 3.4 - 6, yaw: 0.08 * (i - 1), roll: 0.3 })));
      stage.rig.shot(v3(0, 30, 12), v3(0, 0, -5.5), { fov: 32, lambda: 1.8 });
    } else {
      stage.setShowcase(ids.map((id, i) => ({ id, x: (i - 1) * 16, z: (i % 2) * 3 - 1, yaw: Math.PI / 2 + (i - 1) * 0.3, roll: 0.3 })));
      stage.rig.shot(v3(0, 33, 39), v3(0, 0, 2), { fov: 32, lambda: 1.8 });
    }
  }

  bestPen() {
    return Object.keys(SaveStore.data.pens).sort((a, b) => PENS[b].mass * PENS[b].control - PENS[a].mass * PENS[a].control)[0] || 'reynolds045';
  }

  focusRival() {
    const d = SaveStore.data;
    return this.focus ? RIVALS.find(r => r.id === this.focus) : nextChallenger(d) || RIVALS[RIVALS.length - 1];
  }

  modPen() {
    const keys = Object.keys(SaveStore.data.pens);
    return keys.includes(this.mp) ? this.mp : keys[0];
  }

  title() {
    const d = SaveStore.data;
    const items = d.prologueDone
      ? [
          ['hub', d.champion ? 'Continue · #1' : `Continue · ${d.rank > 10 ? 'unranked' : '#' + d.rank}`],
          ['friends', 'Play with friends'],
          ['exhibition', 'Exhibition'],
          ['box', 'Geometry box']
        ]
      : [
          ['newStory', 'Story'],
          ['friends', 'Play with friends'],
          ['exhibition', 'Exhibition']
        ];
    return `
      <div class="title-wrap">
        <h1 class="logo">LAST<br>BENCH</h1>
        <nav class="menu">${items.map(([act, lbl], i) => `<button class="item ${i === 0 ? 'primary' : ''}" data-act="${act}"><b>${lbl}</b></button>`).join('')}</nav>
        <div class="title-links"><button class="link" data-act="profile">Profile</button><button class="link" data-act="settings">Settings</button></div>
        <div class="title-foot"><span class="credit">Last Bench · <b>Pen Fight</b> by KRN</span></div>
      </div>`;
  }

  profile() {
    const d = SaveStore.data;
    const av = d.avatar || {};
    const bgHex = AVATAR_OPTIONS.bg.includes(av.bg) ? av.bg : '#5fe0a8';
    const darkenHex = (hex, k = 0.56) => {
      const n = parseInt(hex.slice(1), 16);
      const r = Math.round(((n >> 16) & 255) * (1 - k));
      const g = Math.round(((n >> 8) & 255) * (1 - k));
      const b = Math.round((n & 255) * (1 - k));
      return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
    };
    const accentInk = darkenHex(bgHex, 0.58);
    const editing = !!this.profEdit;
    const tab = ['char', 'look', 'card'].includes(this.profTab) ? this.profTab : 'char';
    const curGender = av.gender === 'girl' ? 'girl' : 'boy';
    const curFace = ['oval', 'round', 'square', 'heart', 'long'].includes(av.face) ? av.face : 'oval';

    const ownedIds = Object.keys(d.pens);
    const best = this.bestPen();
    const cardPen = d.favPen && d.pens[d.favPen] ? d.favPen : best;
    const displayName = d.name || 'You';
    const nxt = nextChallenger(d);
    const beatCount = RIVALS.filter(r => d.beaten?.[r.id]).length;
    const rankLabel = d.champion ? '#01 · CHAMPION' : d.rank <= 10 ? `#${pad2(d.rank)} · ON THE LIST` : 'UNRANKED';
    const stampText = d.champion ? 'TOP BENCH' : beatCount > 0 ? `${beatCount}/${RIVALS.length} BEATEN` : d.prologueDone ? 'CHALLENGER' : 'ROOKIE';

    const standingLine = !d.prologueDone
      ? 'Bench pass ready · Story not started'
      : d.champion
        ? 'Undefeated on the List · #1 Bench'
        : nxt
          ? `${beatCount} of ${RIVALS.length} beaten · <b>${esc(nxt.name)} (#${nxt.rank})</b> is next`
          : `${beatCount} of ${RIVALS.length} beaten`;

    const trophyEntries = Object.entries(d.trophies || {})
      .map(([penId, rid]) => ({ penId, rival: RIVALS.find(r => r.id === rid) }))
      .filter(x => x.rival && PENS[x.penId]);
    const beatenTrophies = RIVALS.filter(r => d.beaten?.[r.id]).map(r => ({ penId: r.pen, rival: r }));
    const allTrophies = trophyEntries.length ? trophyEntries : beatenTrophies;
    const topTrophy = allTrophies.sort((a, b) => a.rival.rank - b.rival.rank)[0] || null;
    const trophyCount = allTrophies.length;

    const pencilSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>';
    const pinSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
    const flagSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/></svg>';

    const totalMatches = (d.record?.w || 0) + (d.record?.l || 0);
    const hasTag = !!d.benchTag;

    const cardHtml = `
      <div class="id-stage ${editing ? 'editing' : ''}" style="--pc:${bgHex};--pc-ink:${accentInk}">
        <div class="id-lanyard" aria-hidden="true">
          <div class="id-strap"><span>LAST BENCH · PEN FIGHT</span></div>
          <div class="id-clasp"><i></i></div>
        </div>
        <div class="id-card ${editing ? 'editing' : ''}">
          <div class="id-slot" aria-hidden="true"></div>
          <button type="button" class="id-pen-clip ${editing ? 'editable' : ''}" data-act="profFocusPen" aria-label="Change signature pen" title="${esc(PENS[cardPen].name)}">
            ${this.img(cardPen, 'id-clip-img')}
          </button>
          <div class="id-head">
            <span class="id-brand">${this.img(cardPen, 'id-brand-pen')}<span>LAST BENCH</span></span>
            <span class="id-rank-txt">${rankLabel}</span>
          </div>
          <div class="id-photo">
            <div class="id-photo-bg"></div>
            <div class="id-photo-art">${renderPortrait('you', { plain: true, zoom: 1.12 })}</div>
            <span class="id-badge">${stampText}</span>
            ${editing ? `<button type="button" class="id-photo-edit ${tab === 'char' ? 'on' : ''}" data-act="profFocusChar" aria-label="Change ready-made look, face shape and gender">${pencilSvg}</button>` : ''}
          </div>
          <div class="id-ident">
            <div class="id-name-row">
              <h3 class="id-card-name">${esc(displayName)}</h3>
              ${editing ? `<button type="button" class="id-inline-btn" data-act="profFocusName" aria-label="Edit name">${pencilSvg}</button>` : ''}
            </div>
            <p class="id-standing">${standingLine}</p>
            <div class="id-meta">
              <button type="button" class="id-meta-btn ${editing ? 'editable' : ''}" data-act="profFocusPen">
                ${this.img(cardPen, 'id-meta-pen')}
                <span>${esc(PENS[cardPen].short)}</span>
                ${editing ? pencilSvg : ''}
              </button>
              ${
                hasTag || editing
                  ? `<button type="button" class="id-meta-btn id-tag-btn ${hasTag ? '' : 'empty'} ${editing ? 'editable' : ''}" data-act="profFocusTag">
                      ${pinSvg}
                      <span class="id-card-tag-txt">${esc(d.benchTag || 'Where you sit')}</span>
                      ${editing ? pencilSvg : ''}
                    </button>`
                  : ''
              }
            </div>
          </div>
          <div class="id-trophy">
            <span class="id-trophy-ic ${topTrophy ? 'has-face' : ''}">
              ${topTrophy ? renderPortrait(topTrophy.rival.id, { plain: true, zoom: 1.45 }) : flagSvg}
            </span>
            <div class="id-trophy-txt">
              ${
                topTrophy
                  ? `<b>${esc(topTrophy.rival.name)}'s ${esc(PENS[topTrophy.penId].short)}</b><span>Rank #${topTrophy.rival.rank} trophy · ${trophyCount} ${trophyCount === 1 ? 'pen' : 'pens'} won</span>`
                  : d.record?.w > 0
                    ? `<b>${d.record.w} match ${d.record.w === 1 ? 'win' : 'wins'}</b><span>Beat a rival on The List to claim a trophy</span>`
                    : `<b>Fresh bench pass</b><span>Win matches to log trophies on your card</span>`
              }
            </div>
          </div>
          <div class="id-foot">
            <div class="id-wl">
              <span class="id-wl-tag ${d.record?.w >= d.record?.l ? 'win' : 'loss'}">${d.record?.w || 0}W · ${d.record?.l || 0}L</span>
              <span class="id-rep-txt">${d.rep} rep</span>
            </div>
            <div class="id-foot-right">
              <b>${totalMatches} ${totalMatches === 1 ? 'match' : 'matches'}</b>
              <span>${ownedIds.length} ${ownedIds.length === 1 ? 'pen' : 'pens'} in box</span>
            </div>
          </div>
        </div>
      </div>`;

    const faceIcons = {
      oval: '<svg width="13" height="15" viewBox="0 0 16 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><ellipse cx="8" cy="10" rx="5.5" ry="7.5"/></svg>',
      round: '<svg width="14" height="15" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="9" cy="9" r="6.5"/></svg>',
      square: '<svg width="13" height="15" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 5c0-2 2.2-3 5-3s5 1 5 3v6.5c0 2.5-2.2 4.5-5 4.5s-5-2-5-4.5Z"/></svg>',
      heart: '<svg width="13" height="15" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2.5 6.5C2.5 3.5 5 2 8 2s5.5 1.5 5.5 4.5C13.5 11 10 15.5 8 16.5 6 15.5 2.5 11 2.5 6.5Z"/></svg>',
      long: '<svg width="12" height="15" viewBox="0 0 14 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="2" width="8" height="16" rx="4"/></svg>'
    };
    const presets = AVATAR_PRESETS.map(p => {
      const match =
        curGender === p.gender &&
        curFace === p.face &&
        (av.skin || 'wheat') === p.skin &&
        (av.hair || 'tousled') === p.hair &&
        (av.look || 'fierce') === p.look &&
        (av.outfit || 'shirt') === p.outfit &&
        (av.glasses || 'none') === p.glasses &&
        bgHex === p.bg;
      return `<button type="button" class="id-preset ${match ? 'on' : ''}" data-act="profPreset" data-id="${p.id}">
        <span class="id-preset-face">${renderPortrait(avatarToLook(p), { plain: true, zoom: 1.16 })}</span>
        <b>${esc(p.label)}</b>
      </button>`;
    }).join('');
    const genders = AVATAR_OPTIONS.gender.map(([id, lbl]) => `<button type="button" class="pr-chip id-gender-btn ${curGender === id ? 'on' : ''}" data-act="profGender" data-id="${id}">${lbl}</button>`).join('');
    const faces = AVATAR_OPTIONS.face.map(([id, lbl]) => `<button type="button" class="pr-chip id-face-chip ${curFace === id ? 'on' : ''}" data-act="profFace" data-id="${id}">${faceIcons[id]}<span>${lbl}</span></button>`).join('');

    const girlHairOrder = ['ponytail', 'plaits', 'bobBand', 'fringe'];
    const sortedHairs = curGender === 'girl'
      ? [...AVATAR_OPTIONS.hair].sort((a, b) => (girlHairOrder.includes(a[0]) ? -1 : 1) - (girlHairOrder.includes(b[0]) ? -1 : 1))
      : AVATAR_OPTIONS.hair;

    const skins = AVATAR_OPTIONS.skin.map(s => `<button class="pr-swatch ${(av.skin || 'wheat') === s ? 'on' : ''}" style="--sc:${SKINS[s]}" data-act="profSkin" data-id="${s}" aria-label="${s}"></button>`).join('');
    const hairs = sortedHairs.map(([id, lbl]) => `<button class="pr-chip ${(av.hair || 'tousled') === id ? 'on' : ''}" data-act="profHair" data-id="${id}">${lbl}</button>`).join('');
    const looks = Object.entries(AVATAR_OPTIONS.look).map(([id, lk]) => `<button class="pr-chip ${(av.look || 'fierce') === id ? 'on' : ''}" data-act="profLook" data-id="${id}">${lk.label}</button>`).join('');
    const outfits = AVATAR_OPTIONS.outfit.map(([id, lbl]) => `<button class="pr-chip ${(av.outfit || 'shirt') === id ? 'on' : ''}" data-act="profOutfit" data-id="${id}">${lbl}</button>`).join('');
    const glasses = AVATAR_OPTIONS.glasses.map(([id, lbl]) => `<button class="pr-chip ${(av.glasses || 'none') === id ? 'on' : ''}" data-act="profGlasses" data-id="${id}">${lbl}</button>`).join('');
    const bgs = AVATAR_OPTIONS.bg.map(c => `<button class="pr-swatch ${bgHex === c ? 'on' : ''}" style="--sc:${c}" data-act="profBg" data-id="${c}" aria-label="${c}"></button>`).join('');
    const penPicks = ownedIds.map(id => `<button class="pick ${cardPen === id ? 'on' : ''}" data-act="profPen" data-id="${id}">${this.img(id)}<span>${esc(PENS[id].short)}</span></button>`).join('');

    const editorHtml = `
      <div class="id-editor">
        <div class="id-tabs" role="tablist">
          <button type="button" class="${tab === 'char' ? 'on' : ''}" data-act="profTab" data-id="char">Face & preset</button>
          <button type="button" class="${tab === 'look' ? 'on' : ''}" data-act="profTab" data-id="look">Style & colour</button>
          <button type="button" class="${tab === 'card' ? 'on' : ''}" data-act="profTab" data-id="card">Name & pen</button>
        </div>
        ${
          tab === 'char'
            ? `<div class="pr-panel id-char-panel">
                <div class="id-char-sec">
                  <span class="label">Ready-made</span>
                  <div class="id-presets">${presets}</div>
                </div>
                <div class="pr-row"><span class="label">Gender</span><div class="id-seg2">${genders}</div></div>
                <div class="pr-row"><span class="label">Face shape</span><div class="pr-opts">${faces}</div></div>
              </div>`
            : tab === 'look'
              ? `<div class="pr-panel">
                  <div class="pr-row"><span class="label">Skin</span><div class="pr-opts">${skins}</div></div>
                  <div class="pr-row"><span class="label">Hair</span><div class="pr-opts scroll">${hairs}</div></div>
                  <div class="pr-row"><span class="label">Look</span><div class="pr-opts">${looks}</div></div>
                  <div class="pr-row"><span class="label">Outfit</span><div class="pr-opts scroll">${outfits}</div></div>
                  <div class="pr-row"><span class="label">Glasses</span><div class="pr-opts">${glasses}</div></div>
                  <div class="pr-row"><span class="label">Colour</span><div class="pr-opts">${bgs}</div></div>
                </div>`
              : `<div class="pr-panel id-card-fields">
                  <label class="ex-field"><span>Name on pass</span><input id="profile-name" maxlength="14" placeholder="Your name" value="${esc(d.name || '')}" autocomplete="off" /></label>
                  <label class="ex-field"><span>Class, city or bench</span><input id="profile-tag" maxlength="24" placeholder="e.g. 10-B · Kolkata · Back row" value="${esc(d.benchTag || '')}" autocomplete="off" /></label>
                  <div class="id-pen-pick-wrap">
                    <span class="label">Clipped pen on card</span>
                    <div class="picker id-pen-picker">${penPicks}</div>
                  </div>
                </div>`
        }
        <button class="cta big wide" data-act="saveProfile">Done</button>
      </div>`;

    return `${this.topbar('Bench Pass', 'How other players see you')}
      <div class="id-shell ${editing ? 'editing' : ''}">
        <div class="id-card-col">
          ${cardHtml}
          ${
            editing
              ? '<p class="id-hint">Tap any detail on the card or use the controls to customize.</p>'
              : `<div class="id-view-actions"><button type="button" class="cta" data-act="profToggleEdit">Customize Pass</button></div>`
          }
        </div>
        ${editing ? editorHtml : ''}
      </div>`;
  }

  settings() {
    const d = SaveStore.data;
    const guide = { off: 'Off', short: 'Short', full: 'Full' }[d.settings.aimGuide];
    const gfx = { high: 'Cinematic', medium: 'Balanced', low: 'Fast' }[this.stage.quality];
    return `${this.topbar('Settings')}
    <div class="settings-list">
      <button class="set" data-act="fullscreen"><span>Full screen</span><b>${document.fullscreenElement ? 'On' : 'Off'}</b></button>
      <button class="set" data-act="toggleSound"><span>Sound</span><b>${d.settings.sound ? 'On' : 'Off'}</b></button>
      <button class="set" data-act="toggleRoom"><span>Room noise <small style="display:block;font-size:12px;color:var(--faint)">Voices and classroom ambience</small></span><b>${d.settings.room !== false ? 'On' : 'Off'}</b></button>
      <button class="set" data-act="cycleGuide"><span>Aim guide</span><b>${guide}</b></button>
      <button class="set" data-act="quality"><span>Graphics</span><b>${gfx}</b></button>
      <button class="set" data-act="howto"><span>How it works</span><b>›</b></button>
      <button class="set" data-act="register"><span>The class</span><b>›</b></button>
      <button class="set" data-act="collection"><span>Geometry Box</span><b>›</b></button>
      <button class="set" data-act="feedback"><span>Send feedback</span><b>›</b></button>
      ${d.prologueDone ? `<button class="set danger" data-act="newStory"><span>New story</span><b>Wipes progress</b></button>` : ''}
    </div>`;
  }

  nameEntry() {
    return `<div class="name-wrap">
      <div class="label">Before anything else</div>
      <h2 class="big">Write your name on the bench</h2>
      <input id="name-input" maxlength="14" placeholder="Your name" value="${esc(SaveStore.data.name || '')}" autocomplete="off" />
      <div class="row-btns"><button class="cta" data-act="startStory">Begin</button><button class="ghost" data-act="back">Back</button></div>
    </div>`;
  }

  topbar(title, sub) {
    const d = SaveStore.data;
    const stats = d.prologueDone ? `<div class="tb-stats"><span><i>Rep</i>${d.rep}</span><span><i>₹</i>${d.coins}</span></div>` : '<span></span>';
    return `<header class="topbar"><button class="back" data-act="back" aria-label="Back">‹</button><div class="tb-title"><h2>${title}</h2>${sub ? `<span>${sub}</span>` : ''}</div>${stats}</header>`;
  }

  hub() {
    const d = SaveStore.data;
    const nxt = nextChallenger(d);
    const foc = this.focusRival();
    const strip = RIVALS.map(
      r => `<button class="chip-face ${d.beaten[r.id] ? 'beaten' : nxt && r.id === nxt.id ? 'next' : 'locked'} ${foc && foc.id === r.id ? 'on' : ''}" data-act="focus" data-id="${r.id}" aria-label="${esc(r.name)}"><span class="cf-img">${renderPortrait(r.id)}</span><i>${r.rank}</i></button>`
    ).join('');

    let card = '';
    if (foc) {
      const beaten = !!d.beaten[foc.id];
      const isNext = nxt && foc.id === nxt.id;
      const ready = canChallenge(d, foc);
      const needW = needWinsFor(d, foc);
      const curW = curWinsFor(d, foc);
      card = `<section class="rival-card" style="--oc:${foc.color}">
        <div class="rv-top"><div class="rv-pic">${renderPortrait(foc.id)}</div>
          <div><div class="rv-rk">#${pad2(foc.rank)}</div><h3>${esc(foc.name)}</h3><p>${esc(foc.title)}</p></div></div>
        <p class="rc-pen">Fights with ${esc(PENS[foc.pen].name)}</p>
        ${
          beaten
            ? '<p class="rv-note">Beaten. Their pen is in your geometry box.</p>'
            : isNext
              ? `<div class="need"><span class="${d.rep >= foc.rep ? 'ok' : ''}">Rep ${Math.min(d.rep, foc.rep)}/${foc.rep}</span>${needW > 0 ? `<span class="${curW >= needW ? 'ok' : ''}">Wins ${Math.min(curW, needW)}/${needW}</span>` : ''}</div>
                 <button class="cta wide" data-act="${ready ? 'challenge' : 'classFight'}" data-id="${foc.id}">${ready ? 'Challenge' : 'Free period first'}</button>`
              : `<p class="rv-note">Beat #${pad2(foc.rank + 1)} first.</p>`
        }
      </section>`;
    }

    return `${this.topbar('The List')}
      <div class="strip">${strip}</div>
      <div class="hub-body">${card}</div>
      <nav class="tabs"><button data-act="classFight">Free period</button><button data-act="mods">Mods</button><button data-act="shop">Stationary</button><button data-act="box">Box</button></nav>`;
  }

  boxItems() {
    const d = SaveStore.data;
    const trophyFor = penId => {
      if (d.trophies?.[penId]) return d.trophies[penId];
      const r = RIVALS.find(rv => rv.pen === penId && d.beaten[rv.id]);
      return r ? r.id : null;
    };
    const items = Object.keys(PENS).map(id => ({
      id,
      def: SaveStore.def(id),
      owned: !!d.pens[id],
      count: d.pens[id] || 0,
      trophy: d.pens[id] ? trophyFor(id) : null
    }));
    const rankOf = item => (item.trophy ? RIVALS.find(r => r.id === item.trophy).rank : 99);
    return items.sort((a, b) => b.owned - a.owned || rankOf(a) - rankOf(b));
  }

  box() {
    const items = this.boxItems();
    const ownedCount = items.filter(i => i.owned).length;
    const trophyCount = items.filter(i => i.trophy).length;
    const sel = this.boxSel && items.find(i => i.id === this.boxSel && i.owned);
    let sheet = '<p class="box-hint">Tap a pen</p>';
    if (sel) {
      const def = PENS[sel.id];
      const s = getPenStats(sel.def);
      const r = sel.trophy && RIVALS.find(rv => rv.id === sel.trophy);
      sheet = `<div class="box-pen"><span class="bp-face">${renderPortrait(r ? r.id : 'you')}</span><div class="bp-info"><b>${esc(def.name)}${sel.count > 1 ? ` ×${sel.count}` : ''}</b>
        <span>${r ? `Won from ${esc(r.name)} · #${r.rank}` : CANTEEN_PENS.includes(sel.id) ? 'From the stationary' : 'Yours'}</span>
        <small>${s.mass.toFixed(1)} g · ${s.len.toFixed(1)} cm · grip μ ${s.grip.toFixed(2)}${sel.def.mods?.length ? ` · ${sel.def.mods.length} mod${sel.def.mods.length > 1 ? 's' : ''}` : ''}</small></div>
        <button type="button" class="cta small bp-mod-btn" data-act="boxMod" data-id="${sel.id}">MOD THIS</button></div>`;
    }
    return `${this.topbar('Geometry box', `${ownedCount}/${items.length} pens · ${trophyCount} trophies`)}<div class="box-sheet">${sheet}</div>`;
  }

  boxTap(cx, cy) {
    if (this._closingBox) return;
    const picked = this.stage.pickBox(cx, cy);
    if (!picked) return;
    this.boxSel = picked.userData.slot.id;
    this.stage.liftBox(picked);
    SoundEngine.penLift(picked.userData.P?.segs?.[0]?.cat);
    const sheet = this.root.querySelector('.box-sheet');
    if (sheet) {
      const tmp = document.createElement('div');
      tmp.innerHTML = this.box();
      sheet.replaceWith(tmp.querySelector('.box-sheet'));
    }
  }

  starter() {
    const blurbs = {
      reynolds045: 'Lightest of the three. Quick and twitchy, the clip stops it rolling.',
      writometer: 'The longest. Hit an end and it spins hard.',
      gripper: 'Rubber grip touches the desk. Stops where you aim it.'
    };
    return `<header class="topbar"><span></span><div class="tb-title"><h2>₹10 from Mummy</h2><span>Pick your pen at the stationary. It's all you've got.</span></div><span></span></header>
      <div class="offers starter">${STARTER_PENS.map(id => {
        const def = PENS[id];
        const s = getPenStats(def);
        return `<button class="offer" data-act="pickStarter" data-id="${id}">
          <div class="of-top"><span class="of-name">${esc(def.short)}</span><span class="of-skill">₹10</span></div>
          ${this.img(id)}
          <div class="of-pen">${esc(def.name)}</div>
          <div class="of-desk">${s.mass.toFixed(1)} g · ${s.len.toFixed(1)} cm · grip μ ${s.grip.toFixed(2)}</div>
          <p class="of-why">${blurbs[id]}</p>
          <div class="of-reward"><span class="cash">Take this one</span></div>
        </button>`;
      }).join('')}</div>`;
  }

  register() {
    const d = SaveStore.data;
    const order = ['you', ...RIVALS.slice().reverse().map(r => r.id)];
    return `${this.topbar('The class', 'Everyone on the List, and you.')}
      <div class="register">${order.map(id => {
        const rival = RIVALS.find(r => r.id === id);
        const bio = REGISTER_BIOS[id];
        const displayName = id === 'you' ? d.name || 'You' : rival.name;
        return `<article class="char ${d.beaten[id] ? 'beaten' : ''}" style="--oc:${rival ? rival.color : '#5fe0a8'}">
          <div class="char-face">${renderPortrait(id)}${rival ? `<span class="char-rank">#${pad2(rival.rank)}</span>` : ''}${d.beaten[id] ? '<span class="stamp">Beaten</span>' : ''}</div>
          <div class="char-body">
            <h3>${esc(displayName)}</h3><div class="char-role">${esc(rival ? rival.title : bio.role)}</div>
            <div class="dz-traits">${bio.traits.map(t => `<span>${esc(t)}</span>`).join('')}</div>
            <p><b>Plays</b> ${esc(bio.plays)}</p>
            <p><b>Weak spot</b> ${esc(bio.weakness)}</p>
            ${rival ? `<p><b>Pen</b> ${esc(PENS[rival.pen].name)}</p>` : ''}
            <blockquote>“${esc(bio.quote)}”</blockquote>
          </div>
        </article>`;
      }).join('')}</div>`;
  }

  classFight() {
    const d = SaveStore.data;
    const nxt = nextChallenger(d);
    if (!d.offers) {
      d.offers = generateOffers(d);
      SaveStore.write();
    }
    return `${this.topbar('Free period', 'One round. Winner pockets the cash. No pens at stake.')}
      <div class="offers">${d.offers.map((o, idx) => `
        <button class="offer" data-act="pickOffer" data-i="${idx}" data-hover="${o.pen}">
          <div class="of-top"><span class="of-face">${renderPortrait(makeRandomLook(o.name), { plain: true, zoom: 1.55 })}</span><span class="of-name">${esc(o.name)}</span><span class="of-skill">${'●'.repeat(1 + Math.round(o.skill * 4))}${'○'.repeat(4 - Math.round(o.skill * 4))}</span></div>
          ${this.img(o.pen)}
          <div class="of-pen">${esc(PENS[o.pen].name)}</div>
          <div class="of-desk">${esc(DESKS[o.desk].name)}</div>
          <div class="of-reward"><span class="cash">Win ₹${o.coins}</span><span>+${o.rep} rep</span></div>
        </button>`).join('')}</div>
      <p class="center hint">${d.recoveryNeed > 0 ? `Win ${d.recoveryNeed - (d.recoveryWins || 0)} more Free Period match${d.recoveryNeed - (d.recoveryWins || 0) === 1 ? '' : 'es'} to unlock List challenges again (${d.recoveryWins || 0}/${d.recoveryNeed}).` : nxt && nxt.rank <= 6 ? 'Win to earn Rep and Pocket money.' : `Win to earn Rep and count towards your next List challenge (${d.classWins} so far).`}</p>`;
  }

  prematch(arg) {
    const d = SaveStore.data;
    const isList = arg.kind === 'list';
    const opp = isList ? RIVALS.find(r => r.id === arg.id) : arg.offer;
    const oppPen = PENS[opp.pen];
    const owned = Object.keys(d.pens);
    if (!this.pick || !d.pens[this.pick]) this.pick = this.bestPen();
    const myStat = getPenStats(SaveStore.def(this.pick));
    const oppStat = getPenStats(oppPen);
    const row = (lbl, a, b, fmt) => `<div class="cmp"><b class="${a > b ? 'win' : ''}">${fmt(a)}</b><span>${lbl}</span><b class="${b > a ? 'win' : ''}">${fmt(b)}</b></div>`;

    return `${this.topbar(isList ? `#${pad2(opp.rank)} ${esc(opp.name)}` : esc(opp.name), isList ? 'Best of 3 · winner takes the pen' : `One round · win ₹${opp.coins}`)}
    <div class="pm">
      <div class="pm-faces"><span>${renderPortrait('you')}</span><i>vs</i><span>${renderPortrait(isList ? opp.id : makeRandomLook(opp.name))}</span></div>
      <div class="pm-names"><b>${esc(PENS[this.pick].short)}</b><b>${esc(oppPen.short)}</b></div>
      ${row('Weight', myStat.mass, oppStat.mass, v => v.toFixed(1) + ' g')}
      ${row('Grip', myStat.grip, oppStat.grip, v => 'μ ' + v.toFixed(2))}
      ${row('Length', myStat.len, oppStat.len, v => v.toFixed(1) + ' cm')}
      <div class="picker strip-pick">${owned.map(id => `<button class="pick ${id === this.pick ? 'on' : ''}" data-act="pick" data-id="${id}">${this.img(id)}<span>${esc(PENS[id].short)}</span></button>`).join('')}</div>
      ${isList ? `<p class="stake">Lose and ${esc(opp.name)} keeps your ${esc(PENS[this.pick].short)}.</p>` : ''}
      <button class="cta big wide" data-act="fight">Fight</button>
    </div>`;
  }

  mods() {
    const d = SaveStore.data;
    const id = this.modPen();
    const base = PENS[id];
    const curDef = SaveStore.def(id);
    const ownedMods = d.owned[id] || [];
    const equippedMods = d.mods[id] || [];

    const cards = Object.entries(MODS).map(([mid, mod]) => {
      const unlocked = d.rank <= mod.unlock;
      const owned = ownedMods.includes(mid) || mod.price === 0;
      const on = equippedMods.includes(mid);
      const previewDef = applyModSpecs(id, [...equippedMods.filter(x => x !== mid), mid]);
      const curS = getPenStats(curDef);
      const nextS = getPenStats(on ? applyModSpecs(id, equippedMods.filter(x => x !== mid)) : previewDef);
      const delta = (a, b, unit, dec = 1) => {
        const diff = b - a;
        return Math.abs(diff) < 0.05 ? '' : `<span class="${diff > 0 ? 'up' : 'down'}">${diff > 0 ? '+' : ''}${diff.toFixed(dec)}${unit}</span>`;
      };
      const deltas = on ? '' : [delta(curS.mass, nextS.mass, ' g'), delta(curS.len, nextS.len, ' cm'), delta(curS.grip, nextS.grip, ' μ', 2), delta(curS.balance, nextS.balance, '% bal', 0)].filter(Boolean).join(' ');

      return `<div class="mod ${on ? 'on' : ''} ${unlocked ? '' : 'locked'}">
        <div class="mod-main"><b>${esc(mod.name)}</b><p>${esc(mod.desc)}</p>${deltas ? `<div class="deltas">${deltas}</div>` : ''}</div>
        <div class="mod-act">${
          on
            ? `<button class="cta small" data-act="toggleMod" data-id="${mid}">Fitted</button>`
            : unlocked
              ? owned
                ? `<button class="ghost small" data-act="toggleMod" data-id="${mid}">Fit</button>`
                : `<button class="cta small" data-act="buyMod" data-id="${mid}" ${d.coins >= mod.price ? '' : 'disabled'}>₹${mod.price}</button>`
              : `<span class="lock">Reach #${mod.unlock}</span>`
        }</div>
      </div>`;
    }).join('');

    return `${this.topbar('Mod shop', 'Real tricks, real physics. Mods apply to every pen of that kind you own.')}
    <div class="inspect mods-view">
      <aside class="list">${Object.keys(d.pens).map(pid => `<button class="row ${pid === id ? 'on' : ''}" data-act="modPen" data-id="${pid}" data-hover="${pid}">${this.img(pid)}<span class="nm">${esc(PENS[pid].short)}</span>${(d.mods[pid] || []).length ? `<em>${d.mods[pid].length} mod${d.mods[pid].length > 1 ? 's' : ''}</em>` : ''}</button>`).join('')}</aside>
      <section class="detail">
        <div class="label">${esc(base.name)}</div>
        <h3>${curDef.mods?.length ? 'Modded' : 'Stock'} ${rarityBadge(base)}</h3>
        ${renderStats(curDef, base)}
        <div class="modlist">${cards}</div>
      </section>
    </div>`;
  }

  boxMod() {
    const d = SaveStore.data;
    const id = this.modPen();
    const base = PENS[id];
    const ownedMods = d.owned[id] || [];
    const equippedMods = d.mods[id] || [];
    const shortDesc = {
      band: 'More grip. Short slides, almost no rolling.',
      coin: 'Heavier front. Hits harder, spins slower.',
      wax: 'Slides a lot further. Harder to stop at the edge.',
      eraser: 'Heavier tail with a soft, dead bounce.',
      post: 'Longer pen. Bigger spin shots.',
      refill: 'Heavier in the middle. Steadier and harder to push.'
    };

    const cards = Object.entries(MODS).map(([mid, mod]) => {
      const unlocked = d.rank <= mod.unlock;
      const owned = ownedMods.includes(mid) || mod.price === 0;
      const on = equippedMods.includes(mid);
      const actBtn = on
        ? `<button type="button" class="bm-act take" data-act="toggleMod" data-id="${mid}">TAKE OFF</button>`
        : !unlocked
          ? `<span class="bm-lock">Reach #${mod.unlock}</span>`
          : owned
            ? `<button type="button" class="bm-act put" data-act="toggleMod" data-id="${mid}">PUT ON</button>`
            : `<button type="button" class="bm-act buy" data-act="buyMod" data-id="${mid}" ${d.coins >= mod.price ? '' : 'disabled'}>₹${mod.price}</button>`;
      return `<div class="bm-card ${on ? 'on' : ''} ${unlocked || on ? '' : 'locked'}">
        <div class="bm-main"><b>${esc(mod.name)}</b><p>${esc(shortDesc[mid] || mod.desc)}</p></div>
        ${actBtn}
      </div>`;
    }).join('');

    return `<header class="topbar"><button class="back" data-act="back" aria-label="Back">‹</button><div class="tb-title"><h2>MOD YOUR ${esc(base.short)}</h2><span>Each one changes how it really plays</span></div><div class="tb-stats"><span><i>Money</i>₹${d.coins}</span></div></header>
      <div class="bm-wrap"><div class="bm-list">${cards}</div></div>`;
  }

  collection() {
    const d = SaveStore.data;
    const all = Object.keys(PENS);
    this.sel = this.sel && PENS[this.sel] ? this.sel : Object.keys(d.pens)[0];
    const def = SaveStore.def(this.sel);
    const count = d.pens[this.sel] || 0;
    const known = count > 0 || d.seen[this.sel];
    const sourceLabel = (() => {
      if (count) return `In your geometry box ×${count}`;
      const r = RIVALS.find(rv => rv.pen === this.sel);
      if (r) return `Win it from ${r.name} (#${r.rank})`;
      return CANTEEN_PENS.includes(this.sel) ? `Stationary · ₹${PENS[this.sel].price}` : '';
    })();

    return `${this.topbar('Geometry Box')}
    <div class="inspect">
      <aside class="list">${all.map(id => {
        const c = d.pens[id] || 0;
        const k = c || d.seen[id];
        return `<button class="row ${id === this.sel ? 'on' : ''} ${c ? '' : 'missing'}" data-act="sel" data-id="${id}" data-hover="${id}">${this.img(id, 'thumb' + (k ? '' : ' dark'))}<span class="nm">${k ? esc(PENS[id].short) : '???'}</span>${c ? `<em>×${c}</em>` : ''}</button>`;
      }).join('')}</aside>
      <section class="detail">
        <div class="label">${esc(sourceLabel)}</div>
        <h3>${known ? esc(PENS[this.sel].name) : 'Unknown pen'} ${rarityBadge(PENS[this.sel])}</h3>
        <p class="blurb">${known ? esc(PENS[this.sel].blurb) : "You haven't held this one yet."}</p>
        ${def.mods?.length ? `<div class="modtags">${def.mods.map(m => `<span>${esc(MODS[m].name)}</span>`).join('')}</div>` : ''}
        ${known ? renderStats(def) : ''}
        ${count > 0 ? `<button type="button" class="cta small col-mod-btn" data-act="boxMod" data-id="${this.sel}">MOD THIS</button>` : ''}
      </section>
    </div>`;
  }

  shop() {
    const d = SaveStore.data;
    this.sel = CANTEEN_PENS.includes(this.sel) ? this.sel : 'trimax';
    const def = PENS[this.sel];
    const afford = d.coins >= def.price;
    return `${this.topbar('Stationary', 'Kaka sells the basics. The good stuff has to be won.')}
    <div class="inspect">
      <aside class="list">${CANTEEN_PENS.map(id => `<button class="row ${id === this.sel ? 'on' : ''}" data-act="sel" data-id="${id}" data-hover="${id}">${this.img(id)}<span class="nm">${esc(PENS[id].short)}</span><em>₹${PENS[id].price}</em></button>`).join('')}</aside>
      <section class="detail">
        <div class="label">₹${def.price}${d.pens[this.sel] ? ` · you own ${d.pens[this.sel]}` : ''}</div>
        <h3>${esc(def.name)} ${rarityBadge(def)}</h3>
        <p class="blurb">${esc(def.blurb)}</p>
        ${renderStats(def)}
        <button class="cta wide" data-act="buy" data-id="${this.sel}" ${afford ? '' : 'disabled'}>${afford ? `Buy for ₹${def.price}` : `Need ₹${def.price - d.coins} more`}</button>
      </section>
    </div>`;
  }

  howto() {
    return `${this.topbar('How it works')}
    <div class="howto">
      <article><h4>01 · Flick</h4><p>Press on your pen where your finger should strike, pull back like a slingshot, let go. The further you pull, the harder the flick.</p></article>
      <article><h4>02 · Where you hit</h4><p>Strike the ring under the pen (its centre of mass) and it shoots straight. Strike an end and it spins, sweeping the desk and sliding further.</p></article>
      <article><h4>03 · A real finger</h4><p>From the side a finger can only push roughly sideways. To spear a pen lengthwise, hit the cap or the tail. Hard flicks can slip: the red wedge shows how far.</p></article>
      <article><h4>04 · Built like the real thing</h4><p>Weight and balance come from each pen's parts. It rests on its thickest parts, so a rubber grip that touches the desk bites and steel slides. Clips stop rolling, triangles and hexagons don't roll at all.</p></article>
      <article><h4>05 · Falling off</h4><p>A pen falls only when its centre of mass passes the edge. Knock theirs off and keep yours on. If both fall, the striker loses. Best of three. After 12 flicks each the bell rings and the pen nearest the edge loses.</p></article>
      <article><h4>06 · The List</h4><p>Ten names, #10 to #1. Win free-period fights for Rep, then challenge the next name. List fights are for keeps: winner takes the loser's pen.</p></article>
      <article><h4>07 · Mods</h4><p>Rubber bands, taped coins, candle wax, an eraser on the tail, a posted cap, a brass refill. Each one really changes the pen's mass, balance and grip.</p></article>
      <article><h4>08 · Rep bonuses</h4><p>One-flick knockouts, spin kills, surviving on the edge and comebacks all earn extra Rep.</p></article>
    </div>`;
  }

  // Exhibition screens
  exFresh(rule) {
    const r = rule || 'straight';
    return {
      rule: r,
      vs: 'cpu',
      diff: 'normal',
      count: r === 'allin' ? 4 : 2,
      allowMods: false,
      keeps: false,
      fromFriends: false,
      who: 0,
      picks: Array.from({ length: r === 'allin' ? 4 : 2 }, () => []),
      cur: { id: 'trimax', mods: [] },
      desk: r === 'allin' ? 'allin' : 'classic'
    };
  }
  exModsOn(rule = this.ex?.rule) {
    const r = EX_RULES[rule];
    return !!(r && (r.mods || (r.multi && this.ex?.allowMods)));
  }
  exNeed() { return EX_RULES[this.ex.rule].size; }
  exPlayersCount() { return EX_RULES[this.ex.rule].multi ? this.ex.count || 4 : 2; }
  exRulesHtml(ex) {
    return Object.entries(EX_RULES).map(([id, r]) => `
      <button class="ex-opt ${ex.rule === id ? 'on' : ''}" data-act="exPickRule" data-id="${id}">
        <span class="ex-dot"></span>
        <span class="ex-body"><b>${r.name}</b><em>${r.line}</em></span>
      </button>
      ${id === 'allin' && ex.rule === 'allin' ? `<div class="ex-count allin-bar">
        <div class="allin-col"><span class="label">Players</span><div class="seg3">${[3, 4, 5].map(n => `<button class="${(ex.count || 4) === n ? 'on' : ''}" data-act="exCount" data-id="${n}">${n}P</button>`).join('')}</div></div>
        <div class="allin-col"><span class="label">Pen mods</span><div class="seg2"><button class="${!ex.allowMods ? 'on' : ''}" data-act="exAllowMods" data-id="0">Stock</button><button class="${ex.allowMods ? 'on' : ''}" data-act="exAllowMods" data-id="1">Mods</button></div></div>
      </div>` : ''}`).join('');
  }
  modes() {
    this.ex = this.ex || this.exFresh();
    const ex = this.ex;
    const rule = EX_RULES[ex.rule];
    ex.vs = 'cpu';
    ex.keeps = false;
    return `${this.topbar('Exhibition', 'You vs the computer · every pen unlocked')}
      <div class="ex-wrap">
        <div class="ex-list">
          <span class="label">Rules</span>
          ${this.exRulesHtml(ex)}
          <span class="label" style="margin-top:4px">Computer</span>
          <div class="ex-cpu-seg">${Object.entries(EX_DIFF).map(([did, d]) => `<button class="${ex.diff === did ? 'on' : ''}" data-act="exDiff" data-id="${did}">${d.name}</button>`).join('')}</div>
          <p class="ex-cpu-line">${EX_DIFF[ex.diff].line}</p>
        </div>
        <button class="cta big wide ex-next" data-act="exToPens">Pick ${rule.size > 1 ? 'pens' : 'a pen'}</button>
      </div>`;
  }
  friends() {
    const ex = this.ex;
    const rule = EX_RULES[ex.rule];
    if (!['local', 'online'].includes(ex.vs)) ex.vs = 'local';
    if (ex.vs !== 'online' || rule.multi) ex.keeps = false;
    const joinBlock = ex.vs === 'online'
      ? `<div class="ex-join fw-join">
          <span class="ex-join-lbl">Join a friend's room</span>
          <div class="ex-join-row">
            <input id="join-code-input" maxlength="120" placeholder="Paste code or invite link" value="${esc(this.joinDraft || '')}" autocomplete="off" />
            <button class="ghost small" type="button" data-act="pasteCode" ${this.netBusy ? 'disabled' : ''}>Paste</button>
            <button class="cta small" type="button" data-act="joinWithCode" ${this.netBusy ? 'disabled' : ''}>${this.netBusy ? 'Joining…' : 'Join'}</button>
          </div>
          ${this.netStatus ? `<p class="${this.netBusy ? 'wait' : 'err'}">${this.netBusy ? '<i></i>' : ''}${esc(this.netStatus)}</p>` : ''}
        </div>`
      : '';
    return `${this.topbar('Play with friends')}
      <div class="ex-wrap">
        <div class="ex-list">
          <span class="label">Where</span>
          <div class="fw-where">
            <button class="ex-opt ${ex.vs === 'local' ? 'on' : ''}" data-act="exVs" data-id="local">
              <span class="ex-body"><b>Same device</b><em>Pass it between flicks</em></span>
            </button>
            <button class="ex-opt ${ex.vs === 'online' ? 'on' : ''}" data-act="exVs" data-id="online">
              <span class="ex-body"><b>Online</b><em>Send them a link</em></span>
            </button>
          </div>
          ${joinBlock}
          <span class="label" style="margin-top:4px">${ex.vs === 'online' ? 'Or create a room · Rules' : 'Rules'}</span>
          ${ex.vs === 'online' && !rule.multi ? `<button class="ex-opt ex-keeps ${ex.keeps ? 'on' : ''}" data-act="exKeeps">
            <span class="ex-check">${ex.keeps ? '✓' : ''}</span>
            <span class="ex-body"><b>Play for keeps</b><em>Winner takes the loser's pen. Your own pens only.</em></span>
          </button>` : ''}
          ${this.exRulesHtml(ex)}
        </div>
        <button class="cta big wide ex-next" data-act="exToPens">Pick ${rule.size > 1 ? 'pens' : 'a pen'}</button>
      </div>`;
  }
  loadout() {
    const ex = this.ex;
    const rule = EX_RULES[ex.rule];
    const modsOn = this.exModsOn();
    const size = rule.size;
    const picked = ex.picks[ex.who];
    const idx = picked.length;
    const usedIds = picked.map(p => p.id);
    const poolIds = ex.keeps ? sortedPenIds().filter(id => SaveStore.data.pens[id] > 0) : sortedPenIds();
    if (!poolIds.includes(ex.cur.id) || usedIds.includes(ex.cur.id)) {
      ex.cur = { id: poolIds.find(id => !usedIds.includes(id)) || poolIds[0] || 'reynolds045', mods: [] };
    }
    const cur = ex.cur;
    const def = PENS[cur.id];
    const whoName = ex.vs === 'local' ? `Player ${ex.who + 1}` : 'You';
    const title = size > 1 ? `Pen ${idx + 1} of ${size}` : ex.vs === 'local' ? `${whoName}'s pen` : 'Your pen';
    const stat = getPenStats(exDef(cur, ex.rule, modsOn));
    const slots = size > 1
      ? `<div class="ex-slots">${Array.from({ length: size }, (_, i) => {
          const p = picked[i];
          return `<span class="ex-slot ${i === idx ? 'now' : ''} ${p ? 'full' : ''}">${p ? this.img(p.id) : ''}<i>${i + 1}</i></span>`;
        }).join('')}</div>`
      : '';
    const mods = modsOn
      ? `<div class="ex-mods">${Object.entries(MODS).map(([mid, m]) => `<button class="${cur.mods.includes(mid) ? 'on' : ''}" data-act="exMod" data-id="${mid}">${MOD_SHORT[mid] || esc(m.name)}</button>`).join('')}</div>`
      : '';

    return `${this.topbar(title, ex.vs === 'local' ? `${whoName} picks` : ex.keeps ? `${rule.name} · For keeps` : rule.name)}
      <div class="ex-load">
        ${slots}
        <div class="ex-pen"><b>${esc(def.name)}</b><span>${stat.mass.toFixed(1)} g · ${stat.len.toFixed(1)} cm · grip μ ${stat.grip.toFixed(2)}${modsOn && cur.mods.length ? ` · ${cur.mods.length} mod${cur.mods.length > 1 ? 's' : ''}` : ''}</span></div>
        ${mods}
        <div class="picker strip-pick ex-strip">${poolIds.map(id => `<button class="pick ${id === cur.id ? 'on' : ''} ${usedIds.includes(id) ? 'used' : ''}" data-act="exPen" data-id="${id}" ${usedIds.includes(id) ? 'disabled' : ''}>${this.img(id)}<span>${esc(PENS[id].short)}</span></button>`).join('')}</div>
        <button class="cta big wide" data-act="exLock">${idx + 1 < size ? 'Lock in · next pen' : 'Lock in'}</button>
      </div>`;
  }
  ready() {
    const ex = this.ex;
    const modsOn = this.exModsOn();
    const names = this.exNames();
    const cpuRivals = ex.vs === 'cpu' ? allInCpuRivals(ex.diff, names.length - 1) : [];
    const sideHtml = idx => {
      const look = idx === 0 ? 'you' : ex.vs === 'cpu' ? cpuRivals[idx - 1].id : makeRandomLook(names[idx], PLAYER_COLORS[idx]);
      return `<div class="ex-side" style="--oc:${PLAYER_COLORS[idx]}">
        <span class="ex-face">${renderPortrait(look)}</span>
        <b>${esc(names[idx])}</b>
        <ol>${ex.picks[idx].map(p => `<li>${this.img(p.id)}<span>${esc(PENS[p.id].short)}${modsOn && p.mods.length ? ` <i>+${p.mods.length}</i>` : ''}</span></li>`).join('')}</ol>
      </div>`;
    };
    const isMulti = names.length > 2;
    const arenaHtml = isMulti
      ? `<div class="ex-multi-grid">${names.map((_, i) => sideHtml(i)).join('')}</div>`
      : `<div class="ex-vs">${sideHtml(0)}<i>vs</i>${sideHtml(1)}</div>`;
    return `${this.topbar(EX_RULES[ex.rule].name, ex.vs === 'cpu' ? `Computer · ${EX_DIFF[ex.diff].name}` : `${names.length} players`)}
      <div class="ex-ready">
        ${arenaHtml}
        <button class="ex-desk" data-act="exDesk"><span>Desk</span><b>${esc(DESKS[ex.desk].name)}</b></button>
        <button class="cta big wide" data-act="exFight">Fight</button>
      </div>`;
  }
  exNames() {
    const ex = this.ex;
    const cnt = this.exPlayersCount();
    if (ex.vs === 'cpu') {
      return [SaveStore.data.name || 'You', ...allInCpuRivals(ex.diff, cnt - 1).map(r => r.name)];
    }
    return Array.from({ length: cnt }, (_, i) => `Player ${i + 1}`);
  }
  exScene(name) {
    const ex = this.ex;
    if (name === 'loadout') {
      this.exKey = null;
      this.exPenShot();
    } else if (name === 'ready') {
      this.trio([ex.picks[0][0].id, ...(ex.picks[1][0] ? [ex.picks[1][0].id] : []), ...(ex.picks[0][1] ? [ex.picks[0][1].id] : [])].slice(0, 3));
    } else if (name === 'modes' || name === 'opponent' || name === 'friends' || name === 'profile') {
      this.stage.aperture = 4e-5;
      this.trio(name === 'modes' ? ['montblanc', 'trimax', 'pilotv5'] : ['trimax', 'writometer', 'gripper']);
    }
  }
  exLoadoutDef() { return exDef(this.ex.cur, this.ex.rule, this.exModsOn()); }
  exPenShot() {
    const def = this.exLoadoutDef();
    const key = this.ex.cur.id + (def.mods || []).join();
    if (this.exKey === key) return;
    this.exKey = key;
    const stage = this.stage;
    const len = def.len || 14.7;
    stage.aperture = 1e-4;
    stage.setShowcase([{ id: this.ex.cur.id, def, x: 0, z: 0, yaw: 0, roll: 0, spin: 0.22 }]);
    const portrait = window.innerWidth < window.innerHeight;
    const d = portrait ? len * 5.4 : len * 3.4;
    if (portrait) stage.rig.shot(v3(0, d * 0.5, d * 0.82), v3(0, 0, d * 0.2), { fov: 26, lambda: 2.5 });
    else stage.rig.shot(v3(len * 0.6, d * 0.45, d * 0.85), v3(len * 0.55, 0, 2), { fov: 26, lambda: 2.5 });
  }
  exAct(act, btn) {
    const ex = this.ex;
    const id = btn.dataset.id;
    switch (act) {
      case 'exhibition': this.ex = this.exFresh(this.ex?.rule); this.ex.vs = 'cpu'; this.ex.fromFriends = false; this.show('modes'); return true;
      case 'exRule': {
        ex.rule = id;
        const cnt = EX_RULES[id].multi ? (ex.count >= 3 && ex.count <= 5 ? ex.count : 4) : 2;
        ex.count = cnt;
        ex.allowMods = EX_RULES[id].multi ? !!ex.allowMods : false;
        ex.desk = EX_RULES[id].multi && cnt >= 4 ? 'allin' : 'classic';
        ex.picks = Array.from({ length: cnt }, () => []);
        ex.who = 0;
        this.show('opponent');
        return true;
      }
      case 'exPickRule': {
        ex.rule = id;
        const cnt = EX_RULES[id].multi ? (ex.count >= 3 && ex.count <= 5 ? ex.count : 4) : 2;
        ex.count = cnt;
        ex.allowMods = EX_RULES[id].multi ? !!ex.allowMods : false;
        if (EX_RULES[id].multi) ex.keeps = false;
        const deskId = EX_RULES[id].multi && cnt >= 4 ? 'allin' : 'classic';
        ex.desk = deskId;
        ex.picks = Array.from({ length: cnt }, () => []);
        ex.who = 0;
        this.render();
        clearTimeout(this._deskT);
        this._deskT = setTimeout(() => { if (this.ex?.desk === deskId) this.stage.setDesk(DESKS[deskId], deskId); }, 40);
        return true;
      }
      case 'exKeeps': ex.keeps = !ex.keeps; this.render(); return true;
      case 'exCount': {
        ex.count = Math.max(3, Math.min(5, +id || 4));
        const deskId = ex.count >= 4 ? 'allin' : 'classic';
        ex.desk = deskId;
        this.render();
        clearTimeout(this._deskT);
        this._deskT = setTimeout(() => { if (this.ex?.desk === deskId) this.stage.setDesk(DESKS[deskId], deskId); }, 40);
        return true;
      }
      case 'exAllowMods': {
        ex.allowMods = id === '1';
        if (!ex.allowMods) ex.cur = { ...ex.cur, mods: [] };
        this.render();
        return true;
      }
      case 'exVs':
        ex.vs = id;
        if (id !== 'online') {
          ex.keeps = false;
          if (!this.match && this.net?.role === 'guest') {
            this.net.close();
            this.net = null;
          }
          this.netBusy = false;
          this.netStatus = '';
        }
        this.render();
        return true;
      case 'exDiff': ex.diff = id; this.render(); return true;
      case 'exToPens': {
        if (ex.keeps && this.exNeed() > Object.keys(SaveStore.data.pens).length) {
          this.toast(`Need ${this.exNeed()} pens in your box for Play for keeps`);
          return true;
        }
        if (!this.match && this.net?.role === 'guest') {
          this.net.close();
          this.net = null;
        }
        this.netBusy = false;
        this.netStatus = '';
        const cnt = this.exPlayersCount();
        ex.picks = Array.from({ length: cnt }, () => []);
        ex.who = 0;
        ex.guest = false;
        this.show('loadout');
        return true;
      }
      case 'exPen': ex.cur = { id, mods: ex.cur.id === id ? ex.cur.mods : [] }; this.render(); return true;
      case 'exMod': {
        const cur = ex.cur.mods;
        ex.cur = { ...ex.cur, mods: cur.includes(id) ? cur.filter(m => m !== id) : [...cur, id].slice(-3) };
        this.render();
        return true;
      }
      case 'exLock': this.exLock(); return true;
      case 'exDesk': {
        const ids = Object.keys(DESKS);
        const deskId = ids[(ids.indexOf(ex.desk) + 1) % ids.length];
        ex.desk = deskId;
        this.render();
        requestAnimationFrame(() => { if (this.ex?.desk === deskId) this.stage.setDesk(DESKS[deskId], deskId); });
        return true;
      }
      case 'exFight': this.startExhibition(); return true;
      case 'exRematch': this.startExhibition(true); return true;
      case 'exRepick':
        ex.picks = Array.from({ length: this.exPlayersCount() }, () => []);
        ex.who = 0;
        this.stack = ex.fromFriends ? [{ name: 'title' }, { name: 'friends' }] : [{ name: 'title' }, { name: 'modes' }];
        this.current = { name: 'loadout' };
        this.render();
        return true;
      default: return false;
    }
  }
  exLock() {
    const ex = this.ex;
    const need = this.exNeed();
    const modsOn = this.exModsOn();
    SoundEngine.ui();
    ex.picks[ex.who].push({ id: ex.cur.id, mods: modsOn ? ex.cur.mods.slice() : [] });
    if (ex.picks[ex.who].length < need) {
      const all = sortedPenIds();
      const used = ex.picks[ex.who].map(p => p.id);
      const pos = all.indexOf(ex.cur.id);
      ex.cur = { id: all.slice(pos + 1).concat(all.slice(0, pos).reverse()).find(id => !used.includes(id)), mods: [] };
      this.render();
    } else if (ex.vs === 'online') {
      this.current = { name: ex.guest ? 'join' : 'online', arg: ex.guest ? this.joinCode : undefined };
      this.stack = ex.guest
        ? (ex.fromFriends ? [{ name: 'title' }, { name: 'friends' }] : [{ name: 'title' }])
        : ex.fromFriends
          ? [{ name: 'title' }, { name: 'friends' }]
          : [{ name: 'title' }, { name: 'modes' }];
      this.render();
    } else if (ex.vs === 'local' && ex.who + 1 < this.exPlayersCount()) {
      ex.who += 1;
      const fallback = ['pilotv5', 'gripper', 'natraj', 'writometer', 'trimax'];
      ex.cur = { id: fallback[ex.who % fallback.length], mods: [] };
      this.current = { name: 'loadout' };
      this.render();
      this.toast(`Player ${ex.who + 1}, your pick`);
    } else {
      if (ex.vs === 'cpu') {
        const cnt = this.exPlayersCount();
        for (let i = 1; i < cnt; i++) ex.picks[i] = exCpuPicks(ex.rule, ex.diff, modsOn);
      }
      this.show('ready', null, { replace: true });
    }
  }
  startExhibition(rematch) {
    const ex = this.ex;
    const rule = EX_RULES[ex.rule];
    const modsOn = this.exModsOn();
    const cnt = this.exPlayersCount();
    if (rematch && ex.vs === 'cpu') {
      for (let i = 1; i < cnt; i++) ex.picks[i] = exCpuPicks(ex.rule, ex.diff, modsOn);
    }
    const names = this.exNames();
    const lineups = ex.picks.slice(0, cnt).map(list => list.map(p => ({ id: p.id, def: exDef(p, ex.rule, modsOn) })));
    const isCpu = ex.vs === 'cpu';
    const cpuRivals = isCpu ? allInCpuRivals(ex.diff, cnt - 1) : [];
    const players = names.map((nm, idx) => {
      const pid = lineups[idx][0].id;
      const def = lineups[idx][0].def;
      if (idx === 0) {
        return { name: nm, penId: pid, def, initials: nm.slice(0, 2).toUpperCase(), color: PLAYER_COLORS[0], face: 'you' };
      }
      const r = cpuRivals[idx - 1];
      return {
        name: nm,
        penId: pid,
        def,
        initials: nm.slice(0, 2).toUpperCase(),
        color: PLAYER_COLORS[idx],
        face: isCpu ? r.id : makeRandomLook(nm, PLAYER_COLORS[idx]),
        ...(isCpu ? { ai: EX_AI(EX_DIFF[ex.diff].k) } : {})
      };
    });

    this.hide();
    this.match = this.startMatchCb({
      mode: isCpu ? 'exhibition' : 'local',
      rule: ex.rule,
      desk: ex.desk,
      aimGuide: SaveStore.data.settings.aimGuide,
      roundsToWin: rule.multi ? 1 : 2,
      turnLimit: rule.turnLimit,
      perPlayerLimit: rule.perPlayerLimit,
      lineups: rule.size > 1 ? lineups : null,
      starter: ex.lastWinner != null && ex.lastWinner >= 0 ? (ex.lastWinner + 1) % cnt : undefined,
      opp: isCpu && !rule.multi ? { name: names[1], color: cpuRivals[0].color, lines: cpuRivals[0].lines || FREE_PERIOD_LINES, face: cpuRivals[0].id } : null,
      players,
      onEnd: res => setTimeout(() => {
        ex.lastWinner = res.winner;
        const winPen = res.winner >= 0 ? this.match.players[res.winner]?.penId : null;
        this.endMatch();
        SoundEngine.sting(!res.confiscated && (!isCpu || res.winner === 0));
        this.stack = [{ name: 'title' }];
        this.current = {
          name: 'result',
          arg: { mode: 'ex', winner: res.winner, confiscated: !!res.confiscated, names, wins: res.wins, cpu: isCpu, rule: ex.rule, multi: !!rule.multi }
        };
        this.render();
        if (winPen) this.resultShot(winPen);
        else {
          this.stage.setShowcase([]);
          this.stage.rig.shot(v3(0, 32, 46), v3(0, 0, 0), { fov: 28, lambda: 1.6 });
        }
      }, 200)
    });
  }
  exResult(arg) {
    if (arg.confiscated) {
      return `<div class="result lose"><div class="report"><div class="rp-head"><span>${EX_RULES[arg.rule].name} · Time up</span><span>0 winners</span></div>
        <h1>Busted!</h1>
        <p class="remark">Ma’am walked in and confiscated every pen on the desk!</p></div>
        <div class="row-btns"><button class="cta" data-act="exRematch">Rematch</button><button class="ghost" data-act="exRepick">New pens</button><button class="ghost" data-act="home">Menu</button></div></div>`;
    }
    const won = arg.cpu && arg.winner === 0;
    const title = arg.cpu ? (won ? 'Won' : 'Lost') : `${esc(arg.names[arg.winner])} wins`;
    const headRight = arg.multi
      ? `${arg.names.length} players · Last standing`
      : `${esc(arg.names[0])} ${arg.rule === 'lastpen' ? `${3 - arg.wins[1]}–${3 - arg.wins[0]}` : `${arg.wins[0]}–${arg.wins[1]}`} ${esc(arg.names[1])}`;
    return `<div class="result ${arg.cpu ? (won ? 'win' : 'lose') : ''}"><div class="report"><div class="rp-head"><span>${EX_RULES[arg.rule].name}${arg.rule === 'lastpen' ? ' · pens left' : ''}</span><span>${headRight}</span></div>
      <h1 ${arg.cpu ? '' : `style="color:${PLAYER_COLORS[arg.winner]}"`}>${title}</h1>
      ${arg.multi && !won && arg.cpu ? `<p class="remark">${esc(arg.names[arg.winner])} took the bench.</p>` : ''}</div>
      <div class="row-btns"><button class="cta" data-act="exRematch">Rematch</button><button class="ghost" data-act="exRepick">New pens</button><button class="ghost" data-act="home">Menu</button></div></div>`;
  }
  exLineupRow() {
    const picks = this.ex.picks[0];
    return `<button class="ex-lineup" data-act="exOnlinePens">
      <span class="ex-thumbs">${picks.length ? picks.map(p => this.img(p.id)).join('') : '<em>No pen yet</em>'}</span>
      <b>${picks.length ? 'Change' : 'Pick'}</b></button>`;
  }
  exOnlinePens() {
    this.ex.picks = Array.from({ length: this.exPlayersCount() }, () => []);
    this.ex.who = 0;
    this.ex.vs = 'online';
    this.show('loadout');
  }

  online() {
    const ex = this.ex;
    const rule = EX_RULES[ex.rule];
    const room = this.net?.role === 'host' ? this.net : null;
    const st = this.netStatus || '';
    const sub = rule.multi
      ? `${rule.name} · ${this.exPlayersCount()}p${this.exModsOn() ? ' · Mods' : ''}`
      : `${rule.name}${ex.keeps ? ' · For keeps' : ''}`;
    const canStartEarly = !!(room?.code && rule.multi && (this.onlineReadyCount || 1) >= 3 && (this.onlineReadyCount || 1) < this.exPlayersCount());
    return `${this.topbar('Play online', sub)}
      <div class="ex-online">
        <label class="ex-field"><span>Your name</span><input id="online-name" maxlength="14" placeholder="Your name" value="${esc(SaveStore.data.name || '')}" autocomplete="off" /></label>
        <div class="ex-field"><span>Your ${rule.size > 1 ? 'pens' : 'pen'}</span>${this.exLineupRow()}</div>
        ${room?.code
          ? `<div class="ex-room"><span>Room</span><div class="ex-room-right"><b>${room.code}</b><button class="ghost small" type="button" data-act="copyCode">${this.codeCopied ? 'Copied' : 'Copy code'}</button></div></div>
             <div class="row-btns">${navigator.share ? '<button class="cta" data-act="shareLink">Share link</button>' : ''}<button class="${navigator.share ? 'ghost' : 'cta'}" data-act="copyLink">${this.copied ? 'Copied' : 'Copy link'}</button></div>
             <p class="wait"><i></i>${esc(st || (rule.multi ? `Waiting for friends (1/${this.exPlayersCount()} ready)…` : 'Waiting for your friend to open the link…'))}</p>
             ${canStartEarly ? `<button class="cta wide" data-act="exOnlineStart">Start now (${this.onlineReadyCount} players)</button>` : ''}`
          : `${st ? `<p class="${this.netBusy ? 'wait' : 'err'}">${this.netBusy ? '<i></i>' : ''}${esc(st)}</p>` : ''}
             <button class="ex-desk" data-act="exDesk"><span>Desk</span><b>${esc(DESKS[ex.desk].name)}</b></button>
             <button class="cta big wide" data-act="createRoom" ${ex.picks[0].length && !this.netBusy ? '' : 'disabled'}>Create invite link</button>`}
      </div>`;
  }

  join(code) {
    const ex = this.ex;
    const st = this.netStatus || '';
    const modTag = this.exModsOn() ? ' · Mods on' : '';
    const keepTag = ex.keeps ? ' · For keeps' : '';
    const lacksPens = ex.keeps && Object.keys(SaveStore.data.pens).length < EX_RULES[ex.rule].size;
    return `${this.topbar("You're invited", `${EX_RULES[ex.rule].name}${modTag}${keepTag} · room ${esc(code || '')}`)}
      <div class="ex-online">
        <p class="ex-rule-line">${esc(ex.keeps ? "Winner takes the loser's pen. Your own pens only." : EX_RULES[ex.rule].line)}</p>
        <label class="ex-field"><span>Your name</span><input id="online-name" maxlength="14" placeholder="Your name" value="${esc(SaveStore.data.name || '')}" autocomplete="off" /></label>
        <div class="ex-field"><span>Your ${EX_RULES[ex.rule].size > 1 ? 'pens' : 'pen'}</span>${this.exLineupRow()}</div>
        ${lacksPens ? `<p class="err">Need ${EX_RULES[ex.rule].size} pens in your box for Play for keeps.</p>` : st ? `<p class="${this.netBusy ? 'wait' : 'err'}">${this.netBusy ? '<i></i>' : ''}${esc(st)}</p>` : ''}
        <button class="cta big wide" data-act="joinRoom" ${this.netBusy || !ex.picks[0].length || lacksPens ? 'disabled' : ''}>Join the fight</button>
      </div>`;
  }

  onlineGone() {
    return `<div class="result"><div class="report"><div class="rp-head"><span>Online</span><span>Connection</span></div><h1>Gone</h1><p class="remark">${esc(this.goneMsg || 'Your friend left the fight.')}</p></div>
      <div class="row-btns"><button class="cta" data-act="home">Menu</button></div></div>`;
  }

  result(arg) {
    if (arg.mode === 'ex') return this.exResult(arg);
    if (arg.mode === 'online') {
      const waitBtn = this.rematchMine ? 'Waiting for others…' : this.rematchTheirs ? 'Rematch requested!' : 'Rematch';
      const cantRematch = !!(arg.keeps && arg.penLost && !SaveStore.data.pens[arg.penLost]);
      if (arg.confiscated) {
        return `<div class="result lose"><div class="report"><div class="rp-head"><span>${EX_RULES[arg.rule].name} · Time up</span><span>0 winners</span></div>
          <h1>Busted!</h1>
          <p class="remark">Ma’am walked in and confiscated every pen on the desk!</p></div>
          <div class="row-btns"><button class="cta" data-act="rematchOnline" ${this.rematchMine ? 'disabled' : ''}>${waitBtn}</button><button class="ghost" data-act="leaveOnline">Leave</button></div></div>`;
      }
      const headLeft = arg.keeps ? `${EX_RULES[arg.rule].name} · For keeps` : arg.rule && arg.rule !== 'straight' ? EX_RULES[arg.rule].name : 'Online';
      const headRight = arg.multi ? `${arg.names.length} players · Last standing` : `${esc(arg.names[0])} ${arg.wins[0]}–${arg.wins[1]} ${esc(arg.names[1])}`;
      const title = arg.youWon ? 'Won' : arg.multi ? `${esc(arg.names[arg.winner])} wins` : 'Lost';
      const keepRemark = arg.penTaken
        ? `Took their ${esc(PENS[arg.penTaken].short)} for keeps!`
        : arg.penLost
          ? `Lost your ${esc(PENS[arg.penLost].short)}.${arg.gift ? ' Geometry Box empty — Mummy bought you a new 045.' : ''}`
          : '';
      return `<div class="result ${arg.youWon ? 'win' : 'lose'}"><div class="report"><div class="rp-head"><span>${headLeft}</span><span>${headRight}</span></div><h1 ${arg.youWon || !arg.multi ? '' : `style="color:${PLAYER_COLORS[arg.winner]}"`}>${title}</h1>
        <p class="remark">${keepRemark || (arg.youWon ? 'Screenshot it before they ask for a rematch.' : arg.multi ? `${esc(arg.names[arg.winner])} took the bench.` : 'Rematch. Right now.')}</p></div>
        <div class="row-btns">${cantRematch ? '' : `<button class="cta" data-act="rematchOnline" ${this.rematchMine ? 'disabled' : ''}>${waitBtn}</button>`}<button class="${cantRematch ? 'cta' : 'ghost'}" data-act="leaveOnline">Leave</button></div></div>`;
    }
    const won = arg.youWon;
    const rows = [...arg.lines, ...(arg.bonuses || []).map(b => [b.label, `+${b.rep} rep`])];
    return `<div class="result ${won ? 'win' : 'lose'}">
      <div class="report">
        <div class="rp-head"><span>Report card</span><span>${esc(SaveStore.data.name || 'You')} · ${arg.wins[0]}–${arg.wins[1]} vs ${esc(arg.oppName)}</span></div>
        <h1>${won ? 'Won' : 'Lost'}</h1>
        <table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
        ${arg.remark ? `<div class="remark">${esc(arg.remark)}</div>` : ''}
        ${arg.gift ? '<div class="remark">Geometry Box empty. Mummy bought you a new 045. "Don\'t lose this one too."</div>' : ''}
      </div>
      <div class="row-btns"><button class="cta" data-act="hubFromResult">Back to the List</button>${arg.kind === 'class' ? '<button class="ghost" data-act="classAgain">Another fight</button>' : ''}</div>
    </div>`;
  }

  pause() {
    const m = this.match;
    const isList = m?.opts.kind === 'list';
    if (m?.online) {
      return `<div class="modal"><h2>Menu</h2><p class="hint center">The fight keeps going for your friend.</p><button class="cta" data-act="resume">Back to the fight</button><button class="ghost" data-act="toggleSound">Sound: ${SaveStore.data.settings.sound ? 'on' : 'off'}</button><button class="ghost" data-act="toggleRoom">Room noise: ${SaveStore.data.settings.room !== false ? 'on' : 'off'}</button><button class="ghost danger" data-act="leaveOnline">Leave match</button></div>`;
    }
    return `<div class="modal"><h2>Paused</h2>
      <button class="cta" data-act="resume">Resume</button>
      <button class="ghost" data-act="cycleGuide">Aim guide: ${{ off: 'Off', short: 'Short', full: 'Full' }[SaveStore.data.settings.aimGuide]}</button>
      <button class="ghost" data-act="toggleSound">Sound ${SaveStore.data.settings.sound ? 'on' : 'off'}</button>
      <button class="ghost" data-act="toggleRoom">Room noise ${SaveStore.data.settings.room !== false ? 'on' : 'off'}</button>
      <button class="ghost danger" data-act="forfeit">${isList ? 'Walk away (you lose your pen)' : 'Quit match'}</button></div>`;
  }

  act(action, el) {
    const id = el.dataset.id;
    const d = SaveStore.data;
    if (action === 'exOnlinePens') {
      this.rememberName();
      this.exOnlinePens();
      return;
    }
    if (action.startsWith('ex') && this.exAct(action, el)) return;

    switch (action) {
      case 'back': this.back(); break;
      case 'home': this.home(); break;
      case 'friends':
        if (!this.match) {
          this.net?.close();
          this.net = null;
        }
        this.netBusy = false;
        this.netStatus = '';
        this.ex = { ...this.exFresh(this.ex?.rule), vs: 'local', fromFriends: true };
        this.show('friends');
        break;
      case 'hub': this.focus = null; this.goHub(); break;
      case 'pickStarter':
        d.pens = { [id]: 1 };
        d.needStarter = false;
        d.seen[id] = true;
        SaveStore.write();
        SoundEngine.coin();
        this.goHub();
        this.toast(`${PENS[id].short} it is. Next up: #10 Chintu.`);
        break;
      case 'hubFromResult': this.focus = null; this.goHub(); break;
      case 'collection':
      case 'shop':
      case 'howto':
      case 'mods':
      case 'register':
      case 'settings':
        this.show(action);
        break;
      case 'profile':
        this.profEdit = false;
        this.profTab = 'char';
        this.show('profile');
        break;
      case 'profToggleEdit':
        this.rememberName('#profile-name');
        this.profEdit = !this.profEdit;
        if (this.profEdit && !['char', 'look', 'card'].includes(this.profTab)) this.profTab = 'char';
        this.render();
        break;
      case 'profTab':
        this.rememberName('#profile-name');
        this.profEdit = true;
        this.profTab = id;
        this.render();
        break;
      case 'profFocusChar':
        this.rememberName('#profile-name');
        this.profEdit = true;
        this.profTab = 'char';
        this.render();
        break;
      case 'profFocusLook':
        this.rememberName('#profile-name');
        this.profEdit = true;
        this.profTab = 'look';
        this.render();
        break;
      case 'profPreset': {
        this.rememberName('#profile-name');
        const p = AVATAR_PRESETS.find(x => x.id === id);
        if (p) {
          SaveStore.setAvatar({
            gender: p.gender,
            face: p.face,
            skin: p.skin,
            hair: p.hair,
            look: p.look,
            outfit: p.outfit,
            glasses: p.glasses,
            bg: p.bg
          });
          this.render();
        }
        break;
      }
      case 'profGender': {
        this.rememberName('#profile-name');
        const cur = SaveStore.data.avatar || {};
        const patch = { gender: id === 'girl' ? 'girl' : 'boy' };
        if (patch.gender === 'girl') {
          if (['tousled', 'spiky', 'quiff', 'crop'].includes(cur.hair || 'tousled')) patch.hair = 'ponytail';
          if ((cur.outfit || 'shirt') === 'shirt') patch.outfit = 'pinafore';
        } else {
          if (['ponytail', 'plaits', 'bobBand'].includes(cur.hair)) patch.hair = 'tousled';
          if (cur.outfit === 'pinafore') patch.outfit = 'shirt';
        }
        SaveStore.setAvatar(patch);
        this.render();
        break;
      }
      case 'profFace':
        this.rememberName('#profile-name');
        SaveStore.setAvatar({ face: id });
        this.render();
        break;
      case 'boxMod':
        if (id && PENS[id]) this.mp = id;
        this.show('boxMod');
        break;
      case 'profFocusName':
      case 'profFocusTag':
      case 'profFocusPen':
        this.rememberName('#profile-name');
        this.profEdit = true;
        this.profTab = 'card';
        this.render();
        if (action === 'profFocusName') this.root.querySelector('#profile-name')?.focus();
        else if (action === 'profFocusTag') this.root.querySelector('#profile-tag')?.focus();
        break;
      case 'profPen':
        this.rememberName('#profile-name');
        SaveStore.data.favPen = id;
        SaveStore.write();
        this.render();
        break;
      case 'profSkin': this.rememberName('#profile-name'); SaveStore.setAvatar({ skin: id }); this.render(); break;
      case 'profHair': this.rememberName('#profile-name'); SaveStore.setAvatar({ hair: id }); this.render(); break;
      case 'profLook': this.rememberName('#profile-name'); SaveStore.setAvatar({ look: id }); this.render(); break;
      case 'profOutfit': this.rememberName('#profile-name'); SaveStore.setAvatar({ outfit: id }); this.render(); break;
      case 'profGlasses': this.rememberName('#profile-name'); SaveStore.setAvatar({ glasses: id }); this.render(); break;
      case 'profBg': this.rememberName('#profile-name'); SaveStore.setAvatar({ bg: id }); this.render(); break;
      case 'saveProfile':
        this.rememberName('#profile-name');
        SaveStore.write();
        if (this.profEdit) {
          this.profEdit = false;
          this.render();
        } else {
          this.back();
        }
        break;
      case 'box': this.boxSel = null; this.show('box'); break;
      case 'feedback':
        if (!this.root.querySelector('.fb-sheet')) this.showFeedback(null, true);
        break;
      case 'fbClose': this.closeFeedback(); break;
      case 'fullscreen': toggleFullscreen().then(() => this.render()); break;
      case 'online': this.netStatus = ''; this.netBusy = false; this.copied = false; this.codeCopied = false; this.show('online'); break;
      case 'createRoom': this.rememberName(); this.createRoom(); break;
      case 'copyLink': this.copyLink(); break;
      case 'copyCode': this.copyCode(); break;
      case 'pasteCode': this.pasteCode(); break;
      case 'joinWithCode': this.rememberName(); this.joinWithCode(); break;
      case 'shareLink':
        navigator.share({ title: 'Last Bench', text: `${d.name || 'Your friend'} challenged you to a pen fight`, url: this.net.link() }).catch(() => {});
        break;
      case 'joinRoom': this.rememberName(); this.joinRoom(); break;
      case 'exOnlineStart': this.exOnlineStart(); break;
      case 'rematchOnline':
        this.rematchMine = true;
        this.net.send({ t: 'rematch', from: this.netLocalIdx ?? 0 });
        this.tryRematch();
        if (!this.match) this.render();
        break;
      case 'leaveOnline': this.leaveOnline(); break;
      case 'classFight': this.show('classFight'); break;
      case 'classAgain':
        this.stack = [{ name: 'title' }, { name: 'hub' }];
        this.current = { name: 'classFight' };
        this.render();
        break;
      case 'newStory':
        if (d.prologueDone && !this.confirmNew) {
          this.confirmNew = true;
          el.querySelector('span').textContent = 'Click again to wipe your progress';
          return;
        }
        this.confirmNew = false;
        this.show('nameEntry');
        break;
      case 'startStory': {
        const name = (this.root.querySelector('#name-input').value || '').trim().slice(0, 14) || 'You';
        const settings = d.settings;
        const avatar = d.avatar;
        SaveStore.data = SaveStore.fresh();
        SaveStore.data.name = name;
        SaveStore.data.settings = settings;
        SaveStore.setAvatar(avatar || {});
        this.hide();
        playPrologue({
          stage: this.stage,
          ui: this,
          save: SaveStore,
          startMatch: opts => (this.match = this.startMatchCb(opts)),
          onDone: () => this.goHub()
        });
        break;
      }
      case 'focus': this.focus = id; SoundEngine.paper(); this.render(); break;
      case 'challenge': {
        const rival = RIVALS.find(r => r.id === id);
        if (!canChallenge(d, rival)) return;
        this.hide();
        playRivalIntro(rival).then(() => this.show('prematch', { kind: 'list', id }));
        break;
      }
      case 'pickOffer': SoundEngine.paper(); this.show('prematch', { kind: 'class', offer: d.offers[+el.dataset.i] }); break;
      case 'pick': this.pick = id; SoundEngine.penTap(PENS[id]?.segs?.[0]?.cat); this.render(); break;
      case 'sel': this.sel = id; SoundEngine.penTap(PENS[id]?.segs?.[0]?.cat); this.render(); break;
      case 'modPen': this.mp = id; SoundEngine.penTap(PENS[id]?.segs?.[0]?.cat); this.render(); break;
      case 'buyMod': {
        const mod = MODS[id];
        const pid = this.modPen();
        if (!mod || d.rank > mod.unlock || d.coins < mod.price) return;
        d.coins -= mod.price;
        (d.owned[pid] = d.owned[pid] || []).push(id);
        (d.mods[pid] = d.mods[pid] || []).push(id);
        SaveStore.write();
        SoundEngine.coin();
        setTimeout(() => SoundEngine.mod(id), 90);
        this.render();
        break;
      }
      case 'toggleMod': {
        const mod = MODS[id];
        const pid = this.modPen();
        const cur = d.mods[pid] || [];
        const fitted = cur.includes(id);
        if (!fitted && (!mod || d.rank > mod.unlock)) return;
        d.mods[pid] = fitted ? cur.filter(x => x !== id) : [...cur, id];
        SaveStore.write();
        SoundEngine.mod(id);
        this.render();
        break;
      }
      case 'toggleSound':
        d.settings.sound = !d.settings.sound;
        SoundEngine.setMuted(!d.settings.sound);
        SaveStore.write();
        this.render();
        break;
      case 'toggleRoom':
        d.settings.room = d.settings.room === false;
        SoundEngine.setRoom(d.settings.room);
        if (this.match && !this.match.over) SoundEngine.ambience(d.settings.room);
        SaveStore.write();
        this.render();
        break;
      case 'cycleGuide': {
        const modes = ['short', 'full', 'off'];
        d.settings.aimGuide = modes[(modes.indexOf(d.settings.aimGuide) + 1) % 3];
        if (this.match) this.match.opts.aimGuide = d.settings.aimGuide;
        SaveStore.write();
        this.render();
        break;
      }
      case 'quality': {
        const tiers = ['high', 'medium', 'low'];
        this.stage.quality = tiers[(tiers.indexOf(this.stage.quality) + 1) % 3];
        this.stage.applyQuality();
        this.render();
        break;
      }
      case 'buy': {
        const def = PENS[id];
        if (d.coins >= def.price) {
          d.coins -= def.price;
          SaveStore.addPen(id, 1);
          SoundEngine.coin();
          this.render();
        }
        break;
      }
      case 'fight': this.startFight(this.current.arg); break;
      case 'resume': this.match.paused = false; this.hide(); break;
      case 'forfeit': {
        const m = this.match;
        m.paused = false;
        if (m.opts.kind === 'list' || m.opts.kind === 'class') {
          m.over = true;
          m.opts.onEnd({ winner: 1, wins: m.wins.slice(), forfeit: true, bonuses: [] });
        } else {
          this.endMatch();
          this.home();
        }
        break;
      }
    }
  }

  showFeedback(_, immediate) {
    if (!this.fbOpen) {
      this.fbOpen = true;
      SaveStore.data.fbAsked = true;
      SaveStore.write();
    }
    const sheet = document.createElement('div');
    sheet.className = 'fb-sheet' + (immediate ? ' now' : '');
    sheet.innerHTML = `<div class="fb-card">
      <button class="fb-x" data-act="fbClose" aria-label="Close">×</button>
      <b>${immediate ? 'Have feedback?' : 'How was it?'}</b>
      <p>Local from-scratch build of Last Bench · Pen Fight. Physics, 3D pens, Story ladder & Exhibition all run locally in your browser.</p>
      <div class="fb-btns"><button class="cta" data-act="fbClose">Got it</button></div>
    </div>`;
    const parent = this.root.querySelector('.screen') || this.root;
    if (!this.root.classList.contains('hidden')) parent.appendChild(sheet);
  }

  closeFeedback() {
    this.fbOpen = false;
    const sheet = this.root.querySelector('.fb-sheet');
    if (sheet) {
      sheet.classList.add('out');
      setTimeout(() => sheet.remove(), 250);
    }
  }

  toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  rememberName(sel = '#online-name') {
    const inp = this.root.querySelector(sel);
    if (inp) {
      SaveStore.data.name = (inp.value || '').trim().slice(0, 14);
      CHARACTER_LOOKS.you.name = SaveStore.data.name || 'You';
      SaveStore.write();
    }
    const tagInp = this.root.querySelector('#profile-tag');
    if (tagInp) {
      SaveStore.data.benchTag = (tagInp.value || '').trim().slice(0, 24);
      SaveStore.write();
    }
  }

  bindNet(room) {
    this.net = room;
    this.onlineGuests = new Map();
    this.onlineReadyCount = 1;
    room.on('msg', (msg, conn) => {
      if (msg.t === 'hello' && room.role === 'host' && !this.match) {
        if (room.maxPeers <= 1) {
          this.hostStart([msg], [conn]);
        } else {
          this.onlineGuests.set(conn, { conn, name: msg.name || 'Friend', pens: msg.pens, avatar: msg.avatar || null });
          const ready = [...this.onlineGuests.values()].filter(g => g.pens);
          const total = this.exPlayersCount();
          const hostName = SaveStore.data.name || 'Host';
          this.onlineReadyCount = 1 + ready.length;
          const names = [hostName, ...ready.map(g => g.name)];
          for (const g of ready) room.sendTo(g.conn, { t: 'lobby', need: total, names });
          if (ready.length >= room.maxPeers) {
            this.hostStart(ready.map(r => ({ name: r.name, pens: r.pens, avatar: r.avatar })), ready.map(r => r.conn));
          } else {
            this.netStatus = `${names.length}/${total} players ready (${names.join(', ')})`;
            this.render();
          }
        }
      } else if (msg.t === 'info' && room.role === 'guest') {
        room.emit('info', msg);
      } else if (msg.t === 'lobby' && room.role === 'guest') {
        this.netStatus = `Connected (${msg.names.length}/${msg.need} in room: ${msg.names.join(', ')})…`;
        if (this.current?.name === 'join' || this.current?.name === 'online') this.render();
      } else if (msg.t === 'start' && room.role === 'guest') this.startOnline(msg);
      else if (msg.t === 'rematch') {
        this.rematchTheirs = true;
        if (room.role === 'host' && this.onlineGuestOrder?.length) {
          this.rematchPeers = this.rematchPeers || new Set();
          const idx = msg.from >= 1 ? msg.from : this.onlineGuestOrder.indexOf(conn) + 1;
          if (idx >= 1) this.rematchPeers.add(idx);
        }
        this.tryRematch();
        if (!this.match && this.current?.name === 'result') this.render();
      } else if (msg.t === 'bye') this.netGone('Your friend left the fight.');
      else room.onMatchMsg?.(msg);
    });
    room.on('close', conn => {
      if (room.role === 'host' && !this.match && this.current?.name === 'online' && this.onlineGuests?.has(conn)) {
        this.onlineGuests.delete(conn);
        if (room.maxPeers > 1) {
          const ready = [...this.onlineGuests.values()].filter(g => g.pens);
          const total = this.exPlayersCount();
          const hostName = SaveStore.data.name || 'Host';
          this.onlineReadyCount = 1 + ready.length;
          const names = [hostName, ...ready.map(g => g.name)];
          for (const g of ready) room.sendTo(g.conn, { t: 'lobby', need: total, names });
          this.netStatus = ready.length ? `${names.length}/${total} players ready (${names.join(', ')})` : `Waiting for friends (1/${total} ready)…`;
        } else {
          this.netStatus = '';
        }
        this.render();
      } else {
        this.netGone('The connection to your friend dropped.');
      }
    });
    room.on('error', err => {
      this.netBusy = false;
      this.netStatus = err;
      if (['online', 'join', 'friends'].includes(this.current?.name)) this.render();
    });
  }

  createRoom() {
    this.net?.close();
    this.copied = this.codeCopied = false;
    const room = new Room();
    const needPeers = this.exPlayersCount() - 1;
    this.bindNet(room);
    this.netStatus = 'Opening a room…';
    room.on('ready', () => {
      this.netStatus = needPeers > 1 ? `Waiting for friends (1/${needPeers + 1} ready)…` : '';
      this.render();
    });
    room.on('peerOpen', conn => {
      if (!this.onlineGuests.has(conn)) this.onlineGuests.set(conn, { conn, name: null, pens: null });
      room.sendTo(conn, {
        t: 'info',
        rule: room.rule,
        mods: !!room.mods,
        keeps: !!room.keeps,
        desk: this.ex.desk || 'classic',
        count: this.exPlayersCount()
      });
      if (needPeers <= 1) this.netStatus = 'Friend connected. Picking their pen…';
      else if (this.onlineReadyCount < needPeers + 1) {
        this.netStatus = `Friend connecting… (${this.onlineReadyCount}/${needPeers + 1} ready)`;
      }
      this.render();
    });
    room.rule = this.ex.rule;
    room.mods = this.exModsOn();
    room.keeps = !!this.ex.keeps && !EX_RULES[this.ex.rule].multi;
    room.host(needPeers);
    this.render();
  }

  exOnlineStart() {
    if (this.net?.role !== 'host' || this.match) return;
    const ready = [...(this.onlineGuests?.values() || [])].filter(g => g.pens);
    if (ready.length < 2) return;
    this.hostStart(ready.map(r => ({ name: r.name, pens: r.pens, avatar: r.avatar })), ready.map(r => r.conn));
  }

  copyLink() {
    const url = this.net.link();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => { this.copied = true; this.render(); }, () => window.prompt('Copy this link', url));
    } else {
      window.prompt('Copy this link', url);
    }
  }

  copyCode() {
    const code = this.net?.code;
    if (!code) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).then(() => { this.codeCopied = true; this.render(); }, () => window.prompt('Copy this code', code));
    } else {
      window.prompt('Copy this code', code);
    }
  }

  pasteCode() {
    const inp = this.root.querySelector('#join-code-input');
    if (navigator.clipboard?.readText) {
      navigator.clipboard.readText().then(
        txt => {
          this.joinDraft = (txt || '').trim();
          this.netStatus = '';
          if (inp) inp.value = this.joinDraft;
          this.root.querySelector('.fw-join .err')?.remove();
          inp?.focus();
        },
        () => inp?.focus()
      );
    } else {
      inp?.focus();
    }
  }

  enterJoinScreen(code, info = {}) {
    const rule = EX_RULES[info.rule] ? info.rule : 'straight';
    const fromFriends = !!this.ex?.fromFriends;
    this.ex = this.exFresh(rule);
    this.ex.allowMods = !!info.mods;
    this.ex.keeps = !!info.keeps && rule !== 'allin';
    if (info.count) this.ex.count = info.count;
    if (info.desk && DESKS[info.desk]) this.ex.desk = info.desk;
    this.ex.vs = 'online';
    this.ex.guest = true;
    this.ex.fromFriends = fromFriends;
    const owned = Object.keys(SaveStore.data.pens);
    const pool = this.ex.keeps && owned.length ? owned : ['trimax', 'pilotv5', 'writometer'];
    this.ex.picks[0] = pool.slice(0, this.exNeed()).map(id => ({ id, mods: [] }));
    this.joinCode = code;
    this.netBusy = false;
    this.netStatus = '';
    this.show('join', this.joinCode);
  }

  joinWithCode() {
    const inp = this.root.querySelector('#join-code-input');
    const raw = (inp ? inp.value : this.joinDraft || '').trim();
    this.joinDraft = raw;
    let code = '';
    let urlParams = null;
    if (/[?&]join=/i.test(raw)) {
      try {
        const u = new URL(raw.startsWith('http') ? raw : `${location.origin}${raw.startsWith('?') ? '' : '/'}${raw}`);
        urlParams = u.searchParams;
        code = (urlParams.get('join') || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      } catch {}
    }
    if (!code) {
      const m = raw.match(/[?&]join=([A-Za-z0-9]{4,8})/i);
      code = (m ? m[1] : raw).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    }
    if (!/^[A-Z0-9]{4,8}$/.test(code)) {
      this.netStatus = "Enter your friend's room code or invite link.";
      this.render();
      return;
    }
    if (urlParams) {
      const rule = ['extreme', 'lastpen', 'allin'].includes(urlParams.get('r')) ? urlParams.get('r') : 'straight';
      this.enterJoinScreen(code, {
        rule,
        mods: urlParams.get('m') === '1',
        keeps: urlParams.get('k') === '1' && rule !== 'allin'
      });
      return;
    }
    this.peekAndJoin(code);
  }

  peekAndJoin(code) {
    this.net?.close();
    const room = new Room();
    this.bindNet(room);
    this.netBusy = true;
    this.netStatus = `Connecting to room ${code}…`;
    let settled = false;
    let fallbackT = null;
    const finish = info => {
      if (settled || this.net !== room || this.current?.name !== 'friends') return;
      settled = true;
      clearTimeout(fallbackT);
      this.enterJoinScreen(code, info);
    };
    room.on('connected', () => {
      fallbackT = setTimeout(() => finish({ rule: 'straight' }), 2500);
    });
    room.on('info', info => finish(info));
    room.on('error', () => {
      settled = true;
      clearTimeout(fallbackT);
    });
    room.on('close', () => {
      settled = true;
      clearTimeout(fallbackT);
    });
    room.join(code);
    this.render();
  }

  joinRoom() {
    const existing = this.net;
    const readyConn = existing?.role === 'guest' && existing.via === 'p2p' && existing.code === this.joinCode && existing.conn?.open;
    if (readyConn) {
      this.netBusy = true;
      this.netStatus = 'Connected. Waiting for the desk…';
      existing.send({ t: 'hello', name: SaveStore.data.name || 'Friend', pens: this.ex.picks[0], avatar: SaveStore.data.avatar });
      this.render();
      return;
    }
    this.net?.close();
    const room = new Room();
    this.bindNet(room);
    this.netBusy = true;
    this.netStatus = 'Connecting to your friend…';
    room.on('connected', () => {
      this.netStatus = 'Connected. Waiting for the desk…';
      room.send({ t: 'hello', name: SaveStore.data.name || 'Friend', pens: this.ex.picks[0], avatar: SaveStore.data.avatar });
      this.render();
    });
    room.join(this.joinCode);
    this.render();
  }

  hostStart(guests, guestConns = []) {
    this.guest = guests[0];
    this.onlineGuestOrder = guestConns;
    if (this.net) this.net.locked = true;
    const ex = this.ex;
    const players = [
      { name: SaveStore.data.name || 'Host', pens: ex.picks[0], avatar: SaveStore.data.avatar },
      ...guests.map(g => ({ name: g.name, pens: g.pens, ...(g.avatar ? { avatar: g.avatar } : {}) }))
    ];
    const msg = {
      t: 'start',
      seed: (Math.random() * 2 ** 31) | 0,
      desk: ex.desk || 'classic',
      starter: Math.floor(Math.random() * players.length),
      rule: ex.rule,
      mods: this.exModsOn(),
      keeps: !!ex.keeps && !EX_RULES[ex.rule].multi,
      players
    };
    this.lastStart = msg;
    guestConns.forEach((conn, idx) => this.net.sendTo(conn, { ...msg, you: idx + 1 }));
    this.startOnline({ ...msg, you: 0 });
  }

  tryRematch() {
    if (!this.rematchMine || this.net?.role !== 'host' || !this.lastStart) return;
    const isMulti = this.lastStart.players.length > 2;
    const needPeers = Math.max(1, (this.onlineGuestOrder?.length || 1));
    const peersReady = isMulti ? (this.rematchPeers?.size || 0) >= needPeers : this.rematchTheirs;
    if (!peersReady) return;
    this.rematchPeers?.clear();
    const n = this.lastStart.players.length;
    const starter = typeof this.lastWinner === 'number' && this.lastWinner >= 0
      ? (this.lastWinner + 1) % n
      : ((this.lastStart.starter ?? 0) + 1) % n;
    const next = { ...this.lastStart, seed: (Math.random() * 2 ** 31) | 0, starter };
    this.lastStart = next;
    (this.onlineGuestOrder || []).forEach((conn, idx) => this.net.sendTo(conn, { ...next, you: idx + 1 }));
    this.startOnline({ ...next, you: 0 });
  }

  startOnline(msg) {
    if (this.match) this.endMatch();
    this.rematchMine = this.rematchTheirs = false;
    this.rematchPeers?.clear();
    this.netBusy = false;
    if (this.net.role === 'guest') this.lastStart = msg;
    history.replaceState(null, '', location.pathname);
    this.hide();

    const localIdx = this.net.role === 'host' ? 0 : msg.you ?? 1;
    this.netLocalIdx = localIdx;
    const names = msg.players.map(p => p.name);
    const rule = EX_RULES[msg.rule] ? msg.rule : 'straight';
    const rSpec = EX_RULES[rule];
    const keeps = !!msg.keeps && !rSpec.multi;
    const size = rSpec.size;
    const lineups = msg.players.map(p => padLineup(p.pens, size).map(pk => ({ id: pk.id, def: exDef(pk, rule, msg.mods) })));

    this.match = this.startMatchCb({
      mode: 'online',
      net: this.net,
      local: localIdx,
      seed: msg.seed,
      starter: msg.starter,
      desk: msg.desk,
      aimGuide: SaveStore.data.settings.aimGuide,
      rule,
      roundsToWin: rSpec.multi ? 1 : 2,
      turnLimit: rSpec.turnLimit,
      perPlayerLimit: rSpec.perPlayerLimit,
      lineups: size > 1 ? lineups : null,
      players: msg.players.map((p, idx) => ({
        name: idx === localIdx ? `${p.name} (you)` : p.name,
        penId: lineups[idx][0].id,
        def: lineups[idx][0].def,
        initials: p.name.slice(0, 2).toUpperCase(),
        color: (!rSpec.multi && p.avatar?.bg) || PLAYER_COLORS[idx],
        face: idx === localIdx ? 'you' : p.avatar ? avatarToLook(p.avatar, p.name) : makeRandomLook(p.name, PLAYER_COLORS[idx])
      })),
      onEnd: res => setTimeout(() => {
        this.lastWinner = res.winner;
        const winPen = res.winner >= 0 ? (this.match ? this.match.players[res.winner]?.penId : lineups[res.winner][0].id) : null;
        let penTaken = null;
        let penLost = null;
        let gift = false;
        if (keeps && res.winner >= 0) {
          const myPen = lineups[localIdx][0].id;
          const oppPen = lineups[1 - localIdx][0].id;
          if (res.winner === localIdx) {
            SaveStore.addPen(oppPen, 1);
            penTaken = oppPen;
          } else {
            SaveStore.addPen(myPen, -1);
            penLost = myPen;
            if (SaveStore.total() === 0) {
              SaveStore.addPen('reynolds045', 1);
              gift = true;
            }
          }
        }
        this.endMatch();
        SoundEngine.sting(!res.confiscated && res.winner === localIdx);
        this.stack = [{ name: 'title' }];
        this.current = {
          name: 'result',
          arg: { mode: 'online', youWon: !res.confiscated && res.winner === localIdx, winner: res.winner, confiscated: !!res.confiscated, wins: res.wins, names, rule, multi: !!rSpec.multi, keeps, penTaken, penLost, gift }
        };
        this.render();
        if (winPen) this.resultShot(winPen);
        else {
          this.stage.setShowcase([]);
          this.stage.rig.shot(v3(0, 32, 46), v3(0, 0, 0), { fov: 28, lambda: 1.6 });
        }
      }, 200)
    });
  }

  netGone(msg) {
    if (!this.net) return;
    const inGame = !!this.match || (this.current?.name === 'result' && this.current?.arg?.mode === 'online');
    this.net.close();
    this.net = null;
    if (inGame) {
      this.endMatch();
      this.goneMsg = msg;
      this.stack = [{ name: 'title' }];
      this.current = { name: 'onlineGone' };
      this.render();
    } else {
      this.netBusy = false;
      this.netStatus = msg;
      if (['online', 'join', 'friends'].includes(this.current?.name)) this.render();
    }
  }

  leaveOnline() {
    if (this.net) {
      this.net.send({ t: 'bye' });
      const r = this.net;
      this.net = null;
      setTimeout(() => r.close(), 200);
    }
    this.endMatch();
    this.home();
  }

  startFight(arg) {
    const d = SaveStore.data;
    const isList = arg.kind === 'list';
    const opp = isList ? RIVALS.find(r => r.id === arg.id) : arg.offer;
    const myPen = this.pick;
    if (!d.pens[myPen]) return;

    this.hide();
    this.match = this.startMatchCb({
      mode: 'career',
      kind: arg.kind,
      roundsToWin: isList ? 2 : 1,
      opp: isList ? { ...opp, face: opp.id } : { name: opp.name, color: '#ece6d8', lines: FREE_PERIOD_LINES, face: makeRandomLook(opp.name) },
      desk: opp.desk,
      aimGuide: d.settings.aimGuide,
      players: [
        { name: d.name || 'You', penId: myPen, def: SaveStore.def(myPen), initials: (d.name || 'You').slice(0, 2).toUpperCase(), color: PLAYER_COLORS[0], face: 'you' },
        { name: opp.name, penId: opp.pen, ai: opp.ai, initials: opp.initials || opp.name.slice(0, 2).toUpperCase(), color: opp.color || '#ece6d8', face: isList ? opp.id : makeRandomLook(opp.name) }
      ],
      onEnd: res => {
        const won = res.winner === 0;
        const lines = [];
        let gift = false;
        let remark = '';
        const bonusRep = (res.bonuses || []).reduce((a, b) => a + b.rep, 0);

        if (isList) {
          if (won) {
            SaveStore.addPen(opp.pen, 1);
            d.coins += opp.reward;
            d.beaten[opp.id] = true;
            (d.trophies = d.trophies || {})[opp.pen] = opp.id;
            d.rank = opp.rank;
            d.classWins = 0;
            d.rep += 300 + bonusRep;
            d.record.w++;
            lines.push(['Pen won', PENS[opp.pen].name], ['Pocket money', `+₹${opp.reward}`], ['List rank', `#${opp.rank}`], ['Rep', '+300']);
            remark = opp.lines.loseMatch[0];
            if (opp.id === 'kabir') d.champion = true;
          } else {
            SaveStore.addPen(myPen, -1);
            d.record.l++;
            lines.push(['Pen lost', PENS[myPen].name], ['List rank', d.rank > 10 ? 'Unranked' : `#${d.rank}`]);
            if (opp.rank <= 6 && !d.recoveryDone && !(d.recoveryNeed > 0)) {
              d.recoveryNeed = 3;
              d.recoveryWins = 0;
              lines.push(['Challenge lock', 'Win 3 Free Period matches (once)']);
            }
            remark = opp.lines.winMatch[0];
            if (SaveStore.total() === 0) {
              SaveStore.addPen('reynolds045', 1);
              gift = true;
            }
          }
        } else {
          if (won) {
            d.rep += opp.rep + bonusRep;
            d.coins += opp.coins;
            d.classWins++;
            d.record.w++;
            lines.push(['Rep', `+${opp.rep}`], ['Pocket money', `+₹${opp.coins}`]);
            if (d.recoveryNeed > 0) {
              d.recoveryWins = (d.recoveryWins || 0) + 1;
              if (d.recoveryWins >= d.recoveryNeed) {
                d.recoveryNeed = 0;
                d.recoveryWins = 0;
                d.recoveryDone = true;
                lines.push(['List unlocked', 'Challenge freely now']);
              } else {
                lines.push(['Unlock progress', `${d.recoveryWins}/${d.recoveryNeed} wins`]);
              }
            } else {
              lines.push(['Class wins', `${d.classWins}`]);
            }
          } else {
            d.record.l++;
            lines.push(['Rep', '+0'], ['Nothing lost', 'Free period']);
          }
          d.offers = generateOffers(d);
        }

        if (!won) res.bonuses = [];
        SaveStore.write();

        setTimeout(() => {
          this.endMatch();
          SoundEngine.sting(won);
          if (won) setTimeout(() => SoundEngine.coin(), 600);
          const showReport = () => {
            this.stack = [{ name: 'title' }, { name: 'hub' }];
            this.current = {
              name: 'result',
              arg: { mode: 'career', kind: arg.kind, youWon: won, oppName: opp.name, wins: res.wins, bonuses: res.bonuses, lines, remark, gift }
            };
            this.render();
            this.resultShot(won ? (isList ? opp.pen : myPen) : isList ? myPen : opp.pen);
          };
          if (isList && won && opp.id === 'kabir') playFinale({ stage: this.stage, save: SaveStore, onDone: showReport });
          else showReport();
        }, res.forfeit ? 0 : 200);
      }
    });
  }

  resultShot(penId) {
    const stage = this.stage;
    stage.setDesk(DESKS.classic, 'classic');
    stage.aperture = 12e-5;
    stage.setShowcase([{ id: penId, def: SaveStore.def(penId), x: 0, z: 0, yaw: 0, roll: 0, spin: 0.35 }]);
    const wide = window.innerWidth > 860;
    stage.rig.shot(v3(wide ? 9 : 0, 10, 30), v3(wide ? 8 : 0, 0.4, wide ? 0 : 6), { fov: 26, lambda: 1.6 });
  }

  endMatch() {
    if (this.match) {
      this.match.destroy();
      this.match = null;
    }
    document.body.classList.remove('in-match');
  }
}
