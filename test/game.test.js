import test from 'node:test';
import assert from 'node:assert/strict';
import { Innings } from '../src/match.js';
import { delivery, shot, timing, foresee, Play, HIT_Z } from '../src/physics.js';
import { WINDOWS, BUILDINGS, buildingAt } from '../src/street.js';
import { TEAMS, newLeague, results, table, stage, target } from '../src/league.js';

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
test('every para bowls playable balls in its own style', () => {
  const count = style => { const n = {}; for (let s = 0; s < 400; s++) { const d = delivery(s, style); n[d.type] = (n[d.type] || 0) + 1; } return n; };
  for (const t of TEAMS) for (let s = 0; s < 300; s++) {
    const d = delivery(s, t), p = d.pos(d.tHit);
    assert.ok(p.y > 0.3 && p.y < 0.7 && Math.abs(p.x) < 0.4 && d.ideal > 0.75);
    for (let u = 0; u < d.tHit; u += 0.02) assert.ok(d.pos(u).y > 0);
  }
  const fast = count(TEAMS.find(t => t.id === 'mirpur')), spin = count(TEAMS.find(t => t.id === 'puran'));
  assert.ok(fast.fast > 150 && spin.off + spin.leg > 250);
  const plain = d => ({ ...d, pos: d.pos(d.tHit) });
  assert.deepEqual(plain(delivery(7, {})), plain(delivery(7)), 'no style changes nothing');
});
test('sharp fielders hold more catches', () => {
  let plain = 0, sharp = 0;
  for (let s = 0; s < 1500; s++) {
    const hit = shot(Math.sin(s * 7), (s % 11) / 10, ((s % 29) - 14) / 100, s);
    if (!hit) continue;
    if (foresee(at, hit.vel, s).kind === 'caught') plain++;
    if (foresee(at, hit.vel, s, 1.2).kind === 'caught') sharp++;
  }
  assert.ok(sharp > plain, `${sharp} catches against ${plain}`);
});
test('a league is three group matches, then a final for the top two', () => {
  const l = newLeague('puran', 5);
  assert.equal(l.order[0], 'puran');
  assert.deepEqual([...l.order].sort(), TEAMS.map(t => t.id).sort());
  const met = [];
  while (stage(l).kind === 'group') {
    const s = stage(l), t = target(l);
    assert.ok(t >= 14 && t <= 26);
    met.push(s.rival);
    l.mine.push({ runs: t, target: t }); // win every one
  }
  assert.deepEqual(met, l.order.slice(1));
  assert.equal(results(l).length, 6);
  const rows = table(l);
  assert.equal(rows[0].id, 'puran');
  assert.equal(rows[0].points, 6);
  assert.equal(rows.reduce((n, r) => n + r.played, 0), 12);
  assert.equal(rows.reduce((n, r) => n + r.points, 0), 12);
  const f = stage(l);
  assert.equal(f.kind, 'final');
  assert.equal(f.rival, rows[1].id);
  l.mine.push({ runs: 3, target: target(l) });
  assert.deepEqual([stage(l).kind, stage(l).champion], ['over', f.rival]);
});
test('losing every group match knocks you out, and a level final goes to the table leader', () => {
  const l = newLeague('uttara', 11);
  for (let i = 0; i < 3; i++) l.mine.push({ runs: 0, target: target(l) });
  const s = stage(l);
  assert.equal(s.kind, 'out');
  assert.equal(s.place, 4);
  assert.ok(!s.finalists.includes('uttara'));
  assert.equal(target(l), 0);

  const w = newLeague('mirpur', 3);
  for (let i = 0; i < 3; i++) w.mine.push({ runs: 26, target: target(w) });
  const t = target(w, 9);
  w.mine.push({ runs: t - 1, target: t });
  assert.deepEqual([stage(w).level, stage(w).champion], [true, 'mirpur']);
});
test('the same seed gives the same league', () => {
  const play = () => { const l = newLeague('dhanmondi', 42); for (let i = 0; i < 3; i++) l.mine.push({ runs: 15, target: target(l) }); return [l, table(l), stage(l)]; };
  assert.deepEqual(play(), play());
});
