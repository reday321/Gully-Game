// The shape of each para's ground. Both the physics and the graphics read from here.
// The batter is at z = 0 and hits towards -z. Metres everywhere.
import { rng } from './rng.js';

export const HALF = 5.5;      // walls stand at x = -5.5 and x = 5.5
export const FLOOR = 3.1;
export const STUMPS_Z = 0.6;
export const BOWL_Z = -16;

// Where the fielders stand in a street. The first is the bowler, after the follow-through.
const LANE = [{ x: 0.9, z: -14.5 }, { x: -3.3, z: -10 }, { x: 3.5, z: -13 }, { x: -2.4, z: -27 }, { x: 2.6, z: -32 }];

const RICKSHAW = { kind: 'rickshaw', sx: 1.1, sy: 1.75, sz: 2.3 }, CNG = { kind: 'cng', sx: 1.4, sy: 1.75, sz: 2.6 };
const CART = { kind: 'cart', sx: 1.1, sy: 1.95, sz: 1.7 };
const STALL = { kind: 'stall', x: -4.5, z: -17, sx: 1.6, sy: 2.3, sz: 2.4 }; // the neighbours sit here on every street

// The metro line in Mirpur: how high its deck is, how tall and wide the train is, and how fast it goes.
export const RAIL = { z: -30, y0: 7, y1: 7.9, top: 10.6, half: 1.4, speed: 15, behind: 4.5, ahead: 50.5 };
export const PARAPET = 0.9; // the low wall round the roof in Old Dhaka
const next = (side, [z0, z1]) => ({ side, z0, z1, h: 3.4, windows: [] }); // the house next door

// Every para has its own ground. tall, shops and decks are the chances of a third floor, a row of shops and a
// balcony. things are what stands in the street, and the ball bounces off them.
export const PLACES = {
  // The metro crosses over the street. low keeps the houses under it to two floors.
  mirpur: { seed: 71, low: [-26.5, -33.5], tall: 0.28, shops: 0.65, decks: 0.33,
    colors: ['#e9c98f', '#8fc1b5', '#e5a18b', '#b9cfe0', '#e8dcc0', '#d8a9b5', '#a9c48b', '#f0c36a'],
    signs: ['মামা টি স্টল', 'রহমান স্টোর', 'ভাই ভাই হোটেল', 'নিউ ঢাকা টেইলার্স', 'জননী ফার্মেসী', 'মোবাইল সার্ভিসিং', 'শাপলা সেলুন', 'বিরিয়ানি হাউজ', 'পদ্মা ইলেকট্রনিক্স', 'বই বিতান'],
    things: [{ ...RICKSHAW, x: 4.55, z: -19 }, STALL, { ...CNG, x: -4.6, z: -34 }, { ...RICKSHAW, x: 4.55, z: -36 }, { kind: 'deck', x: 0, y: RAIL.y0, z: RAIL.z, sx: 200, sy: RAIL.y1 - RAIL.y0, sz: 4.4 }] },
  // A rooftop, with a taller house on either side and lanes between them. The front looks out over the city.
  puran: { kind: 'roof', edge: 7, far: -34,
    field: [{ x: 0.9, z: -14.5 }, { x: -4.6, z: -9 }, { x: 4.8, z: -11 }, { x: -3, z: -24.5 }, { x: 3.2, z: -28 }],
    sides: [...[[10, -7], [-9.4, -20.5], [-22.9, -34.4]].map(z => next(-1, z)), ...[[10, -4.5], [-6.9, -17], [-19.4, -34.4]].map(z => next(1, z))],
    things: [{ kind: 'bench', x: -5.9, z: -14.8, sx: 0.4, sy: 0.45, sz: 1.6 }, { kind: 'tank', x: -5.9, z: -26, sx: 1.3, sy: 1.7, sz: 1.3 }, { kind: 'loft', x: 6, z: -15, sx: 1.2, sy: 1.9, sz: 1.5 }] },
  // The bank of the lake: bushes and trees on the left, open water on the right.
  dhanmondi: { kind: 'lake', edge: 9,
    field: [{ x: 0.9, z: -14.5 }, { x: -6, z: -10 }, { x: 6.6, z: -12 }, { x: -3.6, z: -28 }, { x: 5, z: -31 }],
    sides: [{ side: -1, z0: 40, z1: -90, h: 5, soft: true, windows: [] }],
    things: [{ ...STALL, x: -8 }, { ...CART, x: -8, z: -31 }] },
  // No street at all: the open field at Diabari, with kash standing 13 metres out on both sides.
  uttara: { kind: 'kash', edge: 13,
    field: [{ x: 0.9, z: -14.5 }, { x: -9.5, z: -9 }, { x: 9.5, z: -11 }, { x: -5, z: -29 }, { x: 5.5, z: -33 }],
    things: [{ ...STALL, x: -12 }, { ...CART, x: 12, z: -28 }, { ...RICKSHAW, x: -12, z: -34 }] },
};

function build({ seed, low, tall, shops, decks, colors, signs }) {
  const r = rng(seed);
  const out = [];
  let sign = 0;
  for (const side of [-1, 1]) {
    let z = 14, i = side > 0 ? 3 : 0;
    while (z > -54) {
      const w = r.range(7, 10.5), z1 = z - w;
      const drawn = r() < tall ? 3 : 2, floors = low && z > low[1] && z1 < low[0] ? 2 : drawn;
      const b = { side, z0: z, z1, floors, h: floors * FLOOR + 0.7, color: colors[i++ % colors.length], windows: [], balconies: [], shutters: [], doors: [], sign: '' };
      const cols = Math.floor(w / 2.9), step = w / cols;
      const shop = r() < shops;
      if (shop) b.sign = signs[sign++ % signs.length];
      for (let c = 0; c < cols; c++) {
        const cz = z - step * (c + 0.5);
        if (shop) b.shutters.push({ z: cz, w: step - 0.5, open: r() < 0.4 });
        else if (c === 0) b.doors.push({ z: cz });
        else b.windows.push({ z: cz, y: 1.75, w: 1.2, h: 1.2 });
        for (let f = 1; f < drawn; f++) {
          const base = f * FLOOR, deck = r() < decks;
          if (f >= floors) continue;
          if (deck) b.balconies.push({ z: cz, y: base, w: step - 0.5, d: 0.6, h: 1.05 });
          else b.windows.push({ z: cz, y: base + 1.65, w: 1.3, h: 1.35 });
        }
      }
      out.push(b);
      z = z1;
    }
  }
  return out;
}
const streets = {};
export function streetOf(id) {
  if (!streets[id]) {
    const p = PLACES[id], kind = p.kind ?? 'street', buildings = kind === 'street' ? build(p) : p.sides ?? [];
    streets[id] = { buildings, windows: buildings.flatMap(b => b.windows.map(w => Object.assign(w, { side: b.side }))), obstacles: p.things, edge: p.edge ?? HALF, far: p.far ?? -42, kind, open: kind !== 'street', field: p.field ?? LANE };
  }
  return streets[id];
}

// The ground in play. The physics reads these, so setStreet has to be called before a ball is bowled there.
// EDGE is how far the ground reaches to each side, and FAR is the boundary line. KIND is 'street', 'roof', 'lake' or
// 'kash', and OPEN means anything but a street.
export let BUILDINGS, WINDOWS, OBSTACLES, EDGE, FAR, KIND, OPEN, FIELD;
export function setStreet(id) { ({ buildings: BUILDINGS, windows: WINDOWS, obstacles: OBSTACLES, edge: EDGE, far: FAR, kind: KIND, open: OPEN, field: FIELD } = streetOf(id)); }
setStreet('mirpur');

export const buildingAt = (side, z) => BUILDINGS.find(b => b.side === side && z <= b.z0 && z > b.z1);
