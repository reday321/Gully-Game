import test from 'node:test';
import assert from 'node:assert/strict';
import { Innings } from '../src/match.js';
import { delivery, shot, timing, foresee, Play, HIT_Z } from '../src/physics.js';
import { WINDOWS, BUILDINGS, buildingAt, setStreet, EDGE, RAIL } from '../src/street.js';
import { TEAMS, homeOf, groundOf, fits, newLeague, results, table, stage, target } from '../src/league.js';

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
test('in the Uttara field a ball lost in the kash is run for, and only the line gives four or six', () => {
  setStreet('uttara');
  try {
    let lost = 0;
    for (let s = 0; s < 1500; s++) {
      const hit = shot(Math.sin(s * 7), (s % 11) / 10, ((s % 29) - 14) / 100, s);
      if (!hit) continue;
      const p = new Play(at, hit.vel, s);
      while (!p.outcome) { p.step(); assert.ok(p.t < 13 && p.pos.y >= 0 && Number.isFinite(p.pos.x)); }
      assert.deepEqual(foresee(at, hit.vel, s), p.outcome);
      assert.ok(p.outcome.kind !== 'window' && !p.outcome.roof);
      if (p.lost) { lost++; assert.equal(p.outcome.kind, 'runs'); assert.ok(p.outcome.runs >= 1 && p.outcome.runs <= 4); }
      else for (const m of p.men) assert.ok(Math.abs(m.x) < EDGE);
    }
    assert.ok(lost > 100);
    assert.equal(foresee(at, shot(0, 0.8, 0).vel, 3).kind, 'six');
  } finally { setStreet('mirpur'); }
});
test('a batter called home costs a wicket in hand but is not out', () => {
  const m = new Innings(names, 50);
  assert.ok(m.canRetire(0));
  m.retire(0);
  assert.deepEqual([m.striker, m.out, m.home, m.bat[0].how], [2, 0, 1, 'home']);
  m.add({ runs: 0, wicket: 'caught' }); m.add({ runs: 0, wicket: 'bowled' });
  assert.ok(!m.canRetire(m.striker), 'nobody would be left to come in');
  assert.equal(m.add({ runs: 0, wicket: 'water' }), 'lost');
});
test('on every ground and in the rain, plays end and repeat exactly', () => {
  try {
    for (const id of new Set(TEAMS.map(homeOf))) for (const wet of [false, true]) {
      setStreet(id);
      const rider = { mirpur: { kind: 'train', x: -40, z: RAIL.z, vx: RAIL.speed, vz: 0 }, dhanmondi: { kind: 'boat', x: 14, z: -20, vx: 0, vz: -1.2 } }[id] ?? null, kinds = new Set();
      for (let s = 0; s < 1500; s++) {
        const hit = shot(Math.sin(s * 7), (s % 11) / 10, ((s % 29) - 14) / 100, s);
        if (!hit) continue;
        const a = foresee(at, hit.vel, s, { wet, rider }), p = new Play(at, hit.vel, s, { wet, rider });
        while (!p.outcome) { p.step(); assert.ok(p.t < 13 && Number.isFinite(p.pos.x)); }
        assert.deepEqual(p.outcome, a);
        kinds.add(a.kind);
      }
      if (id === 'mirpur') assert.ok(kinds.has('bonus'));
      if (id === 'puran') assert.ok(kinds.has('street') && kinds.has('six') && kinds.has('four'));
      if (id === 'dhanmondi') assert.ok(kinds.has('water') && !kinds.has('window'));
    }
  } finally { setStreet('mirpur'); }
});
test('a ball that comes down on the boat is worth eight', () => {
  setStreet('dhanmondi');
  try {
    const t = 1.8, vel = { x: (14 - at.x) / t, y: (0.6 - at.y) / t + 4.9 * t, z: (-20 - at.z) / t };
    assert.deepEqual([foresee(at, vel, 1).kind, foresee(at, vel, 1, { rider: { kind: 'boat', x: 14, z: -20, vx: 0, vz: 0 } }).runs], ['water', 8]);
  } finally { setStreet('mirpur'); }
});
test('every para bowls playable balls in its own style', () => {
  const count = style => { const n = {}; for (let s = 0; s < 400; s++) { const d = delivery(s, style); n[d.type] = (n[d.type] || 0) + 1; } return n; };
  for (const t of TEAMS) for (let s = 0; s < 300; s++) {
    const d = delivery(s, t), p = d.pos(d.tHit);
    assert.ok(p.y > 0.3 && p.y < 0.7 && Math.abs(p.x) < 0.4 && d.ideal > 0.75);
    for (let u = 0; u < d.tHit; u += 0.02) assert.ok(d.pos(u).y > 0);
  }
  const fast = count(TEAMS.find(t => t.id === 'mirpur')), spin = count(TEAMS.find(t => t.id === 'puran')), late = count(TEAMS.find(t => t.id === 'agrabad'));
  assert.ok(fast.fast > 150 && spin.off + spin.leg > 250 && late.slow > 150);
  const plain = d => ({ ...d, pos: d.pos(d.tHit) });
  assert.deepEqual(plain(delivery(7, {})), plain(delivery(7)), 'no style changes nothing');
});
test('sharp fielders hold more catches', () => {
  let plain = 0, sharp = 0;
  for (let s = 0; s < 1500; s++) {
    const hit = shot(Math.sin(s * 7), (s % 11) / 10, ((s % 29) - 14) / 100, s);
    if (!hit) continue;
    if (foresee(at, hit.vel, s).kind === 'caught') plain++;
    if (foresee(at, hit.vel, s, { skill: 1.2 }).kind === 'caught') sharp++;
  }
  assert.ok(sharp > plain, `${sharp} catches against ${plain}`);
});
test('a league is four group matches, then a final for the top two', () => {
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
  assert.equal(results(l).length, 10);
  assert.equal(new Set(results(l).map(m => [m.a, m.b].sort().join())).size, 10);
  const rows = table(l);
  assert.equal(rows[0].id, 'puran');
  assert.equal(rows[0].points, 8);
  assert.equal(rows.reduce((n, r) => n + r.played, 0), 20);
  assert.equal(rows.reduce((n, r) => n + r.points, 0), 20);
  const f = stage(l);
  assert.equal(f.kind, 'final');
  assert.equal(f.rival, rows[1].id);
  l.mine.push({ runs: 3, target: target(l) });
  assert.deepEqual([stage(l).kind, stage(l).champion], ['over', f.rival]);
});
test('losing every group match knocks you out, and a level final goes to the table leader', () => {
  const l = newLeague('uttara', 11);
  for (let i = 0; i < 4; i++) l.mine.push({ runs: 0, target: target(l) });
  const s = stage(l);
  assert.equal(s.kind, 'out');
  assert.equal(s.place, 5);
  assert.ok(!s.finalists.includes('uttara'));
  assert.equal(target(l), 0);

  const w = newLeague('mirpur', 3);
  for (let i = 0; i < 4; i++) w.mine.push({ runs: 26, target: target(w) });
  const t = target(w, 9);
  w.mine.push({ runs: t - 1, target: t });
  assert.deepEqual([stage(w).level, stage(w).champion], [true, 'mirpur']);
});
test('league matches are home and away in turn, and the final is on neutral ground', () => {
  for (const { id } of TEAMS) for (let seed = 0; seed < 50; seed++) {
    const l = newLeague(id, seed), home = homeOf(TEAMS.find(t => t.id === id)), away = () => homeOf(TEAMS.find(t => t.id === stage(l).rival));
    for (let i = 0; i < 4; i++) { assert.equal(groundOf(l), i % 2 ? away() : home); l.mine.push({ runs: 26, target: target(l) }); }
    assert.ok(groundOf(l) && ![home, away()].includes(groundOf(l)));
  }
});
test('a league saved with four paras does not go on', () => {
  assert.ok(fits(newLeague('mirpur', 1)));
  assert.ok(!fits(null) && !fits({ me: 'mirpur', seed: 1, order: ['mirpur', 'puran', 'dhanmondi', 'uttara'], mine: [] }));
});
test('the same seed gives the same league', () => {
  const play = () => { const l = newLeague('dhanmondi', 42); for (let i = 0; i < 4; i++) l.mine.push({ runs: 15, target: target(l) }); return [l, table(l), stage(l)]; };
  assert.deepEqual(play(), play());
});
