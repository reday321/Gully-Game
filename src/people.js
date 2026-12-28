// Jointed people built from simple shapes, posed by code. They face +z when turn is 0.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const DOWN = V(0, -1, 0);
const mats = new Map();
export const mat = color => {
  if (!mats.has(color)) mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  return mats.get(color);
};
const geos = new Map();
const geo = (key, make) => { if (!geos.has(key)) geos.set(key, make()); return geos.get(key); };
const mesh = (g, color, parent, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
};
const tube = (r1, r2, h) => geo(`t${r1},${r2},${h}`, () => new THREE.CylinderGeometry(r1, r2, h, 12).translate(0, -h / 2, 0));
const ball = r => geo(`s${r}`, () => new THREE.SphereGeometry(r, 16, 12));

function limb(parent, x, y, len1, len2, r, c1, c2) {
  const a = new THREE.Group(), b = new THREE.Group();
  a.position.set(x, y, 0);
  b.position.y = -len1;
  parent.add(a); a.add(b);
  mesh(tube(r, r * 0.85, len1), c1, a); mesh(ball(r), c1, a);
  mesh(tube(r * 0.82, r * 0.62, len2), c2, b); mesh(ball(r * 0.84), c2, b);
  return { a, b };
}

const ARM = 0.29, FORE = 0.29, HIP = 0.92;

export class Person {
  constructor({ shirt = '#0b6b4f', trim = '#f4c430', trousers = '#2b3350', skin = '#8d5a3c', hair = '#17110f', number = '', lungi, sari, cap, pads, beard } = {}) {
    this.root = new THREE.Group();
    this.hips = new THREE.Group();
    this.hips.position.y = HIP;
    this.root.add(this.hips);
    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    const body = mesh(geo('body', () => new THREE.CapsuleGeometry(0.17, 0.3, 6, 16).scale(1.12, 1, 0.72)), shirt, this.torso, 0, 0.27);
    body.name = 'body';
    mesh(geo('hem', () => new THREE.CylinderGeometry(0.185, 0.2, 0.16, 16).scale(1.05, 1, 0.75)), shirt, this.torso, 0, 0.02);
    mesh(geo('collar', () => new THREE.TorusGeometry(0.075, 0.022, 8, 16).rotateX(Math.PI / 2)), trim, this.torso, 0, 0.53);
    mesh(tube(0.052, 0.06, 0.14), skin, this.torso, 0, 0.64);

    this.head = new THREE.Group();
    this.head.position.y = 0.72;
    this.torso.add(this.head);
    mesh(geo('head', () => new THREE.SphereGeometry(0.115, 20, 16).scale(0.92, 1.15, 1)), skin, this.head);
    mesh(ball(0.02), skin, this.head, 0, -0.01, 0.115);
    for (const s of [-1, 1]) {
      mesh(ball(0.017), '#ffffff', this.head, s * 0.04, 0.02, 0.1);
      mesh(ball(0.0105), '#1a1210', this.head, s * 0.04, 0.02, 0.113);
      mesh(geo('brow', () => new THREE.BoxGeometry(0.045, 0.01, 0.012)), hair, this.head, s * 0.042, 0.052, 0.109);
      mesh(ball(0.024), skin, this.head, s * 0.106, 0, 0);
    }
    mesh(geo('mouth', () => new THREE.BoxGeometry(0.05, 0.01, 0.01)), '#6d2f28', this.head, 0, -0.062, 0.1);
    const top = geo('hair', () => new THREE.SphereGeometry(0.122, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.97, 1.14, 1.04).rotateX(-0.28));
    mesh(top, cap || hair, this.head, 0, 0.012, -0.006);
    if (cap) mesh(geo('peak', () => new THREE.CylinderGeometry(0.1, 0.1, 0.012, 20, 1, false, -Math.PI / 2, Math.PI).scale(0.9, 1, 1.1)), cap, this.head, 0, 0.055, 0.08);
    if (beard) mesh(geo('beard', () => new THREE.SphereGeometry(0.085, 14, 10).scale(1, 0.75, 0.7)), hair, this.head, 0, -0.085, 0.045);

    this.armL = limb(this.torso, 0.215, 0.46, ARM, FORE, 0.056, shirt, skin);
    this.armR = limb(this.torso, -0.215, 0.46, ARM, FORE, 0.056, shirt, skin);
    this.handL = mesh(ball(0.048), skin, this.armL.b, 0, -FORE, 0);
    this.handR = mesh(ball(0.048), skin, this.armR.b, 0, -FORE, 0);
    this.legL = limb(this.hips, 0.095, 0, 0.44, 0.42, 0.082, trousers, lungi || sari ? skin : trousers);
    this.legR = limb(this.hips, -0.095, 0, 0.44, 0.42, 0.082, trousers, lungi || sari ? skin : trousers);
    for (const l of [this.legL, this.legR]) {
      mesh(geo('shoe', () => new THREE.CapsuleGeometry(0.05, 0.13, 4, 10).rotateX(Math.PI / 2).scale(1, 0.75, 1)), pads ? '#f5f2e8' : '#3a2c28', l.b, 0, -0.44, 0.055);
      if (pads) mesh(geo('pad', () => new THREE.CapsuleGeometry(0.085, 0.36, 4, 12).scale(1, 1, 0.6)), '#f7f4ea', l.b, 0, -0.14, 0.045);
    }
    if (lungi || sari) {
      mesh(geo('skirt', () => new THREE.CylinderGeometry(0.185, 0.25, 0.78, 18).scale(1, 1, 0.8)), lungi || sari, this.hips, 0, -0.38);
      mesh(geo('band', () => new THREE.CylinderGeometry(0.247, 0.257, 0.07, 18).scale(1, 1, 0.8)), trim, this.hips, 0, -0.73);
    }
    if (sari) {
      const sash = mesh(geo('sash', () => new THREE.BoxGeometry(0.13, 0.62, 0.03)), sari, this.torso, 0.02, 0.27, 0.13);
      sash.rotation.z = -0.55;
      mesh(geo('bun', () => new THREE.SphereGeometry(0.06, 12, 10)), hair, this.head, 0, 0.02, -0.14);
    }
    if (number !== '') this.label(number, trim);
    this.t = Math.random() * 9;
  }

  label(number, color) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = color; g.font = '800 96px "Baloo Da 2"'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(number, 64, 72);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.25), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.9 }));
    m.position.set(0, 0.32, -0.129);
    m.rotation.y = Math.PI;
    this.torso.add(m);
  }

  at(x, z, turn) { this.root.position.set(x, 0, z); if (turn !== undefined) this.root.rotation.y = turn; return this; }
  face(x, z, k = 1) {
    const want = Math.atan2(x - this.root.position.x, z - this.root.position.z);
    let d = want - this.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.root.rotation.y += d * k;
  }

  // Joint angles. Negative swings a limb forwards.
  pose({ drop = 0, lean = 0, twist = 0, side = 0, aL = [0, 0.08, -0.15], aR = [0, -0.08, -0.15], lL = [0, 0], lR = [0, 0], nod = 0, spread = 0.03 }) {
    this.hips.position.y = HIP - drop;
    this.torso.rotation.set(lean, twist, side);
    this.head.rotation.set(nod - lean * 0.6, -twist * 0.6, 0);
    this.armL.a.rotation.set(aL[0], 0, aL[1]); this.armL.b.rotation.set(aL[2], 0, 0);
    this.armR.a.rotation.set(aR[0], 0, aR[1]); this.armR.b.rotation.set(aR[2], 0, 0);
    this.legL.a.rotation.set(lL[0], 0, spread); this.legL.b.rotation.set(lL[1], 0, 0);
    this.legR.a.rotation.set(lR[0], 0, -spread); this.legR.b.rotation.set(lR[1], 0, 0);
  }
  idle(dt) { this.t += dt; const b = Math.sin(this.t * 2) * 0.02; this.pose({ aL: [0.05 + b, 0.12, -0.25], aR: [0.05 - b, -0.12, -0.25], lean: b }); }
  ready(dt) { this.t += dt; const b = Math.sin(this.t * 3) * 0.015; this.pose({ drop: 0.13 + b, lean: 0.5, nod: -0.25, aL: [-0.75, 0.15, -0.5], aR: [-0.75, -0.15, -0.5], lL: [-0.62, 1.05], lR: [-0.62, 1.05], spread: 0.2 }); }
  run(dt, speed = 5) {
    this.t += dt * (3 + speed * 1.7);
    const s = Math.sin(this.t), c = Math.cos(this.t);
    this.pose({ drop: 0.05 - Math.abs(c) * 0.05, lean: 0.2, twist: s * 0.12, aL: [s * 0.95, 0.12, -1.35], aR: [-s * 0.95, -0.12, -1.35], lL: [-s * 0.85 - 0.12, 0.35 + Math.max(0, c) * 1.25], lR: [s * 0.85 - 0.12, 0.35 + Math.max(0, -c) * 1.25] });
  }
  cheer(dt) {
    this.t += dt * 9;
    const j = Math.abs(Math.sin(this.t));
    this.pose({ drop: 0.05 - j * 0.24, aL: [-2.75, 0.3, -0.25 + j * 0.2], aR: [-2.75, -0.3, -0.25 + j * 0.2], lL: [-0.3 * (1 - j), 0.6 * (1 - j)], lR: [-0.3 * (1 - j), 0.6 * (1 - j)] });
  }
  hold(dt) { this.t += dt; this.pose({ lean: 0.05, aL: [-0.95, -0.12, -1], aR: [-0.95, 0.12, -1] }); }
  sad(dt) { this.t += dt; this.pose({ lean: 0.25, nod: 0.45, aL: [-0.5, 0.6, -1.9], aR: [-0.5, -0.6, -1.9] }); }
  sit() { this.pose({ drop: 0.44, lean: 0.12, aL: [-0.7, 0.05, -0.8], aR: [-0.7, -0.05, -0.8], lL: [-1.5, 1.5], lR: [-1.5, 1.5], spread: 0.08 }); }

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

function makeBat() {
  const g = new THREE.Group();
  mesh(geo('blade', () => new THREE.BoxGeometry(0.108, 0.54, 0.042)), '#e8c98d', g, 0, -0.5);
  mesh(geo('spine', () => new THREE.BoxGeometry(0.05, 0.46, 0.03)), '#d9b471', g, 0, -0.52, -0.03);
  mesh(geo('stick', () => new THREE.BoxGeometry(0.112, 0.15, 0.045)), '#d7263d', g, 0, -0.36, 0.001);
  mesh(tube(0.019, 0.021, 0.3), '#0b6b4f', g, 0, 0.06);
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
    super({ ...o, pads: true });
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
    this.pose({ drop: 0.13 + s * 0.02, lean: 0.36 - s * 0.16, twist: -this.lift * 0.35 + s * 1.05, nod: 0.05, lL: [-0.4, 0.7], lR: [-0.35, 0.65], spread: 0.26 });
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
