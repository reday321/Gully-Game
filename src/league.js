// The Para League: every para plays the other three, then the top two meet in the final.
// No graphics in here, and a league always plays out the same way for the same seed.
import { rng } from './rng.js';

// bowl, pace, turn and field change how a para plays when it is the rival. bat raises the scores it sets.
export const TEAMS = [
  { id: 'mirpur', name: 'Mirpur', bn: 'মিরপুর', a: '#00754a', b: '#ffd23c', men: ['Rafi', 'Shuvo', 'Tanim', 'Nayeem', 'Babu'],
    trait: 'Fast bowlers', tip: 'Mostly quick balls, so there is less time to swing.', bowl: { fast: 5, medium: 3, slow: 1, off: 0.5, leg: 0.5 }, pace: 1.04 },
  { id: 'puran', name: 'Old Dhaka', bn: 'পুরান ঢাকা', a: '#d3173a', b: '#fff6df', men: ['Sohel', 'Jubayer', 'Montu', 'Raju', 'Hira'],
    trait: 'Spin twins', tip: 'Off spin and leg spin that turn more than usual.', bowl: { fast: 0.5, medium: 1, slow: 1.5, off: 4, leg: 4 }, turn: 1.3 },
  { id: 'dhanmondi', name: 'Dhanmondi', bn: 'ধানমন্ডি', a: '#1b4f9c', b: '#ffffff', men: ['Arif', 'Zayan', 'Sakib', 'Fahim', 'Tuhin'],
    trait: 'Sharp fielders', tip: 'They run faster and hold more catches. Hit the gaps or clear them.', field: 1.2 },
  { id: 'uttara', name: 'Uttara', bn: 'উত্তরা', a: '#ff8a00', b: '#1d1714', men: ['Imran', 'Polash', 'Rony', 'Maruf', 'Sajid'],
    trait: 'Big hitters', tip: 'They bat first and set bigger targets.', bat: 3 },
];
export const team = id => TEAMS.find(t => t.id === id);

// Seats 0 to 3 in league.order. The player is seat 0 and plays the first match of every round.
const ROUNDS = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
export const GROUP = ROUNDS.length;

// mine holds the player's finished matches in order: { runs, target }.
export function newLeague(me, seed) {
  const r = rng(seed), rest = TEAMS.map(t => t.id).filter(id => id !== me);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return { me, seed, order: [me, ...rest], mine: [] };
}

// The match in each round that the player does not see.
function other(league, round) {
  const [i, j] = ROUNDS[round][1], r = rng(league.seed + 977 * (round + 1));
  const score = id => 11 + (team(id).bat || 0) + Math.floor(r() * 9);
  return { a: league.order[i], b: league.order[j], as: score(league.order[i]), bs: score(league.order[j]) };
}

// Every group match so far, as { round, a, b, as, bs }. The rival batted first and made target - 1.
export function results(league) {
  return league.mine.slice(0, GROUP).flatMap((m, round) => [
    { round, a: league.me, b: league.order[round + 1], as: m.runs, bs: m.target - 1 },
    { round, ...other(league, round) },
  ]);
}

// Standings, best first: points, then runs scored minus runs conceded, then runs scored.
export function table(league) {
  const rows = new Map(league.order.map((id, seat) => [id, { id, seat, played: 0, won: 0, lost: 0, tied: 0, points: 0, runs: 0, against: 0 }]));
  for (const m of results(league)) {
    for (const [id, mine, theirs] of [[m.a, m.as, m.bs], [m.b, m.bs, m.as]]) {
      const row = rows.get(id);
      row.played++; row.runs += mine; row.against += theirs;
      if (mine > theirs) { row.won++; row.points += 2; } else if (mine === theirs) { row.tied++; row.points++; } else row.lost++;
    }
  }
  return [...rows.values()].sort((x, y) => y.points - x.points || (y.runs - y.against) - (x.runs - x.against) || y.runs - x.runs || x.seat - y.seat);
}

// Where the league stands: a group match to play, the final, knocked out, or over.
export function stage(league) {
  const n = league.mine.length;
  if (n < GROUP) return { kind: 'group', round: n, rival: league.order[n + 1] };
  const t = table(league), place = t.findIndex(row => row.id === league.me) + 1;
  if (place > 2) return { kind: 'out', place, finalists: [t[0].id, t[1].id] };
  const rival = t[place === 1 ? 1 : 0].id;
  if (n === GROUP) return { kind: 'final', rival, place };
  const f = league.mine[GROUP], level = f.runs === f.target - 1;
  // Level scores in the final: the cup goes to the side that finished higher in the table.
  return { kind: 'over', rival, place, level, champion: f.runs >= f.target || (level && place === 1) ? league.me : rival };
}

// The target for the player's next match. It grows through the league and with every cup already won.
export function target(league, cups = 0) {
  const s = stage(league);
  if (s.kind !== 'group' && s.kind !== 'final') return 0;
  const r = rng(league.seed + 31 * (league.mine.length + 1));
  const base = s.kind === 'final' ? 18 : 14 + s.round;
  return Math.min(26, base + (team(s.rival).bat || 0) + Math.min(3, cups) + Math.floor(r() * 5));
}
