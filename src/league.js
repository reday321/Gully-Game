// The Para League: every para plays the other four, then the top two meet in the final.
// No graphics in here, and a league always plays out the same way for the same seed.
import { rng } from './rng.js';

// bowl, pace, turn and field change how a para plays when it is the rival. bat raises the scores it sets.
export const TEAMS = [
  { id: 'mirpur', name: 'Mirpur', bn: 'মিরপুর', a: '#00754a', b: '#ffd23c', men: ['Rafi', 'Shuvo', 'Tanim', 'Nayeem', 'Babu'], bnMen: ['রাফি', 'শুভ', 'তানিম', 'নাঈম', 'বাবু'],
    trait: 'Fast bowlers', tip: 'Mostly quick balls, so there is less time to swing.',
    bnTrait: 'ফাস্ট বোলার', bnTip: 'বেশির ভাগ বল জোরে আসে, ব্যাট চালানোর সময় কম।', bowl: { fast: 5, medium: 3, slow: 1, off: 0.5, leg: 0.5 }, pace: 1.04 },
  { id: 'puran', name: 'Old Dhaka', bn: 'পুরান ঢাকা', a: '#d3173a', b: '#fff6df', men: ['Sohel', 'Jubayer', 'Montu', 'Raju', 'Hira'], bnMen: ['সোহেল', 'জুবায়ের', 'মন্টু', 'রাজু', 'হীরা'],
    trait: 'Spin twins', tip: 'Off spin and leg spin that turn more than usual.',
    bnTrait: 'স্পিন জুটি', bnTip: 'অফ স্পিন আর লেগ স্পিন, দুটোই বেশি ঘোরে।', bowl: { fast: 0.5, medium: 1, slow: 1.5, off: 4, leg: 4 }, turn: 1.3 },
  { id: 'dhanmondi', name: 'Dhanmondi', bn: 'ধানমন্ডি', a: '#1b4f9c', b: '#ffffff', men: ['Arif', 'Zayan', 'Sakib', 'Fahim', 'Tuhin'], bnMen: ['আরিফ', 'জায়ান', 'সাকিব', 'ফাহিম', 'তুহিন'],
    trait: 'Sharp fielders', tip: 'They run faster and hold more catches. Hit the gaps or clear them.',
    bnTrait: 'তুখোড় ফিল্ডার', bnTip: 'জোরে দৌড়ায়, ক্যাচও কম ছাড়ে। ফাঁকায় মারুন, নয়তো মাথার ওপর দিয়ে।', field: 1.2 },
  { id: 'uttara', name: 'Uttara', bn: 'উত্তরা', a: '#ff8a00', b: '#1d1714', men: ['Imran', 'Polash', 'Rony', 'Maruf', 'Sajid'], bnMen: ['ইমরান', 'পলাশ', 'রনি', 'মারুফ', 'সাজিদ'],
    trait: 'Big hitters', tip: 'They bat first and set bigger targets.',
    bnTrait: 'মারকুটে ব্যাটার', bnTip: 'আগে ব্যাট করে বড় টার্গেট দেয়।', bat: 3 },
  // ground is whose street a para plays on at home, until it has one of its own
  { id: 'agrabad', name: 'Agrabad', bn: 'আগ্রাবাদ', a: '#5b2a86', b: '#ffd23c', men: ['Jamil', 'Kamrul', 'Rasel', 'Mizan', 'Tareq'], bnMen: ['জামিল', 'কামরুল', 'রাসেল', 'মিজান', 'তারেক'],
    trait: 'Slower balls', tip: 'The ball arrives late. Rush it and you will swing too early.',
    bnTrait: 'স্লোয়ারের ওস্তাদ', bnTip: 'বল আসে দেরিতে। তাড়াহুড়া করলেই ব্যাট আগে চলে যাবে।', bowl: { fast: 1, medium: 3, slow: 6, off: 0.5, leg: 0.5 }, bat: 1, ground: 'dhanmondi' },
];
export const homeOf = t => t.ground || t.id;
export const team = id => TEAMS.find(t => t.id === id);

// Seats 0 to 4 in league.order. The player is seat 0 and plays the first match of every round.
const ROUNDS = [[[0, 1], [2, 3]], [[0, 2], [1, 4], [1, 2], [3, 4]], [[0, 3], [2, 4]], [[0, 4], [1, 3]]];
export const GROUP = ROUNDS.length;

// A league saved when there were fewer paras cannot go on.
export const fits = league => league?.order.length === TEAMS.length;

// mine holds the player's finished matches in order: { runs, target }.
export function newLeague(me, seed) {
  const r = rng(seed), rest = TEAMS.map(t => t.id).filter(id => id !== me);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return { me, seed, order: [me, ...rest], mine: [] };
}

// The matches in each round that the player does not see.
const others = (league, round) => ROUNDS[round].slice(1).map(([i, j], k) => {
  const r = rng(league.seed + 977 * (round + 1) + 131 * k);
  const score = id => 11 + (team(id).bat || 0) + Math.floor(r() * 9);
  return { a: league.order[i], b: league.order[j], as: score(league.order[i]), bs: score(league.order[j]) };
});

// Every group match so far, as { round, a, b, as, bs }. The rival batted first and made target - 1.
export function results(league) {
  return league.mine.slice(0, GROUP).flatMap((m, round) => [
    { round, a: league.me, b: league.order[round + 1], as: m.runs, bs: m.target - 1 },
    ...others(league, round).map(m => ({ round, ...m })),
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

// Whose street the next match is on: home and away in turn, and the final on neutral ground.
export function groundOf(league) {
  const s = stage(league), mine = homeOf(team(league.me)), theirs = homeOf(team(s.rival));
  if (s.kind === 'final') return TEAMS.map(homeOf).find(g => g !== mine && g !== theirs);
  return s.round % 2 ? theirs : mine;
}

// The target for the player's next match. It grows through the league and with every cup already won.
export function target(league, cups = 0) {
  const s = stage(league);
  if (s.kind !== 'group' && s.kind !== 'final') return 0;
  const r = rng(league.seed + 31 * (league.mine.length + 1));
  const base = s.kind === 'final' ? 18 : 14 + s.round;
  return Math.min(26, base + (team(s.rival).bat || 0) + Math.min(3, cups) + Math.floor(r() * 5));
}
