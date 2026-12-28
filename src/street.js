// The shape of the street. Both the physics and the graphics read from here.
// The batter is at z = 0 and hits towards -z. Metres everywhere.
import { rng } from './rng.js';

export const HALF = 5.5;      // walls stand at x = -5.5 and x = 5.5
export const FAR = -42;       // the boundary line across the street
export const FLOOR = 3.1;
export const STUMPS_Z = 0.6;
export const BOWL_Z = -16;

const RICKSHAW = { kind: 'rickshaw', sx: 1.1, sy: 1.75, sz: 2.3 }, CNG = { kind: 'cng', sx: 1.4, sy: 1.75, sz: 2.6 };
const CAR = { kind: 'car', sx: 1.6, sy: 1.35, sz: 3.5 }, CART = { kind: 'cart', sx: 1.1, sy: 1.95, sz: 1.7 };
const STALL = { kind: 'stall', x: -4.5, z: -17, sx: 1.6, sy: 2.3, sz: 2.4 }; // the neighbours sit here on every street

// Every para has its own street. tall, shops and decks are the chances of a third floor, a row of shops and a
// balcony. things are what stands in the street, and the ball bounces off them.
export const PLACES = {
  mirpur: { seed: 71, tall: 0.28, shops: 0.65, decks: 0.33,
    colors: ['#e9c98f', '#8fc1b5', '#e5a18b', '#b9cfe0', '#e8dcc0', '#d8a9b5', '#a9c48b', '#f0c36a'],
    signs: ['মামা টি স্টল', 'রহমান স্টোর', 'ভাই ভাই হোটেল', 'নিউ ঢাকা টেইলার্স', 'জননী ফার্মেসী', 'মোবাইল সার্ভিসিং', 'শাপলা সেলুন', 'বিরিয়ানি হাউজ', 'পদ্মা ইলেকট্রনিক্স', 'বই বিতান'],
    things: [{ ...RICKSHAW, x: 4.55, z: -19 }, STALL, { ...CNG, x: -4.6, z: -34 }, { ...RICKSHAW, x: 4.55, z: -36 }] },
  puran: { seed: 208, tall: 0.35, shops: 0.6, decks: 0.4,
    colors: ['#b5583f', '#d0925a', '#9f4a3b', '#c9775a', '#d8ae78', '#a9604a', '#bf8450'],
    signs: ['নবাবী বিরিয়ানি', 'বাকরখানি হাউজ', 'ঘুড়ি ঘর', 'আতর বিতান', 'শাঁখা ঘর', 'কাবাব ঘর', 'ঘাট ট্রেডার্স', 'মিষ্টি মুখ', 'বই বাঁধাই ঘর', 'পুরান ফার্মেসী'],
    things: [{ ...RICKSHAW, x: 4.55, z: -19 }, STALL, { ...RICKSHAW, x: -4.55, z: -34 }, { ...RICKSHAW, x: 4.55, z: -36 }] },
  dhanmondi: { seed: 415, tall: 0.15, shops: 0.35, decks: 0.4,
    colors: ['#f3eee0', '#e4e9dc', '#f0e2cb', '#d9e4e2', '#f6f0e6', '#e6d9c6'],
    signs: ['লেকপাড় ক্যাফে', 'সবুজ নার্সারি', 'আর্ট গ্যালারি', 'গানের স্কুল', 'বইয়ের আড্ডা', 'ফুলের দোকান', 'কফি আড্ডা', 'ছায়ানীড় স্টোর'],
    things: [{ ...CART, x: 4.55, z: -19 }, STALL, { ...CAR, x: -4.55, z: -34 }, { ...RICKSHAW, x: 4.55, z: -36 }] },
  uttara: { seed: 632, tall: 0.5, shops: 0.5, decks: 0.35,
    colors: ['#d5dade', '#aebcc6', '#e9ebea', '#8fa3b0', '#c9cfcc', '#bcc9d4'],
    signs: ['সিটি সুপার শপ', 'মডার্ন ফার্মেসী', 'সেক্টর বেকারি', 'মোবাইল জোন', 'ফিটনেস জিম', 'স্কাই ট্রাভেলস', 'টেক সার্ভিস', 'বার্গার পয়েন্ট', 'নিউ ফ্যাশন'],
    things: [{ ...CAR, x: 4.55, z: -19 }, STALL, { ...CNG, x: -4.6, z: -34 }, { ...CAR, x: 4.55, z: -36 }] },
};

function build({ seed, tall, shops, decks, colors, signs }) {
  const r = rng(seed);
  const out = [];
  let sign = 0;
  for (const side of [-1, 1]) {
    let z = 14, i = side > 0 ? 3 : 0;
    while (z > -54) {
      const w = r.range(7, 10.5), z1 = z - w;
      const floors = r() < tall ? 3 : 2;
      const b = { side, z0: z, z1, floors, h: floors * FLOOR + 0.7, color: colors[i++ % colors.length], windows: [], balconies: [], shutters: [], doors: [], sign: '' };
      const cols = Math.floor(w / 2.9), step = w / cols;
      const shop = r() < shops;
      if (shop) b.sign = signs[sign++ % signs.length];
      for (let c = 0; c < cols; c++) {
        const cz = z - step * (c + 0.5);
        if (shop) b.shutters.push({ z: cz, w: step - 0.5, open: r() < 0.4 });
        else if (c === 0) b.doors.push({ z: cz });
        else b.windows.push({ z: cz, y: 1.75, w: 1.2, h: 1.2 });
        for (let f = 1; f < floors; f++) {
          const base = f * FLOOR;
          if (r() < decks) b.balconies.push({ z: cz, y: base, w: step - 0.5, d: 0.6, h: 1.05 });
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
    const buildings = build(PLACES[id]);
    streets[id] = { buildings, windows: buildings.flatMap(b => b.windows.map(w => Object.assign(w, { side: b.side }))), obstacles: PLACES[id].things };
  }
  return streets[id];
}

// The street in play. The physics reads these, so setStreet has to be called before a ball is bowled there.
export let BUILDINGS, WINDOWS, OBSTACLES;
export function setStreet(id) { ({ buildings: BUILDINGS, windows: WINDOWS, obstacles: OBSTACLES } = streetOf(id)); }
setStreet('mirpur');

export const buildingAt = (side, z) => BUILDINGS.find(b => b.side === side && z <= b.z0 && z > b.z1);
