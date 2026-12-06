import { applyShot, clampFingerAngle, edgeDist, gaussianRandom } from '../physics/world.js';

export function simulateShot(world, bodyIndex, shot, maxSec) {
  const sim = world.clone();
  for (const b of sim.bodies) b.touched = false;
  applyShot(sim, sim.bodies[bodyIndex], shot, null);

  const dt = 1 / 60;
  for (let t = 0; t < maxSec; t += dt) {
    sim.step(dt, 4);
    if (sim.settled()) break;
  }

  for (const b of sim.bodies) {
    if (b.state === 'alive' && b.moving()) {
      const spd = b.speed();
      if (spd > 0) {
        const stopDist = (spd * spd) / 450.36;
        const px = b.x + (b.vx / spd) * stopDist;
        const py = b.y + (b.vy / spd) * stopDist;
        if (px < 0 || py < 0 || px > sim.W || py > sim.H) b.state = 'out';
      }
    }
  }
  return sim;
}

export function scoreState(beforeWorld, afterWorld, myIdx, oppIdx, ai, rng) {
  const me = afterWorld.bodies[myIdx];
  const meDead = me.state !== 'alive';
  const half = Math.min(afterWorld.W, afterWorld.H) / 2;

  if (oppIdx == null || afterWorld.bodies.length > 2) {
    let enemiesDeadBefore = 0;
    let enemiesDeadAfter = 0;
    for (let i = 0; i < afterWorld.bodies.length; i++) {
      if (i === myIdx) continue;
      if (beforeWorld.bodies[i]?.state !== 'alive') enemiesDeadBefore++;
      if (afterWorld.bodies[i].state !== 'alive') enemiesDeadAfter++;
    }
    const newlyKO = enemiesDeadAfter - enemiesDeadBefore;
    if (meDead) {
      return -2200 * (0.4 + ai.safety) + newlyKO * 250;
    }
    let score = newlyKO * 1150;
    let minDist = Infinity;
    for (let i = 0; i < afterWorld.bodies.length; i++) {
      if (i === myIdx) continue;
      const b = afterWorld.bodies[i];
      if (b.state !== 'alive') continue;
      const oppEdge = edgeDist(afterWorld, b.x, b.y);
      const prev = beforeWorld.bodies[i];
      score += (1 - Math.min(1, oppEdge / half)) * 180 * ai.aggression;
      if (prev && prev.state === 'alive') {
        score += Math.max(0, edgeDist(beforeWorld, prev.x, prev.y) - oppEdge) * 5.5 * ai.aggression;
      }
      minDist = Math.min(minDist, Math.hypot(me.x - b.x, me.y - b.y));
    }
    const myEdge = edgeDist(afterWorld, me.x, me.y);
    score += Math.min(1, myEdge / half) * 200 * ai.safety;
    if (myEdge < 4) score -= (4 - myEdge) * 65 * ai.safety;
    if (minDist < 10) score -= (10 - minDist) * 4 * ai.safety;
    if (me.touched) score += 20;
    return score + rng() * 25;
  }

  const opp = afterWorld.bodies[oppIdx];
  const oppDead = opp.state !== 'alive';

  if (meDead) {
    return -2000 * (0.4 + ai.safety) + (oppDead ? 300 : 0);
  }

  let score = 0;
  if (oppDead) {
    score += 1200;
  } else {
    const oppEdge = edgeDist(afterWorld, opp.x, opp.y);
    score += (1 - Math.min(1, oppEdge / half)) * 220 * ai.aggression;
    const prevOpp = beforeWorld.bodies[oppIdx];
    score += Math.max(0, edgeDist(beforeWorld, prevOpp.x, prevOpp.y) - oppEdge) * 6 * ai.aggression;
  }

  const myEdge = edgeDist(afterWorld, me.x, me.y);
  score += Math.min(1, myEdge / half) * 180 * ai.safety;
  if (myEdge < 4) score -= (4 - myEdge) * 60 * ai.safety;

  if (!oppDead) {
    const dist = Math.hypot(me.x - opp.x, me.y - opp.y);
    if (dist < 10) score -= (10 - dist) * 4 * ai.safety;
  }

  if (me.touched) score += 15;
  return score + rng() * 25;
}

export class AIThinker {
  constructor(world, idx, oppIdx, ai, rng) {
    this.world = world;
    this.idx = idx;
    this.oppIdx = oppIdx;
    this.ai = ai;
    this.rng = rng;
    this.best = null;
    this.bestScore = -Infinity;
    this.done = 0;
    this.total = ai.samples;
    this.me = world.bodies[idx];
    this.opp = oppIdx != null ? world.bodies[oppIdx] : null;
  }

  pickTarget() {
    if (this.opp && this.opp.state === 'alive') return this.opp;
    const alive = this.world.bodies.filter((b, i) => i !== this.idx && b.state === 'alive');
    if (!alive.length) return this.me;
    return alive[(this.rng() * alive.length) | 0];
  }

  candidate() {
    const { me, ai, rng } = this;
    const opp = this.pickTarget();
    const r = rng();
    const ends = ai.ends ?? 0.6;
    const s =
      r < ends * 0.55
        ? me.t1 - rng() * 1.3
        : r < ends
          ? me.t0 + rng() * 1.3
          : me.t0 + 0.5 + rng() * (me.L - 1);

    const [px, py] = me.pointAt(s);
    let dir;
    if (rng() < 0.78) {
      const [tx, ty] = opp.pointAt(opp.t0 + rng() * opp.L);
      dir = Math.atan2(ty - py, tx - px) + gaussianRandom(rng) * 0.25;
    } else {
      dir = rng() * Math.PI * 2;
    }
    dir = clampFingerAngle(me, s, dir).dir;
    const dist = Math.hypot(me.x - opp.x, me.y - opp.y);
    return {
      s,
      dir,
      power: ai.pMin + rng() * (ai.pMax - ai.pMin),
      mode: dist < 22 && rng() < ai.shove ? 'shove' : 'flick'
    };
  }

  work(budgetMs) {
    const start = performance.now();
    while (this.done < this.total && performance.now() - start < budgetMs) {
      const cand = this.candidate();
      const sc = scoreState(
        this.world,
        simulateShot(this.world, this.idx, cand, 5),
        this.idx,
        this.oppIdx,
        this.ai,
        this.rng
      );
      if (sc > this.bestScore) {
        this.bestScore = sc;
        this.best = cand;
      }
      this.done++;
    }
    return this.done >= this.total;
  }

  final() {
    const { ai, rng } = this;
    const chosen = this.best || this.candidate();
    return {
      s: chosen.s,
      dir: chosen.dir + gaussianRandom(rng) * ai.angleNoise,
      power: Math.max(0.08, Math.min(1, chosen.power * (1 + gaussianRandom(rng) * ai.powerNoise))),
      mode: chosen.mode
    };
  }
}
