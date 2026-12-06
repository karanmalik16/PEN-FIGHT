import { PENS } from '../data/catalog.js';
import { applyModSpecs } from '../physics/world.js';
import { applyAvatar } from '../ui/portraits.js';

const SAVE_KEY = 'lastbench.save.v3';

export const SaveStore = {
  data: null,
  fresh() {
    return {
      v: 3,
      name: '',
      avatar: { skin: 'wheat', hair: 'tousled', look: 'fierce', outfit: 'shirt', glasses: 'none', bg: '#5fe0a8' },
      prologueDone: false,
      rank: 11,
      rep: 0,
      classWins: 0,
      recoveryNeed: 0,
      recoveryWins: 0,
      recoveryDone: false,
      coins: 30,
      pens: { reynolds045: 1 },
      mods: {},
      owned: {},
      beaten: {},
      record: { w: 0, l: 0 },
      seen: {},
      settings: { aimGuide: 'short', sound: true, room: true },
      offers: null,
      champion: false
    };
  },
  load() {
    try {
      this.data = JSON.parse(localStorage.getItem(SAVE_KEY));
    } catch {
      this.data = null;
    }
    if (!this.data || this.data.v !== 3) this.data = this.fresh();
    this.data.avatar = { ...this.fresh().avatar, ...this.data.avatar };
    this.data.recoveryNeed = this.data.recoveryNeed || 0;
    this.data.recoveryWins = this.data.recoveryWins || 0;
    this.data.recoveryDone = !!this.data.recoveryDone;
    this.data.settings = { ...this.fresh().settings, ...this.data.settings };
    for (const id of Object.keys(this.data.pens)) {
      if (!PENS[id] || this.data.pens[id] <= 0) delete this.data.pens[id];
      else this.data.seen[id] = true;
    }
    applyAvatar(this.data.avatar, this.data.name || 'You');
  },
  setAvatar(patch) {
    this.data.avatar = { ...this.fresh().avatar, ...this.data.avatar, ...patch };
    applyAvatar(this.data.avatar, this.data.name || 'You');
    this.write();
  },
  write() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {}
  },
  addPen(id, delta) {
    const d = this.data;
    d.pens[id] = (d.pens[id] || 0) + delta;
    d.seen[id] = true;
    if (d.pens[id] <= 0) delete d.pens[id];
    this.write();
  },
  total() {
    return Object.values(this.data.pens).reduce((a, b) => a + b, 0);
  },
  def(id) {
    return applyModSpecs(id, this.data.mods[id] || []);
  }
};
