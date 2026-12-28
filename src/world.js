// Draws the para: buildings, shops, wires, rickshaws and sky.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDINGS, WINDOWS, OBSTACLES, HALF, FAR, FLOOR, STUMPS_Z, BOWL_Z } from './street.js';
import { rng } from './rng.js';
import { Person } from './people.js';

const r = rng(9);
const FONT = '"Baloo Da 2"';

// Collects coloured shapes and turns them into one mesh, which keeps phones fast.
class Pile {
  constructor() { this.list = []; }
  add(g, color, x = 0, y = 0, z = 0, ry = 0) {
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    if (g.index) g = g.toNonIndexed();
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.list.push(g);
  }
  box(color, x, y, z, w, h, d, ry) { this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, ry); }
  rod(color, x, y, z, rad, h, seg = 10, axis) {
    const g = new THREE.CylinderGeometry(rad, rad, h, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    this.add(g, color, x, y, z);
  }
  mesh(material) {
    const m = new THREE.Mesh(mergeGeometries(this.list), material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

function canvas(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

const grime = () => canvas(512, 512, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { // rain streaks from the roof
    const x = r() * w, len = r.range(40, 260), a = r.range(0.03, 0.13);
    const k = g.createLinearGradient(0, 0, 0, len);
    k.addColorStop(0, `rgba(60,50,40,${a})`); k.addColorStop(1, 'rgba(60,50,40,0)');
    g.fillStyle = k; g.fillRect(x, 0, r.range(3, 22), len);
  }
  const d = g.createLinearGradient(0, h, 0, h * 0.72);
  d.addColorStop(0, 'rgba(70,50,35,.5)'); d.addColorStop(1, 'rgba(70,50,35,0)');
  g.fillStyle = d; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { // patches of lost plaster
    g.fillStyle = `rgba(${r() < 0.5 ? '150,120,95' : '255,250,235'},${r.range(0.06, 0.22)})`;
    g.beginPath(); g.ellipse(r() * w, r() * h, r.range(6, 40), r.range(5, 26), r() * 3, 0, 7); g.fill();
  }
});

const road = () => canvas(1024, 1024, (g, w, h) => {
  g.fillStyle = '#a39b8e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(60,52,45,.13)' : 'rgba(255,248,230,.12)'; g.fillRect(r() * w, r() * h, 2.5, 2.5); }
  for (let i = 0; i < 22; i++) { const x = r() * w, y = r() * h, R = r.range(40, 170), c = r() < 0.6 ? '70,62,55' : '215,200,175', k = g.createRadialGradient(x, y, 0, x, y, R); k.addColorStop(0, `rgba(${c},${r.range(0.1, 0.26)})`); k.addColorStop(1, `rgba(${c},0)`); g.fillStyle = k; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
  g.strokeStyle = 'rgba(50,42,38,.45)';
  for (let i = 0; i < 11; i++) { let x = r() * w, y = r() * h; g.lineWidth = r.range(1, 2.6); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 12; j++) g.lineTo(x += r.range(-26, 26), y += r.range(-6, 34)); g.stroke(); }
}, [1.2, 7]);

const ART = ['#e6194b', '#ffd400', '#00a86b', '#1b75d0', '#ff7a00', '#ff4fa3'];
// A panel in the style of Dhaka rickshaw paintings: flowers, a peacock-blue frame and a sun.
const rickshawArt = () => canvas(256, 256, (g, w, h) => {
  g.fillStyle = '#0a4fa0'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffd400'; g.fillRect(12, 12, w - 24, h - 24);
  g.fillStyle = '#7fd6ea'; g.fillRect(20, 20, w - 40, 120);
  g.fillStyle = '#ff7a00'; g.beginPath(); g.arc(128, 112, 38, 0, 7); g.fill();
  g.fillStyle = '#00a86b'; g.fillRect(20, 126, w - 40, 110);
  g.fillStyle = '#1b75d0'; g.beginPath(); g.moveTo(20, 175); g.quadraticCurveTo(128, 140, 236, 175); g.lineTo(236, 205); g.quadraticCurveTo(128, 170, 20, 205); g.fill();
  g.fillStyle = '#5a2d0c'; g.beginPath(); g.moveTo(86, 168); g.quadraticCurveTo(128, 196, 172, 166); g.lineTo(158, 182); g.lineTo(100, 183); g.fill();
  g.fillStyle = '#e6194b'; g.beginPath(); g.moveTo(130, 116); g.lineTo(130, 166); g.lineTo(166, 162); g.fill();
  for (const [x, y] of [[46, 214], [98, 222], [158, 222], [210, 214], [44, 46], [212, 46]]) {
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#ff4fa3' : '#e6194b'; g.beginPath(); g.arc(x + Math.cos(i * 1.05) * 11, y + Math.sin(i * 1.05) * 11, 8, 0, 7); g.fill(); }
    g.fillStyle = '#ffd400'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
  }
});

function sign(text, w, h, bg, fg) {
  const map = canvas(1024, Math.round(1024 * h / w), (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(14, 14, W - 28, H - 28);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let s = H * 0.66;
    do { g.font = `700 ${s}px ${FONT}`; s -= 4; } while (g.measureText(text).width > W * 0.88);
    g.fillText(text, W / 2, H * 0.56);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
}

function rickshaw(pile, scene, art, x, z) {
  const hood = r.pick(ART);
  const wheel = (wx, wy, wz) => {
    pile.add(new THREE.TorusGeometry(0.33, 0.028, 8, 24), '#222', wx, wy, wz, Math.PI / 2);
    for (let i = 0; i < 6; i++) { const g = new THREE.BoxGeometry(0.01, 0.62, 0.012); g.rotateX(i * Math.PI / 6); pile.add(g, '#c9ced2', wx, wy, wz); }
  };
  wheel(x - 0.45, 0.35, z - 0.55); wheel(x + 0.45, 0.35, z - 0.55); wheel(x, 0.35, z + 0.95);
  pile.box('#c2183c', x, 0.55, z - 0.5, 0.8, 0.12, 0.75);
  pile.box('#1b75d0', x, 0.78, z - 0.42, 0.74, 0.12, 0.5);
  pile.box('#ffd400', x, 1.02, z - 0.72, 0.76, 0.42, 0.08);
  for (const [a, y, o] of [[0.1, 1.38, -0.5], [0.5, 1.33, -0.68], [1.0, 1.12, -0.82]]) {
    const g = new THREE.BoxGeometry(0.86, 0.04, 0.42); g.rotateX(-a); pile.add(g, hood, x, y + 0.1, z + o + 0.1);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) pile.box(ART[i % 6], x + s * 0.44, 1.16 - i * 0.03, z - 0.75 + i * 0.12, 0.02, 0.5 - i * 0.06, 0.1);
  const bar = (len, y, zz, ang) => { const g = new THREE.CylinderGeometry(0.02, 0.02, len, 8); g.rotateX(ang); pile.add(g, '#2b2b2b', x, y, zz); };
  bar(1.1, 0.5, z + 0.35, Math.PI / 2); bar(0.75, 0.68, z + 0.85, -0.3); bar(0.5, 0.68, z + 0.2, 0.1);
  pile.box('#3b2417', x, 0.95, z + 0.2, 0.16, 0.07, 0.26);
  pile.rod('#c9ced2', x, 1.02, z + 0.74, 0.016, 0.52, 8, 'x');
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.45), art);
  p.position.set(x, 0.62, z - 0.89); p.rotation.y = Math.PI;
  scene.add(p);
  const q = p.clone(); q.rotation.y = 0; q.position.set(x, 1.02, z - 0.67); scene.add(q);
}

function cng(pile, x, z) {
  const G = '#0f7a3d';
  pile.box(G, x, 0.62, z, 1.2, 0.62, 2.2);
  pile.box(G, x, 1.62, z - 0.15, 1.2, 0.1, 1.8);
  pile.box('#1c2a2a', x, 1.25, z + 0.78, 1.05, 0.62, 0.04);
  pile.box(G, x, 1.25, z - 1.02, 1.2, 0.72, 0.06);
  for (const s of [-1, 1]) for (const o of [-0.9, 0, 0.8]) pile.box(G, x + s * 0.57, 1.25, z + o, 0.05, 0.75, 0.05);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) pile.box('#c9ced2', x + s * 0.58, 1.25, z - 0.8 + i * 0.12, 0.02, 0.7, 0.02);
  pile.box('#f4c430', x, 0.45, z + 1.11, 0.9, 0.12, 0.02);
  for (const [a, b] of [[-0.5, -0.7], [0.5, -0.7], [0, 0.95]]) pile.rod('#1d1d1d', x + a, 0.24, z + b, 0.24, 0.13, 18, 'x');
}

export function buildWorld(scene) {
  const pile = new Pile(), art = new THREE.MeshStandardMaterial({ map: rickshawArt(), roughness: 0.55 });
  const wallMat = new THREE.MeshStandardMaterial({ map: grime(), roughness: 0.95, vertexColors: true });
  const walls = new Pile();

  // Sky
  scene.fog = new THREE.Fog('#cfe3ea', 45, 170);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, map: canvas(1024, 512, (g, w, h) => {
    const k = g.createLinearGradient(0, 0, 0, h * 0.52);
    k.addColorStop(0, '#2f86c9'); k.addColorStop(0.6, '#86c3e0'); k.addColorStop(1, '#f3e6c8');
    g.fillStyle = k; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 24; i++) { const x = r() * w, y = r.range(0.2, 0.43) * h; for (let j = 0; j < 14; j++) { g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.ellipse(x + r.range(-42, 42), y + r.range(-7, 5), r.range(10, 28), r.range(5, 12), 0, 0, 7); g.fill(); } }
  }) }));
  scene.add(sky);
  scene.add(new THREE.HemisphereLight('#dcefff', '#a98f72', 1.55));
  const sun = new THREE.DirectionalLight('#ffe9c2', 3);
  sun.position.set(13, 26, 8);
  sun.target.position.set(0, 0, -14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -30, near: 1, far: 70 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // Road, drains and chalk lines
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 72), new THREE.MeshStandardMaterial({ map: road(), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.z = -20; ground.receiveShadow = true;
  scene.add(ground);
  const chalk = new THREE.MeshBasicMaterial({ color: '#fbf7ea', transparent: true, opacity: 0.85 });
  const line = (x, z, w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), chalk); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); scene.add(m); };
  line(0, -0.75, 2.8, 0.05); line(-1.15, 0, 0.05, 1.5); line(1.15, 0, 0.05, 1.5); line(0, BOWL_Z + 0.9, 2.8, 0.05); line(0, FAR, HALF * 2, 0.14);
  for (const s of [-1, 1]) pile.box('#8c8378', s * (HALF - 0.16), 0.03, -20, 0.32, 0.08, 72);

  for (const b of BUILDINGS) {
    const s = b.side, w = b.z0 - b.z1, mid = (b.z0 + b.z1) / 2, X = d => s * (HALF - d); // d metres out from the wall
    walls.box(b.color, s * (HALF + 3), b.h / 2, mid, 6, b.h, w - 0.04);
    const trimC = new THREE.Color(b.color).multiplyScalar(0.62).getStyle();
    for (let f = 1; f <= b.floors; f++) pile.box(trimC, X(0.05), f * FLOOR, mid, 0.14, 0.16, w - 0.04);
    pile.box(trimC, X(0.06), b.h, mid, 0.24, 0.12, w);
    for (const e of [b.z0 - 0.12, b.z1 + 0.12]) pile.box(trimC, X(0.02), b.h / 2, e, 0.1, b.h, 0.2);
    for (const q of b.windows) {
      pile.box('#f1ead9', X(0.02), q.y + q.h / 2 + 0.05, q.z, 0.1, 0.1, q.w + 0.2);
      pile.box('#f1ead9', X(0.05), q.y - q.h / 2 - 0.05, q.z, 0.2, 0.1, q.w + 0.24);
      for (const e of [-1, 1]) pile.box('#f1ead9', X(0.02), q.y, q.z + e * (q.w / 2 + 0.05), 0.1, q.h, 0.1);
      pile.box(trimC, X(0.18), q.y + q.h / 2 + 0.2, q.z, 0.5, 0.07, q.w + 0.4);
    }
    for (const q of b.balconies) {
      pile.box('#5a4434', X(-0.02), q.y + 1.1, q.z, 0.1, 2, 0.9);
      pile.box(trimC, X(q.d / 2), q.y + 0.02, q.z, q.d, 0.12, q.w);
      pile.box('#23424a', X(q.d), q.y + q.h, q.z, 0.05, 0.05, q.w);
      for (let i = 0; i <= 12; i++) pile.box('#23424a', X(q.d), q.y + q.h / 2, q.z - q.w / 2 + q.w * i / 12, 0.025, q.h, 0.025);
      for (const e of [-1, 1]) pile.box('#23424a', X(q.d / 2), q.y + q.h, q.z + e * q.w / 2, q.d, 0.05, 0.04);
      if (r() < 0.75) for (let i = 0; i < 3; i++) pile.box(r.pick([...ART, '#f7f1e2']), X(q.d + 0.04), q.y + q.h - 0.33, q.z + (i - 1) * 0.55, 0.02, r.range(0.5, 0.75), 0.42); // washing
    }
    for (const q of b.shutters) {
      pile.box(q.open ? '#2b211c' : '#7d9099', X(-0.02), 1.15, q.z, 0.1, 2.3, q.w);
      if (!q.open) for (let i = 0; i < 11; i++) pile.box('#667982', X(0.04), 0.15 + i * 0.2, q.z, 0.03, 0.03, q.w);
      else for (let row = 0; row < 3; row++) {
        pile.box('#8a6239', X(0.08), 0.75 + row * 0.55, q.z, 0.16, 0.04, q.w - 0.1);
        for (let i = 0; i < 7; i++) pile.box(r.pick(ART), X(0.09), 0.9 + row * 0.55, q.z - q.w / 2 + 0.25 + i * (q.w - 0.4) / 7, 0.12, r.range(0.16, 0.32), 0.17);
      }
    }
    for (const q of b.doors) { pile.box('#17566b', X(0), 1.1, q.z, 0.12, 2.2, 1.3); pile.box('#f4c430', X(0.07), 1.1, q.z, 0.02, 1.8, 0.05); }
    if (b.sign) {
      const m = sign(b.sign, Math.min(w - 1, 5.4), 0.72, r.pick(['#0b6b4f', '#b3122f', '#173f8a', '#f4c430', '#7a1f6b']), '#fff8e0');
      if (m.material.map) m.position.set(X(0.16), 2.72, mid);
      m.rotation.y = -s * Math.PI / 2;
      scene.add(m);
    }
    // Roof: water tank, bare rods left for the next floor
    pile.rod('#1d1f22', s * (HALF + 1.6), b.h + 0.75, mid + r.range(-2, 2), 0.6, 1.3, 18);
    for (const e of [b.z0 - 0.4, b.z1 + 0.4]) for (let i = 0; i < 4; i++) pile.rod('#8b4a2b', s * (HALF + 0.3 + (i % 2) * 0.2), b.h + 0.45, e + (i > 1 ? 0.2 : 0), 0.015, 0.9, 5);
  }

  // The house that closes the street
  walls.box('#e2b48a', 0, 5, -57.5, 26, 10, 6);
  for (let i = -2; i <= 2; i++) for (let f = 0; f < 2; f++) pile.box('#35505c', i * 2.1, 5 + f * 2.7, -54.5, 1.1, 1.4, 0.1);
  const cup = sign('পাড়া কাপ', 7, 2, '#c2183c', '#ffd94a');
  cup.position.set(0, 2.4, -54.4);
  scene.add(cup);

  // Mosque dome and minaret behind the roofs
  pile.rod('#f3efe2', 5, 9, -78, 1.1, 26, 16); pile.add(new THREE.SphereGeometry(1.5, 18, 12), '#1d8a5b', 5, 22.6, -78);
  pile.add(new THREE.SphereGeometry(5, 24, 16), '#1d8a5b', -5, 14, -80); pile.rod('#f3efe2', -5, 7, -80, 5, 14, 24);

  // Poles and the famous tangle of wires
  const wire = new THREE.LineBasicMaterial({ color: '#1b1a1c' }), pts = [];
  const poles = [4, -11, -26, -41];
  for (const s of [-1, 1]) for (const z of poles) {
    pile.rod('#8a8578', s * (HALF - 0.12), 3.9, z, 0.09, 7.8);
    pile.box('#5c5247', s * (HALF - 0.3), 7.1, z, 1, 0.09, 0.09);
  }
  const cable = (a, b, sag) => { for (let i = 0; i < 14; i++) for (const k of [i / 14, (i + 1) / 14]) pts.push(new THREE.Vector3().lerpVectors(a, b, k).setY(a.y + (b.y - a.y) * k - sag * 4 * k * (1 - k))); };
  for (const s of [-1, 1]) for (let i = 0; i < poles.length - 1; i++) for (let j = 0; j < 7; j++) cable(new THREE.Vector3(s * (HALF - 0.2 - j * 0.09), 7.1 - (j % 3) * 0.2, poles[i]), new THREE.Vector3(s * (HALF - 0.2 - j * 0.09), 7.1 - (j % 3) * 0.2, poles[i + 1]), r.range(0.3, 1));
  for (const z of poles.slice(1)) for (let j = 0; j < 3; j++) cable(new THREE.Vector3(-HALF + 0.2, 7.1 - j * 0.2, z), new THREE.Vector3(HALF - 0.2, 7 - j * 0.15, z + r.range(-4, 4)), r.range(0.3, 0.9));
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), wire));

  // Strings of paper flags
  for (const z of [-7, -21, -31, -39]) for (let i = 0; i < 24; i++) {
    const k = (i + 0.5) / 24, g = new THREE.CylinderGeometry(0.17, 0.001, 0.32, 3, 1); g.scale(1, 1, 0.08);
    pile.add(g, ['#00754a', '#e11d38', '#ffd400'][i % 3], (k - 0.5) * 2 * HALF, 6.3 - 3.2 * k * (1 - k), z);
  }

  for (const o of OBSTACLES) {
    if (o.kind === 'rickshaw') rickshaw(pile, scene, art, o.x, o.z);
    if (o.kind === 'cng') cng(pile, o.x, o.z);
    if (o.kind === 'stall') { // tea stall
      const { x, z } = o;
      pile.box('#7b4a24', x, 0.5, z, 1.3, 1, 2.1); pile.box('#a86a35', x, 1.03, z, 1.5, 0.07, 2.3);
      for (const a of [-0.7, 0.7]) for (const c of [-1.05, 1.05]) pile.rod('#c49a5a', x + a, 1.15, z + c, 0.035, 2.3, 6);
      for (let i = 0; i < 6; i++) pile.box(i % 2 ? '#e11d38' : '#ffd94a', x, 2.32, z - 1 + i * 0.4, 1.75, 0.05, 0.4);
      pile.add(new THREE.SphereGeometry(0.17, 14, 10), '#b9bec2', x + 0.2, 1.24, z - 0.5); pile.rod('#b9bec2', x + 0.42, 1.28, z - 0.5, 0.025, 0.22, 6, 'x');
      for (let i = 0; i < 6; i++) pile.rod('#c46a2b', x + 0.5, 1.12, z + 0.05 + i * 0.13, 0.035, 0.1, 8);
      for (let i = 0; i < 3; i++) pile.rod(['#e6194b', '#ffd400', '#ff7a00'][i], x - 0.3, 1.2, z + i * 0.35, 0.1, 0.28, 12);
      for (let i = 0; i < 9; i++) { const g = new THREE.CapsuleGeometry(0.03, 0.13, 4, 6); g.rotateZ(0.5); pile.add(g, '#f5cf2e', x + 0.68 + (i % 3) * 0.05, 2 - Math.floor(i / 3) * 0.12, z + 0.95 + (i % 2) * 0.07); }
      pile.box('#8a5a2e', x + 0.1, 0.42, z + 2.2, 0.35, 0.06, 1.5); for (const c of [-0.6, 0.6]) pile.box('#6b4320', x + 0.1, 0.2, z + 2.2 + c, 0.3, 0.4, 0.06);
      const m = sign('গরম চা', 1.9, 0.42, '#00754a', '#ffe66b'); m.position.set(x + 0.9, 2.12, z); m.rotation.y = Math.PI / 2; scene.add(m);
    }
  }

  // Krishnachura trees in flower, standing behind the walls
  for (const [x, z] of [[-9.5, -2], [9.5, -27], [-10, -44]]) {
    pile.rod('#5b4232', x, 5, z, 0.25, 10);
    // Many small leaf clumps on a wide, flat crown, with the flowers mostly on top.
    for (let i = 0; i < 420; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 3.7, up = r();
      const g = new THREE.IcosahedronGeometry(r.range(0.16, 0.42), 0);
      g.rotateX(r() * 3); g.rotateY(r() * 3); g.scale(1.25, 0.6, 1.25);
      pile.add(g, r() < 0.2 + up * 0.6 ? r.pick(['#e8341c', '#f2541f', '#d9241a', '#ff6a2b']) : r.pick(['#3f7d35', '#569643', '#2f6b2e']), x + Math.cos(a) * d, 9.3 + (up * 2.6) * (1 - (d / 4.4) ** 2), z + Math.sin(a) * d);
    }
  }
  scene.add(pile.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })), walls.mesh(wallMat));

  // Glass that can break
  const glass = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.35 }), WINDOWS.length);
  const M = new THREE.Matrix4(), whole = new THREE.Color('#6fc4e0'), broken = new THREE.Color('#0d1214');
  WINDOWS.forEach((w, i) => glass.setMatrixAt(i, M.makeScale(1, w.h, w.w).setPosition(w.side * (HALF - 0.01), w.y, w.z)));
  const mend = () => { WINDOWS.forEach((_, i) => glass.setColorAt(i, whole)); glass.instanceColor.needsUpdate = true; };
  mend();
  scene.add(glass);

  // Stumps: bamboo at the batting end, a brick stack for the bowler
  const stumps = [-0.12, 0, 0.12].map(x => {
    const g = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.74, 10).translate(0, 0.37, 0), new THREE.MeshStandardMaterial({ color: '#dcb15f', roughness: 0.6 }));
    m.castShadow = true; g.add(m); g.position.set(x, 0, STUMPS_Z); scene.add(g);
    return g;
  });
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.14), new THREE.MeshStandardMaterial({ color: i % 2 ? '#a8432b' : '#bb5236' })); m.position.set(-0.75, 0.06 + i * 0.125, BOWL_Z + 0.4); m.castShadow = true; scene.add(m); }

  // Neighbours
  const crowd = [];
  const neighbour = (o, x, z, turn, how, y = 0) => { const p = new Person(o).at(x, z, turn); p.root.position.y = y; p.how = how; scene.add(p.root); crowd.push(p); return p; };
  neighbour({ shirt: '#f4efe2', lungi: '#2a5ca8', trim: '#e6194b', skin: '#7a4a30', hair: '#cfc9c0', beard: true }, -4.4, -14.9, Math.PI / 2, 'sit');
  neighbour({ shirt: '#ff7a00', lungi: '#7a1f6b', skin: '#8d5a3c' }, -4.4, -14.2, Math.PI / 2 + 0.3, 'sit');
  neighbour({ shirt: '#9ad0ec', trousers: '#3a3a44', skin: '#9c6644' }, -5, -20.2, Math.PI / 2, 'idle');
  neighbour({ shirt: '#d8c36a', lungi: '#0b6b4f', skin: '#74452c', cap: '#f7f4ea' }, 4.7, -22, -Math.PI / 2, 'idle');
  neighbour({ shirt: '#e6194b', trousers: '#29406b', skin: '#8d5a3c' }, 4.9, -8, -Math.PI / 2, 'idle');
  let aunty = null;
  const decks = BUILDINGS.flatMap(b => b.balconies.map(q => ({ ...q, side: b.side }))).filter(q => q.z < -3 && q.z > -36).slice(0, 6);
  decks.forEach((q, i) => {
    const p = neighbour(i % 2 ? { shirt: r.pick(ART), trousers: '#444', skin: '#8d5a3c' } : { shirt: '#ffd400', sari: r.pick(['#c2185b', '#00754a', '#7a1f6b']), trim: '#ffd400', skin: '#9c6644' }, q.side * (HALF - 0.3), q.z, -q.side * Math.PI / 2, 'idle', q.y + 0.08);
    if (!aunty && i % 2 === 0) aunty = p;
  });

  return {
    stumps, crowd, aunty, mend, sun,
    smash(w) { glass.setColorAt(WINDOWS.indexOf(w), broken); glass.instanceColor.needsUpdate = true; },
    update(dt, cheer) { for (const p of crowd) if (p.how === 'sit') p.sit(); else if (cheer) p.cheer(dt); else p.idle(dt); },
  };
}
