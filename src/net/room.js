import Peer from 'peerjs';
import { DESKS, MODS, PENS } from '../data/catalog.js';

const ROOM_PREFIX = 'lastbench-v1-';
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const RULES = ['straight', 'extreme', 'lastpen', 'allin'];

const cleanNum = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const cleanStr = (v, maxLen) => (typeof v === 'string' ? v.replace(/[<>]/g, '').slice(0, maxLen) : '');

function sanitizePens(list) {
  if (!Array.isArray(list) || !list.length) return null;
  const out = list.slice(0, 3).map(item => ({
    id: item && PENS[item.id] ? item.id : null,
    mods: Array.isArray(item?.mods) ? [...new Set(item.mods.filter(m => MODS[m]))].slice(0, 3) : []
  }));
  return out.every(item => item.id) ? out : null;
}

export class Room {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.conns = [];
    this.maxPeers = 1;
    this.locked = false;
    this.handlers = {};
    this.role = null;
    this.via = null;
    this.code = null;
    this.rule = 'straight';
    this.mods = false;
    this.onMatchMsg = null;
  }

  on(ev, fn) {
    (this.handlers[ev] = this.handlers[ev] || []).push(fn);
    return this;
  }

  emit(ev, ...args) {
    for (const fn of this.handlers[ev] || []) fn(...args);
  }

  connectedVia(kind) {
    if (this.via) return false;
    this.via = kind;
    this.emit('connected', kind);
    return true;
  }

  host(maxPeers = 1) {
    this.role = 'host';
    this.maxPeers = Math.max(1, Math.min(4, maxPeers | 0));
    this.locked = false;
    this.code = Array.from({ length: 5 }, () => CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0]).join('');
    let readyEmitted = false;
    const markReady = () => {
      if (!readyEmitted) {
        readyEmitted = true;
        this.emit('ready', this.code);
      }
    };

    try {
      this.peer = new Peer(ROOM_PREFIX + this.code, { debug: 0 });
      this.peer.on('open', markReady);
      this.peer.on('connection', conn => {
        if (this.locked || this.conns.length >= this.maxPeers) conn.on('open', () => conn.close());
        else this.attach(conn);
      });
      this.peer.on('error', err => {
        if (!readyEmitted) {
          this.emit(
            'error',
            err.type === 'unavailable-id'
              ? 'That room code is taken. Try again.'
              : 'Could not reach the matchmaking server.'
          );
        }
      });
      this.peer.on('disconnected', () => {
        if (this.peer && !this.via) {
          try {
            this.peer.reconnect();
          } catch {}
        }
      });
    } catch {
      this.emit('error', 'Could not initialize WebRTC peer.');
    }
  }

  join(code) {
    this.role = 'guest';
    this.code = cleanStr(code, 8).toUpperCase();
    this.peer = new Peer({ debug: 0 });
    this.peer.on('open', () => {
      this.attach(this.peer.connect(ROOM_PREFIX + this.code, { reliable: true }));
      setTimeout(() => {
        if (!this.via) {
          this.emit('error', "Your friend's room isn't open. Ask them to resend the link.");
        }
      }, 12000);
    });
    this.peer.on('error', err => {
      this.emit(
        'error',
        err.type === 'peer-unavailable'
          ? "Your friend's room isn't open any more. Ask them to send a new link."
          : 'Could not connect. Check your internet and try again.'
      );
    });
  }

  attach(conn) {
    if (!this.conns.includes(conn)) this.conns.push(conn);
    this.conn = this.conns[0] || null;
    conn.on('open', () => {
      if (this.role === 'host' && (this.locked || this.conns.length > this.maxPeers)) {
        this.conns = this.conns.filter(c => c !== conn);
        this.conn = this.conns[0] || null;
        conn.close();
        return;
      }
      this.connectedVia('p2p');
      this.emit('peerOpen', conn);
    });
    conn.on('data', raw => {
      if (this.via !== 'p2p') return;
      const msg = this.clean(raw);
      if (!msg) return;
      if (this.role === 'host' && this.maxPeers > 1 && ['aim', 'shot', 'state', 'rematch'].includes(msg.t)) {
        for (const other of this.conns) {
          if (other !== conn && other.open) other.send(msg);
        }
      }
      this.emit('msg', msg, conn);
    });
    const drop = () => {
      this.conns = this.conns.filter(c => c !== conn);
      this.conn = this.conns[0] || null;
      if (this.via === 'p2p') this.emit('close', conn);
    };
    conn.on('close', drop);
    conn.on('error', drop);
  }

  send(msg) {
    if (this.via !== 'p2p') return;
    for (const c of this.conns) {
      if (c && c.open) c.send(msg);
    }
  }

  sendTo(conn, msg) {
    if (this.via === 'p2p' && conn && conn.open) conn.send(msg);
  }

  link() {
    const q = [];
    if (this.rule && this.rule !== 'straight') q.push(`r=${this.rule}`);
    if (this.mods) q.push('m=1');
    return `${location.origin}${location.pathname}?join=${this.code}${q.length ? `&${q.join('&')}` : ''}`;
  }

  close() {
    for (const c of this.conns) {
      try { c.close(); } catch {}
    }
    this.conns = [];
    try { this.peer?.destroy(); } catch {}
    this.conn = null;
    this.peer = null;
    this.handlers = {};
  }

  clean(msg) {
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return null;
    switch (msg.t) {
      case 'hello': {
        const pens = sanitizePens(msg.pens || (msg.pen && [{ id: msg.pen }]));
        return pens ? { t: 'hello', name: cleanStr(msg.name, 14) || 'Friend', pens } : null;
      }
      case 'start': {
        if (!Array.isArray(msg.players) || msg.players.length < 2 || msg.players.length > 5) return null;
        const rule = RULES.includes(msg.rule) ? msg.rule : 'straight';
        const players = msg.players.map(p => ({
          name: cleanStr(p?.name, 14) || 'Player',
          pens: sanitizePens(p?.pens || (p?.pen && [{ id: p.pen }])) || [{ id: 'reynolds045', mods: [] }]
        }));
        const you = cleanNum(msg.you, 0, players.length - 1);
        return {
          t: 'start',
          seed: cleanNum(msg.seed, 0, 2 ** 31) ?? 1,
          desk: DESKS[msg.desk] ? msg.desk : 'classic',
          starter: cleanNum(msg.starter, 0, players.length - 1) ?? 0,
          rule,
          mods: !!msg.mods,
          ...(you !== null ? { you } : {}),
          players
        };
      }
      case 'lobby': {
        if (!Array.isArray(msg.names)) return null;
        return {
          t: 'lobby',
          need: cleanNum(msg.need, 2, 5) ?? 3,
          names: msg.names.slice(0, 5).map(n => cleanStr(n, 14) || 'Player')
        };
      }
      case 'aim': {
        const s = cleanNum(msg.s, -30, 30);
        const dir = cleanNum(msg.dir, -20, 20);
        const power = cleanNum(msg.power, 0, 1);
        return s === null || dir === null || power === null ? null : { t: 'aim', s, dir, power };
      }
      case 'shot': {
        const s = cleanNum(msg.s, -30, 30);
        const dir = cleanNum(msg.dir, -20, 20);
        const power = cleanNum(msg.power, 0, 1);
        return s === null || dir === null || power === null
          ? null
          : { t: 'shot', s, dir, power, mode: msg.mode === 'shove' ? 'shove' : 'flick' };
      }
      case 'state': {
        if (!Array.isArray(msg.b) || msg.b.length < 2 || msg.b.length > 5) return null;
        const b = msg.b.map(item => ({
          x: cleanNum(item?.x, -500, 500),
          y: cleanNum(item?.y, -500, 500),
          a: cleanNum(item?.a, -10000, 10000),
          r: cleanNum(item?.r, -100000, 100000),
          alive: !!item?.alive
        }));
        return b.some(item => item.x === null || item.y === null || item.a === null)
          ? null
          : { t: 'state', b, turn: cleanNum(msg.turn, 0, b.length - 1) ?? 0 };
      }
      case 'rematch':
        return { t: 'rematch', ...(msg.from != null ? { from: cleanNum(msg.from, 0, 4) ?? 0 } : {}) };
      case 'bye':
        return { t: 'bye' };
      default:
        return null;
    }
  }
}
