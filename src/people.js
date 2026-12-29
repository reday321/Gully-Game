// Jointed people, posed by code. They face +z when turn is 0.
// Each joint is one mesh with its colours painted on, so a detailed person still draws quickly.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const DOWN = V(0, -1, 0);
const once = make => { const kept = new Map(); return (key, ...rest) => { if (!kept.has(key)) kept.set(key, make(key, ...rest)); return kept.get(key); }; };
const mat = once(color => new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
const rgb = once(color => new THREE.Color(color).toArray());
const shade = (color, k) => new THREE.Color(color).multiplyScalar(k).getStyle();
const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });

/* ---------- shapes ---------- */
// A cross-section is [y, half width, half depth, z offset]. These fill in a smooth curve between the given ones.
function smooth(rings, steps = 3) {
  const all = rings.map(([y, w, d = w, z = 0]) => [y, w, d, z]).sort((a, b) => a[0] - b[0]), rows = [];
  for (let i = 0; i < all.length - 1; i++) {
    const [p, a, b, n] = [all[Math.max(0, i - 1)], all[i], all[i + 1], all[Math.min(all.length - 1, i + 2)]];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      rows.push(a.map((v, c) => c === 0 ? v + (b[0] - v) * t : 0.5 * (2 * v + (b[c] - p[c]) * t + (2 * p[c] - 5 * v + 4 * b[c] - n[c]) * t * t + (3 * v - p[c] - 3 * b[c] + n[c]) * t * t * t)));
    }
  }
  rows.push(all[all.length - 1]);
  return rows;
}
// A closed, rounded shape through a stack of cross-sections.
function loft(rings, seg = 14, steps = 3) {
  const rows = smooth(rings, steps), pos = [], idx = [], id = (i, s) => i * seg + s % seg, top = rows.length - 1;
  for (const [y, w, d, z] of rows) for (let s = 0; s < seg; s++) { const a = s / seg * Math.PI * 2; pos.push(Math.max(0.0005, w) * Math.sin(a), y, z + Math.max(0.0005, d) * Math.cos(a)); }
  for (let i = 0; i < top; i++) for (let s = 0; s < seg; s++) idx.push(id(i, s), id(i, s + 1), id(i + 1, s + 1), id(i, s), id(i + 1, s + 1), id(i + 1, s));
  const low = pos.length / 3; pos.push(0, rows[0][0], rows[0][3], 0, rows[top][0], rows[top][3]);
  for (let s = 0; s < seg; s++) idx.push(low, id(0, s + 1), id(0, s), low + 1, id(top, s), id(top, s + 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const plain = g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; };
// Every shape is made once and shared. A copy is taken when it is painted onto somebody.
const shape = once((key, make) => plain(make()));
const middle = (p, i) => [(p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + 1] + p[i + 4] + p[i + 7]) / 3, (p[i + 2] + p[i + 5] + p[i + 8]) / 3];
// Keep only the faces of a shape whose middle passes the test: hair from a head, a sash from a body.
function only(g, keep) {
  if (g.index) g = g.toNonIndexed();
  const p = g.attributes.position.array, n = g.attributes.normal.array, P = [], N = [];
  for (let i = 0; i < p.length; i += 9) if (keep(...middle(p, i))) for (let k = i; k < i + 9; k++) { P.push(p[k]); N.push(n[k]); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return out;
}

const ball = (r, w = 12, h = 9) => shape(`ball${r},${w}`, () => new THREE.SphereGeometry(r, w, h));
const box = (w, h, d) => shape(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const pill = (r, len) => shape(`pill${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 3, 8));

const TORSO = belly => [[-0.07, 0.182, 0.126], [0, 0.184, 0.13], [0.1, 0.172, 0.122], [0.2, 0.18, 0.128], [0.32, 0.202, 0.14], [0.41, 0.2, 0.134], [0.47, 0.165, 0.115], [0.51, 0.105, 0.086], [0.54, 0.066, 0.064]]
  .map(([y, w, d]) => { const b = belly * Math.exp(-(((y - 0.08) / 0.13) ** 2)); return [y, w + b * 0.4, d + b, b]; });
const torso = belly => shape(`torso${belly}`, () => loft(TORSO(belly), 24, 3));
const HEAD = [[-0.136, 0.022, 0.026, 0.036], [-0.122, 0.044, 0.05, 0.03], [-0.092, 0.063, 0.077, 0.016], [-0.05, 0.077, 0.092, 0.007], [0, 0.086, 0.104, 0], [0.045, 0.09, 0.109, -0.004], [0.085, 0.083, 0.101, -0.007], [0.116, 0.06, 0.076, -0.008], [0.136, 0.022, 0.03, -0.008]];
const skull = () => shape('skull', () => loft(HEAD, 24, 3));
// The skull grown a little and cut along a hairline: high on the forehead, down to the nape at the back.
const scalp = (key, grow, line) => shape(`scalp${key}`, () => only(skull().clone().scale(grow, grow, grow), (x, y, z) => y > line(z, Math.abs(x))));
const hairline = (z, x) => z > 0.03 ? 0.066 - x * 0.35 : z > -0.02 ? 0.012 : -0.062;

// A bare foot from heel to toe, standing on y = 0.
const FOOT = () => loft([[-0.072, 0.022, 0.024, -0.024], [-0.052, 0.033, 0.041, -0.041], [0, 0.035, 0.045, -0.045], [0.06, 0.042, 0.033, -0.033], [0.12, 0.043, 0.021, -0.021], [0.158, 0.034, 0.013, -0.013], [0.166, 0.014, 0.008, -0.01]], 14, 2).rotateX(Math.PI / 2);

const ARM = 0.29, FORE = 0.29, HIP = 0.92;

export class Person {
  // build widens the body, size makes the whole person taller or shorter, belly rounds the stomach.
  // Nobody here owns pads or gloves: it is shorts or rolled-up trousers, and feet is 'sandal' or 'bare'.
  // style picks the hair: 0 short, 1 swept up, 2 side parting, 3 curly, 4 thinning.
  constructor({ shirt = '#0b6b4f', trim = '#f4c430', trousers = '#2b3350', skin = '#8d5a3c', hair = '#17110f', number = '', name = '', lungi, sari, shorts, feet = 'sandal', cap, beard, moustache, glasses, style = 0, build = 1, size = 1, belly = 0 } = {}) {
    const bone = (parent, x = 0, y = 0, z = 0) => { const b = new THREE.Group(); b.position.set(x, y, z); parent.add(b); return b; };
    this.root = new THREE.Group();
    this.root.scale.setScalar(size);
    this.hips = bone(this.root, 0, HIP);
    this.torso = bone(this.hips);
    this.head = bone(this.torso, 0, 0.72);
    const limb = (parent, x, y, len) => { const a = bone(parent, x, y); return { a, b: bone(a, 0, -len) }; };
    this.armL = limb(this.torso, 0.215, 0.45, ARM); this.armR = limb(this.torso, -0.215, 0.45, ARM);
    this.legL = limb(this.hips, 0.095, 0, 0.44); this.legR = limb(this.hips, -0.095, 0, 0.44);
    this.handL = bone(this.armL.b, 0, -FORE); this.handR = bone(this.armR.b, 0, -FORE);
    this.joints = [this.hips, this.torso, this.head, ...[this.armL, this.armR, this.legL, this.legR].flatMap(l => [l.a, l.b])];

    this.heap = new Map();
    this.body(shirt, trim, skin, build, belly, number !== '', sari);
    this.features(skin, hair, { cap, trim, beard, moustache, glasses, style, woman: !!sari });
    for (const s of [1, -1]) {
      this.arm(s > 0 ? this.armL : this.armR, s, shirt, trim, skin, number !== '');
      this.leg(s > 0 ? this.legL : this.legR, s, lungi || sari || trousers, skin, lungi || sari ? 'wrap' : shorts ? 'shorts' : 'long', feet);
    }
    if (lungi || sari) this.wrap(lungi || sari, trim, !!sari);
    this.put(this.hips, shape('pelvis', () => loft([[-0.12, 0.13, 0.1], [-0.06, 0.168, 0.116], [0.03, 0.17, 0.118]], 18, 2)), lungi || sari || trousers);
    this.finish();
    if (number !== '') { this.trim = trim; this.sheet(build, belly); this.wear(number, name); }

    this.t = Math.random() * 9;
    this.cheerer = Math.floor(Math.random() * 3);
    this.how = ''; this.mix = 1; this.blink = Math.random() * 4;
    this.feel('calm');
  }

  // Paint a shape onto a joint. color is one colour, or a function that gives the colour at a point of the shape.
  put(joint, g, color, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = [], [sx = 1, sy = 1, sz = 1] = []) {
    const n = g.clone(), p = n.attributes.position.array, c = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 9) {
      const q = rgb(typeof color === 'function' ? color(...middle(p, i)) : color);
      for (let k = 0; k < 9; k++) c[i + k] = q[k % 3];
    }
    n.setAttribute('color', new THREE.BufferAttribute(c, 3));
    n.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)));
    if (!this.heap.has(joint)) this.heap.set(joint, []);
    this.heap.get(joint).push(n);
  }
  finish() {
    for (const [joint, list] of this.heap) {
      const m = new THREE.Mesh(mergeGeometries(list), PAINT);
      m.castShadow = true;
      joint.add(m);
      if (joint === this.skirt) m.receiveShadow = true;
    }
    this.heap = null;
  }
  // Free the graphics memory of somebody who has left for good.
  dispose() {
    this.root.traverse(m => { if (m.material === PAINT) m.geometry.dispose(); });
    if (this.back) { this.back.geometry.dispose(); this.back.material.map.dispose(); this.back.material.dispose(); }
  }

  body(shirt, trim, skin, build, belly, kit, sari) {
    const wide = [build, 1, build], dark = shade(shirt, 0.8);
    this.put(this.torso, torso(belly), (x, y, z) => kit && y < -0.045 ? trim : kit && Math.abs(z - 0.01) < 0.036 && Math.abs(x) > 0.12 && y < 0.36 ? trim : y < -0.05 ? dark : shirt, [], [], wide);
    this.put(this.torso, shape('neck', () => loft([[0.48, 0.062, 0.062], [0.56, 0.05, 0.053], [0.65, 0.051, 0.056]], 14, 2)), skin);
    if (sari) { // the end of the sari, across the front and over the left shoulder
      this.put(this.torso, shape('sash', () => only(torso(0).clone().scale(1.07, 1.02, 1.1), (x, y) => Math.abs(x - (y - 0.22) * 0.62) < 0.095)), (x, y) => Math.abs(x - (y - 0.22) * 0.62) > 0.066 ? trim : sari, [], [], wide);
      this.put(this.torso, shape('fall', () => loft([[-0.32, 0.085, 0.014], [0.1, 0.075, 0.016], [0.46, 0.055, 0.02]], 10, 3)), (x, y) => y < -0.26 ? trim : sari, [0.12, 0, -0.165 * build]);
      return;
    }
    this.put(this.torso, shape('collar', () => new THREE.TorusGeometry(0.066, 0.016, 7, 18).rotateX(Math.PI / 2)), kit ? trim : dark, [0, 0.532, 0.002], [0.12, 0, 0]);
    for (const s of [-1, 1]) this.put(this.torso, box(0.05, 0.034, 0.01), kit ? trim : dark, [s * 0.032, 0.508, 0.083], [-0.75, 0, s * -0.5]);
    this.put(this.torso, box(0.022, 0.1, 0.008), kit ? trim : dark, [0, 0.445, 0.127 * build], [-0.16, 0, 0]);
    for (const [y, z] of [[0.42, 0.135], [0.455, 0.127]]) this.put(this.torso, ball(0.005, 6, 5), '#f7f4ea', [0, y, z * build]);
  }

  features(skin, hair, { cap, trim, beard, moustache, glasses, style, woman }) {
    const h = this.head, deep = shade(skin, 0.82), lip = '#7d3b33';
    this.put(h, skull(), (x, y, z) => style === 4 || y < hairline(z, Math.abs(x)) ? skin : hair);
    for (const s of [-1, 1]) {
      this.put(h, ball(0.026), (x, y, z) => Math.abs(x) > 0.017 && Math.abs(y) < 0.012 ? deep : skin, [s * 0.088, -0.004, -0.008], [0, s * 0.25, 0], [0.4, 1.1, 0.7]);
      this.put(h, ball(0.0175), '#fbf8f2', [s * 0.036, 0.014, 0.0895], [0, s * 0.3, 0], [1.15, 0.8, 0.62]);
      this.put(h, ball(0.0095, 10, 8), '#2a1710', [s * 0.0365, 0.014, 0.0985], [0, s * 0.2, 0], [1, 1, 0.42]);
      this.put(h, ball(0.003, 6, 5), '#ffffff', [s * 0.0365 + 0.0035, 0.018, 0.1022]);
      this.put(h, pill(0.0028, 0.03), '#17110f', [s * 0.037, 0.0275, 0.0975], [0, s * 0.35, Math.PI / 2 - s * 0.1]); // lashes
      this.put(h, pill(woman ? 0.0034 : 0.0052, 0.032), hair === '#cfc9c0' ? '#b5aea4' : '#17110f', [s * 0.0385, 0.0455, 0.0975], [0, s * 0.4, Math.PI / 2 - s * 0.16]); // brow
      this.put(h, ball(0.0085, 8, 6), skin, [s * 0.0125, -0.031, 0.1065]); // nostrils
      if (woman) this.put(h, ball(0.0085, 8, 6), '#f4c430', [s * 0.093, -0.038, -0.004]);
    }
    this.put(h, shape('nose', () => loft([[-0.036, 0.0125, 0.012, 0.012], [-0.022, 0.012, 0.013, 0.011], [0.005, 0.0085, 0.01, 0.003], [0.026, 0.0075, 0.007, -0.002]], 10, 2)), skin, [0, 0, 0.1035]);
    if (woman) this.put(h, ball(0.0062, 8, 6), '#d3173a', [0, 0.042, 0.1055]);
    if (moustache || beard) for (const s of [-1, 1]) this.put(h, pill(0.0062, 0.026), hair, [s * 0.0165, -0.0495, 0.1035], [0, s * 0.35, Math.PI / 2 + s * 0.3], [1, 1, 0.8]);
    if (beard) {
      this.put(h, shape('beard', () => only(skull().clone().scale(1.09, 1.07, 1.07), (x, y, z) => z > -0.015 && (y < -0.09 || (Math.abs(x) > 0.05 && y < -0.012)))), hair);
      this.put(h, shape('chin', () => loft([[-0.2, 0.012, 0.012, 0.05], [-0.165, 0.036, 0.03, 0.046], [-0.12, 0.05, 0.045, 0.036]], 12, 2)), hair, [], [], [1, hair === '#17110f' ? 0.93 : 1.12, 1]);
    }
    if (glasses) {
      for (const s of [-1, 1]) { this.put(h, shape('rim', () => new THREE.TorusGeometry(0.0235, 0.0024, 6, 18)), '#1b1b1f', [s * 0.037, 0.012, 0.109], [0, s * 0.2, 0]); this.put(h, box(0.003, 0.004, 0.115), '#1b1b1f', [s * 0.0835, 0.016, 0.05], [0, s * 0.42, 0]); }
      this.put(h, box(0.018, 0.003, 0.003), '#1b1b1f', [0, 0.016, 0.1125]);
    }

    // Hair
    const lumps = (n, r, f) => { for (let i = 0; i < n; i++) this.put(h, ball(r, 8, 6), hair, ...f(i)); };
    if (style === 4) this.put(h, scalp('thin', 1.05, (z) => z > 0.0 ? 9 : -0.055), (x, y) => y > 0.075 ? skin : hair);
    else this.put(h, scalp(woman ? 'long' : 'short', 1.065, woman ? (z, x) => z > 0.03 ? 0.07 - x * 0.6 : z > -0.01 ? -0.02 : -0.085 : hairline), hair);
    if (woman) {
      this.put(h, ball(0.052), hair, [0, -0.02, -0.135], [], [1.1, 1, 0.85]);
      this.put(h, shape('band', () => new THREE.TorusGeometry(0.044, 0.011, 6, 14)), '#fff7ec', [0, -0.018, -0.128]); // flowers round the bun
      this.put(h, box(0.004, 0.003, 0.09), deep, [0, 0.139, 0.02], [0.35, 0, 0]);
    } else if (!cap) {
      if (style === 1) lumps(9, 0.034, i => [[(i % 3 - 1) * 0.036, 0.122 + (i < 3 ? 0.014 : 0), 0.068 - Math.floor(i / 3) * 0.042], [-0.5, 0, 0], [0.95, 0.85, 1.25]]);
      if (style === 2) lumps(7, 0.036, i => [[0.05 - i * 0.017, 0.112 + Math.sin(i / 6 * Math.PI) * 0.022, 0.06 - (i % 2) * 0.03], [0, 0, 0.35], [1.2, 0.65, 1.35]]);
      if (style === 3) for (let i = 0; i < 34; i++) { // curls
        const y = 1 - i / 34 * 0.95, a = i * 2.4, w = Math.sqrt(1 - y * y), z = Math.cos(a) * w;
        if (z > 0.55 && y < 0.55) continue;
        this.put(h, ball(0.024, 7, 5), hair, [Math.sin(a) * w * 0.086, 0.028 + y * 0.108, z * 0.104 - 0.008]);
      }
    } else {
      const under = shade(cap, 0.65);
      this.put(h, scalp('cap', 1.125, (z) => z > 0 ? 0.052 : 0.03), (x, y, z) => Math.abs(x) < 0.007 || (Math.abs(Math.abs(x) - 0.055) < 0.005 && y > 0.06) ? under : cap);
      this.put(h, shape('peak', () => loft([[-0.006, 0.088, 0.09], [0, 0.092, 0.094], [0.006, 0.088, 0.09]], 20, 1)), (x, y) => y < 0 ? under : cap, [0, 0.056, 0.095], [0.2, 0, 0], [0.98, 1, 0.98]);
      this.put(h, ball(0.0095, 8, 6), trim, [0, 0.153, -0.008]);
      this.put(h, box(0.036, 0.026, 0.008), trim, [0, 0.089, 0.108], [-0.42, 0, 0]);
    }

    // The parts of the face that move
    const loose = (g, color, x, y, z) => { const m = new THREE.Mesh(g, mat(color)); m.position.set(x, y, z); h.add(m); return m; };
    this.lips = loose(shape('lips', () => new THREE.TorusGeometry(0.026, 0.0044, 6, 14, Math.PI).rotateZ(Math.PI)), lip, 0, -0.068, beard ? 0.1 : 0.0955);
    this.open = new THREE.Group(); h.add(this.open);
    for (const [g, color, y, z, sy] of [[ball(0.024), '#4a1512', -0.076, 0.088, 0.78], [box(0.032, 0.0075, 0.006), '#fdfbf5', -0.0655, 0.1005, 1]]) {
      const m = new THREE.Mesh(g, mat(color)); m.position.set(0, y, z); m.scale.set(1, sy, g === ball(0.024) ? 0.62 : 1); this.open.add(m);
    }
    this.lids = new THREE.Group(); h.add(this.lids);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(ball(0.0195), mat(deep)); m.position.set(s * 0.036, 0.014, 0.0895); m.scale.set(1.15, 0.85, 0.78); this.lids.add(m); }
    this.lids.visible = false;
  }
  // calm, happy, shout or sad
  feel(mood) {
    this.open.visible = mood === 'shout';
    this.lips.visible = mood !== 'shout';
    this.lips.scale.y = { calm: 0.12, happy: 0.55, sad: -0.4 }[mood] ?? 0.12;
    this.lips.position.y = mood === 'happy' ? -0.063 : mood === 'sad' ? -0.077 : -0.069;
  }

  arm(l, s, shirt, trim, skin, kit) {
    this.put(l.a, shape('sleeve', () => loft([[0.052, 0.03, 0.034], [0.03, 0.058, 0.062], [-0.04, 0.064, 0.068], [-0.12, 0.06, 0.063], [-0.185, 0.062, 0.064]], 14, 2)), (x, y) => kit && y < -0.155 ? trim : shirt);
    this.put(l.a, shape('upper', () => loft([[-0.12, 0.046, 0.05], [-0.2, 0.045, 0.049], [-0.29, 0.038, 0.04]], 12, 2)), skin);
    this.put(l.b, shape('fore', () => loft([[0.03, 0.036, 0.038], [-0.02, 0.041, 0.043], [-0.09, 0.042, 0.045], [-0.18, 0.033, 0.036], [-0.27, 0.024, 0.029], [-0.3, 0.025, 0.031]], 12, 2)), skin);
    // Hands hang with the palm to the body, the thumb forward and the fingers a little curled.
    this.put(l.b, shape('palm', () => loft([[-0.352, 0.012, 0.031], [-0.325, 0.0165, 0.039], [-0.295, 0.017, 0.034], [-0.27, 0.018, 0.027]], 12, 2)), skin, [], [], [1.1, 1, 1]);
    for (let i = 0; i < 4; i++) {
      const z = 0.027 - i * 0.018;
      this.put(l.b, pill(0.0085, 0.022), skin, [0, -0.36, z], [0, 0, s * -0.25]);
      this.put(l.b, pill(0.0085, 0.018), skin, [s * -0.012, -0.388, z], [0, 0, s * -0.85]);
    }
    this.put(l.b, pill(0.0098, 0.03), skin, [s * -0.008, -0.325, 0.046], [-0.5, 0, s * -0.2]);
    if (kit && s < 0) this.put(l.b, shape('thread', () => loft([[-0.262, 0.027, 0.032], [-0.256, 0.029, 0.034], [-0.25, 0.028, 0.033]], 12, 1)), '#d3173a'); // a red thread on the right wrist
  }

  leg(l, s, cloth, skin, kind, feet) {
    const dark = shade(cloth, 0.72), deep = shade(skin, 0.78);
    if (kind === 'shorts') {
      this.put(l.a, shape('short', () => loft([[0.05, 0.06, 0.07], [0, 0.088, 0.098], [-0.12, 0.092, 0.101], [-0.28, 0.089, 0.097], [-0.375, 0.09, 0.098]], 14, 2)), (x, y) => y < -0.35 ? dark : cloth);
      this.put(l.a, shape('knee', () => loft([[-0.3, 0.064, 0.07], [-0.4, 0.056, 0.061], [-0.46, 0.05, 0.056]], 12, 2)), skin);
      this.put(l.a, box(0.004, 0.3, 0.02), dark, [s * 0.0905, -0.19, 0]);
    } else this.put(l.a, shape('thigh', () => loft([[0.05, 0.06, 0.07], [0, 0.088, 0.098], [-0.1, 0.089, 0.098], [-0.26, 0.075, 0.082], [-0.45, 0.062, 0.066]], 14, 2)), cloth);
    this.put(l.b, shape('shin', () => loft([[0.04, 0.048, 0.052], [-0.01, 0.051, 0.057, 0.002], [-0.06, 0.047, 0.054], [-0.14, 0.05, 0.062, -0.01], [-0.23, 0.042, 0.051, -0.008], [-0.34, 0.03, 0.035], [-0.41, 0.03, 0.038], [-0.44, 0.031, 0.042]], 12, 2)), skin);
    if (kind === 'wrap') this.put(l.b, shape('drape', () => loft([[0.04, 0.066, 0.07], [-0.1, 0.075, 0.08], [-0.24, 0.082, 0.088]], 14, 2)), cloth);
    if (kind === 'long') { // rolled up above the ankle
      this.put(l.b, shape('calf', () => loft([[0.04, 0.056, 0.06], [-0.02, 0.063, 0.067], [-0.12, 0.062, 0.071, -0.006], [-0.26, 0.055, 0.061], [-0.3, 0.055, 0.061]], 14, 2)), cloth);
      this.put(l.b, shape('roll', () => loft([[-0.335, 0.054, 0.06], [-0.325, 0.062, 0.068], [-0.295, 0.063, 0.069], [-0.285, 0.055, 0.061]], 14, 2)), dark);
      this.put(l.b, box(0.004, 0.24, 0.02), dark, [s * 0.061, -0.14, 0]);
    }
    const sandal = feet === 'sandal', up = sandal ? 0.013 : 0;
    this.put(l.b, shape('foot', FOOT), (x, y) => y < 0.012 ? deep : skin, [0, -0.477 + up, 0]);
    for (let i = 0; i < 5; i++) this.put(l.b, ball(0.011, 7, 5), skin, [s * (-0.029 + i * 0.0145), -0.466 + up, 0.166 - i * i * 0.0022], [], [i ? 0.8 : 1.15, 0.85, 1.35]);
    if (sandal) { // rubber sandals with a strap from between the toes to each side
      const strap = ['#1b75d0', '#c2183c', '#1d1714', '#0b6b4f'][cloth.length * 7 % 4 ^ (cloth.charCodeAt(cloth.length - 1) & 3)];
      this.put(l.b, shape('foot', FOOT), '#efe6d2', [0, -0.478, 0.003], [], [1.16, 0.17, 1.08]);
      for (const e of [-1, 1]) this.put(l.b, pill(0.0068, 0.085), strap, [e * 0.022, -0.401, 0.07], [Math.PI / 2 + 0.28, 0, e * 0.46]);
    }
  }

  // A lungi or the skirt of a sari. It is hidden when sitting, and the cloth on the legs shows instead.
  wrap(cloth, trim, sari) {
    this.skirt = new THREE.Group();
    this.hips.add(this.skirt);
    const pale = shade(cloth, 1.45), dark = shade(cloth, 0.7);
    this.put(this.skirt, shape('skirt', () => loft([[0.03, 0.172, 0.122], [-0.08, 0.194, 0.146], [-0.36, 0.198, 0.156], [-0.6, 0.208, 0.168], [-0.765, 0.222, 0.182]], 32, 4)), (x, y, z) => {
      if (y < -0.7) return sari ? trim : dark;
      const a = Math.floor((Math.atan2(x, z) / Math.PI + 1) * 16);
      if (sari) return z > 0 && Math.abs(x) < 0.07 && a % 2 ? dark : cloth; // pleats
      return a % 4 === 0 || Math.floor(-y * 21) % 4 === 0 ? pale : cloth;    // checks
    });
    if (!sari) this.put(this.skirt, ball(0.034), dark, [0.015, 0.0, 0.128], [], [1.3, 0.8, 0.7]); // the knot
  }

  // Name and number, on a sheet that follows the curve of the back.
  sheet(build, belly) {
    const rows = smooth(TORSO(belly), 3), pos = [], uv = [], idx = [], W = 10, H = 8;
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
      const y = 0.09 + 0.36 * j / H, k = Math.max(1, rows.findIndex(r => r[0] >= y)), a = rows[k - 1], b = rows[k], t = (y - a[0]) / (b[0] - a[0]);
      const [w, d, z] = [1, 2, 3].map(c => a[c] + (b[c] - a[c]) * t), turn = (i / W - 0.5) * 1.9;
      pos.push(-Math.sin(turn) * w * build * 1.025, y, (z - Math.cos(turn) * d * 1.035) * build);
      uv.push(i / W, j / H);
      if (i < W && j < H) { const q = j * (W + 1) + i; idx.push(q, q + 1, q + W + 2, q, q + W + 2, q + W + 1); }
    }
    const g = new THREE.BufferGeometry(), c = document.createElement('canvas');
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    c.width = c.height = 256;
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    this.back = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.85 }));
    this.torso.add(this.back);
  }
  wear(number, name = '') {
    const map = this.back.material.map, c = map.image, g = c.getContext('2d');
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = this.trim; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 44px "Baloo Da 2"'; g.fillText(name.toUpperCase(), 128, 44, 210);
    g.font = '800 150px "Baloo Da 2"'; g.fillText(number, 128, 158);
    map.needsUpdate = true;
  }

  at(x, z, turn) { this.root.position.set(x, 0, z); if (turn !== undefined) this.root.rotation.y = turn; return this; }
  face(x, z, k = 1) {
    const want = Math.atan2(x - this.root.position.x, z - this.root.position.z);
    let d = want - this.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.root.rotation.y += d * k;
  }

  // Joint angles. Negative swings a limb forwards. how names the movement: when it changes, the body eases across.
  pose(how, dt, { drop = 0, lean = 0, twist = 0, side = 0, sway = 0, look = 0, aL = [0, 0.08, -0.15], aR = [0, -0.08, -0.15], lL = [0, 0], lR = [0, 0], nod = 0, spread = 0.03 }) {
    if (how !== this.how) {
      this.from = this.how && { y: this.hips.position.y, turns: this.joints.map(j => j.quaternion.clone()) };
      this.mix = this.how ? 0 : 1;
      this.how = how;
      this.feel({ cheer: 'shout', hold: 'happy', sad: 'sad', sit: 'happy', ride: 'happy' }[how] || 'calm');
      if (this.skirt) this.skirt.visible = how !== 'sit' && how !== 'ride';
    }
    this.hips.position.y = HIP - drop;
    this.hips.rotation.set(0, sway, 0);
    this.torso.rotation.set(lean, twist - sway, side);
    this.head.rotation.set(nod - lean * 0.6, look - twist * 0.6, -side * 0.7);
    this.armL.a.rotation.set(aL[0], 0, aL[1]); this.armL.b.rotation.set(aL[2], 0, 0);
    this.armR.a.rotation.set(aR[0], 0, aR[1]); this.armR.b.rotation.set(aR[2], 0, 0);
    this.legL.a.rotation.set(lL[0], 0, spread); this.legL.b.rotation.set(lL[1], 0, 0);
    this.legR.a.rotation.set(lR[0], 0, -spread); this.legR.b.rotation.set(lR[1], 0, 0);
    if (this.mix < 1) {
      this.mix = Math.min(1, this.mix + dt / 0.2);
      const k = this.mix * this.mix * (3 - 2 * this.mix);
      this.hips.position.y = this.from.y + (this.hips.position.y - this.from.y) * k;
      this.joints.forEach((j, i) => j.quaternion.copy(this.from.turns[i].clone().slerp(j.quaternion, k)));
    }
    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 1.5 + Math.random() * 4;
    this.lids.visible = this.blink < 0;
  }
  idle(dt) { // breathing, shifting from foot to foot and looking about
    this.t += dt;
    const b = Math.sin(this.t * 2) * 0.02, w = Math.sin(this.t * 0.55), look = Math.sin(this.t * 0.37) * Math.sin(this.t * 0.9) * 0.5;
    this.pose('idle', dt, { drop: 0.008, side: w * 0.035, look, lean: b, aL: [0.05 + b, 0.12 + w * 0.03, -0.3], aR: [0.05 - b, -0.12 + w * 0.03, -0.3], lL: [-0.05 - w * 0.05, 0.1 + w * 0.08], lR: [-0.05 + w * 0.05, 0.1 - w * 0.08], spread: 0.055 });
  }
  ready(dt) { this.t += dt; const b = Math.sin(this.t * 3) * 0.015, w = Math.sin(this.t * 1.7) * 0.04; this.pose('ready', dt, { drop: 0.13 + b, lean: 0.5, side: w, nod: -0.25, aL: [-0.75, 0.15, -0.5], aR: [-0.75, -0.15, -0.5], lL: [-0.62, 1.05], lR: [-0.62, 1.05], spread: 0.2 }); }
  run(dt, speed = 5) {
    this.t += dt * (3 + speed * 1.7);
    const s = Math.sin(this.t), c = Math.cos(this.t);
    this.pose('run', dt, { drop: 0.05 - Math.abs(c) * 0.05, lean: 0.22, twist: s * 0.16, sway: -s * 0.12, side: c * 0.03, aL: [s * 0.95, 0.12, -1.4 - s * 0.2], aR: [-s * 0.95, -0.12, -1.4 + s * 0.2], lL: [-s * 0.85 - 0.12, 0.35 + Math.max(0, c) * 1.25], lR: [s * 0.85 - 0.12, 0.35 + Math.max(0, -c) * 1.25] });
  }
  walk(dt, speed = 1.3, stoop = 0) {
    this.t += dt * speed * 4.3;
    const s = Math.sin(this.t), c = Math.cos(this.t);
    this.pose('walk', dt, { drop: 0.03 - Math.abs(c) * 0.02, lean: 0.04 + stoop, nod: stoop * 0.3, twist: s * 0.06, sway: -s * 0.06, aL: [s * 0.45, 0.1, -0.3], aR: [-s * 0.45, -0.1, -0.3], lL: [-s * 0.42 - 0.04, 0.12 + Math.max(0, c) * 0.6], lR: [s * 0.42 - 0.04, 0.12 + Math.max(0, -c) * 0.6] });
  }
  ride(dt) { this.t += dt; this.pose('ride', dt, { lean: 0.22, look: Math.sin(this.t * 0.8) * 0.2, aL: [-1.15, 0.12, -0.3], aR: [-1.15, -0.12, -0.3], lL: [-1.25, 1.35], lR: [-1.25, 1.35], spread: 0.16 }); }
  cheer(dt) { // everybody has their own way: both arms up, a fist in the air, or clapping overhead
    this.t += dt * 9;
    const j = Math.abs(Math.sin(this.t)), legs = { drop: 0.05 - j * 0.24, lL: [-0.3 * (1 - j), 0.6 * (1 - j)], lR: [-0.3 * (1 - j), 0.6 * (1 - j)], nod: -0.12 };
    if (this.cheerer === 1) this.pose('cheer', dt, { ...legs, twist: 0.15, aL: [-0.4, 0.35, -1.9], aR: [-2.5 - j * 0.35, -0.12, -0.9 + j * 0.7] });
    else if (this.cheerer === 2) this.pose('cheer', dt, { ...legs, drop: 0.03 - j * 0.1, aL: [-2.6, -0.1 + j * 0.35, -0.55], aR: [-2.6, 0.1 - j * 0.35, -0.55] });
    else this.pose('cheer', dt, { ...legs, aL: [-2.75, 0.3, -0.25 + j * 0.2], aR: [-2.75, -0.3, -0.25 + j * 0.2] });
  }
  hold(dt) { this.t += dt; this.pose('hold', dt, { lean: 0.05, aL: [-0.95, -0.12, -1], aR: [-0.95, 0.12, -1] }); }
  sad(dt) { this.t += dt; this.pose('sad', dt, { lean: 0.25, nod: 0.45, look: Math.sin(this.t * 1.6) * 0.16, aL: [-0.5, 0.6, -1.9], aR: [-0.5, -0.6, -1.9] }); }
  sit(dt = 0) { this.t += dt; const w = Math.sin(this.t * 0.5); this.pose('sit', dt, { drop: 0.44, lean: 0.12 + Math.sin(this.t * 1.6) * 0.015, look: w * 0.35, aL: [-0.7, 0.05, -0.8], aR: [-0.7, -0.05, -0.8], lL: [-1.5, 1.5], lR: [-1.5, 1.5], spread: 0.08 }); }

  // Bend an arm so its hand touches a point given in this person's own space.
  reach(arm, point) {
    this.root.updateMatrixWorld(true);
    const T = this.torso.worldToLocal(this.root.localToWorld(point.clone()));
    const S = arm.a.position, to = T.sub(S), d = Math.min(to.length(), (ARM + FORE) * 0.995);
    to.normalize();
    const cosA = Math.min(1, (ARM * ARM + d * d - FORE * FORE) / (2 * ARM * d)), sinA = Math.sqrt(1 - cosA * cosA);
    const pole = V(Math.sign(S.x) * 0.7, -0.8, -0.3);
    pole.addScaledVector(to, -pole.dot(to)).normalize();
    const elbow = to.clone().multiplyScalar(cosA).addScaledVector(pole, sinA);
    arm.a.quaternion.setFromUnitVectors(DOWN, elbow);
    const fore = to.multiplyScalar(d).addScaledVector(elbow, -ARM).normalize();
    arm.b.quaternion.setFromUnitVectors(DOWN, fore.applyQuaternion(arm.a.quaternion.clone().invert()));
  }
}

// An umbrella on its own handle, held up at the left side. It is only out in the rain.
export function umbrella(color) {
  const g = new THREE.Group(), add = (s, c, y) => { const m = new THREE.Mesh(s, mat(c)); m.position.y = y; m.castShadow = true; g.add(m); };
  add(shape('stick', () => new THREE.CylinderGeometry(0.011, 0.011, 1.15, 6)), '#3b2a20', 1.62);
  add(shape('canopy', () => new THREE.ConeGeometry(0.62, 0.26, 10)), color, 2.2);
  g.position.set(0.3, 0, 0.22);
  g.visible = false;
  return g;
}

// Chacha from the tea stall, who is always the umpire. He faces the batter.
export class Umpire extends Person {
  constructor() {
    super({ shirt: '#f7f2e4', lungi: '#2f6f5e', trim: '#d3173a', skin: '#7a4a30', hair: '#cfc9c0', beard: true, glasses: true, style: 4, belly: 0.035, build: 1.05 });
    const add = (joint, g, color, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(g, mat(color)); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; joint.add(m); return m; };
    for (const s of [-1, 1]) { // a gamcha round his neck
      add(this.torso, box(0.07, 0.3, 0.012), '#d3173a', s * 0.085, 0.36, 0.15, -0.06, s * -0.05);
      for (const y of [0.24, 0.27]) add(this.torso, box(0.072, 0.012, 0.014), '#fff6df', s * 0.087, y, 0.153);
    }
    add(this.torso, shape('gamcha', () => new THREE.TorusGeometry(0.1, 0.026, 7, 18).rotateX(Math.PI / 2)), '#d3173a', 0, 0.525, 0.01, 0.2);
    this.finger = add(this.handR, pill(0.0098, 0.06), '#7a4a30', 0, -0.115, 0.02);
    this.finger.visible = false;
    this.umbrella = umbrella('#23262b');
    this.root.add(this.umbrella);
    this.mood = 0;     // below 0 is cross, above 0 is pleased
    this.busy = false; // true while the match script is posing him
  }
  shelter(up = 0) { this.umbrella.position.y = up; if (this.umbrella.visible) this.reach(this.armL, V(0.3, 1.2 + up, 0.22)); }
  // Hands behind his back, following the ball. at is where the ball is, if it is out.
  watch(dt, at) {
    this.t += dt;
    const p = this.root.position, look = at ? Math.max(-1.2, Math.min(1.2, Math.atan2(at.x - p.x, at.z - p.z))) : Math.sin(this.t * 0.4) * 0.4;
    this.finger.visible = false;
    this.pose('watch', dt, { drop: 0.01, lean: 0.1 + Math.sin(this.t * 1.8) * 0.012, look, aL: [0.5, -0.3, -0.15], aR: [0.5, 0.3, -0.15], lL: [-0.05, 0.1], lR: [-0.05, 0.1], spread: 0.07 });
    this.feel(this.mood > 0 ? 'happy' : this.mood < 0 ? 'sad' : 'calm');
    this.shelter();
  }
  duck(dt) { this.t += dt; this.finger.visible = false; this.pose('duck', dt, { drop: 0.34, lean: 0.75, nod: 0.3, aL: [-2.3, 0.35, -1.7], aR: [-2.3, -0.35, -1.7], lL: [-0.95, 1.6], lR: [-0.95, 1.6], spread: 0.12 }); this.feel('shout'); }
  // t is the time since the signal began. kind: 'four', 'six', 'out', 'stop' for traffic, or his answer, 'yes' or 'no'.
  signal(dt, kind, t) {
    this.t += dt;
    const still = { lL: [-0.04, 0.08], lR: [-0.04, 0.08], spread: 0.06, aL: [0.08, 0.1, -0.3] };
    const think = kind === 'out' && t < 0.6;
    if (kind === 'six') this.pose('six', dt, { ...still, lean: -0.04, nod: -0.12, aL: [-3, 0.16, -0.06], aR: [-3, -0.16, -0.06] });
    else if (kind === 'four') this.pose('four', dt, { ...still, twist: Math.sin(t * 8) * 0.12, aR: [-1.35, -0.05 + Math.sin(t * 8) * 0.75, -0.12] });
    else if (think) this.pose('think', dt, { ...still, nod: 0.1, aR: [-1.05, 0.3, -2.15] });
    else if (kind === 'out') this.pose('out', dt, { ...still, nod: -0.05, aR: [-3, -0.06, -0.05] });
    else if (kind === 'stop') this.pose('stop', dt, { ...still, lean: 0.06, aL: [-1.3, -0.12, -2.05], aR: [-1.5, -0.75, -0.05] }); // whistle in one hand, the other held out
    else if (kind === 'yes') this.pose('yes', dt, { ...still, nod: 0.1 + Math.sin(t * 9) * 0.16, aR: [-0.9, -0.05, -1.1] });
    else this.pose('no', dt, { ...still, look: Math.sin(t * 9) * 0.4, aR: [-1.5, Math.sin(t * 11) * 0.22, -1.2] });
    this.finger.visible = (kind === 'out' && !think) || kind === 'no';
    this.feel({ six: 'happy', four: 'happy', yes: 'happy', stop: 'shout', no: 'sad' }[kind] || 'calm');
    this.shelter(kind === 'six' ? 0.5 : 0);
  }
}

function makeBat() {
  const g = new THREE.Group(), add = (s, color, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(s, mat(color)); m.position.set(x, y, z); m.castShadow = true; g.add(m); };
  add(box(0.108, 0.5, 0.034), '#e8c98d', 0, -0.5);
  add(shape('toe', () => new THREE.CylinderGeometry(0.054, 0.054, 0.034, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 0.5, 1)), '#dcb876', 0, -0.75);
  add(shape('spine', () => loft([[-0.75, 0.03, 0.012], [-0.6, 0.042, 0.03], [-0.4, 0.034, 0.024], [-0.26, 0.02, 0.012]], 10, 2)), '#d9b471', 0, 0, -0.016);
  add(shape('neckbat', () => loft([[-0.27, 0.054, 0.017], [-0.235, 0.044, 0.018], [-0.19, 0.02, 0.018]], 12, 2)), '#e8c98d');
  add(box(0.112, 0.13, 0.037), '#d7263d', 0, -0.36, 0.001);
  add(box(0.113, 0.02, 0.0375), '#ffd23c', 0, -0.285, 0.001);
  add(shape('grip', () => loft([[-0.2, 0.019], [0.2, 0.021], [0.215, 0.024], [0.225, 0.02]], 12, 1)), '#0b6b4f');
  for (let i = 0; i < 9; i++) add(shape('ring', () => new THREE.TorusGeometry(0.0205, 0.0022, 5, 14).rotateX(Math.PI / 2)), '#08503b', 0, -0.17 + i * 0.043);
  return g;
}

// Batting poses in the batter's own space: the batter faces +z, and +x points at the bowler.
const BAT = [
  { t: -1, at: V(-0.08, 0.86, 0.36), dir: V(-0.25, -1, 0.3) },  // waiting
  { t: 0, at: V(-0.36, 1.12, 0.24), dir: V(-0.75, 0.6, -0.1) }, // lifted
  { t: 0.045, at: V(-0.16, 0.98, 0.36), dir: V(-0.95, -0.35, 0.15) },
  { t: 0.09, at: V(0.16, 0.94, 0.4), dir: V(0.12, -0.85, 0.6) }, // contact
  { t: 0.17, at: V(0.36, 1.12, 0.36), dir: V(0.95, 0.1, 0.35) },
  { t: 0.34, at: V(0.26, 1.42, 0.2), dir: V(0.1, 0.85, -0.5) }, // follow through
];

export class Batter extends Person {
  constructor(o) {
    super(o);
    this.bat = makeBat();
    this.root.add(this.bat);
    this.lift = 0; this.swing = -1; this.ready01 = 0;
  }
  bating(dt, lifting) {
    this.t += dt;
    if (this.swing >= 0) this.swing += dt; else this.lift += ((lifting ? 1 : 0) - this.lift) * Math.min(1, dt * 7);
    const T = this.swing >= 0 ? this.swing : this.lift - 1;
    let i = 0;
    while (i < BAT.length - 2 && T > BAT[i + 1].t) i++;
    const a = BAT[i], b = BAT[i + 1], k = Math.min(1, Math.max(0, (T - a.t) / (b.t - a.t)));
    const at = a.at.clone().lerp(b.at, k), dir = a.dir.clone().normalize().lerp(b.dir.clone().normalize(), k).normalize();
    const s = Math.min(1, Math.max(0, T / 0.17)), tap = this.lift < 0.1 ? Math.sin(this.t * 5) * 0.015 : 0;
    this.pose('bat', dt, { drop: 0.13 + s * 0.02, lean: 0.36 - s * 0.16, twist: -this.lift * 0.35 + s * 1.05, nod: 0.05, lL: [-0.4, 0.7], lR: [-0.35, 0.65], spread: 0.26 });
    this.head.rotation.y = 1.15 - this.torso.rotation.y;
    at.y += tap;
    this.bat.position.copy(at);
    // Blade along dir, with its face turned to the ball.
    const y = dir.clone().negate(), face = V(1, 0, 0.2).addScaledVector(y, -V(1, 0, 0.2).dot(y)).normalize();
    if (face.lengthSq() < 0.5) face.set(0, 0, 1);
    this.bat.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, face), y, face));
    this.reach(this.armL, at.clone().addScaledVector(dir, -0.02));
    this.reach(this.armR, at.clone().addScaledVector(dir, 0.09));
  }
  carry(dt, how) { // bat held in the right hand while running or standing
    this[how](dt, 5);
    this.swing = -1; this.lift = 0;
    this.root.updateMatrixWorld(true);
    this.bat.position.copy(this.root.worldToLocal(this.handR.getWorldPosition(V(0, 0, 0))));
    this.bat.rotation.set(how === 'cheer' ? Math.PI : -1.1, 0, 0);
  }
}
