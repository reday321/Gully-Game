import test from 'node:test';
import assert from 'node:assert/strict';
import { Innings } from '../src/match.js';
import { delivery, shot, timing, foresee, Play, HIT_Z } from '../src/physics.js';
import { WINDOWS, BUILDINGS, buildingAt } from '../src/street.js';

const names = ['A', 'B', 'C', 'D', 'E'];
const at = { x: 0.1, y: 0.6, z: HIT_Z };

test('chasing the target wins', () => {
  const m = new Innings(names, 10);
  m.add({ runs: 6, boundary: true });
  assert.equal(m.add({ runs: 4, boundary: true }), 'won');
  assert.equal(m.bat[0].sixes, 1);
  assert.throws(() => m.add({ runs: 1 }));
});
test('odd runs and the end of an over change the strike', () => {
  const m = new Innings(names, 50);
  m.add({ runs: 1 });
  assert.equal(m.striker, 1);
  for (let i = 0; i < 5; i++) m.add({ runs: 0 });
  assert.equal(m.striker, 0);
});
test('four wickets end the innings', () => {
  const m = new Innings(names, 50);
  for (let i = 0; i < 3; i++) assert.equal(m.add({ runs: 0, wicket: 'bowled' }), 'play');
  assert.equal(m.add({ runs: 0, wicket: 'caught' }), 'lost');
});
test('level scores after twelve balls is a tie', () => {
  const m = new Innings(names, 13);
  for (let i = 0; i < 12; i++) m.add({ runs: 1 });
  assert.equal(m.state, 'tie');
});
test('every delivery pitches once and reaches the bat at a playable height', () => {
  for (let s = 0; s < 500; s++) {
    const d = delivery(s), p = d.pos(d.tHit), b = d.pos(d.tBounce);
    assert.ok(Math.abs(p.z - HIT_Z) < 1e-6 && p.y > 0.3 && p.y < 0.7 && Math.abs(p.x) < 0.4);
    assert.ok(Math.abs(b.y - 0.06) < 1e-6);
    assert.ok(d.ideal > 0.8);
    for (let t = 0; t < d.tHit; t += 0.02) assert.ok(d.pos(t).y > 0);
  }
});
test('a perfect straight lofted shot is six, and a bad swing misses', () => {
  assert.equal(foresee(at, shot(0, 0.8, 0).vel, 3).kind, 'six');
  assert.equal(shot(0, 0.5, 0.3), null);
  assert.equal(timing(-0.09), 'good');
  assert.equal(timing(-0.08, 1), 'poor');
});
test('a ball hit straight at a window is out', () => {
  const w = WINDOWS.find(w => w.side === 1 && w.z < -5 && w.z > -9);
  const t = 0.3, vel = { x: (5.5 - at.x) / t, y: (w.y - at.y) / t + 4.9 * t, z: (w.z - at.z) / t };
  assert.equal(foresee(at, vel, 1).kind, 'window');
});
test('the walls have no gaps', () => {
  for (const s of [-1, 1]) for (let z = 6; z > -52; z -= 0.5) assert.ok(buildingAt(s, z));
  assert.ok(BUILDINGS.length > 10);
});
test('every play ends, stays in the street, and repeats exactly for a seed', () => {
  for (let s = 0; s < 1500; s++) {
    const hit = shot(Math.sin(s * 7), (s % 11) / 10, ((s % 29) - 14) / 100, s);
    if (!hit) continue;
    const v = hit.vel;
    const a = foresee(at, v, s), p = new Play(at, v, s);
    while (!p.outcome) {
      p.step();
      assert.ok(p.t < 13 && p.pos.y >= 0 && Number.isFinite(p.pos.x));
      for (const m of p.men) assert.ok(Math.abs(m.x) < 5.5);
    }
    assert.deepEqual(p.outcome, a);
  }
});
