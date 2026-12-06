import { PENS, MODS } from '../data/catalog.js';

export const G_ACCEL = 833.85;
export const FINGER_MASS = 18;
export const FLICK_SPEED = 215;
export const SHOVE_BASE = 25;
export const SHOVE_ACCEL = 80000;
export const SIDE_CONE = 0.62;
export const END_CONE = 1.05;
export const END_ZONE = 1.4;
export const ROLL_INERTIA_FACTOR = 0.8;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export const MATERIALS = {
  plastic: { rho: 1.15, mu: 0.27, e: 0.56, wall: 0.075, sound: 'plastic' },
  rubber: { rho: 1.1, mu: 0.72, e: 0.22, wall: 0.06, sound: 'rubber' },
  metal: { rho: 7.9, mu: 0.19, e: 0.72, wall: 0.035, sound: 'metal' },
  resin: { rho: 1.35, mu: 0.24, e: 0.6, wall: 0.11, sound: 'resin' },
  wood: { rho: 0.6, mu: 0.4, e: 0.45, wall: 0, sound: 'wood' },
  graphite: { rho: 2.2, mu: 0.3, e: 0.3, wall: 0, sound: 'wood' }
};

export function materialCategory(matStr) {
  if (!matStr) return 'plastic';
  const kind = matStr.split(':')[0];
  if (kind === 'rubber') return 'rubber';
  if (kind === 'chrome' || kind === 'steel' || kind === 'gold' || kind === 'lacquer') return 'metal';
  if (kind === 'resin') return 'resin';
  if (kind === 'wood' || kind === 'hexstripe') return 'wood';
  if (kind === 'graphite') return 'graphite';
  return 'plastic';
}

function distributeContacts(rawContacts, zc) {
  const n = rawContacts.length;
  const meanZ = rawContacts.reduce((acc, c) => acc + c.z, 0) / n;
  let variance = 0;
  for (const c of rawContacts) variance += (c.z - meanZ) ** 2;
  const slope = variance > 1e-6 ? (zc - meanZ) / variance : 0;
  let weights = rawContacts.map(c => Math.max(0, 1 / n + slope * (c.z - meanZ)));
  const sum = weights.reduce((acc, w) => acc + w, 0) || 1;
  weights = weights.map(w => w / sum);
  return rawContacts.map((c, idx) => ({ s: c.z - zc, w: weights[idx], mu: c.mu }));
}

export function buildPenPhysics(def) {
  if (def._phys) return def._phys;
  let phys;
  if (def.twin) {
    const base = buildPenPhysics(PENS[def.twin]);
    const L = base.L;
    const rmax = base.rmax;
    phys = {
      L,
      zc: base.zc,
      mass: def.mass,
      I: (def.mass / base.mass) * base.I + def.mass * rmax * rmax,
      segs: [{ s0: -base.zc + 0.4, s1: L - base.zc - 0.4, r: rmax * 2.02, cat: 'plastic' }],
      contacts: distributeContacts([0.6, L * 0.35, L * 0.65, L - 0.6].map(z => ({ z, mu: 0.4 })), base.zc),
      rTail: rmax * 2,
      rFront: rmax * 2,
      rmax: rmax * 2,
      rroll: rmax,
      section: 'flat',
      clipStop: 0
    };
  } else {
    const L = def.len;
    let varMassSum = 0;
    let fixedMassSum = 0;
    const pieces = [];

    for (const part of def.parts) {
      const cat = materialCategory(part.m);
      const mat = MATERIALS[cat];
      const r0 = part.r0;
      const r1 = part.r1 ?? part.r0;
      const len = part.z1 - part.z0;
      const rAvg = (r0 + r1) / 2;

      if (part.mass) {
        pieces.push({ z: (part.z0 + part.z1) / 2, m: part.mass, len, fixed: true });
        fixedMassSum += part.mass;
        continue;
      }

      const solid = mat.wall === 0 || part.k === 'hex' || part.k === 'cone';
      let area;
      if (part.k === 'tri') {
        area = 5.196 * rAvg * rAvg * (cat === 'plastic' ? 0.4 : 1);
      } else if (solid) {
        area = Math.PI * rAvg * rAvg * (part.k === 'hex' ? 0.83 / 0.785 : 1);
      } else {
        area = Math.PI * (rAvg * rAvg - Math.max(0, rAvg - mat.wall) ** 2);
      }

      let mass = mat.rho * area * len;
      if (part.clip) {
        const clip = part.clip;
        mass += MATERIALS[materialCategory(clip.m)].rho * clip.w * clip.t * (clip.z1 - clip.z0) * 1.15;
      }
      pieces.push({ z: (part.z0 + part.z1) / 2, m: mass, len, p: part });
      varMassSum += mass;
    }

    const tipZ = def.posted ? L * 0.9 : L * 0.82;
    const internalMass = varMassSum * 0.35;
    pieces.push({ z: def.posted ? L * 0.6 : L * 0.45, m: internalMass * 0.75, len: L * 0.7 });
    pieces.push({ z: tipZ, m: internalMass * 0.25, len: 1.2 });
    varMassSum += internalMass;

    const scale = (def.mass - fixedMassSum) / varMassSum;
    let momentZ = 0;
    for (const p of pieces) {
      if (!p.fixed) p.m *= scale;
      momentZ += p.m * p.z;
    }
    const zc = momentZ / def.mass;
    let inertia = 0;
    for (const p of pieces) {
      inertia += p.m * ((p.len * p.len) / 12 + (p.z - zc) ** 2);
    }

    const visibleParts = def.parts.filter(
      p => p.k !== 'window' && p.k !== 'ring' && !p.hidden && !p.internal && !p.noContact
    );
    const rmax = Math.max(...visibleParts.map(p => Math.max(p.r0, p.r1 ?? p.r0)));
    const segs = visibleParts.map(p => ({
      s0: p.z0 - zc,
      s1: p.z1 - zc,
      r: p.k === 'cone'
        ? (p.r0 + (p.r1 ?? p.r0)) * 0.42
        : p.k === 'tri'
          ? p.r0 * 1.45
          : Math.max(p.r0, p.r1 ?? p.r0),
      cat: materialCategory(p.m)
    }));

    for (const p of def.parts) {
      if (p.k === 'ring' && p.r0 >= rmax - 0.02) {
        segs.push({ s0: p.z0 - zc, s1: p.z1 - zc, r: p.r0, cat: materialCategory(p.m) });
      }
    }

    const rawContacts = [];
    const muScale = def.muScale || 1;
    for (const p of visibleParts) {
      if (Math.max(p.r0, p.r1 ?? p.r0) >= rmax - 0.025) {
        const count = Math.max(1, Math.round((p.z1 - p.z0) / 2.2));
        for (let k = 0; k < count; k++) {
          rawContacts.push({
            z: p.z0 + ((p.z1 - p.z0) * (k + 0.5)) / count,
            mu: MATERIALS[materialCategory(p.m)].mu * muScale
          });
        }
      }
    }

    const minZ = Math.min(...rawContacts.map(c => c.z));
    const maxZ = Math.max(...rawContacts.map(c => c.z));
    const tailPart = visibleParts.reduce((best, p) => (p.z0 < best.z0 ? p : best), visibleParts[0]);
    const headPart = visibleParts.reduce((best, p) => (p.z1 > best.z1 ? p : best), visibleParts[0]);
    if (minZ > L * 0.3) {
      rawContacts.push({ z: tailPart.z0 + 0.3, mu: MATERIALS[materialCategory(tailPart.m)].mu * muScale });
    }
    if (maxZ < L * 0.7) {
      rawContacts.push({ z: headPart.z1 - 0.3, mu: MATERIALS[materialCategory(headPart.m)].mu * muScale });
    }

    const capPart = def.parts.find(p => p.k === 'cap' || p.cap) || headPart;
    const clipPart = def.parts.find(p => p.clip);
    const rFront = def.posted
      ? Math.max(headPart.r0, headPart.r1 ?? headPart.r0)
      : Math.max(capPart.r0, capPart.r1 ?? capPart.r0);
    const rTail = def.posted
      ? Math.max(capPart.r0, capPart.r1 ?? capPart.r0)
      : Math.max(tailPart.r0, tailPart.r1 ?? tailPart.r0);

    let clipStop = 0;
    const hasBand = def.parts.some(p => p.k === 'band');
    if (clipPart && !hasBand) {
      const h = clipPart.clip.t + (clipPart.clip.low ? 0.02 : 0.05);
      clipStop = Math.PI - Math.acos(rFront / (rFront + h));
    }

    phys = {
      L,
      zc,
      mass: def.mass,
      I: inertia,
      segs,
      contacts: distributeContacts(rawContacts, zc),
      rmax,
      rTail,
      rFront,
      rroll: rmax,
      section: def.section || 'round',
      clipStop,
      band: hasBand
    };
  }
  def._phys = phys;
  return phys;
}

export function closestSegmentPoints(ax, ay, bx, by, cx, cy, dx, dy) {
  const ux = bx - ax;
  const uy = by - ay;
  const vx = dx - cx;
  const vy = dy - cy;
  const wx = ax - cx;
  const wy = ay - cy;
  const a = ux * ux + uy * uy;
  const e = vx * vx + vy * vy;
  const f = vx * wx + vy * wy;
  const c = ux * wx + uy * wy;
  const b = ux * vx + uy * vy;
  let sc, tc;

  if (e < 1e-9) {
    sc = a > 1e-9 ? clamp(-c / a, 0, 1) : 0;
    tc = 0;
  } else if (a < 1e-9) {
    sc = 0;
    tc = clamp(f / e, 0, 1);
  } else {
    const denom = a * e - b * b;
    if (denom > 1e-4 * a * e) {
      sc = clamp((b * f - c * e) / denom, 0, 1);
      tc = (b * sc + f) / e;
      if (tc < 0) {
        tc = 0;
        sc = clamp(-c / a, 0, 1);
      } else if (tc > 1) {
        tc = 1;
        sc = clamp((b - c) / a, 0, 1);
      }
    } else {
      sc = (clamp(-c / a, 0, 1) + clamp((ux * (dx - ax) + uy * (dy - ay)) / a, 0, 1)) / 2;
      const rx = ax + ux * sc - cx;
      const ry = ay + uy * sc - cy;
      tc = clamp((rx * vx + ry * vy) / e, 0, 1);
    }
  }
  return [ax + ux * sc, ay + uy * sc, cx + vx * tc, cy + vy * tc];
}

const pairBounce = (catA, catB) =>
  catA === 'rubber' || catB === 'rubber' ? 0.24 : (MATERIALS[catA].e + MATERIALS[catB].e) / 2;

export class Body {
  constructor(def, x, y, a, owner, id) {
    const phys = buildPenPhysics(def);
    this.def = def;
    this.id = id || def.short;
    this.P = phys;
    this.x = x;
    this.y = y;
    this.a = a;
    this.vx = 0;
    this.vy = 0;
    this.w = 0;
    this.m = phys.mass;
    this.I = phys.I;
    this.L = phys.L;
    this.r = phys.rmax;
    this.zc = phys.zc;
    this.owner = owner;
    this.state = 'alive';
    this.rollA = (Math.random() - 0.5) * 0.4;
    this.wr = 0;
    this.touched = false;
    this.fall = null;
  }

  get t0() { return -this.zc; }
  get t1() { return this.L - this.zc; }

  clone() {
    const copy = Object.create(Body.prototype);
    Object.assign(copy, this);
    copy.fall = null;
    return copy;
  }

  pointAt(s) {
    return [this.x + Math.cos(this.a) * s, this.y + Math.sin(this.a) * s];
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  moving() {
    return this.vx !== 0 || this.vy !== 0 || this.w !== 0 || this.wr !== 0;
  }

  applyImpulse(px, py, jx, jy) {
    if (this.glued) return;
    const rx = px - this.x;
    const ry = py - this.y;
    this.vx += jx / this.m;
    this.vy += jy / this.m;
    this.w += (rx * jy - ry * jx) / this.I;
  }

  surfaceDist(px, py) {
    const ca = Math.cos(this.a);
    const sa = Math.sin(this.a);
    let best = Infinity;
    for (const seg of this.P.segs) {
      const [qx, qy] = closestSegmentPoints(
        this.x + ca * seg.s0, this.y + sa * seg.s0,
        this.x + ca * seg.s1, this.y + sa * seg.s1,
        px, py, px, py
      );
      best = Math.min(best, Math.hypot(px - qx, py - qy) - seg.r);
    }
    return best;
  }
}

export class World {
  constructor(W, H, grip = 1) {
    this.W = W;
    this.H = H;
    this.grip = grip || 1;
    this.bodies = [];
    this.drives = [];
    this.events = [];
    this.quiet = false;
    this.t = 0;
  }

  clone() {
    const copy = new World(this.W, this.H, this.grip);
    copy.bodies = this.bodies.map(b => b.clone());
    copy.drives = this.drives.map(d => ({ ...d, body: copy.bodies[this.bodies.indexOf(d.body)] }));
    copy.quiet = true;
    return copy;
  }

  add(body) {
    this.bodies.push(body);
    return body;
  }

  settled() {
    if (this.drives.length) return false;
    for (const b of this.bodies) {
      if (b.state === 'falling' || (b.state === 'alive' && b.moving())) return false;
    }
    return true;
  }

  step(dt, substeps) {
    const h = dt / substeps;
    for (let i = 0; i < substeps; i++) this.substep(h);
    this.t += dt;
    for (const b of this.bodies) {
      if (b.state === 'falling') this.stepFall(b, dt);
    }
  }

  substep(dt) {
    const bodies = this.bodies;
    for (let i = this.drives.length - 1; i >= 0; i--) {
      const d = this.drives[i];
      const b = d.body;
      if (b.state !== 'alive' || d.t <= 0) {
        this.drives.splice(i, 1);
        continue;
      }
      const ca = Math.cos(b.a);
      const sa = Math.sin(b.a);
      const rx = ca * d.s;
      const ry = sa * d.s;
      const vn = (b.vx - b.w * ry) * d.nx + (b.vy + b.w * rx) * d.ny;
      if (vn < d.u) {
        const cross = rx * d.ny - ry * d.nx;
        const invM = 1 / b.m + (cross * cross) / b.I;
        const j = Math.min((d.u - vn) / invM, SHOVE_ACCEL * dt);
        b.vx += (j * d.nx) / b.m;
        b.vy += (j * d.ny) / b.m;
        b.w += (cross * j) / b.I;
      }
      d.t -= dt;
    }

    for (const b of bodies) {
      if (b.state === 'alive' && b.moving()) this.friction(b, dt);
    }

    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.state !== 'alive') continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (b.state !== 'alive' || (!a.moving() && !b.moving())) continue;
        const maxDist = a.L + b.L;
        if (Math.abs(a.x - b.x) > maxDist || Math.abs(a.y - b.y) > maxDist) continue;
        this.collide(a, b);
      }
    }

    for (const b of bodies) {
      if (b.state === 'alive' && b.moving()) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.a += b.w * dt;
        b.rollA += b.wr * dt;
        this.clipAndFaces(b);
        if (b.x < 0 || b.x > this.W || b.y < 0 || b.y > this.H) {
          this.startFall(b);
        }
      }
    }
  }

  friction(b, dt) {
    const P = b.P;
    const ca = Math.cos(b.a);
    const sa = Math.sin(b.a);
    const vPerp = -b.vx * sa + b.vy * ca;
    const absPerp = Math.abs(vPerp);
    const spinEndSpeed = Math.abs(b.w) * b.L * 0.5;
    const spinRatio = spinEndSpeed / (absPerp + spinEndSpeed + 0.001);
    const rroll = P.rroll;
    const canRoll = P.section === 'round' || P.section === 'hex' || P.section === 'tri';

    let latFactor;
    if (!canRoll) {
      latFactor = 1;
    } else {
      const slipSpeed = vPerp - b.wr * rroll;
      const slipRatio = Math.min(1, Math.abs(slipSpeed) / (absPerp + 1));
      const baseLat = P.section === 'tri' ? 0.95 : P.section === 'hex' ? 0.8 : P.band ? 0.45 : 0.05;
      latFactor = baseLat + (1 - baseLat) * Math.max(spinRatio, slipRatio);
      if (Math.abs(slipSpeed) > 0.4) {
        const dwr = (Math.sign(slipSpeed) * 0.3 * G_ACCEL * dt) / (ROLL_INERTIA_FACTOR * rroll);
        const targetWr = vPerp / rroll;
        b.wr = Math.abs(dwr) >= Math.abs(targetWr - b.wr) ? targetWr : b.wr + dwr;
      } else {
        b.wr = vPerp / rroll;
      }
    }

    let fx = 0;
    let fy = 0;
    let tau = 0;
    const weight = b.m * G_ACCEL;

    for (const c of P.contacts) {
      if (c.w <= 0) continue;
      const rx = ca * c.s;
      const ry = sa * c.s;
      const vx = b.vx - b.w * ry;
      const vy = b.vy + b.w * rx;
      const vAlong = vx * ca + vy * sa;
      const vLat = -vx * sa + vy * ca;
      const speed = Math.hypot(vAlong, vLat);
      if (speed < 1e-5) continue;

      const normalForce = weight * c.w;
      const mu = c.mu * this.grip;
      const fAlong = (-mu * vAlong) / speed;
      const fLat = (-mu * latFactor * vLat) / speed;
      const cx = (fAlong * ca - fLat * sa) * normalForce;
      const cy = (fAlong * sa + fLat * ca) * normalForce;
      fx += cx;
      fy += cy;
      tau += rx * cy - ry * cx;
    }

    const nvx = b.vx + (fx / b.m) * dt;
    const nvy = b.vy + (fy / b.m) * dt;
    if (nvx * b.vx + nvy * b.vy <= 0) {
      b.vx = 0;
      b.vy = 0;
    } else {
      b.vx = nvx;
      b.vy = nvy;
    }

    const nw = b.w + (tau / b.I) * dt;
    b.w = nw * b.w <= 0 ? 0 : nw;

    if (P.section === 'round' && Math.abs(b.wr) > 0.5 && spinRatio < 0.5) {
      const span = P.L * 0.85;
      const targetW = (b.wr * (P.rFront - P.rTail)) / span;
      b.w += (targetW - b.w) * Math.min(1, dt * 12);
    }

    if (
      Math.abs(b.vx) + Math.abs(b.vy) < 0.6 &&
      Math.abs(b.w) < 0.06 &&
      !this.drives.some(d => d.body === b)
    ) {
      b.vx = 0;
      b.vy = 0;
      b.w = 0;
      b.wr = 0;
    }
  }

  clipAndFaces(b) {
    const P = b.P;
    if (P.clipStop > 0) {
      const r = wrapAngle(b.rollA);
      if (Math.abs(r) > P.clipStop) {
        const sgn = Math.sign(r);
        b.rollA = sgn * P.clipStop;
        if (b.wr * sgn > 0) {
          b.wr = -b.wr * 0.18;
          if (!this.quiet && Math.abs(b.wr) > 2) {
            this.events.push({ type: 'clip', body: b });
          }
        }
      }
    }
    if ((P.section === 'hex' || P.section === 'tri') && Math.abs(b.wr) < 1.5) {
      const step = P.section === 'tri' ? (Math.PI * 2) / 3 : Math.PI / 3;
      const target = Math.round(b.rollA / step) * step;
      b.rollA += (target - b.rollA) * 0.02;
    }
  }

  collide(a, b) {
    const ca = Math.cos(a.a);
    const sa = Math.sin(a.a);
    const cb = Math.cos(b.a);
    const sb = Math.sin(b.a);
    let hit = null;

    for (const segA of a.P.segs) {
      const ax0 = a.x + ca * segA.s0;
      const ay0 = a.y + sa * segA.s0;
      const ax1 = a.x + ca * segA.s1;
      const ay1 = a.y + sa * segA.s1;
      for (const segB of b.P.segs) {
        const [px, py, qx, qy] = closestSegmentPoints(
          ax0, ay0, ax1, ay1,
          b.x + cb * segB.s0, b.y + sb * segB.s0,
          b.x + cb * segB.s1, b.y + sb * segB.s1
        );
        const dist = Math.hypot(px - qx, py - qy);
        const pen = segA.r + segB.r - dist;
        if (pen > 0 && (!hit || pen > hit.pen)) {
          hit = { pen, d: dist, px, py, qx, qy, ga: segA, gb: segB };
        }
      }
    }
    if (!hit) return;

    const { pen, d, px, py, qx, qy, ga, gb } = hit;
    let nx, ny;
    if (d < 1e-6) {
      nx = -sb;
      ny = cb;
    } else {
      nx = (px - qx) / d;
      ny = (py - qy) / d;
    }

    const cx = (px - nx * ga.r + qx + nx * gb.r) / 2;
    const cy = (py - ny * ga.r + qy + ny * gb.r) / 2;
    const rax = cx - a.x;
    const ray = cy - a.y;
    const rbx = cx - b.x;
    const rby = cy - b.y;
    const relVn = (a.vx - a.w * ray - (b.vx - b.w * rby)) * nx + (a.vy + a.w * rax - (b.vy + b.w * rbx)) * ny;

    if (relVn < 0) {
      const crossA = rax * ny - ray * nx;
      const crossB = rbx * ny - rby * nx;
      const freeA = +!a.glued;
      const freeB = +!b.glued;
      const invMass = freeA / a.m + freeB / b.m + (freeA * crossA * crossA) / a.I + (freeB * crossB * crossB) / b.I || 1;
      const e = Math.abs(relVn) < 6 ? 0 : pairBounce(ga.cat, gb.cat);
      const jn = (-(1 + e) * relVn) / invMass;

      a.applyImpulse(cx, cy, jn * nx, jn * ny);
      b.applyImpulse(cx, cy, -jn * nx, -jn * ny);

      const tx = -ny;
      const ty = nx;
      const relVt = (a.vx - a.w * ray - (b.vx - b.w * rby)) * tx + (a.vy + a.w * rax - (b.vy + b.w * rbx)) * ty;
      const crossAt = rax * ty - ray * tx;
      const crossBt = rbx * ty - rby * tx;
      const invMassT = freeA / a.m + freeB / b.m + (freeA * crossAt * crossAt) / a.I + (freeB * crossBt * crossBt) / b.I || 1;
      const mu = (MATERIALS[ga.cat].mu + MATERIALS[gb.cat].mu) * 0.45;
      const jt = clamp(-relVt / invMassT, -mu * jn, mu * jn);

      a.applyImpulse(cx, cy, jt * tx, jt * ty);
      b.applyImpulse(cx, cy, -jt * tx, -jt * ty);
      a.wr += (jt / a.m / a.P.rroll) * 0.5;
      b.wr -= (jt / b.m / b.P.rroll) * 0.5;
      a.touched = b.touched = true;

      if (!this.quiet && jn > 15) {
        this.events.push({ type: 'hit', x: cx, y: cy, j: jn, a, b, ca: ga.cat, cb: gb.cat });
      }
    }

    if (pen > 0.01) {
      const corr = (pen - 0.01) * 0.85;
      const invA = a.glued ? 0 : 1 / a.m;
      const invB = b.glued ? 0 : 1 / b.m;
      const invSum = invA + invB || 1;
      a.x += nx * corr * (invA / invSum);
      a.y += ny * corr * (invA / invSum);
      b.x -= nx * corr * (invB / invSum);
      b.y -= ny * corr * (invB / invSum);
      if (!b.moving() && relVn < 0) b.vx += 0.001;
      if (!a.moving() && relVn < 0) a.vx += 0.001;
    }
  }

  startFall(b) {
    b.state = 'falling';
    this.drives = this.drives.filter(d => d.body !== b);
    if (!this.quiet) this.events.push({ type: 'fall', body: b });
    if (this.quiet) return;

    let ex = 0;
    let ey = 0;
    if (b.x < 0) ex = -1;
    else if (b.x > this.W) ex = 1;
    if (b.y < 0) ey = -1;
    else if (b.y > this.H) ey = 1;
    const len = Math.hypot(ex, ey) || 1;
    ex /= len;
    ey /= len;

    const ca = Math.cos(b.a);
    const sa = Math.sin(b.a);
    const align = Math.abs(ca * ex + sa * ey);
    b.fall = {
      x: b.x,
      y: b.r,
      z: b.y,
      vx: b.vx,
      vy: 0,
      vz: b.vy,
      ax: ca,
      ay: 0,
      az: sa,
      roll: b.rollA,
      wx: ey * (3 + 4 * (1 - align)),
      wy: -b.w,
      wz: -ex * (3 + 4 * (1 - align)),
      wroll: b.wr + (1 - align) * 6 * Math.sign(b.vx * ex + b.vy * ey || 1),
      t: 0,
      bounces: 0,
      rest: false
    };
  }

  stepFall(b, dt) {
    const f = b.fall;
    if (!f) {
      b.fallT = (b.fallT || 0) + dt;
      if (b.fallT > 0.6) b.state = 'out';
      return;
    }
    f.t += dt;
    const floorY = -76 + b.r;
    if (f.rest) {
      f.ay *= 0.85;
      const n = Math.hypot(f.ax, f.ay, f.az) || 1;
      f.ax /= n;
      f.ay /= n;
      f.az /= n;
      f.y += (floorY - f.y) * 0.25;
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      f.vx *= 0.9;
      f.vz *= 0.9;
      f.roll += f.wroll * dt;
      f.wroll *= 0.9;
    } else {
      f.vy -= 981 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;

      const { wx, wy, wz } = f;
      const nax = f.ax + (wy * f.az - wz * f.ay) * dt;
      const nay = f.ay + (wz * f.ax - wx * f.az) * dt;
      const naz = f.az + (wx * f.ay - wy * f.ax) * dt;
      const norm = Math.hypot(nax, nay, naz) || 1;
      f.ax = nax / norm;
      f.ay = nay / norm;
      f.az = naz / norm;
      f.roll += f.wroll * dt;

      const halfL = b.L / 2;
      const lowY = f.y - Math.abs(f.ay) * halfL;
      if (lowY <= floorY && f.vy < 0) {
        f.bounces++;
        f.y += floorY - lowY;
        const vImpact = -f.vy;
        f.vy = vImpact * (f.bounces === 1 ? 0.32 : 0.22);
        f.wx = f.wx * 0.4 + (Math.random() - 0.5) * vImpact * 0.04;
        f.wz = f.wz * 0.4 + (Math.random() - 0.5) * vImpact * 0.04;
        f.wy = f.wy * 0.5 + (Math.random() - 0.5) * vImpact * 0.03;
        f.vx *= 0.55;
        f.vz *= 0.55;
        f.wroll *= 0.5;
        this.events.push({ type: 'floor', body: b, v: vImpact, n: f.bounces });
        if (vImpact < 70 || f.bounces > 4) f.rest = true;
      }
    }
    if (f.t > 2.2 || (f.rest && f.t > 1.2)) b.state = 'out';
  }
}

export function clampFingerAngle(body, s, rawDir) {
  const rel = wrapAngle(rawDir - body.a);
  const cones = [[Math.PI / 2, SIDE_CONE], [-Math.PI / 2, SIDE_CONE]];
  if (s > body.t1 - END_ZONE) cones.push([Math.PI, END_CONE]);
  if (s < body.t0 + END_ZONE) cones.push([0, END_CONE]);

  for (const [center, half] of cones) {
    if (Math.abs(wrapAngle(rel - center)) <= half) {
      return { dir: rawDir, clamped: false };
    }
  }
  let best = rel;
  let bestDist = Infinity;
  for (const [center, half] of cones) {
    for (const bound of [center - half, center + half]) {
      const dist = Math.abs(wrapAngle(rel - bound));
      if (dist < bestDist) {
        bestDist = dist;
        best = bound;
      }
    }
  }
  return { dir: body.a + best, clamped: true };
}

export function fingerSlip(body, power) {
  const c = body.def.control;
  return { ang: 0.34 * power ** 3 * (1 - c), s: power * power * (1 - c) };
}

export function gaussianRandom(rng) {
  const u1 = 1 - rng();
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function previewImpulse(body, s, dir, power) {
  const nx = Math.cos(dir);
  const ny = Math.sin(dir);
  const rx = Math.cos(body.a) * s;
  const ry = Math.sin(body.a) * s;
  const cross = rx * ny - ry * nx;
  const effM = 1 / (1 / body.m + (cross * cross) / body.I);
  const impulse = ((1.55 * FINGER_MASS * effM) / (FINGER_MASS + effM)) * FLICK_SPEED * power;
  return { v: impulse / body.m, w: (cross * impulse) / body.I };
}

export function applyShot(world, body, shot, rng) {
  let { s, dir, power, mode } = shot;
  let slip = 0;
  if (rng) {
    const u = fingerSlip(body, power);
    slip = gaussianRandom(rng) * u.ang;
    dir += slip;
    s += gaussianRandom(rng) * u.s;
  }
  s = clamp(s, body.t0 + 0.15, body.t1 - 0.15);
  dir = clampFingerAngle(body, s, dir).dir;

  const nx = Math.cos(dir);
  const ny = Math.sin(dir);
  const rx = Math.cos(body.a) * s;
  const ry = Math.sin(body.a) * s;

  if (mode === 'shove') {
    const speed = SHOVE_BASE + 65 * power;
    world.drives.push({ body, s, nx, ny, u: speed, t: (2.5 + 5.5 * power) / speed });
  } else {
    const cross = rx * ny - ry * nx;
    const effM = 1 / (1 / body.m + (cross * cross) / body.I);
    const impulse = ((1.55 * FINGER_MASS * effM) / (FINGER_MASS + effM)) * FLICK_SPEED * power;
    body.vx += (impulse * nx) / body.m;
    body.vy += (impulse * ny) / body.m;
    body.w += (cross * impulse) / body.I;
    if (body.vx === 0 && body.vy === 0) body.vx = 0.001;
  }
  return { s, dir, power, mode, slip };
}

export const edgeDist = (world, x, y) => Math.min(x, y, world.W - x, world.H - y);

const moddedCache = new Map();
const partMaxR = p => Math.max(p.r0, p.r1 ?? p.r0);

export function applyModSpecs(penId, modList) {
  const base = PENS[penId];
  if (!base || !modList || !modList.length || base.twin) return base;
  const sorted = [...new Set(modList)].sort();
  const key = `${penId}|${sorted.join(',')}`;
  if (moddedCache.has(key)) return moddedCache.get(key);

  const def = {
    ...base,
    parts: base.parts.map(p => ({
      ...p,
      clip: p.clip ? { ...p.clip } : undefined,
      print: p.print ? { ...p.print } : undefined
    }))
  };
  delete def._phys;
  def.mods = sorted;
  def.baseId = penId;

  let extraMass = 0;
  const visible = () => def.parts.filter(p => !p.hidden && !p.internal && p.k !== 'window' && p.k !== 'ring');
  const shiftAll = dz => {
    for (const p of def.parts) {
      p.z0 += dz;
      p.z1 += dz;
      if (p.clip) {
        p.clip.z0 += dz;
        p.clip.z1 += dz;
      }
    }
    def.len += dz;
  };

  if (sorted.includes('post')) {
    const cap = def.parts.find(p => p.k === 'cap' || p.cap);
    if (cap) {
      const capZ1 = cap.z1;
      const capLen = cap.z1 - cap.z0;
      const capParts = def.parts.filter(
        p => p === cap || (p.k === 'ring' && p.z0 >= cap.z0 - 0.01) || (p.k === 'end' && p.front)
      );
      const bodyParts = def.parts.filter(p => !capParts.includes(p));
      const bodyEnd = Math.max(...bodyParts.map(p => p.z1));
      const offset = capLen - 1.8;

      for (const p of bodyParts) {
        p.z0 += offset;
        p.z1 += offset;
        if (p.clip) {
          p.clip.z0 += offset;
          p.clip.z1 += offset;
        }
        p.hidden = false;
      }
      for (const p of capParts) {
        p.mirror = { A: capZ1, z0: p.z0, z1: p.z1 };
        const nz0 = capZ1 - p.z1;
        const nz1 = capZ1 - p.z0;
        p.z0 = nz0;
        p.z1 = nz1;
        const prevR0 = p.r0;
        p.r0 = p.r1 ?? p.r0;
        p.r1 = prevR0;
      }
      def.len = Math.max(bodyEnd + offset, capLen);
      def.posted = true;
    }
  }

  if (sorted.includes('eraser')) {
    shiftAll(1.4);
    const tail = partMaxR(def.parts.find(p => p.z0 <= 1.5) || def.parts[0]);
    def.parts.unshift({
      k: 'eraser',
      z0: 0,
      z1: 1.45,
      r0: Math.max(0.42, tail + 0.02),
      m: 'rubber:#efece4',
      mass: 3
    });
    extraMass += 3;
  }

  if (sorted.includes('band')) {
    const r = Math.max(...visible().map(partMaxR));
    const mid = def.len * 0.42;
    def.parts.push({
      k: 'band',
      z0: mid - 0.9,
      z1: mid + 0.9,
      r0: r + 0.05,
      m: 'rubber:#b98a5a',
      mass: 0.6
    });
    extraMass += 0.6;
  }

  if (sorted.includes('coin')) {
    const cap = def.parts.find(p => p.k === 'cap' || p.cap) || def.parts[def.parts.length - 1];
    const target = (def.posted && def.parts.find(p => p.k === 'body' || p.k === 'tri' || p.k === 'hex')) || cap;
    const zMid = def.posted ? target.z0 + (target.z1 - target.z0) * 0.55 : (cap.z0 + cap.z1) / 2;
    def.parts.push({
      k: 'coin',
      z0: zMid - 1,
      z1: zMid + 1,
      r0: partMaxR(target),
      m: 'steel',
      mass: 3.09,
      noContact: true
    });
    extraMass += 3.09;
  }

  if (sorted.includes('refill')) {
    const body = def.parts.find(p => p.k === 'body' || p.k === 'tri' || p.k === 'hex');
    if (body) {
      def.parts.push({
        k: 'brass',
        z0: body.z0 + 1,
        z1: body.z1 - 0.5,
        r0: 0.11,
        m: 'gold',
        mass: 4,
        internal: true,
        show: /clear|tint|milk|smoke/.test(body.m)
      });
      extraMass += 4;
    }
  }

  if (sorted.includes('wax')) def.muScale = 0.75;
  def.mass = base.mass + extraMass;
  moddedCache.set(key, def);
  return def;
}

export function getPenStats(def) {
  const phys = buildPenPhysics(def);
  const grip = phys.contacts.map(c => c.mu * c.w).reduce((a, b) => a + b, 0);
  const bounce = phys.segs.reduce((a, s) => a + MATERIALS[s.cat].e, 0) / phys.segs.length;
  const roll =
    phys.section === 'hex'
      ? 'Hexagonal: tips face to face'
      : phys.section === 'tri'
        ? 'Triangular: will not roll'
        : phys.section === 'flat'
          ? 'Taped flat: cannot roll'
          : phys.band
            ? 'Rubber band: barely rolls'
            : phys.clipStop
              ? 'Round: rolls until the clip catches'
              : 'Round: rolls freely';
  return {
    mass: def.mass,
    len: phys.L,
    balance: (phys.zc / phys.L) * 100,
    grip,
    bounce,
    roll,
    control: def.control,
    curve:
      phys.section === 'round' && Math.abs(phys.rFront - phys.rTail) > 0.04
        ? 'Fatter cap than tail: rolls in a curve'
        : null
  };
}
