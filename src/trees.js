import * as THREE from 'three';
import { rng } from './rng.js';

const LEAVES = ['#3f7d35', '#569643', '#2f6b2e'];

// Krishnachura and shade trees. Branches go into the pile. Leaves are small cut-out cards in pile.leaves,
// drawn with a material of their own (see leafMesh).
function tube(points, r0, r1, seg = 7) {
  const curve = new THREE.CatmullRomCurve3(points), n = 8, g = new THREE.TubeGeometry(curve, n, 1, seg), p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { // thinner towards the tip
    curve.getPointAt(i / n, c);
    for (let j = 0; j <= seg; j++) { const k = i * (seg + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r0 + (r1 - r0) * i / n).add(c); p.setXYZ(k, v.x, v.y, v.z); }
  }
  return g;
}
export function tree(pile, x, z, { flowers, wide = 3.7, top = 9.3, clumps = 420, size = 1, base = 0 } = {}) {
  const q = rng(Math.round(Math.abs(x * 71 + z * 13)) + 5), P = (a, b, c) => new THREE.Vector3(a, b, c);
  const leaves = pile.leaves ??= new pile.constructor(), color = new THREE.Color(), up = P(0, 0, 1), n = P(), dir = P(), turn = new THREE.Quaternion(), spin = new THREE.Quaternion();
  const BARK = '#6b5442', fork = base + top * 0.8, lean = q.range(-0.4, 0.4), tall = 2.6 * size;
  pile.add(tube([P(x, base, z), P(x + lean * 0.3, base + top * 0.4, z + 0.1), P(x + lean, clumps < 100 ? base + top + tall * 0.3 : fork, z)], 0.3 * size, 0.2 * size, 9), BARK);

  // Puffs of leaves on a wide, flat crown, each at the end of a branch
  const count = clumps < 100 ? 7 : 15, puffs = [];
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + q.range(-0.35, 0.35), d = Math.sqrt((i + 0.4) / count) * wide * 0.82, R = wide * q.range(0.27, 0.4);
    const c = P(x + lean + Math.cos(a) * d, base + top + tall * 0.62 * (1 - (d / wide) ** 2) + q.range(-0.3, 0.3) * size, z + Math.sin(a) * d);
    puffs.push({ c, R });
    if (clumps >= 100) pile.add(tube([P(x + lean, fork - 0.15, z), P(x + lean + Math.cos(a) * d * 0.45, fork + (c.y - fork) * 0.65, z + Math.sin(a) * d * 0.45), c], 0.11 * size, 0.025 * size, 5), BARK);
  }
  const cards = Math.round(clumps * 5), H = P(x, base + top - tall * 0.4, z);
  for (let i = 0; i < cards; i++) {
    const { c, R } = puffs[i % count], h = q.range(-0.55, 1), a = q() * 6.283, s = Math.sqrt(1 - h * h), deep = q.range(0.65, 1.05);
    dir.set(Math.cos(a) * s, h, Math.sin(a) * s);
    const at = P(c.x + dir.x * R * deep, c.y + dir.y * R * 0.52 * deep, c.z + dir.z * R * deep);
    const flower = flowers && h > -0.15 && q() < 0.5 + h * 0.45, w = (flower ? q.range(0.5, 0.85) : q.range(0.65, 1.05)) * Math.max(0.85, size * 0.8);
    const g = new THREE.PlaneGeometry(w, w), uv = g.attributes.uv;
    for (let k = 0; k < 4; k++) uv.setX(k, uv.getX(k) * 0.5 + (flower ? 0.5 : 0)); // left half leaves, right half flowers
    n.copy(dir).add(P(q.range(-0.7, 0.7), q.range(-0.4, 0.7), q.range(-0.7, 0.7))).normalize();
    g.applyQuaternion(turn.setFromUnitVectors(up, n).multiply(spin.setFromAxisAngle(up, q() * 6.283)));
    n.copy(at).sub(H).normalize().add(dir).setY(n.y + 0.7).normalize(); // lit as part of the round crown, not as a flat card
    for (let k = 0; k < 4; k++) g.attributes.normal.setXYZ(k, n.x, n.y, n.z);
    color.set(q.pick(flower ? flowers : LEAVES)).multiplyScalar((flower ? 1 : 0.8) + 0.5 * Math.max(0, h) + q.range(-0.08, 0.12)); // darker underneath
    leaves.add(g, color, at.x, at.y, at.z);
  }
}

const breeze = { value: 0 };
let leafMat = null;
export function leafMesh(leaves, near) {
  leafMat ??= (() => {
    const q = rng(5);
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 1024; c.height = 512;
    {
      const leaf = (x, y, a, l, w, tone) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${tone},${tone},${tone})`; g.beginPath(); g.ellipse(l / 2, 0, l / 2, w / 2, 0, 0, 7); g.fill(); g.restore(); };
      for (let i = 0; i < 26; i++) { // feathery sprays, each a stalk with small leaves on both sides
        const a = q() * 6.283, L = q.range(120, 190), ox = 256 + q.range(-75, 75), oy = 256 + q.range(-75, 75), tone = q.range(150, 235);
        for (let d = 6; d < L; d += 9) for (const s of [-1, 1]) { const px = ox + Math.cos(a) * d, py = oy + Math.sin(a) * d; if (Math.hypot(px - 256, py - 256) < 205) leaf(px, py, a + s * 1.1, 40 * (1 - d / L * 0.5), 11, Math.round(tone + q.range(-15, 20))); }
      }
      for (let i = 0; i < 46; i++) { // bunches of five-petalled flowers
        const a = q() * 6.283, d = Math.sqrt(q()) * 185, x = 768 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, t = q() * 6, tone = q.range(170, 255);
        for (let k = 0; k < 5; k++) leaf(x, y, t + k * 1.257, 48, 32, Math.round(tone - k * 6));
      }
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.85, alphaTest: 0.35, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      s.uniforms.breeze = breeze;
      s.vertexShader = 'uniform float breeze;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.x += sin(breeze * 1.3 + position.x * 0.6 + position.z * 0.4) * 0.07 + sin(breeze * 3.1 + position.y * 3.0 + position.z * 2.0) * 0.025;
        transformed.y += sin(breeze * 2.3 + position.x * 2.0) * 0.025;`);
      // both faces of a card take the light of the crown
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    };
    return m;
  })();
  const m = leaves.mesh(leafMat);
  m.castShadow = near;
  m.receiveShadow = false; // the shading under the crown is already in the colours
  m.onBeforeRender = () => { breeze.value = performance.now() / 1000; };
  return m;
}
