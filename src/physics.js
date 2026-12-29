// Everything the ball does: the delivery, the shot, and the fielding after it.
import { rng } from './rng.js';
import { EDGE, KIND, FIELD, FAR, STUMPS_Z, BOWL_Z, OBSTACLES, RAIL, PARAPET, buildingAt } from './street.js';

export const G = 9.8, R = 0.06, STEP = 1 / 120;
export const HIT_Z = -0.4;      // where bat meets ball
export const SWING_TIME = 0.09; // from letting go to contact

const TYPES = {
  fast: { name: 'Fast', speed: [15, 16.5], turn: 0.05 },
  medium: { name: 'Medium', speed: [13, 14.5], turn: 0.1 },
  slow: { name: 'Slower ball', speed: [10.5, 11.5], turn: 0.08 },
  off: { name: 'Off spin', speed: [11, 12], turn: -0.6 },
  leg: { name: 'Leg spin', speed: [11, 12], turn: 0.6 },
};

// style is how the bowling side plays: { bowl: weights for each type, pace: speed multiplier, turn: spin multiplier }.
// With wet: true the ball is slippery. It turns less, stays lower and skids on faster.
function weighted(r, weights) {
  const list = Object.entries(weights);
  let k = r() * list.reduce((sum, [, w]) => sum + w, 0);
  for (const [type, w] of list) if ((k -= w) < 0) return type;
  return list[list.length - 1][0];
}
export function delivery(seed, style = {}) {
  const r = rng(seed);
  const type = style.bowl ? weighted(r, style.bowl) : r.pick(Object.keys(TYPES)), T = TYPES[type];
  const speed = r.range(...T.speed) * (style.pace || 1);
  const from = { x: 0.35, y: 2.05, z: BOWL_Z };
  const zB = r.range(-5.2, -3.6);
  const xHit = r.range(-0.12, 0.3);
  const xB = xHit - T.turn * (style.turn || 1) * (style.wet ? 0.5 : 1) * r.range(0.6, 1);
  const yHit = r.range(0.35, style.wet ? 0.47 : 0.62);
  const tB = (zB - from.z) / speed;
  const after = speed * (style.wet ? 1.02 : 0.92), tA = (HIT_Z - zB) / after;
  const vy1 = (R - from.y + 0.5 * G * tB * tB) / tB;
  const vy2 = (yHit - R + 0.5 * G * tA * tA) / tA;
  const vx = (xHit - xB) / tA;
  const pos = t => {
    if (t <= tB) return { x: from.x + (xB - from.x) * (t / tB), y: from.y + vy1 * t - 0.5 * G * t * t, z: from.z + speed * t };
    const u = t - tB;
    return { x: xB + vx * u, y: Math.max(R, R + vy2 * u - 0.5 * G * u * u), z: zB + after * u };
  };
  const tHit = tB + tA, tStumps = tB + (STUMPS_Z - zB) / after;
  const s = pos(tStumps);
  return { type, name: T.name, speed, pos, tBounce: tB, tHit, tStumps, ideal: tHit - SWING_TIME, hitsStumps: Math.abs(s.x) < 0.2 && s.y < 0.82 };
}

// How well the shot was timed. error is in seconds: negative is early, positive is late.
// A lofted shot is harder to time than one along the ground.
export function timing(error, loft = 0) {
  const a = Math.abs(error) * (1 + loft * 0.8);
  return a <= 0.045 ? 'perfect' : a <= 0.1 ? 'good' : a <= 0.16 ? 'poor' : 'miss';
}

const POWER = { perfect: 22, good: 18, poor: 12 };
// aim is -1 (left) to 1 (right). loft is 0 (along the ground) to 1 (over the roofs).
export function shot(aim, loft, error, seed = 1) {
  const q = timing(error, loft);
  if (q === 'miss') return null;
  const r = rng(seed);
  const az = Math.max(-1.25, Math.min(1.25, aim * 1.05 + error * (q === 'perfect' ? 0 : 3)));
  let el = (3 + loft * 47) * Math.PI / 180;
  if (q === 'poor') el += r.range(0, 0.3);
  const v = POWER[q] * r.range(0.97, 1.03);
  return { quality: q, vel: { x: Math.sin(az) * Math.cos(el) * v, y: Math.sin(el) * v, z: -Math.cos(az) * Math.cos(el) * v } };
}

const RUN = 5.4, REACH = 0.95, LEG = 1.9;
const DROP = -11; // the lane below the roof
const BONUS = 8;  // for hitting the train or landing it on the boat
const KASH = 1.7, KASH_Z = -50; // how high the kash stops a ball, and where it starts behind the boundary line
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// One ball after it leaves the bat. Always stepped by STEP, so the same seed gives the same play.
// skill is the fielding side: above 1 they run faster and hold more. wet makes the ball slow on the ground and hard
// to hold. rider is what is moving past, the train or the boat: { kind, x, z, vx, vz } at the moment the ball is hit.
export class Play {
  constructor(start, vel, seed, { skill = 1, wet = false, rider = null } = {}) {
    this.r = rng(seed);
    this.skill = skill;
    this.wet = wet;
    this.rider = rider;
    this.aboard = false;  // lying in the boat
    this.pos = { ...start };
    this.vel = { ...vel };
    this.t = 0;
    this.bounced = false;
    this.offWall = false;
    this.lost = false;    // somewhere in the kash
    this.seeking = false; // a fielder is there, feeling about for it
    this.outcome = null;
    this.held = -1;
    this.chaser = -1;
    this.events = []; // { t, kind } for sound and effects
    this.men = FIELD.map(p => ({ ...p, running: false, tried: -9 }));
  }
  finish(kind, runs, extra) { this.outcome = { kind, runs, t: this.t, ...extra }; }
  event(kind, extra) { this.events.push({ t: this.t, kind, at: { ...this.pos }, ...extra }); }

  step() {
    this.t += STEP;
    if (this.held >= 0) { // the ball is in a fielder's hands
      const m = this.men[this.held];
      this.pos = { x: m.x, y: 1.2, z: m.z + 0.25 };
      return;
    }
    const p = this.pos, v = this.vel, side = Math.sign(p.x) || 1;
    if (this.aboard) { p.x += this.rider.vx * STEP; p.z += this.rider.vz * STEP; return; }
    v.y -= G * STEP;
    p.x += v.x * STEP; p.y += v.y * STEP; p.z += v.z * STEP;

    let floor = 0;
    if (Math.abs(p.x) > EDGE - R) this.wall(side);
    if (Math.abs(p.x) > EDGE) {
      const b = buildingAt(side, p.z);
      floor = b ? (b.soft ? 0 : b.h) : KIND === 'roof' ? DROP : KIND === 'lake' && side > 0 ? -1 : 0;
    }
    if (KIND === 'roof' && p.z < FAR) floor = DROP;
    this.obstacles();
    if (this.rider) this.meet();
    if (KIND === 'lake' && side > 0 && p.x > EDGE && p.y < 0) { // in the water
      if (!this.outcome) { this.event('splash'); this.finish('water', 0); }
      p.y = -0.35; v.x = v.y = v.z = 0;
      return;
    }
    const deep = KIND === 'kash' && p.y < KASH && (Math.abs(p.x) > EDGE || p.z < KASH_Z);
    if (deep) { // the stalks stop it within a few metres
      const f = Math.exp(-7 * STEP); v.x *= f; v.z *= f;
      if (!this.outcome && !this.lost) { this.lost = true; this.seek = this.r.range(0.6, 3); this.event('kash'); }
    }

    if (p.y < floor + R) {
      p.y = floor + R;
      if (v.y < -1.2) {
        if (v.y < -2.5 && !deep) this.event('bounce');
        const keep = (v.y < -3 ? 0.86 : 0.97) * (this.wet ? 0.88 : 1);
        v.y *= -0.5; v.x *= keep; v.z *= keep;
      } else v.y = 0;
      if (!floor) this.bounced = true;
    }
    if (p.y <= floor + R + 0.01) { const f = Math.exp((this.wet ? -0.6 : -0.28) * STEP); v.x *= f; v.z *= f; }

    if (KIND === 'roof') { // the wall at the front: into it is four, over it is down in the lane and out
      if (p.z < FAR && p.z > FAR - 0.3 && p.y < PARAPET && Math.abs(p.x) < EDGE && this.outcome?.kind !== 'street') { p.z = FAR; v.z = Math.abs(v.z) * 0.35; this.event('wall'); if (!this.outcome) this.finish('four', 4); }
      if (p.z < FAR && !this.outcome) this.finish('street', 0);
    } else if (!this.outcome && !this.lost && p.z < FAR && (KIND !== 'street' || Math.abs(p.x) < EDGE)) {
      if (this.bounced) this.finish('four', 4); else this.finish('six', 6);
    }
    if (KIND === 'street' && p.z < -52 && Math.abs(p.x) < EDGE) { p.z = -52; v.z *= -0.3; } // end of the street
    if (p.z > 6 && v.z > 0) v.z *= -0.4;
    if (!this.outcome) { if (this.lost) this.search(); else this.field(); }
  }

  wall(side) {
    const p = this.pos, v = this.vel, b = buildingAt(side, p.z);
    if (['street', 'water'].includes(this.outcome?.kind)) return; // on its way down
    if (!b) { if (KIND === 'roof') this.lane(side); return; }
    if (p.y > b.h) { if (!this.outcome && Math.abs(p.x) > EDGE) this.finish('six', 6, { roof: true }); return; }
    if (this.outcome?.roof) return;
    const i = b.windows.findIndex(w => Math.abs(p.z - w.z) < w.w / 2 && Math.abs(p.y - w.y) < w.h / 2);
    p.x = side * (EDGE - R);
    if (v.x * side <= 0) return;
    if (i >= 0 && !this.outcome && Math.hypot(v.x, v.y, v.z) > 4) {
      this.event('glass', { window: b.windows[i] });
      this.finish('window', 0, { window: b.windows[i] });
      v.x *= -0.1; v.z *= 0.2;
      return;
    }
    if (Math.abs(v.x) > 1.5) this.event(b.soft ? 'leaves' : 'wall');
    if (b.soft) { v.x *= -0.18; v.y *= 0.5; v.z *= 0.45; } else { v.x *= -0.55; v.z *= 0.85; }
    this.offWall = true;
  }

  // The gap between two houses in Old Dhaka: a low wall, and a long way down behind it.
  lane(side) {
    const p = this.pos, v = this.vel, over = Math.abs(p.x) - EDGE;
    if (over > 10) { if (!this.outcome && p.y < 3.4) this.finish('six', 6, { roof: true }); return; }
    if (p.y < PARAPET && over < 0.15) {
      p.x = side * (EDGE - R);
      if (v.x * side > 0) { if (Math.abs(v.x) > 1.5) this.event('wall'); v.x *= -0.55; v.z *= 0.85; this.offWall = true; }
    } else if (!this.outcome && over > 0.15 && p.y < 3.2) this.finish('street', 0);
  }

  // Has it hit the train, or come down on the boat?
  meet() {
    const p = this.pos, v = this.vel, m = this.rider, x = m.x + m.vx * this.t;
    if (this.outcome) return;
    if (m.kind === 'train') {
      if (Math.abs(p.z - RAIL.z) > RAIL.half + R || p.y < RAIL.y1 || p.y > RAIL.top + R || p.x < x - RAIL.behind || p.x > x + RAIL.ahead) return;
      this.event('clang');
      this.finish('bonus', BONUS, { on: 'train' });
      v.x += 4; v.z *= -0.45;
      p.z = RAIL.z + Math.sign(v.z || 1) * (RAIL.half + 2 * R);
    } else if (Math.abs(p.x - x) < 1.1 && Math.abs(p.z - m.z - m.vz * this.t) < 2.1 && p.y < 1.4) {
      this.event('thud');
      this.finish('bonus', BONUS, { on: 'boat' });
      this.aboard = true;
      p.y = 0.42;
    }
  }

  obstacles() {
    const p = this.pos, v = this.vel;
    for (const o of OBSTACLES) {
      const dx = p.x - o.x, dy = p.y - (o.y || 0) - o.sy / 2, dz = p.z - o.z;
      const ox = o.sx / 2 + R - Math.abs(dx), oy = o.sy / 2 + R - Math.abs(dy), oz = o.sz / 2 + R - Math.abs(dz);
      if (ox <= 0 || oy <= 0 || oz <= 0) continue;
      this.offWall = true;
      if (oy < ox && oy < oz && dy > 0) {
        p.y += oy; if (v.y < 0) v.y *= -0.4;
        if (o.kind === 'deck' && !this.outcome) this.finish('six', 6, { roof: true, rail: true }); // up on the metro line
      } else if (oy < ox && oy < oz && o.y) { p.y -= oy; if (v.y > 0) v.y *= -0.4; } // the underside of the line
      else if (ox < oz) { const s = Math.sign(dx) || 1; p.x += s * ox; if (v.x * s < 0) v.x *= -0.5; }
      else { const s = Math.sign(dz) || 1; p.z += s * oz; if (v.z * s < 0) v.z *= -0.5; }
      if (Math.hypot(v.x, v.z) > 2) this.event('wall');
    }
  }

  // Where a fielder should run to.
  target() {
    const p = this.pos, v = this.vel;
    let t = 0.45;
    if (!this.bounced && (v.y > 0 || p.y > 1.4)) t = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * G * Math.max(0, p.y - 1.2)))) / G;
    const lim = EDGE - 0.4;
    return { x: Math.max(-lim, Math.min(lim, p.x + v.x * t)), z: Math.max(FAR + 0.5, p.z + v.z * t) };
  }

  field() {
    const p = this.pos, v = this.vel, to = this.target();
    let best = -1, near = 1e9;
    this.men.forEach((m, i) => { const d = flat(m, to) - (i === this.chaser ? 1.5 : 0); if (d < near) { near = d; best = i; } });
    this.chaser = best;
    const speed = Math.hypot(v.x, v.y, v.z);
    this.men.forEach((m, i) => {
      m.running = false;
      if (this.t < 0.3) return;
      if (i === best) {
        const d = flat(m, to);
        if (d > 0.15) { const s = Math.min(d, RUN * (1 + (this.skill - 1) * 0.6) * STEP); m.x += (to.x - m.x) / d * s; m.z += (to.z - m.z) / d * s; m.running = d > 0.3; }
      }
      if (this.outcome || flat(m, p) > REACH || p.y > 2.3 || this.t - m.tried < 0.7) return;
      m.tried = this.t; // one try, then a moment to recover
      const air = !this.bounced && !this.offWall;
      const chance = air ? (speed > 19 ? 0.35 : 0.88) : speed > 16 ? 0.22 : speed > 10 ? 0.5 : 0.95;
      if (this.r() > Math.min(0.97, chance * this.skill * (this.wet ? 0.82 : 1))) {
        this.event(air ? 'drop' : 'misfield');
        const slow = air ? 0.45 : 0.8;
        v.x *= slow; v.z *= slow; v.y = Math.min(v.y, 1);
        if (air) this.bounced = true;
        return;
      }
      this.held = i;
      if (air) return this.finish('caught', 0, { by: i });
      this.finish('runs', Math.min(3, this.ran(m)), { by: i });
    });
    if (this.t > 12 && !this.outcome) this.finish('runs', 3);
  }

  // Runs the batters have finished by the time a throw from this fielder comes in.
  ran(m) {
    const home = Math.min(flat(m, { x: 0, z: 0 }), flat(m, { x: 0, z: BOWL_Z }));
    return Math.floor((this.t + 0.4 + home / 20) / LEG);
  }

  // Lost in the kash: the nearest fielder wades in and feels about for it while the batters keep running.
  // Four is the most they can take.
  search() {
    const p = this.pos;
    this.men.forEach((m, i) => { m.running = false; if (this.chaser < 0 || flat(m, p) < flat(this.men[this.chaser], p) - 1.5) this.chaser = i; });
    const m = this.men[this.chaser], d = flat(m, p);
    this.seeking = d <= 0.7;
    if (this.seeking) this.seek -= STEP * this.skill;
    else {
      const s = RUN * (1 + (this.skill - 1) * 0.6) * (Math.abs(m.x) > EDGE ? 0.6 : 1) * STEP;
      m.x += (p.x - m.x) / d * s; m.z += (p.z - m.z) / d * s; m.running = true;
    }
    const runs = Math.min(4, this.ran(m));
    if (this.seek <= 0) { this.held = this.chaser; this.finish('runs', runs, { by: this.chaser, lost: true }); }
    else if (runs === 4) { m.running = false; this.finish('runs', 4, { lost: true }); }
  }
}

// Run a play to its end without drawing it. The game uses this to know how many runs to show.
export function foresee(start, vel, seed, how) {
  const p = new Play(start, vel, seed, how);
  while (!p.outcome) p.step();
  return p.outcome;
}
