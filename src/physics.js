// Everything the ball does: the delivery, the shot, and the fielding after it.
import { rng } from './rng.js';
import { HALF, FAR, STUMPS_Z, BOWL_Z, OBSTACLES, buildingAt } from './street.js';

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
  const xB = xHit - T.turn * (style.turn || 1) * r.range(0.6, 1);
  const yHit = r.range(0.35, 0.62);
  const tB = (zB - from.z) / speed;
  const after = speed * 0.92, tA = (HIT_Z - zB) / after;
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

export const FIELD = [
  { x: 0.9, z: -14.5 }, // the bowler, after the follow-through
  { x: -3.3, z: -10 },
  { x: 3.5, z: -13 },
  { x: -2.4, z: -27 },
  { x: 2.6, z: -32 },
];
const RUN = 5.4, REACH = 0.95, LEG = 1.9;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// One ball after it leaves the bat. Always stepped by STEP, so the same seed gives the same play.
// skill is the fielding side: above 1 they run faster and hold more.
export class Play {
  constructor(start, vel, seed, skill = 1) {
    this.r = rng(seed);
    this.skill = skill;
    this.pos = { ...start };
    this.vel = { ...vel };
    this.t = 0;
    this.bounced = false;
    this.offWall = false;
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
    v.y -= G * STEP;
    p.x += v.x * STEP; p.y += v.y * STEP; p.z += v.z * STEP;

    let floor = 0;
    if (Math.abs(p.x) > HALF - R) this.wall(side);
    if (Math.abs(p.x) > HALF) floor = buildingAt(side, p.z)?.h ?? 0;
    this.obstacles();

    if (p.y < floor + R) {
      p.y = floor + R;
      if (v.y < -1.2) {
        if (v.y < -2.5) this.event('bounce');
        const keep = v.y < -3 ? 0.86 : 0.97;
        v.y *= -0.5; v.x *= keep; v.z *= keep;
      } else v.y = 0;
      if (!floor) this.bounced = true;
    }
    if (p.y <= floor + R + 0.01) { const f = Math.exp(-0.28 * STEP); v.x *= f; v.z *= f; }

    if (!this.outcome && p.z < FAR && Math.abs(p.x) < HALF) {
      if (this.bounced) this.finish('four', 4); else this.finish('six', 6);
    }
    if (p.z < -52 && Math.abs(p.x) < HALF) { p.z = -52; v.z *= -0.3; } // end of the street
    if (p.z > 6 && v.z > 0) v.z *= -0.4;
    if (!this.outcome) this.field();
  }

  wall(side) {
    const p = this.pos, v = this.vel, b = buildingAt(side, p.z);
    if (!b) return;
    if (p.y > b.h) { if (!this.outcome && Math.abs(p.x) > HALF) this.finish('six', 6, { roof: true }); return; }
    if (this.outcome?.roof) return;
    const i = b.windows.findIndex(w => Math.abs(p.z - w.z) < w.w / 2 && Math.abs(p.y - w.y) < w.h / 2);
    p.x = side * (HALF - R);
    if (v.x * side <= 0) return;
    if (i >= 0 && !this.outcome && Math.hypot(v.x, v.y, v.z) > 4) {
      this.event('glass', { window: b.windows[i] });
      this.finish('window', 0, { window: b.windows[i] });
      v.x *= -0.1; v.z *= 0.2;
      return;
    }
    if (Math.abs(v.x) > 1.5) this.event('wall');
    v.x *= -0.55; v.z *= 0.85;
    this.offWall = true;
  }

  obstacles() {
    const p = this.pos, v = this.vel;
    for (const o of OBSTACLES) {
      const dx = p.x - o.x, dy = p.y - o.sy / 2, dz = p.z - o.z;
      const ox = o.sx / 2 + R - Math.abs(dx), oy = o.sy / 2 + R - Math.abs(dy), oz = o.sz / 2 + R - Math.abs(dz);
      if (ox <= 0 || oy <= 0 || oz <= 0) continue;
      this.offWall = true;
      if (oy < ox && oy < oz && dy > 0) { p.y += oy; if (v.y < 0) v.y *= -0.4; }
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
    const lim = HALF - 0.4;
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
      if (this.r() > Math.min(0.97, chance * this.skill)) {
        this.event(air ? 'drop' : 'misfield');
        const slow = air ? 0.45 : 0.8;
        v.x *= slow; v.z *= slow; v.y = Math.min(v.y, 1);
        if (air) this.bounced = true;
        return;
      }
      this.held = i;
      if (air) return this.finish('caught', 0, { by: i });
      const home = Math.min(flat(m, { x: 0, z: 0 }), flat(m, { x: 0, z: BOWL_Z }));
      this.finish('runs', Math.min(3, Math.floor((this.t + 0.4 + home / 20) / LEG)), { by: i });
    });
    if (this.t > 12 && !this.outcome) this.finish('runs', 3);
  }
}

// Run a play to its end without drawing it. The game uses this to know how many runs to show.
export function foresee(start, vel, seed, skill = 1) {
  const p = new Play(start, vel, seed, skill);
  while (!p.outcome) p.step();
  return p.outcome;
}
