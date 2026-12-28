// The shape of the street. Both the physics and the graphics read from here.
// The batter is at z = 0 and hits towards -z. Metres everywhere.
import { rng } from './rng.js';

export const HALF = 5.5;      // walls stand at x = -5.5 and x = 5.5
export const FAR = -42;       // the boundary line across the street
export const FLOOR = 3.1;
export const STUMPS_Z = 0.6;
export const BOWL_Z = -16;

const COLORS = ['#e9c98f', '#8fc1b5', '#e5a18b', '#b9cfe0', '#e8dcc0', '#d8a9b5', '#a9c48b', '#f0c36a'];
const SIGNS = ['মামা টি স্টল', 'রহমান স্টোর', 'ভাই ভাই হোটেল', 'নিউ ঢাকা টেইলার্স', 'জননী ফার্মেসী',
  'মোবাইল সার্ভিসিং', 'শাপলা সেলুন', 'বিরিয়ানি হাউজ', 'পদ্মা ইলেকট্রনিক্স', 'বই বিতান'];

function build() {
  const r = rng(71);
  const out = [];
  let sign = 0;
  for (const side of [-1, 1]) {
    let z = 14, i = side > 0 ? 3 : 0;
    while (z > -54) {
      const w = r.range(7, 10.5), z1 = z - w;
      const floors = r() < 0.28 ? 3 : 2;
      const b = { side, z0: z, z1, floors, h: floors * FLOOR + 0.7, color: COLORS[i++ % COLORS.length], windows: [], balconies: [], shutters: [], doors: [], sign: '' };
      const cols = Math.floor(w / 2.9), step = w / cols;
      const shop = r() < 0.65;
      if (shop) b.sign = SIGNS[sign++ % SIGNS.length];
      for (let c = 0; c < cols; c++) {
        const cz = z - step * (c + 0.5);
        if (shop) b.shutters.push({ z: cz, w: step - 0.5, open: r() < 0.4 });
        else if (c === 0) b.doors.push({ z: cz });
        else b.windows.push({ z: cz, y: 1.75, w: 1.2, h: 1.2 });
        for (let f = 1; f < floors; f++) {
          const base = f * FLOOR;
          if (r() < 0.33) b.balconies.push({ z: cz, y: base, w: step - 0.5, d: 0.6, h: 1.05 });
          else b.windows.push({ z: cz, y: base + 1.65, w: 1.3, h: 1.35 });
        }
      }
      out.push(b);
      z = z1;
    }
  }
  return out;
}
export const BUILDINGS = build();
export const WINDOWS = BUILDINGS.flatMap(b => b.windows.map(w => Object.assign(w, { side: b.side })));

export const buildingAt = (side, z) => BUILDINGS.find(b => b.side === side && z <= b.z0 && z > b.z1);

// Things standing in the street that the ball bounces off.
export const OBSTACLES = [
  { kind: 'rickshaw', x: 4.55, z: -19, sx: 1.1, sy: 1.75, sz: 2.3 },
  { kind: 'stall', x: -4.5, z: -17, sx: 1.6, sy: 2.3, sz: 2.4 },
  { kind: 'cng', x: -4.6, z: -34, sx: 1.4, sy: 1.75, sz: 2.6 },
  { kind: 'rickshaw', x: 4.55, z: -36, sx: 1.1, sy: 1.75, sz: 2.3 },
];
