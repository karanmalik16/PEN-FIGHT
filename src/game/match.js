import * as THREE from 'three';
import { DESKS, PENS } from '../data/catalog.js';
import { AIThinker } from '../ai/search.js';
import { SoundEngine } from '../audio/synth.js';
import {
  applyShot,
  Body,
  clamp,
  clampFingerAngle,
  edgeDist,
  fingerSlip,
  previewImpulse,
  World
} from '../physics/world.js';
import { renderPortrait } from '../ui/portraits.js';

const DEFAULT_BELL_LIMIT = 24;
const PHYS_STEP = 1 / 120;
const PLAYER_COLORS = ['#5fe0a8', '#ff7a6b', '#58b8ff', '#ffd166', '#c49bff'];
const byId = id => document.getElementById(id);
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function vibrate(pattern) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch {}
}

export class MatchController {
  constructor(stage, opts) {
    this.stage = stage;
    this.opts = opts;
    this.players = opts.players;
    this.desk = DESKS[opts.desk] || DESKS.classic;
    stage.setDesk(this.desk, opts.desk);
    stage.setShowcase([]);
    if (stage.setBox) stage.setBox(null);

    this.rng = Math.random;
    this.multi = this.players.length > 2;
    this.wins = this.players.map(() => 0);
    this.round = 0;
    this.modes = this.players.map(() => 'flick');
    this.timeScale = 1;
    this.acc = 0;
    this.hitStop = 0;
    this.aim = null;
    this.over = false;
    this.paused = false;
    this.topView = false;
    this.topSide = 0;
    this.starter =
      typeof opts.starter === 'number' && opts.starter >= 0 && opts.starter < this.players.length
        ? opts.starter
        : Math.floor(Math.random() * this.players.length);
    this.koCam = null;
    this.toWin = this.multi ? 1 : opts.roundsToWin || 2;
    this.lineups = opts.lineups || null;
    if (this.lineups && !this.multi) this.toWin = Math.min(this.lineups[0].length, this.lineups[1].length);
    this.perPlayerLimit = opts.perPlayerLimit || (opts.turnLimit ? Math.ceil(opts.turnLimit / 2) : 12);
    this.turnLimit = opts.turnLimit || this.perPlayerLimit * this.players.length;
    this.bonuses = [];
    this.eliminated = new Set();

    this.online = opts.mode === 'online';
    this.local = this.online ? opts.local : null;
    this.human = this.online ? this.local : this.players.findIndex(p => !p.ai);
    this.side = this.online && !this.multi && this.local === 1 ? -1 : 1;
    this.time = 0;

    if (this.online) {
      this.starter = opts.starter;
      this.net = opts.net;
      this.net.onMatchMsg = msg => this.onNet(msg);
    }

    this.setupHud();
    SoundEngine.ambience(true);
    this.startRound();
    if (opts.opp) setTimeout(() => this.say('intro'), 1400);
  }

  W2() { return this.desk.W / 2; }
  H2() { return this.desk.H / 2; }
  wpos(b) { return v3(b.x - this.W2(), 0, b.y - this.H2()); }

  startRound() {
    this.round++;
    const { W, H } = this.desk;
    const world = new World(W, H, this.desk.grip || 1);
    const rng = this.online ? mulberry32(this.opts.seed + this.round * 7919) : Math.random;
    const rand = (lo, hi) => lo + rng() * (hi - lo);

    if (this.lineups) {
      this.players.forEach((p, idx) => {
        const pick = this.lineups[idx][this.wins[1 - idx]];
        p.penId = pick.id;
        p.def = pick.def;
      });
    }

    if (this.players.length === 2) {
      this.players.forEach((p, idx) => {
        const cx = (idx === 0 ? 0.3 : 0.7) * W;
        const ang = Math.PI / 2 + rand(-0.45, 0.45) + (rng() < 0.5 ? Math.PI : 0);
        world.add(new Body(p.def || PENS[p.penId], cx + rand(-2, 2), H * 0.5 + rand(-0.1, 0.1) * H, ang, idx));
      });
    } else {
      const n = this.players.length;
      const rx = W * 0.31;
      const ry = H * 0.27;
      this.players.forEach((p, idx) => {
        const theta = (idx / n) * Math.PI * 2 + Math.PI * 0.75;
        const cx = W * 0.5 + Math.cos(theta) * rx + rand(-1.8, 1.8);
        const cy = H * 0.5 + Math.sin(theta) * ry + rand(-1.4, 1.4);
        const ang = theta + Math.PI / 2 + rand(-0.35, 0.35);
        world.add(new Body(p.def || PENS[p.penId], cx, cy, ang, idx));
      });
    }

    this.world = world;
    this.flicks = this.players.map(() => 0);
    this.eliminated = new Set();
    this.maxSpin = 0;
    if (this.opts.script?.setup) this.opts.script.setup(this, world);

    this.stage.clearPens();
    for (const b of world.bodies) this.stage.syncPen(b);

    this.turnsTaken = 0;
    this._lastEdgeSaveTurn = -99;
    this.turn = this.starter;
    this.state = 'intro';
    this.koCam = null;
    this.stage.letterbox = true;

    const side = this.round % 2 ? 1 : -1;
    this.stage.rig.shot(v3(side * (W / 2 + 26), 7, 6), v3(0, 0, 0), { snap: true, fov: 28 });
    this.stage.rig.shot(v3(side * 20, 20, 30), v3(0, 0, 0), { lambda: 1.2, fov: 30 });
    SoundEngine.whoosh();
    setTimeout(() => SoundEngine.penTap(this.players[this.turn]?.def?.segs?.[0]?.cat), 160);

    const firstPlayer = this.players[this.turn];
    const title =
      this.opts.script?.roundTitle ||
      (this.multi ? `All In · ${this.players.length} pens` : this.lineups ? `${PENS[this.players[0].penId].short} vs ${PENS[this.players[1].penId].short}` : `Round ${this.round}`);
    this.banner(title, `${this.isYou(this.turn) ? 'You go' : firstPlayer.name + ' goes'} first · ${this.desk.name}`, 2, () => {
      this.stage.letterbox = false;
      this.beginTurn();
    });
    this.updateHud();
  }

  beginTurn() {
    if (this.over) return;
    this.koCam = null;
    this.stage.letterbox = false;
    this.stage.aperture = null;
    const p = this.players[this.turn];
    this.aim = null;
    this.world.bodies.forEach(b => (b.touched = false));

    if (this.online && this.turn !== this.local) {
      this.state = 'remote';
      this.remoteAim = null;
    } else if (p.ai) {
      this.state = 'ai-think';
      this.thinkT = 0;
      this.thinker = new AIThinker(this.world, this.turn, this.multi ? null : 1 - this.turn, p.ai, this.rng);
    } else {
      this.state = 'aim';
      if (this.opts.mode === 'local' || this.multi) this.toast(`${p.name}, your flick`);
    }
    this.frameAim();
    this.updateHud();
  }

  frameAim() {
    const stage = this.stage;
    const { W, H } = this.desk;
    const aspect = stage.view.w / stage.view.h;
    const portrait = aspect < 0.9;

    if (this.topView) {
      const baseAng = portrait ? -this.side * (Math.PI / 2) : 0;
      const topAng = baseAng + this.topSide * (Math.PI / 2);
      const swapped = Math.abs(Math.round(topAng / (Math.PI / 2))) % 2 === 1;
      const spanX = swapped ? H : W;
      const spanY = swapped ? W : H;
      const dist = (Math.max(spanX / Math.max(0.4, aspect), spanY) * 0.58) / Math.tan((30 * Math.PI) / 360);
      stage.rig.shot(v3(0, dist, 0), v3(0, 0, 0), { lambda: 3.4, fov: 30, topAng });
      return;
    }

    const alive = this.world.bodies.filter(b => b.state === 'alive');
    const active = this.world.bodies[this.turn];
    const focus = v3(0, 0, 0);
    alive.forEach(b => focus.add(this.wpos(b)));
    focus.multiplyScalar(1 / Math.max(1, alive.length));
    if (active.state === 'alive') focus.lerp(this.wpos(active), 0.35);

    let sep = 20;
    if (alive.length === 2) sep = this.wpos(alive[0]).distanceTo(this.wpos(alive[1]));
    else if (alive.length > 2) {
      for (let i = 0; i < alive.length; i++) {
        for (let j = i + 1; j < alive.length; j++) {
          sep = Math.max(sep, this.wpos(alive[i]).distanceTo(this.wpos(alive[j])));
        }
      }
    }
    let dist = clamp(sep * 1.15 + 48, 62, this.multi ? 145 : 125);
    const oppTurn = !this.isYou(this.turn);

    if (portrait) {
      dist = clamp(sep * 1.25 + 40, 60, 120) * (1 + (0.9 - aspect) * 0.5);
      const pitch = (58 * Math.PI) / 180;
      stage.rig.shot(
        v3(focus.x - this.side * dist * Math.cos(pitch), dist * Math.sin(pitch), focus.z * 0.6 + 4),
        focus,
        { lambda: 3.6, fov: 34 }
      );
      return;
    }

    const pitch = (54 * Math.PI) / 180;
    const camX = oppTurn ? focus.x * 0.6 + 6 : focus.x * 0.6 - 6;
    stage.rig.shot(v3(camX, dist * Math.sin(pitch), focus.z + dist * Math.cos(pitch)), focus, { lambda: 3.6, fov: 30 });
  }

  frameAction() {
    if (this.topView) return;
    const moving = this.world.bodies.filter(b => b.state === 'alive' && b.moving());
    const targets = moving.length ? moving : this.world.bodies.filter(b => b.state === 'alive');
    if (!targets.length) return;

    const focus = v3(0, 0, 0);
    targets.forEach(b => focus.add(this.wpos(b)));
    focus.multiplyScalar(1 / targets.length);

    if (this.stage.view.w / this.stage.view.h < 0.9) {
      this.stage.rig.shot(v3(focus.x - this.side * 80 * 0.55, 67.2, focus.z * 0.6 + 3), focus, { lambda: 3.2, fov: 34 });
    } else {
      this.stage.rig.shot(v3(focus.x * 0.75, 39.68, focus.z + 49.92), focus, { lambda: 3.2, fov: 30 });
    }
  }

  startKoCam(body) {
    const { W, H } = this.desk;
    if (this.topView) {
      this.koCam = { body, still: true };
      SoundEngine.whoosh();
      return;
    }
    let ex = 0;
    let ey = 0;
    if (body.x < 0) ex = -1;
    else if (body.x > W) ex = 1;
    if (body.y < 0) ey = -1;
    else if (body.y > H) ey = 1;
    const out = v3(ex, 0, ey).normalize();
    const side = v3(-out.z, 0, out.x);
    if (side.z < 0) side.multiplyScalar(-1);
    const edgePt = v3(clamp(body.x, 0, W) - W / 2, 0, clamp(body.y, 0, H) - H / 2);
    this.koCam = {
      body,
      pos: edgePt.clone().addScaledVector(out, 58).addScaledVector(side, 38).add(v3(0, 6, 0)),
      t: 0
    };
    this.stage.rig.shot(this.koCam.pos, edgePt.clone().add(v3(0, -14, 0)), { lambda: 4, fov: 36 });
    this.stage.letterbox = true;
    this.stage.aperture = 4e-5;
    SoundEngine.whoosh();
  }

  fire(shot, isRemote) {
    const body = this.world.bodies[this.turn];
    const executed = applyShot(this.world, body, shot, isRemote ? null : this.rng);
    if (this.online && !isRemote) {
      this.net.send({ t: 'shot', s: executed.s, dir: executed.dir, power: executed.power, mode: executed.mode });
    }
    this.pendingState = null;
    this._edgeSnap = this.world.bodies.map(b => (b.state === 'alive' ? edgeDist(this.world, b.x, b.y) : 99));
    this.flicks[this.turn]++;
    this.maxSpin = 0;
    SoundEngine.flick(shot.power);
    vibrate(8 + shot.power * 14);
    if (Math.abs(executed.slip) > 0.07) this.toast('Finger slipped!');

    this.state = 'moving';
    this.moveT = 0;
    this.lastShooter = this.turn;
    this.aim = null;
    this.stage.hideAim();
    this.stage.showComs(this.world.bodies, false);
    this.stage.rig.handheld = this.topView ? 0 : 0.5;
    this.hidePowerTag();
    if (!isRemote && !this.players[this.turn].ai && this.opts.onTutorial) this.opts.onTutorial();
    this.updateHud();
  }

  checkEdgeSave(shooter) {
    const anyOnEdge = this.world.bodies.some(b => b.state === 'alive' && edgeDist(this.world, b.x, b.y) < 4.2);
    if (!anyOnEdge) {
      this._lastEdgeSaveTurn = -99;
      return false;
    }
    const activeAlive = this.world.bodies.filter(b => b.state === 'alive').length;
    if (this.turnsTaken - this._lastEdgeSaveTurn < activeAlive + 1) return false;
    const hitEdge = this.world.bodies.some((b, idx) => {
      if (b.state !== 'alive') return false;
      const d = edgeDist(this.world, b.x, b.y);
      const prev = this._edgeSnap?.[idx] ?? 99;
      return d < 4.2 && (prev >= 4.2 || b.touched || idx === shooter);
    });
    if (hitEdge) this._lastEdgeSaveTurn = this.turnsTaken;
    return hitEdge;
  }

  resolveTurn() {
    if (this.opts.script?.afterTurn && this.opts.script.afterTurn(this, this.lastShooter)) return;
    if (this.multi) {
      this.resolveMultiTurn();
      return;
    }
    const [b0, b1] = this.world.bodies;
    const out0 = b0.state !== 'alive';
    const out1 = b1.state !== 'alive';
    const shooter = this.lastShooter;

    if (out0 || out1) {
      let loser, reason;
      if (out0 && out1) {
        loser = shooter;
        reason = 'both';
      } else {
        loser = +!out0;
        reason = loser === shooter ? 'self' : 'knock';
      }
      if (reason === 'knock' && shooter === this.human && this.opts.mode !== 'local') {
        if (this.flicks[this.human] === 1) this.bonus('One-flick knockout', 150);
        if (this.maxSpin > 10) this.bonus('Spin kill', 100);
      }
      this.endRound(1 - loser, reason);
    } else {
      if (this.opts.opp) {
        const aiIdx = this.players.findIndex(p => p.ai);
        const oppIdx = 1 - aiIdx;
        const aiBody = this.world.bodies[aiIdx];
        const oppBody = this.world.bodies[oppIdx];
        if (shooter === oppIdx && aiBody.touched) {
          if (edgeDist(this.world, aiBody.x, aiBody.y) < 6) this.say('nearMiss');
          else if (Math.random() < 0.5) this.say('gotHit');
        } else if (shooter === aiIdx && oppBody.touched && edgeDist(this.world, oppBody.x, oppBody.y) < 8) {
          this.say('hit');
        }
      }

      if (this.checkEdgeSave(shooter)) SoundEngine.edgeSave();

      this.turnsTaken++;
      if (this.turnsTaken >= this.turnLimit) {
        SoundEngine.bell();
        const closerToEdge = edgeDist(this.world, b0.x, b0.y) < edgeDist(this.world, b1.x, b1.y) ? 0 : 1;
        this.state = 'banner';
        this.stage.letterbox = true;
        this.banner('The bell!', "Teacher's coming. The pen closest to the edge loses.", 2.4, () =>
          this.endRound(1 - closerToEdge, 'teacher')
        );
      } else {
        this.turn = 1 - this.turn;
        this.beginTurn();
      }
    }
  }

  resolveMultiTurn() {
    const shooter = this.lastShooter;
    const newlyDead = [];
    this.world.bodies.forEach((b, idx) => {
      if (b.state !== 'alive' && !this.eliminated.has(idx)) {
        this.eliminated.add(idx);
        newlyDead.push(idx);
      }
    });

    const alive = this.world.bodies.filter(b => b.state === 'alive');
    if (alive.length === 1) {
      const winner = alive[0].owner;
      if (shooter === winner && !this.players[winner].ai && this.opts.mode !== 'local' && this.flicks[winner] === 1) {
        this.bonus('One-flick knockout', 150);
      }
      this.endRound(winner, newlyDead.includes(shooter) ? 'self' : 'last');
      return;
    }
    if (alive.length === 0) {
      const survivor = newlyDead.find(i => i !== shooter) ?? shooter;
      this.endRound(survivor, 'both');
      return;
    }

    if (newlyDead.length) {
      const names = newlyDead.map(i => this.players[i].name).join(' & ');
      this.toast(`${names} out · ${alive.length} left`);
    } else if (this.checkEdgeSave(shooter)) {
      SoundEngine.edgeSave();
    }

    this.turnsTaken++;
    const n = this.players.length;
    let next = -1;
    for (let step = 1; step <= n; step++) {
      const cand = (this.turn + step) % n;
      if (this.world.bodies[cand].state === 'alive' && this.flicks[cand] < this.perPlayerLimit) {
        next = cand;
        break;
      }
    }

    if (next === -1) {
      this.triggerMaamConfiscation(alive);
    } else {
      this.turn = next;
      this.beginTurn();
    }
  }

  triggerMaamConfiscation(aliveBodies) {
    this.state = 'banner';
    this.stage.letterbox = true;
    this.stage.showComs([], false);
    this.stage.rig.shot(v3(0, 68, 76), v3(0, 0, 0), { lambda: 1.8, fov: 32 });
    SoundEngine.bell();
    this.banner('Final bell!', 'Wait… someone is coming down the corridor…', 2.0, () => {
      if (this._destroyed) return;
      SoundEngine.maamSteps();
      this.stage.rig.shot(v3(0, 44, 62), v3(0, 2, -6), { lambda: 2.2, fov: 34 });
      this.banner('Ma’am walked in!', '"Pen fighting in my class?! ALL of these are mine now!"', 2.4, () => {});
      setTimeout(() => {
        if (this._destroyed) return;
        this.stage.confiscatePens(aliveBodies, () => SoundEngine.grab()).then(() => {
          setTimeout(() => {
            if (this._destroyed) return;
            this.over = true;
            this.state = 'over';
            SoundEngine.ambience(false);
            this.opts.onEnd?.({
              winner: -1,
              confiscated: true,
              survived: aliveBodies.map(b => b.owner),
              wins: this.wins.slice(),
              bonuses: []
            });
          }, 420);
        });
      }, 1450);
    });
  }

  endRound(winner, reason) {
    this.wins[winner]++;
    if (winner === this.human && this.opts.mode !== 'local') {
      const me = this.world.bodies[this.human];
      if (me.state === 'alive' && edgeDist(this.world, me.x, me.y) < 2.5) this.bonus('Edge survivor', 80);
      if (this.toWin > 1 && this.wins[winner] === this.toWin && this.wins[1 - winner] === this.toWin - 1 && this.lostFirst) {
        this.bonus('Comeback', 120);
      }
    }
    if (this.round === 1 && winner !== this.human) this.lostFirst = true;
    this.state = 'roundover';

    const wPlayer = this.players[winner];
    const lPlayer = this.players[1 - winner];
    const wIsYou = this.isYou(winner) && this.opts.mode !== 'local';
    const lIsYou = lPlayer && this.isYou(1 - winner) && this.opts.mode !== 'local';

    const msgMap = {
      knock: `${wIsYou ? 'You' : wPlayer.name} knocked ${lIsYou ? 'you' : lPlayer?.name} off the desk`,
      self: `${lIsYou ? 'You flew' : (lPlayer?.name || 'Someone') + ' flew'} off the desk alone`,
      both: 'Everyone fell off, so the striker loses',
      last: `${wIsYou ? 'You are' : wPlayer.name + ' is'} the last pen standing!`,
      teacher: `${lIsYou ? 'You were' : lPlayer?.name + ' was'} closest to the edge`
    };
    if (this.opts.mode === 'local') {
      msgMap.knock = `${wPlayer.name} knocked ${lPlayer?.name} off the desk`;
      msgMap.self = `${lPlayer?.name} flew off alone`;
      msgMap.teacher = `${lPlayer?.name} was closest to the edge`;
    }

    const humanWonRound = this.online ? winner === this.local : !wPlayer.ai && this.opts.mode !== 'local';
    let sub = msgMap[reason];
    if (this.lineups) {
      const left = this.lineups[1 - winner].length - this.wins[winner];
      sub = `${PENS[lPlayer.penId].short} is out · ${left ? `${left} pen${left > 1 ? 's' : ''} left for ${lIsYou ? 'you' : lPlayer.name}` : 'no pens left'}`;
    }

    const head = this.multi
      ? `${wPlayer.name} wins!`
      : this.opts.mode === 'local'
        ? `${wPlayer.name} takes the round`
        : humanWonRound
          ? 'Round won'
          : 'Round lost';
    SoundEngine.sting(this.opts.mode === 'local' || humanWonRound);
    if (this.opts.opp) this.say(wPlayer.ai ? 'winRound' : 'loseRound');
    this.updateHud();

    const winBody = this.world.bodies[winner];
    if (winBody.state === 'alive') this.stage.rig.orbitAround(this.wpos(winBody), 34, 15, 0.35, 28);
    this.stage.letterbox = true;

    const matchOver = this.wins[winner] >= this.toWin;
    this.banner(head, sub, 2.8, () => {
      this.stage.aperture = null;
      if (matchOver) {
        this.over = true;
        this.state = 'over';
        SoundEngine.ambience(false);
        this.opts.onEnd?.({ winner, wins: this.wins.slice(), bonuses: this.bonuses.slice() });
      } else {
        this.starter = 1 - winner;
        this.startRound();
      }
    });
  }

  humanTurn() {
    return this.state === 'aim' && !this.players[this.turn].ai && !this.paused && (!this.online || this.turn === this.local);
  }

  isYou(idx) {
    return this.online ? idx === this.local : this.opts.mode === 'local' || !this.players[idx].ai;
  }

  pointerDown(cx, cy, isTouch) {
    this.touch = !!isTouch;
    if (!this.humanTurn()) return false;
    const body = this.world.bodies[this.turn];
    const hit = this.stage.pick(cx, cy, body.P.rmax);
    if (!hit) return false;
    const camDist = this.stage.camera.position.distanceTo(this.stage.rig.tgt);
    const tol = Math.max(0.8, (isTouch ? 56 : 34) * this.stage.cmPerPx(camDist));
    if (body.surfaceDist(hit[0], hit[1]) > tol) return false;

    const ca = Math.cos(body.a);
    const sa = Math.sin(body.a);
    const s = (hit[0] - body.x) * ca + (hit[1] - body.y) * sa;
    this.aim = { s: clamp(s, body.t0 + 0.2, body.t1 - 0.2), sx: cx, sy: cy, power: 0 };
    this._aimNotch = 0;
    byId('react-menu')?.classList.add('hidden');
    this.stage.rig.handheld = this.topView ? 0 : 0.15;
    SoundEngine.penTap(body.P.segs[0].cat);
    this.updateAim();
    return true;
  }

  pointerMove(cx, cy) {
    if (this.aim) {
      this.aim.sx = cx;
      this.aim.sy = cy;
      this.aimDirty = true;
    } else if (this.humanTurn()) {
      const body = this.world.bodies[this.turn];
      const hit = this.stage.pick(cx, cy, body.P.rmax);
      const camDist = this.stage.camera.position.distanceTo(this.stage.rig.tgt);
      this.hover = !!hit && body.surfaceDist(hit[0], hit[1]) < Math.max(0.8, 34 * this.stage.cmPerPx(camDist));
    } else {
      this.hover = false;
    }
  }

  pointerUp() {
    if (!this.aim) return;
    const a = this.aim;
    this.aim = null;
    this.stage.rig.handheld = this.topView ? 0 : 0.5;
    if (!a.cancel && a.power >= 0.05 && this.humanTurn()) {
      this.fire({ s: a.s, dir: a.dir, power: a.power, mode: this.modes[this.turn] });
    } else {
      this.stage.hideAim();
      this.hidePowerTag();
    }
  }

  cancelAim() {
    this.aim = null;
    this.stage.hideAim();
    this.hidePowerTag();
    this.stage.rig.handheld = this.topView ? 0 : 0.5;
  }

  updateAim() {
    const a = this.aim;
    const body = this.world.bodies[this.turn];
    const [px, py] = body.pointAt(a.s);
    const [scrX, scrY] = this.stage.toScreen(px, py, body.P.rmax);
    const maxPullPx = clamp(Math.min(this.stage.view.w, this.stage.view.h) * 0.3, 130, 300);
    a.power = Math.min(1, Math.hypot(scrX - a.sx, scrY - a.sy) / maxPullPx);

    const picked = this.stage.pick(a.sx, a.sy, body.P.rmax);
    const finger = picked || [px, py];
    a.fx = finger[0];
    a.fy = finger[1];
    a.rawDir = Math.atan2(py - finger[1], px - finger[0]);

    const clamped = clampFingerAngle(body, a.s, a.rawDir);
    a.dir = clamped.dir;
    a.clamped = clamped.clamped && a.power > 0.08;
    a.px = px;
    a.py = py;

    const notch = Math.floor(a.power * 7);
    if (notch !== this._aimNotch && a.power > 0.08) {
      this._aimNotch = notch;
      SoundEngine.aimTick(a.power);
    }

    const overPen = !!picked && body.surfaceDist(picked[0], picked[1]) < 0.45;
    if (!overPen && a.power >= 0.05) a.pulled = true;
    a.cancel = overPen || a.power < 0.05;

    if (a.cancel) {
      this.stage.hideAim();
    } else {
      this.preview(body, a);
      this.drawAim(body, a);
    }

    if (this.online && this.time - (this.lastAimSent || 0) > 0.1) {
      this.lastAimSent = this.time;
      this.net.send({ t: 'aim', s: a.s, dir: a.dir, power: a.cancel ? 0 : a.power });
    }
    if (a.cancel && !a.pulled) this.hidePowerTag();
    else this.showPowerTag(a);
  }

  preview(body, a) {
    const mode = this.opts.aimGuide || 'short';
    a.path = null;
    a.omega = previewImpulse(body, a.s, a.dir, a.power).w;
    if (mode === 'off' || a.power < 0.05) return;

    let sim;
    if (mode === 'full') {
      sim = this.world.clone();
    } else {
      sim = new World(this.world.W, this.world.H, this.world.grip);
      sim.quiet = true;
      sim.bodies = [body.clone()];
    }
    const simBody = sim.bodies[mode === 'full' ? this.turn : 0];
    applyShot(sim, simBody, { s: a.s, dir: a.dir, power: a.power, mode: this.modes[this.turn] }, null);

    const pts = [[simBody.x, simBody.y]];
    for (let i = 0; i < 110; i++) {
      sim.step(0.025, 3);
      pts.push([simBody.x, simBody.y]);
      if (sim.settled() || simBody.state !== 'alive') break;
    }
    pts.push([simBody.x, simBody.y]);
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      totalLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    a.path = pts;
    a.pathLimit = mode === 'short' ? totalLen * 0.55 : totalLen;
  }

  drawAim(body, a) {
    const color = a.power < 0.5 ? '#5fe0a8' : a.power < 0.8 ? '#ffd166' : '#ff6b6b';
    this.stage.showAim({ ...a, body, color, slip: fingerSlip(body, a.power).ang });
    this.stage.showComs(this.world.bodies, true);
  }

  showPowerTag(a) {
    const el = byId('powertag');
    el.style.display = 'block';
    const x = clamp(a.sx, 64, this.stage.view.w - 64);
    const y = clamp(a.sy + 30, 60, this.stage.view.h - 150);
    el.style.transform = `translate(${x}px, ${y}px)`;
    if (a.cancel) {
      el.querySelector('b').textContent = '✕';
      el.querySelector('span').textContent = 'Cancel';
      el.querySelector('i').style.width = '0%';
      el.dataset.level = 'cancel';
      return;
    }
    const spin = Math.abs(a.omega || 0);
    const label = a.clamped ? 'finger slides' : spin > 25 ? 'big spin' : spin > 8 ? 'spin + slide' : 'straight';
    el.querySelector('b').textContent = Math.round(a.power * 100) + '%';
    el.querySelector('span').textContent = label;
    el.querySelector('i').style.width = a.power * 100 + '%';
    el.dataset.level = a.power < 0.5 ? 'low' : a.power < 0.8 ? 'mid' : 'high';
  }

  hidePowerTag() {
    byId('powertag').style.display = 'none';
  }

  setMode(mode) {
    if (this.players[this.turn].ai) return;
    this.modes[this.turn] = mode;
    SoundEngine.ui();
    this.updateHud();
    if (this.aim) this.updateAim();
  }

  toggleView() {
    this.topView = !this.topView;
    this.stage.rig.handheld = this.topView ? 0 : 0.5;
    SoundEngine.ui();
    if (this.state === 'aim' || this.state === 'ai-think' || this.state === 'ai-act') this.frameAim();
    this.updateHud();
  }

  rotateTopView() {
    if (!this.topView) return;
    this.topSide += 1;
    SoundEngine.ui();
    this.frameAim();
    if (this.aim) this.updateAim();
  }

  update(dt) {
    if (this.paused) return;
    this.time += dt;
    if (this.aim && this.aimDirty) {
      this.aimDirty = false;
      this.updateAim();
    }
    if (this.state === 'remote' && this.remoteAim) this.drawRemoteAim();

    if (this.bannerT) {
      this.bannerT.t += dt;
      if (this.bannerT.t >= this.bannerT.dur) {
        const cb = this.bannerT.cb;
        this.bannerT = null;
        byId('banner').classList.remove('show');
        cb?.();
      }
    }

    if (this.state === 'ai-think') {
      this.thinkT += dt;
      if (this.thinker.work(this.stage.quality === 'high' ? 7 : 5) && this.thinkT >= this.players[this.turn].ai.think) {
        this.aiShot = this.thinker.final();
        this.state = 'ai-act';
        this.actT = 0;
      }
    } else if (this.state === 'ai-act') {
      this.actT += dt;
      const body = this.world.bodies[this.turn];
      const shot = this.aiShot;
      const dir = clampFingerAngle(body, shot.s, shot.dir).dir;
      const ease = 1 - (1 - clamp((this.actT - 0.2) / 0.7, 0, 1)) ** 3;
      const [px, py] = body.pointAt(shot.s);
      const pull = ease * shot.power * 9;
      this.stage.showAim({
        px, py, dir,
        power: shot.power * ease,
        fx: px - Math.cos(dir) * pull,
        fy: py - Math.sin(dir) * pull,
        body,
        omega: 0,
        color: this.players[this.turn].color || PLAYER_COLORS[1],
        slip: 0
      });
      if (this.actT >= 1.1) this.fire(shot);
    }

    let targetTS = 1;
    if (this.koCam?.body.fall && this.koCam.body.fall.bounces === 0) {
      targetTS = 0.28;
    } else if (this.state === 'moving') {
      for (const b of this.world.bodies) {
        if (b.state === 'alive' && b.moving() && edgeDist(this.world, b.x, b.y) < 3.5 && b.speed() > 8) {
          const outPush =
            (b.x < 3.5 ? -b.vx : 0) +
            (b.x > this.world.W - 3.5 ? b.vx : 0) +
            (b.y < 3.5 ? -b.vy : 0) +
            (b.y > this.world.H - 3.5 ? b.vy : 0);
          if (outPush > 0) targetTS = 0.35;
        }
      }
    }
    this.timeScale += (targetTS - this.timeScale) * Math.min(1, dt * 8);

    if (this.state === 'moving') {
      const shooterBody = this.world.bodies[this.lastShooter];
      if (shooterBody?.state === 'alive') this.maxSpin = Math.max(this.maxSpin, Math.abs(shooterBody.w));
    }

    if (this.hitStop > 0) {
      this.hitStop -= dt;
    } else {
      this.acc += Math.min(dt, 0.05) * this.timeScale;
      while (this.acc >= PHYS_STEP) {
        this.world.step(PHYS_STEP, 2);
        this.acc -= PHYS_STEP;
      }
    }

    this.handleEvents();
    for (const b of this.world.bodies) this.stage.syncPen(b);

    if (this.state === 'moving') {
      this.moveT += dt;
      if (this.time - (this._lastRollSfx || 0) > 0.075) {
        let rollSpd = 0;
        for (const b of this.world.bodies) {
          if (b.state === 'alive') rollSpd = Math.max(rollSpd, Math.abs(b.wr || 0));
        }
        if (rollSpd > 6) {
          this._lastRollSfx = this.time;
          SoundEngine.roll(Math.min(1, rollSpd / 28));
        }
      }
      if (!this.koCam) this.frameAction();
      const done = (this.world.settled() && this.moveT > 0.35) || this.moveT > 14;
      if (this.online) {
        if (this.lastShooter === this.local) {
          if (done) {
            if (this.moveT > 14) this.world.bodies.forEach(b => (b.vx = b.vy = b.w = b.wr = 0));
            this.net.send({
              t: 'state',
              turn: this.lastShooter,
              b: this.world.bodies.map(b => ({ x: b.x, y: b.y, a: b.a, r: b.rollA, alive: b.state === 'alive' }))
            });
            this.resolveTurn();
          }
        } else if (this.pendingState && (done || this.time - this.pendingAt > 2.5)) {
          this.applyState(this.pendingState);
          this.pendingState = null;
          this.resolveTurn();
        }
      } else if (done) {
        if (this.moveT > 14) this.world.bodies.forEach(b => (b.vx = b.vy = b.w = b.wr = 0));
        this.resolveTurn();
      }
    }

    if (this.koCam && !this.koCam.still && this.koCam.body.fall) {
      const f = this.koCam.body.fall;
      this.stage.rig.dTgt.lerp(v3(f.x - this.W2(), f.y, f.z - this.H2()), 0.25);
    }

    this.world.bodies.forEach((b, idx) => {
      const d = b.state === 'alive' ? edgeDist(this.world, b.x, b.y) : 99;
      this.stage.edgeGlow(idx, b, d < 6 ? (1 - d / 6) * 0.9 : 0);
    });

    if (this.humanTurn() && !this.aim) {
      this.stage.showComs(this.world.bodies, this.hover || this.opts.showHint);
    }
  }

  handleEvents() {
    const events = this.world.events;
    this.world.events = [];
    for (const ev of events) {
      if (ev.type === 'hit') {
        SoundEngine.hit(ev.j, ev.ca, ev.cb, ev.a.m, ev.b.m);
        if (ev.j > 600) vibrate(Math.min(40, ev.j / 80));
        if (ev.j > 900 && !this.topView) this.stage.rig.shake = Math.min(1.2, this.stage.rig.shake + ev.j / 3000);
        if (ev.j > 2200) this.hitStop = 0.05;
      } else if (ev.type === 'fall') {
        if (!this.koCam) this.startKoCam(ev.body);
        if (ev.body.owner === this.lastShooter) SoundEngine.selfFall();
        else SoundEngine.knockCheer();
        vibrate([30, 40, 60]);
      } else if (ev.type === 'floor') {
        SoundEngine.floor(ev.v, ev.body.P.segs[0].cat);
        if (ev.n === 1 && !this.topView) this.stage.rig.shake = 0.5;
      } else if (ev.type === 'clip') {
        SoundEngine.clip(0.6);
      }
    }
  }

  onNet(msg) {
    if (this.over) return;
    const remoteTurn = this.turn !== this.local;
    if (msg.t === 'aim' && this.state === 'remote') this.remoteAim = msg;
    else if (msg.t === 'shot' && this.state === 'remote' && remoteTurn) {
      this.remoteAim = null;
      this.fire(msg, true);
    } else if (msg.t === 'state' && msg.turn !== this.local) {
      this.pendingState = msg;
      this.pendingAt = this.time;
    } else if (msg.t === 'react') {
      this.showReact(msg.from, msg.val);
    }
  }

  drawRemoteAim() {
    const a = this.remoteAim;
    const body = this.world.bodies[this.turn];
    if (!body || body.state !== 'alive') return;
    const [px, py] = body.pointAt(a.s);
    const pull = a.power * 9;
    this.stage.showAim({
      px, py, dir: a.dir, power: a.power,
      fx: px - Math.cos(a.dir) * pull,
      fy: py - Math.sin(a.dir) * pull,
      body, omega: 0,
      color: this.players[this.turn].color || PLAYER_COLORS[1],
      slip: 0
    });
  }

  applyState(msg) {
    this.world.drives = [];
    this.world.bodies.forEach((b, idx) => {
      const s = msg.b[idx];
      if (s.alive) {
        if (b.state !== 'alive') {
          b.state = 'alive';
          b.fall = null;
        }
        b.x = s.x;
        b.y = s.y;
        b.a = s.a;
        if (s.r !== null) b.rollA = s.r;
        b.vx = b.vy = b.w = b.wr = 0;
      } else if (b.state === 'alive') {
        b.state = 'out';
      }
    });
  }

  banner(title, sub, dur, cb) {
    const el = byId('banner');
    el.querySelector('h1').textContent = title;
    el.querySelector('p').textContent = sub || '';
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    this.bannerT = { t: 0, dur, cb };
  }

  bonus(label, rep) {
    if (this.opts.mode === 'exhibition') return;
    this.bonuses.push({ label, rep });
    const el = byId('bonus');
    el.innerHTML = `<b>${label}</b><span>+${rep} rep</span>`;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  toast(text) {
    const el = byId('toast');
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  say(key) {
    const opp = this.opts.opp;
    const lines = opp?.lines[key];
    if (!lines) return;
    const el = byId('bubble');
    el.querySelector('.who').textContent = opp.name;
    el.querySelector('.face').innerHTML = opp.face ? renderPortrait(opp.face, { plain: true, zoom: 1.6 }) : '';
    el.querySelector('.line').textContent = lines[Math.floor(Math.random() * lines.length)];
    el.style.setProperty('--oc', opp.color);
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this._bubbleT);
    this._bubbleT = setTimeout(() => el.classList.remove('show'), 3200);
  }

  canReact() {
    return !!this.online;
  }

  sendReact(val) {
    if (this.over || !this.canReact() || !val) return;
    const from = this.local;
    byId('react-menu')?.classList.add('hidden');
    this.showReact(from, val);
    this.net?.send({ t: 'react', from, val });
  }

  showReact(from, val) {
    const isEmoji = ['😂', '😮', '😤', '👏', '🔥', '😭'].includes(val);
    SoundEngine.ui();
    this.reacts = this.reacts || {};
    clearTimeout(this.reacts[from]?.t);
    this.reacts[from] = {
      val,
      isEmoji,
      t: setTimeout(() => {
        if (this.reacts) delete this.reacts[from];
        if (this.multi) this.updateHud();
        else {
          const el = byId(from === 1 ? 'react-pop-right' : 'react-pop-left');
          if (el) el.classList.remove('show');
        }
      }, 2600)
    };
    if (this.multi) {
      this.updateHud();
      return;
    }
    const pop = byId(from === 1 ? 'react-pop-right' : 'react-pop-left');
    if (!pop) return;
    pop.textContent = val;
    pop.classList.toggle('emoji', isEmoji);
    pop.classList.remove('show');
    void pop.offsetWidth;
    pop.classList.add('show');
  }

  setupHud() {
    this.reacts = {};
    document.body.classList.toggle('multi-hud', this.multi);
    byId('hud-multi').classList.toggle('hidden', !this.multi);
    const reactWrap = byId('react-wrap');
    reactWrap?.classList.toggle('hidden', !this.canReact());
    reactWrap?.classList.toggle('right', !this.multi && this.local === 1);
    byId('react-menu')?.classList.add('hidden');
    byId('react-pop-left')?.classList.remove('show');
    byId('react-pop-right')?.classList.remove('show');
    if (this.multi) return;
    this.players.forEach((p, idx) => {
      const slot = idx === 0 ? 'p1' : 'p2';
      byId(`hud-${slot}-name`).textContent = p.name;
      byId(`hud-${slot}-pen`).textContent = (p.def || PENS[p.penId]).name + (p.def?.mods ? ' · modded' : '');
      const av = byId(`hud-${slot}-av`);
      if (p.face) av.innerHTML = renderPortrait(p.face, { plain: true, zoom: 1.7 });
      else av.textContent = p.initials || p.name[0];
      av.classList.toggle('has-face', !!p.face);
      byId(`hud-${slot}`).style.setProperty('--pc', p.color || PLAYER_COLORS[idx]);
    });
  }

  updateHud() {
    if (this.multi) {
      byId('hud-multi').innerHTML = this.players
        .map((p, idx) => {
          const dead = this.world?.bodies[idx] && this.world.bodies[idx].state !== 'alive';
          const left = Math.max(0, this.perPlayerLimit - (this.flicks?.[idx] || 0));
          const col = p.color || PLAYER_COLORS[idx % PLAYER_COLORS.length];
          const avHtml = p.face
            ? renderPortrait(p.face, { plain: true, zoom: 1.7 })
            : p.initials || p.name[0];
          const r = this.reacts?.[idx];
          return `<div class="hm-card ${idx === this.turn ? 'active' : ''} ${dead ? 'out' : ''}" style="--pc:${col}">
            <div class="av ${p.face ? 'has-face' : ''}">${avHtml}</div>
            <div class="nm">${p.name}</div>
            <div class="mv">${dead ? 'OUT' : `${left}m`}</div>
            ${r ? `<div class="hm-react ${r.isEmoji ? 'emoji' : ''}">${r.val}</div>` : ''}
          </div>`;
        })
        .join('');
    } else {
      if (this.lineups) {
        this.players.forEach((p, idx) => {
          byId(`hud-${idx ? 'p2' : 'p1'}-pen`).textContent = PENS[p.penId].name;
        });
      }
      const pipsFor = this.lineups
        ? idx => this.lineups[idx].map((_, i) => `<i class="pen ${i >= this.wins[1 - idx] ? 'on' : ''}"></i>`).join('')
        : idx => Array.from({ length: this.toWin }, (_, i) => `<i class="${i < this.wins[idx] ? 'on' : ''}"></i>`).join('');

      byId('hud-p1-pips').innerHTML = pipsFor(0);
      byId('hud-p2-pips').innerHTML = pipsFor(1);
      byId('hud-p1').classList.toggle('active', this.turn === 0);
      byId('hud-p2').classList.toggle('active', this.turn === 1);
    }

    const rem = this.multi
      ? Math.max(0, this.perPlayerLimit - (this.flicks?.[this.turn] || 0))
      : Math.ceil((this.turnLimit - (this.turnsTaken || 0)) / 2);
    const bell = byId('hud-teacher');
    bell.textContent = `Bell · ${rem}`;
    bell.classList.toggle('warn', rem <= 2);

    const active = this.players[this.turn];
    let turnLabel = '';
    if (this.state === 'aim') turnLabel = this.opts.mode === 'local' || this.multi ? `${active.name} to flick` : 'Your flick';
    else if (this.state === 'ai-think' || this.state === 'ai-act' || this.state === 'remote') {
      turnLabel = `${active.name} is lining up`;
    }
    byId('hud-turn').textContent = turnLabel;
    byId('controls').classList.toggle('disabled', !this.humanTurn());
    byId('mode-flick').classList.toggle('on', this.modes[this.turn] === 'flick');
    byId('mode-shove').classList.toggle('on', this.modes[this.turn] === 'shove');
    byId('view-toggle').classList.toggle('on', this.topView);
    byId('view-side').classList.toggle('hidden', !this.topView);
  }

  destroy() {
    this._destroyed = true;
    this.bannerT = null;
    document.body.classList.remove('multi-hud');
    byId('hud-multi')?.classList.add('hidden');
    if (this.net?.onMatchMsg) this.net.onMatchMsg = null;
    this.stage.clearPens();
    this.stage.hideAim();
    this.stage.showComs([], false);
    for (let i = 0; i < 5; i++) this.stage.edgeGlow(i, null, 0);
    this.stage.letterbox = false;
    this.stage.aperture = null;
    this.hidePowerTag();
    byId('react-wrap')?.classList.add('hidden');
    byId('react-wrap')?.classList.remove('right');
    byId('react-menu')?.classList.add('hidden');
    byId('react-pop-left')?.classList.remove('show');
    byId('react-pop-right')?.classList.remove('show');
    if (this.reacts) Object.values(this.reacts).forEach(r => clearTimeout(r.t));
    byId('bubble').classList.remove('show');
    byId('banner').classList.remove('show');
    SoundEngine.ambience(false);
  }
}
