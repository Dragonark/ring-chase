// Themed track tiles, side scenery and obstacles for each stage.
// Everything is built from simple shapes, then "baked" into one or two meshes per piece
// (vertex colours, one material) so phones only draw a handful of objects.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TILE = 12;

// The claude.ai host can't serve .glb files, so the hosted build ships each model as a
// base64 text file (<name>.b64.txt) and decodes it here. build_dist.py flips HOSTED to true.
const HOSTED = false;
export async function loadGLB(loader, url) {
  if (!HOSTED) return loader.loadAsync(url);
  const res = await fetch(url.replace(/\.glb(\?.*)?$/, '.b64.txt'));
  if (!res.ok) throw new Error('Could not load ' + url);
  const bin = atob((await res.text()).trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return loader.parseAsync(bytes.buffer, '');
}
export const LANES = [-1.6, 0, 1.6];

const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  sph: new THREE.SphereGeometry(1, 12, 8),
  cone: new THREE.ConeGeometry(1, 1, 12),
  torus: new THREE.TorusGeometry(1, 0.28, 8, 18),
};
const SOLID = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

const R = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

// add a coloured primitive to a group
function add(g, geo, color, s, p, r = [0, 0, 0], glow = false) {
  const m = new THREE.Mesh(GEO[geo]);
  m.scale.set(...s); m.position.set(...p); m.rotation.set(...r);
  m.userData.color = color; m.userData.glow = glow;
  g.add(m);
  return m;
}

// merge every primitive in a group into one solid mesh + one glowing mesh
function bake(src) {
  src.updateMatrixWorld(true);
  const solid = [], glow = [], keep = [];
  src.traverse(o => {
    if (!o.isMesh) return;
    if (o.userData.keep) { keep.push(o); return; }
    let g = o.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const c = new THREE.Color(o.userData.color);
    const n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    (o.userData.glow ? glow : solid).push(g);
  });
  const out = new THREE.Group();
  if (solid.length) out.add(new THREE.Mesh(mergeGeometries(solid), SOLID));
  if (glow.length) out.add(new THREE.Mesh(mergeGeometries(glow), GLOW));
  for (const k of keep) {
    k.matrixWorld.decompose(k.position, k.quaternion, k.scale);
    out.add(k);
  }
  return out;
}

// painted sign with text (kept as its own mesh so the text stays sharp)
const signCache = new Map();
function sign(g, text, w, h, bg, fg, p, rotY = 0) {
  const key = text + bg + fg;
  let mat = signCache.get(key);
  if (!mat) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = Math.round(512 * h / w);
    const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `800 ${Math.round(c.height * 0.55)}px "Baloo 2", system-ui, sans-serif`;
    x.fillText(text, c.width / 2, c.height / 2 + 4, c.width * 0.92);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    signCache.set(key, mat);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(...p); m.rotation.y = rotY; m.userData.keep = true;
  g.add(m);
}

// sagging string of bulbs or flags across the track
function catenary(g, x0, x1, y, z, sag, n, colors, size = 0.07, glow = true, shape = 'sph') {
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t;
    const yy = y - sag * 4 * t * (1 - t);
    add(g, shape, colors[i % colors.length], [size, size * (shape === 'cone' ? 2 : 1), size], [x, yy, z], shape === 'cone' ? [Math.PI, 0, 0] : [0, 0, 0], glow);
  }
}

// little chibi guest / vendor figure (generic family member)
const OUTFITS = [0xd94f70, 0x3f7fd9, 0x2e9c6a, 0xe8a33d, 0x8a4fd9, 0xf27a54, 0x1f8a8a, 0xc23b4b];
const SKIN = [0xc98d69, 0xb57a58, 0xd9a07a, 0xa86b4b];
function figure(g, x, y, z, rotY = 0, scale = 1) {
  const f = new THREE.Group();
  add(f, 'cone', pick(OUTFITS), [0.26, 0.6, 0.26], [0, 0.3, 0]);
  add(f, 'sph', pick(SKIN), [0.22, 0.22, 0.22], [0, 0.78, 0]);
  add(f, 'sph', 0x1d1512, [0.235, 0.2, 0.235], [0, 0.86, 0.04]);
  f.position.set(x, y, z); f.rotation.y = rotY; f.scale.setScalar(scale);
  g.add(f);
}

function palm(g, x, z) {
  let px = x, lean = Math.sign(x) * R(0.05, 0.12);
  for (let i = 0; i < 6; i++) { add(g, 'cyl', 0x8a6a4a, [0.13 - i * 0.008, 0.9, 0.13 - i * 0.008], [px, 0.45 + i * 0.85, z]); px += lean; }
  const top = [px, 5.4, z];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    add(g, 'box', i % 2 ? 0x3f8f3a : 0x4fa84a, [0.28, 0.04, 1.9], [top[0] + Math.cos(a) * 0.8, top[1] - 0.25, top[2] + Math.sin(a) * 0.8], [0.45, -a + Math.PI / 2, 0]);
  }
  for (let i = 0; i < 3; i++) add(g, 'sph', 0x6b4a2a, [0.14, 0.16, 0.14], [top[0] + R(-0.15, 0.15), top[1] - 0.35, top[2] + R(-0.15, 0.15)]);
}

// ------------------------------------------------------------ stage tiles
const TILES = [
  // 1. Open-air auditorium at night: red carpet, gold pillars, chairs with guests, string lights
  () => {
    const g = new THREE.Group();
    add(g, 'box', 0x2a1622, [40, 0.2, TILE], [0, -0.1, 0]);
    add(g, 'box', 0x9c2a3b, [5.2, 0.04, TILE], [0, 0.01, 0]);
    for (const s of [-1, 1]) add(g, 'box', 0xd9a441, [0.12, 0.05, TILE], [s * 2.6, 0.02, 0]);
    for (const s of [-1, 1]) {
      add(g, 'cyl', 0xd9a441, [0.16, 3.6, 0.16], [s * 3.0, 1.8, 0]);
      add(g, 'sph', 0xffd27a, [0.22, 0.22, 0.22], [s * 3.0, 3.7, 0]);
      for (let i = 0; i < 14; i++) add(g, 'sph', i % 2 ? 0xf29a2e : 0xffc43d, [0.11, 0.11, 0.11], [s * 3.0 + Math.cos(i * 0.9) * 0.2, 0.4 + i * 0.22, Math.sin(i * 0.9) * 0.2]);
      // chairs, about half with guests
      for (const z of [-3.5, 2.5]) for (let i = 0; i < 4; i++) {
        const x = s * (3.9 + i * 0.95);
        add(g, 'box', 0xf3ece2, [0.6, 0.08, 0.6], [x, 0.45, z]);
        add(g, 'box', 0xf3ece2, [0.6, 0.6, 0.08], [x, 0.78, z + 0.28]);
        add(g, 'box', 0xd9a441, [0.62, 0.12, 0.09], [x, 0.85, z + 0.29]);
        for (const lx of [-0.25, 0.25]) for (const lz of [-0.25, 0.25]) add(g, 'box', 0xbfb6aa, [0.05, 0.45, 0.05], [x + lx, 0.22, z + lz]);
        if (Math.random() < 0.55) figure(g, x, 0.42, z, Math.PI, 0.95);
      }
      if (Math.random() < 0.5) {    // brass nilavilakku lamp
        const lx = s * 2.95, lz = 4.5;
        add(g, 'cyl', 0xc9962e, [0.22, 0.06, 0.22], [lx, 0.03, lz]);
        add(g, 'cyl', 0xc9962e, [0.05, 0.9, 0.05], [lx, 0.5, lz]);
        add(g, 'cyl', 0xc9962e, [0.18, 0.05, 0.18], [lx, 0.95, lz]);
        add(g, 'cone', 0xffb43a, [0.05, 0.14, 0.05], [lx, 1.06, lz], [0, 0, 0], true);
      }
    }
    catenary(g, -3.0, 3.0, 3.7, 0, 0.6, 12, [0xffe08a, 0xfff2c4]);
    return g;
  },
  // 2. Kerala street by day: asphalt, footpaths, colourful shops, palms, electric wires
  () => {
    const g = new THREE.Group();
    add(g, 'box', 0x8a8478, [40, 0.2, TILE], [0, -0.1, 0]);
    add(g, 'box', 0x4b4b55, [5.8, 0.05, TILE], [0, 0.0, 0]);
    for (const x of [-0.8, 0.8]) for (let z = -5; z < 6; z += 3) add(g, 'box', 0xf2f2f2, [0.08, 0.02, 1.2], [x, 0.04, z]);
    const wall = [0xf2c94c, 0x6fcf97, 0x56ccf2, 0xf2994a, 0xeb7b8a, 0xbb8bd9, 0xf5efe3];
    for (const s of [-1, 1]) {
      add(g, 'box', 0xb9b2a5, [1.4, 0.18, TILE], [s * 3.6, 0.09, 0]);
      add(g, 'box', 0x8f897c, [0.12, 0.2, TILE], [s * 2.95, 0.1, 0]);
      let z = -TILE / 2;
      while (z < TILE / 2 - 1) {
        const lz = Math.min(R(3.2, 5), TILE / 2 - z), h = R(3.2, 6.5), c = pick(wall), cz = z + lz / 2;
        add(g, 'box', c, [3, h, lz - 0.15], [s * 5.8, h / 2, cz]);
        for (let wy = 2.4; wy < h - 0.6; wy += 1.4) for (let wz = -lz / 2 + 0.8; wz < lz / 2 - 0.5; wz += 1.25) {
          add(g, 'box', 0x2d3e50, [0.06, 0.8, 0.6], [s * 4.28, wy, cz + wz]);
          add(g, 'box', 0xffffff, [0.07, 0.08, 0.7], [s * 4.27, wy - 0.42, cz + wz]);
        }
        const aw = pick([[0xd94f4f, 0xf5efe3], [0x2e86c1, 0xf5efe3], [0x27ae60, 0xf2c94c]]);
        for (let k = 0, az = -lz / 2 + 0.2; az < lz / 2 - 0.3; az += 0.5, k++) add(g, 'box', aw[k % 2], [1.1, 0.06, 0.5], [s * 3.85, 2.05, cz + az + 0.25], [0, 0, s * 0.3]);
        add(g, 'box', 0x3a2a20, [0.06, 1.6, Math.min(1.6, lz - 1)], [s * 4.28, 0.95, cz]);
        z += lz;
      }
      add(g, 'cyl', 0x6b6b6b, [0.08, 6.2, 0.08], [s * 3.3, 3.1, -4]);
      add(g, 'box', 0x6b6b6b, [0.9, 0.08, 0.08], [s * 3.3, 5.9, -4]);
      for (const wx of [-0.4, 0.4]) add(g, 'box', 0x222222, [0.02, 0.02, TILE], [s * 3.3 + wx, 5.85, 0]);
      if (Math.random() < 0.6) palm(g, s * 3.7, R(-1, 4));
    }
    return g;
  },
  // 3. Market at dusk: stalls with striped awnings, produce, garlands, lanterns, bunting
  () => {
    const g = new THREE.Group();
    add(g, 'box', 0x5e452e, [40, 0.2, TILE], [0, -0.1, 0]);
    add(g, 'box', 0x86643f, [5.4, 0.04, TILE], [0, 0.01, 0]);
    const produce = [0xd9382e, 0xf28c28, 0x5aa83a, 0xf2d04a, 0x8a3fa0];
    for (const s of [-1, 1]) {
      for (const z of [-3, 3]) {
        const x = s * 3.9;
        add(g, 'box', 0x7a4b2a, [1.6, 0.9, 2.6], [x, 0.45, z]);
        add(g, 'box', pick([0xd94f70, 0x2e86c1, 0xf2c94c, 0x27ae60]), [1.7, 0.08, 2.7], [x, 0.92, z]);
        const pc = pick(produce);
        for (let i = 0; i < 14; i++) add(g, 'sph', Math.random() < 0.8 ? pc : pick(produce), [0.16, 0.16, 0.16], [x + R(-0.6, 0.6), 1.05 + R(0, 0.18), z + R(-1.1, 1.1)]);
        for (const pz of [-1.25, 1.25]) for (const px of [-0.75, 0.75]) add(g, 'cyl', 0x5a3a20, [0.04, 2.4, 0.04], [x + px, 1.2, z + pz]);
        const stripes = pick([[0xd94f4f, 0xf5efe3], [0xf2a43a, 0xf5efe3], [0x2e86c1, 0xf2d04a]]);
        for (let k = 0; k < 6; k++) add(g, 'box', stripes[k % 2], [1.9, 0.06, 0.46], [x - s * 0.1, 2.45, z - 1.15 + k * 0.46], [0, 0, s * 0.22]);
        for (let k = 0; k < 4; k++) for (let j = 0; j < 5; j++) add(g, 'sph', j % 2 ? 0xffc43d : 0xf2792e, [0.07, 0.07, 0.07], [x - s * 0.95, 2.2 - j * 0.15, z - 1 + k * 0.66]);
        add(g, 'sph', 0xffb347, [0.14, 0.18, 0.14], [x - s * 0.95, 1.85, z], [0, 0, 0], true);
      }
      add(g, 'box', pick([0xc0603a, 0xd9a05a, 0xa8543a]), [3, R(3, 4.5), TILE - 0.3], [s * 7.2, 1.8, 0]);
      for (let i = 0; i < 3; i++) figure(g, s * R(5.2, 5.8), 0, R(-5, 5), s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.05);
    }
    catenary(g, -3.2, 3.2, 3.3, -2, 0.5, 14, [0xd94f4f, 0xf2c94c, 0x2e86c1, 0x27ae60], 0.07, false, 'cone');
    catenary(g, -3.2, 3.2, 3.5, 3, 0.4, 8, [0xffb347], 0.09);
    return g;
  },
  // 4. Railway station: ballast and rails in every lane, platform with canopy and signs, overhead wires
  () => {
    const g = new THREE.Group();
    add(g, 'box', 0x6b6258, [40, 0.2, TILE], [0, -0.1, 0]);
    for (const lx of [-1.6, 0, 1.6]) {
      for (let z = -TILE / 2 + 0.4; z < TILE / 2; z += 0.8) add(g, 'box', 0x5a3e2b, [1.35, 0.06, 0.22], [lx, 0.03, z]);
      for (const rx of [-0.45, 0.45]) add(g, 'box', 0xa9b1ba, [0.07, 0.1, TILE], [lx + rx, 0.09, 0]);
    }
    // platform (left)
    add(g, 'box', 0xb8aea0, [6, 0.9, TILE], [-6.0, 0.45, 0]);
    add(g, 'box', 0xf2d04a, [0.25, 0.02, TILE], [-3.15, 0.91, 0]);
    for (const px of [-4.3, -7.8]) add(g, 'cyl', 0x2f5d8a, [0.14, 3.8, 0.14], [px, 2.8, 0]);
    add(g, 'box', 0x7f93a8, [7.2, 0.18, TILE], [-6.0, 4.75, 0]);
    add(g, 'box', 0xb84040, [7.3, 0.25, 0.1], [-6.0, 4.6, TILE / 2 - 0.05]);
    add(g, 'box', 0x2f5d8a, [1.4, 0.1, 0.4], [-5.2, 0.45 + 0.45, 3.5]);
    add(g, 'box', 0x2f5d8a, [1.4, 0.5, 0.08], [-5.2, 1.25, 3.7]);
    for (let i = 0; i < 2; i++) figure(g, R(-7.5, -4.5), 0.9, R(-5, 2), Math.PI / 2, 1.05);
    sign(g, Math.random() < 0.5 ? 'PLATFORM 1' : 'ERNAKULAM JN', 2.6, 0.55, '#f2d04a', '#1d1d1d', [-4.6, 3.7, -1]);
    // right side: next track and a boundary wall with posters
    add(g, 'box', 0xc9b79c, [0.4, 2.4, TILE], [6.5, 1.2, 0]);
    for (const pz of [-3, 2]) add(g, 'box', pick([0xd94f70, 0x2e86c1, 0x27ae60, 0xf2994a]), [0.05, 1.1, 1.6], [6.28, 1.4, pz]);
    for (const rx of [3.9, 4.8]) add(g, 'box', 0xa9b1ba, [0.07, 0.1, TILE], [rx, 0.09, 0]);
    // catenary masts and wires
    for (const s of [-1, 1]) add(g, 'cyl', 0x5a6470, [0.1, 5.6, 0.1], [s * 3.0, 2.8, -4]);
    add(g, 'box', 0x5a6470, [6.2, 0.12, 0.12], [0, 5.5, -4]);
    for (const lx of [-1.6, 0, 1.6]) add(g, 'box', 0x222222, [0.02, 0.02, TILE], [lx, 5.2, 0]);
    return g;
  },
  // 5. Rooftops at night: concrete roof, parapets, lower roofs with tanks, lit windows, fairy lights
  () => {
    const g = new THREE.Group();
    add(g, 'box', 0x8a7f78, [6.2, 0.4, TILE], [0, -0.2, 0]);
    add(g, 'box', 0x6c625c, [6.2, 30, TILE], [0, -15.4, 0]);
    for (let z = -TILE / 2; z < TILE / 2; z += 3) add(g, 'box', 0x6f655f, [6.2, 0.02, 0.05], [0, 0.01, z]);
    for (const s of [-1, 1]) {
      add(g, 'box', 0x9c918a, [0.25, 0.45, TILE], [s * 2.98, 0.22, 0]);
      // a lower neighbouring roof
      const top = R(-3.5, -0.8), w = R(4, 6), x = s * (3.6 + w / 2);
      add(g, 'box', pick([0x5a5f7a, 0x6b5a6a, 0x4f6a6a, 0x7a6a5a]), [w, 30, TILE - R(0.5, 2)], [x, top - 15, 0]);
      for (let wy = top - 1.5; wy > top - 9; wy -= 1.6) for (let wz = -4.5; wz < 5; wz += 1.5)
        if (Math.random() < 0.5) add(g, 'box', Math.random() < 0.7 ? 0xffd27a : 0x9fd8ff, [0.05, 0.6, 0.5], [s * 3.58, wy, wz], [0, 0, 0], true);
      if (Math.random() < 0.7) { add(g, 'cyl', 0x1d1d1d, [0.55, 1.1, 0.55], [x, top + 0.55, R(-3, 3)]); }
      if (Math.random() < 0.5) { const ax = x + R(-1, 1); add(g, 'cyl', 0x9a9a9a, [0.03, 2.2, 0.03], [ax, top + 1.1, 2]); for (let k = 0; k < 3; k++) add(g, 'box', 0x9a9a9a, [0.9 - k * 0.2, 0.03, 0.03], [ax, top + 1.4 + k * 0.35, 2]); }
      const lights = [0xff6b8a, 0xffd27a, 0x8fd8ff, 0xa8ff8a];
      for (let i = 0; i < 12; i++) add(g, 'sph', lights[i % 4], [0.06, 0.06, 0.06], [s * 2.98, 0.55 + Math.abs(Math.sin(i * 0.8)) * 0.15, -TILE / 2 + i * 1.0], [0, 0, 0], true);
      // far city block
      const fx = s * R(14, 26), fh = R(8, 22);
      add(g, 'box', 0x23284a, [R(4, 8), fh, R(4, 9)], [fx, fh / 2 - 12, R(-3, 3)]);
      for (let i = 0; i < 10; i++) add(g, 'box', 0xffd27a, [0.3, 0.3, 0.05], [fx + R(-1.5, 1.5), R(-11, fh - 13), 4.6], [0, 0, 0], true);
    }
    catenary(g, -2.95, 2.95, 2.9, 1, 0.5, 12, [0xff6b8a, 0xffd27a, 0x8fd8ff, 0xa8ff8a], 0.07);
    return g;
  },
];

// ------------------------------------------------------------ real 3D props (supplied models)
// Each stage can list GLB props. When they are loaded they replace the code-built shapes.
const PROP_DIR = 'models/props/';
const PROP_FILES = {
  0: ['pillar', 'chair', 'table', 'nilavilakku', 'aunty', 'uncle', 'grandma', 'kid', 'photographer', 'waiter',
      'gift_box', 'flower_pot', 'garland_arch', 'entrance_arch', 'back_seat', 'ring_plate'],
  1: ['autorickshaw', 'bus', 'bus_stop', 'car_block', 'coconut_pile', 'cow', 'electric_pole', 'palm_tree',
      'shop_1', 'shop_3', 'shop_4', 'small_shop', 'street_lamp', 'tea_shop'],
  shared: ['coin', 'ring', 'scooter', 'banana_peel'],
};
const STAGE_DIR = { 0: 'auditorium', 1: 'streets', shared: 'shared' };
export const PROP_KEYS = Object.keys(PROP_FILES);
export const propCount = () => PROP_KEYS.reduce((n, k) => n + PROP_FILES[k].length, 0);
const PROPS = {};
export const hasProps = stage => !!(PROP_FILES[stage] && PROP_FILES[stage].every(n => PROPS[n]));
export async function loadStageProps(loader, stage, onEach) {
  const list = PROP_FILES[stage] || [];
  await Promise.all(list.map(n => loadGLB(loader, `${PROP_DIR}${STAGE_DIR[stage]}/${n}.glb?v=1`).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.material.side = THREE.FrontSide; } });
    PROPS[n] = g.scene; onEach && onEach();
  })));
}
export function getProp(name) { return PROPS[name] ? PROPS[name].clone() : null; }
function place(g, name, x, y, z, rotY = 0, s = 1) {
  const m = PROPS[name].clone();
  m.position.set(x, y, z); m.rotation.y = rotY; m.scale.multiplyScalar(s);
  g.add(m); return m;
}

// Auditorium with the supplied models: aisle of chairs facing the stage behind the runner,
// decorated pillars, guests standing about, tables, lamps and a flower gate every few tiles.
function auditoriumTile(withGate) {
  const base = new THREE.Group();
  add(base, 'box', 0x2a1622, [40, 0.2, TILE], [0, -0.1, 0]);
  add(base, 'box', 0x9c2a3b, [5.2, 0.04, TILE], [0, 0.01, 0]);
  for (const s of [-1, 1]) add(base, 'box', 0xd9a441, [0.12, 0.05, TILE], [s * 2.6, 0.02, 0]);
  if (!withGate) catenary(base, -3.0, 3.0, 3.7, 0, 0.6, 12, [0xffe08a, 0xfff2c4]);
  const g = bake(base);
  const guests = ['aunty', 'uncle', 'grandma', 'kid'];
  for (const s of [-1, 1]) {
    place(g, 'pillar', s * 3.05, 0, 0, 0, 0.9);
    for (const z of [-3.6, 2.4]) for (let i = 0; i < 3; i++) {
      const x = s * (3.9 + i * 0.85);
      if (Math.random() < 0.35) place(g, pick(guests), x, 0, z, -s * R(0.2, 0.7));        // guest standing by their chair, turned toward the aisle
      else place(g, 'chair', x, 0, z, 0);                                                  // chairs face the stage (behind the runner)
    }
    if (Math.random() < 0.5) place(g, 'nilavilakku', s * 2.85, 0, 4.6);
    if (Math.random() < 0.4) place(g, 'table', s * 7.3, 0, R(-3, 3));
    if (Math.random() < 0.25) place(g, 'photographer', s * 5.2, 0, 5.2, -s * 0.9);
  }
  if (withGate) place(g, 'entrance_arch', 0, 0, -1, 0, 1.05);
  return g;
}

// Kerala street with the supplied models: tiled-roof shops and a tea stall facing the road,
// palms, street lamps and electric poles along the footpath, a bus stop now and then.
// [name, length along the road, depth away from the road] after turning to face the road
const STREET_BUILDINGS = [['shop_1', 4.62, 5.05], ['shop_3', 2.67, 2.31], ['shop_4', 5.27, 4.53], ['small_shop', 3.27, 3.3], ['tea_shop', 3.39, 2.69], ['bus_stop', 3.52, 2.35]];
function streetTile() {
  const base = new THREE.Group();
  add(base, 'box', 0x8a8478, [60, 0.2, TILE], [0, -0.1, 0]);
  add(base, 'box', 0x4b4b55, [5.8, 0.05, TILE], [0, 0.0, 0]);
  for (const x of [-0.8, 0.8]) for (let z = -5; z < 6; z += 3) add(base, 'box', 0xf2f2f2, [0.08, 0.02, 1.2], [x, 0.04, z]);
  for (const s of [-1, 1]) {
    add(base, 'box', 0xc9c1b2, [1.5, 0.18, TILE], [s * 3.65, 0.09, 0]);
    add(base, 'box', 0x8f897c, [0.12, 0.2, TILE], [s * 2.95, 0.1, 0]);
    add(base, 'box', 0xb7ad99, [14, 0.12, TILE], [s * 11.4, 0.06, 0]);
    for (const wx of [-1.2, 1.2]) add(base, 'box', 0x222222, [0.025, 0.025, TILE], [s * 3.5 + wx * 0.5, 6.05, 0]);   // overhead wires
  }
  const g = bake(base);
  for (const s of [-1, 1]) {
    // one or two buildings per side, front turned to face the road
    let z = -TILE / 2 + 0.2;
    while (z < TILE / 2 - 2) {
      const [n, len, dep] = pick(STREET_BUILDINGS);
      if (z + len > TILE / 2 + 1.5) break;
      place(g, n, s * (4.5 + dep / 2), 0, z + len / 2, -s * Math.PI / 2);
      z += len + R(0.3, 1.2);
    }
    if (Math.random() < 0.7) place(g, 'palm_tree', s * 3.9, 0.18, R(-4, 4), R(0, Math.PI * 2), R(0.85, 1.05));
    place(g, 'electric_pole', s * 3.5, 0.18, -4.5, s > 0 ? Math.PI : 0, 0.95);
    if (Math.random() < 0.6) place(g, 'street_lamp', s * 3.3, 0.18, 2.5, s > 0 ? Math.PI : 0, 0.9);
  }
  return g;
}

// a few baked variants per stage, reused by cloning (shared geometry)
const tileCache = new Map();
let tileCount = 0;
export function makeTile(stage) {
  tileCount++;
  if (stage === 1 && hasProps(1)) {
    if (!tileCache.has('p1')) tileCache.set('p1', Array.from({ length: 6 }, streetTile));
    return pick(tileCache.get('p1')).clone();
  }
  if (stage === 0 && hasProps(0)) {
    if (!tileCache.has('p0')) tileCache.set('p0', [...Array.from({ length: 4 }, () => auditoriumTile(false)), auditoriumTile(true)]);
    const v = tileCache.get('p0');
    return (tileCount % 4 === 0 ? v[4] : v[Math.floor(Math.random() * 4)]).clone();
  }
  if (!tileCache.has(stage)) tileCache.set(stage, Array.from({ length: 4 }, () => bake(TILES[stage]())));
  return pick(tileCache.get(stage)).clone();
}

// ------------------------------------------------------------ obstacles
// low = jump over (top <= 0.65), high = slide under (bottom >= 0.98), block = dodge
const OBS = {
  low: [
    // auditorium: wrapped gift boxes / marigold pot
    [() => { const g = new THREE.Group(); add(g, 'box', 0xe8768f, [0.9, 0.5, 0.6], [0, 0.25, 0]); add(g, 'box', 0xf4c25b, [0.12, 0.52, 0.62], [0, 0.25, 0]); add(g, 'box', 0xf4c25b, [0.92, 0.52, 0.12], [0, 0.25, 0]); add(g, 'torus', 0xf4c25b, [0.1, 0.1, 0.1], [-0.08, 0.56, 0], [0, 0.6, 0]); add(g, 'torus', 0xf4c25b, [0.1, 0.1, 0.1], [0.08, 0.56, 0], [0, -0.6, 0]); return g; },
     () => { const g = new THREE.Group(); add(g, 'cyl', 0xb8643a, [0.4, 0.42, 0.4], [0, 0.21, 0]); add(g, 'cyl', 0x8f4a2a, [0.44, 0.06, 0.44], [0, 0.42, 0]); add(g, 'sph', 0x3f8f3a, [0.38, 0.18, 0.38], [0, 0.5, 0]); for (let i = 0; i < 7; i++) add(g, 'sph', i % 2 ? 0xffc43d : 0xf2792e, [0.09, 0.09, 0.09], [Math.cos(i) * 0.24, 0.58, Math.sin(i) * 0.24]); return g; }],
    // street: parked bicycle / coconut pile
    [() => { const g = new THREE.Group(); for (const x of [-0.38, 0.38]) add(g, 'torus', 0x222222, [0.24, 0.24, 0.24], [x, 0.26, 0], [0, Math.PI / 2, 0]); add(g, 'box', 0x2e86c1, [0.78, 0.05, 0.05], [0, 0.42, 0], [0, 0, 0.15]); add(g, 'box', 0x2e86c1, [0.05, 0.36, 0.05], [0.08, 0.36, 0]); add(g, 'box', 0x1d1d1d, [0.2, 0.05, 0.12], [0.08, 0.56, 0]); add(g, 'box', 0x9a9a9a, [0.05, 0.05, 0.44], [-0.34, 0.6, 0]); g.rotation.y = Math.PI / 2; const o = new THREE.Group(); o.add(g); return o; },
     () => { const g = new THREE.Group(); for (let i = 0; i < 9; i++) add(g, 'sph', i % 3 ? 0x6b4a2a : 0x4f8a3a, [0.2, 0.2, 0.2], [R(-0.45, 0.45), 0.18 + (i > 5 ? 0.25 : 0), R(-0.25, 0.25)]); return g; }],
    // market: rice sacks / banana crate
    [() => { const g = new THREE.Group(); for (const x of [-0.32, 0.32]) { add(g, 'sph', 0xd8c08a, [0.3, 0.3, 0.26], [x, 0.28, 0]); add(g, 'cyl', 0xb59c64, [0.1, 0.1, 0.1], [x, 0.58, 0]); } add(g, 'sph', 0xd8c08a, [0.28, 0.18, 0.24], [0, 0.52, 0]); return g; },
     () => { const g = new THREE.Group(); add(g, 'box', 0x8a5a2b, [0.95, 0.35, 0.6], [0, 0.17, 0]); for (let i = 0; i < 6; i++) add(g, 'cyl', 0xf2d04a, [0.05, 0.32, 0.05], [-0.35 + i * 0.14, 0.45, 0], [0, 0, 0.5]); return g; }],
    // railway: luggage trolley with suitcases
    [() => { const g = new THREE.Group(); add(g, 'box', 0x5a6470, [1.0, 0.06, 0.6], [0, 0.18, 0]); for (const x of [-0.4, 0.4]) add(g, 'cyl', 0x222222, [0.08, 0.06, 0.08], [x, 0.08, 0], [Math.PI / 2, 0, 0]); add(g, 'box', 0x8a3a2a, [0.5, 0.3, 0.4], [-0.2, 0.36, 0]); add(g, 'box', 0x2e86c1, [0.4, 0.22, 0.36], [0.25, 0.32, 0]); add(g, 'box', 0x5a6470, [0.05, 0.45, 0.6], [0.5, 0.4, 0]); return g; }],
    // rooftop: AC unit / low brick wall
    [() => { const g = new THREE.Group(); add(g, 'box', 0xdcdcdc, [0.9, 0.55, 0.5], [0, 0.28, 0]); add(g, 'cyl', 0x7a7a7a, [0.18, 0.02, 0.18], [0.15, 0.3, -0.26], [Math.PI / 2, 0, 0]); return g; },
     () => { const g = new THREE.Group(); add(g, 'box', 0xa8543a, [1.2, 0.5, 0.3], [0, 0.25, 0]); add(g, 'box', 0x9c918a, [1.25, 0.06, 0.34], [0, 0.52, 0]); return g; }],
  ],
  high: [
    // marigold garland arch
    [() => { const g = new THREE.Group(); for (const s of [-1, 1]) { add(g, 'cyl', 0xd9a441, [0.05, 1.75, 0.05], [s * 0.72, 0.87, 0]); add(g, 'sph', 0xffd27a, [0.08, 0.08, 0.08], [s * 0.72, 1.78, 0]); } add(g, 'box', 0xc23b4b, [1.5, 0.35, 0.08], [0, 1.45, 0]); for (let i = 0; i <= 12; i++) { const t = i / 12; add(g, 'sph', i % 2 ? 0xffc43d : 0xf2792e, [0.08, 0.08, 0.08], [-0.7 + 1.4 * t, 1.18 - 0.12 * 4 * t * (1 - t), 0.05]); } return g; }],
    // shop banner
    [() => { const g = new THREE.Group(); for (const s of [-1, 1]) add(g, 'cyl', 0x555555, [0.05, 1.8, 0.05], [s * 0.72, 0.9, 0]); sign(g, pick(['CHAI', 'SALE!', 'TEXTILES', 'BAKERY']), 1.5, 0.55, pick(['#c23b4b', '#2e86c1', '#27ae60']), '#fff6ea', [0, 1.35, 0.03]); add(g, 'box', 0x333333, [1.52, 0.57, 0.04], [0, 1.35, 0]); return g; }],
    // saree clothesline
    [() => { const g = new THREE.Group(); for (const s of [-1, 1]) add(g, 'cyl', 0x5a3a20, [0.05, 1.9, 0.05], [s * 0.75, 0.95, 0]); add(g, 'box', 0x333333, [1.5, 0.02, 0.02], [0, 1.85, 0]); const c = [0xe0457b, 0xf2c94c, 0x2e9c6a, 0x8a4fd9]; for (let i = 0; i < 4; i++) add(g, 'box', c[i], [0.34, 0.8, 0.03], [-0.54 + i * 0.36, 1.43, 0]); return g; }],
    // station sign bar
    [() => { const g = new THREE.Group(); for (const s of [-1, 1]) add(g, 'cyl', 0x2f5d8a, [0.06, 1.8, 0.06], [s * 0.72, 0.9, 0]); add(g, 'box', 0x1d1d1d, [1.52, 0.5, 0.05], [0, 1.35, 0]); sign(g, 'STOP', 1.4, 0.42, '#f2d04a', '#1d1d1d', [0, 1.35, 0.04]); return g; }],
    // rooftop clothesline
    [() => { const g = new THREE.Group(); for (const s of [-1, 1]) add(g, 'cyl', 0x9a9a9a, [0.04, 1.9, 0.04], [s * 0.75, 0.95, 0]); add(g, 'box', 0xdddddd, [1.5, 0.02, 0.02], [0, 1.85, 0]); const c = [0xffffff, 0x56ccf2, 0xf2994a, 0xeb7b8a]; for (let i = 0; i < 4; i++) add(g, 'box', c[i], [0.3, 0.55 + (i % 2) * 0.15, 0.03], [-0.54 + i * 0.36, 1.5 - (i % 2) * 0.07, 0]); return g; }],
  ],
  block: [
    // waiter carrying a tray
    [() => { const g = new THREE.Group(); add(g, 'cone', 0xf5f0e6, [0.36, 1.0, 0.36], [0, 0.5, 0]); add(g, 'box', 0x1d1d1d, [0.14, 0.18, 0.05], [0, 0.88, -0.2]); add(g, 'sph', 0xc98d69, [0.3, 0.3, 0.3], [0, 1.3, 0]); add(g, 'sph', 0x1d1512, [0.31, 0.24, 0.31], [0, 1.42, 0.05]); add(g, 'cyl', 0xd9d9d9, [0.36, 0.03, 0.36], [0.32, 1.05, 0]); for (let i = 0; i < 3; i++) add(g, 'cyl', 0xffd27a, [0.05, 0.16, 0.05], [0.22 + i * 0.1, 1.14, 0.05], [0, 0, 0], true); return g; },
     () => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) add(g, 'cyl', 0x333333, [0.03, 1.4, 0.03], [Math.cos(i * 2.1) * 0.25, 0.7, Math.sin(i * 2.1) * 0.25], [Math.sin(i * 2.1) * 0.18, 0, -Math.cos(i * 2.1) * 0.18]); add(g, 'box', 0x1d1d1d, [0.45, 0.32, 0.3], [0, 1.5, 0]); add(g, 'cyl', 0x444444, [0.11, 0.2, 0.11], [0, 1.5, 0.22], [Math.PI / 2, 0, 0]); add(g, 'box', 0xf5f0e6, [0.8, 0.8, 0.04], [0, 1.0, -0.4]); return g; }],
    // autorickshaw / cow
    [() => { const g = new THREE.Group(); add(g, 'box', 0x2c9c4a, [1.15, 0.6, 1.9], [0, 0.6, 0]); add(g, 'box', 0xf2d04a, [1.16, 0.35, 1.91], [0, 0.45, 0]); add(g, 'box', 0x1d1d1d, [1.2, 0.1, 1.95], [0, 1.7, 0]); for (const s of [-1, 1]) add(g, 'cyl', 0x1d1d1d, [0.04, 0.8, 0.04], [s * 0.55, 1.3, 0.85]); add(g, 'box', 0x1d1d1d, [1.1, 0.8, 0.06], [0, 1.3, -0.9]); add(g, 'box', 0x9fd8ff, [0.9, 0.45, 0.04], [0, 1.25, 0.95]); add(g, 'sph', 0xfff2c4, [0.1, 0.1, 0.05], [0, 0.8, 1.0], [0, 0, 0], true); for (const [x, z] of [[-0.55, -0.6], [0.55, -0.6], [0, 0.8]]) add(g, 'cyl', 0x111111, [0.22, 0.15, 0.22], [x, 0.22, z], [0, 0, Math.PI / 2]); return g; },
     () => { const g = new THREE.Group(); add(g, 'box', 0xf3ece2, [0.7, 0.65, 1.5], [0, 0.85, 0]); for (const x of [-0.25, 0.25]) for (const z of [-0.55, 0.55]) add(g, 'cyl', 0xe8e0d2, [0.08, 0.6, 0.08], [x, 0.3, z]); add(g, 'box', 0xf3ece2, [0.45, 0.45, 0.55], [0, 1.15, 0.9]); add(g, 'box', 0xd9a0a0, [0.35, 0.2, 0.1], [0, 1.0, 1.2]); for (const s of [-1, 1]) add(g, 'cone', 0xd8c08a, [0.05, 0.25, 0.05], [s * 0.18, 1.48, 0.95], [0, 0, -s * 0.5]); add(g, 'sph', 0x6b4a2a, [0.15, 0.15, 0.15], [0.2, 1.05, -0.2]); return g; }],
    // handcart full of fruit
    [() => { const g = new THREE.Group(); add(g, 'box', 0x8a5a2b, [1.15, 0.2, 1.6], [0, 0.75, 0]); for (const s of [-1, 1]) add(g, 'box', 0x6b4220, [0.06, 0.3, 1.6], [s * 0.57, 0.95, 0]); for (const s of [-1, 1]) add(g, 'torus', 0x5a3a20, [0.4, 0.4, 0.4], [s * 0.62, 0.42, 0], [0, Math.PI / 2, 0]); const c = [0xd9382e, 0xf28c28, 0x5aa83a, 0xf2d04a]; for (let i = 0; i < 18; i++) add(g, 'sph', c[i % 4], [0.15, 0.15, 0.15], [R(-0.45, 0.45), 1.0 + R(0, 0.25), R(-0.65, 0.65)]); add(g, 'cyl', 0xf2f2f2, [0.03, 1.5, 0.03], [0.4, 1.6, -0.6]); add(g, 'cone', 0xc23b4b, [0.7, 0.35, 0.7], [0.4, 2.4, -0.6]); return g; }],
    // train coach (long)
    [() => { const g = new THREE.Group(); add(g, 'box', 0x2f5d8a, [1.4, 1.9, 5.5], [0, 1.15, 0]); add(g, 'box', 0xe8e2d0, [1.42, 0.25, 5.52], [0, 1.55, 0]); add(g, 'box', 0x8a9bb0, [1.3, 0.12, 5.4], [0, 2.15, 0]); for (let z = -2.3; z <= 2.3; z += 0.9) for (const s of [-1, 1]) add(g, 'box', 0x1d2a3a, [0.03, 0.45, 0.5], [s * 0.71, 1.25, z]); add(g, 'box', 0x1d2a3a, [0.9, 0.55, 0.03], [0, 1.4, 2.76]); add(g, 'sph', 0xfff2c4, [0.12, 0.12, 0.05], [0, 0.75, 2.77], [0, 0, 0], true); add(g, 'box', 0xf2d04a, [1.42, 0.15, 0.04], [0, 0.45, 2.76]); for (const z of [-2, 2]) add(g, 'box', 0x222222, [1.2, 0.3, 0.8], [0, 0.2, z]); return g; }],
    // rooftop water tank / chimney stack
    [() => { const g = new THREE.Group(); add(g, 'box', 0x8a8a8a, [1.0, 0.5, 1.0], [0, 0.25, 0]); add(g, 'cyl', 0x1d1d1d, [0.55, 1.3, 0.55], [0, 1.15, 0]); for (let y = 0.7; y < 1.8; y += 0.3) add(g, 'cyl', 0x2a2a2a, [0.57, 0.04, 0.57], [0, y, 0]); add(g, 'cyl', 0x1d1d1d, [0.2, 0.12, 0.2], [0, 1.86, 0]); return g; },
     () => { const g = new THREE.Group(); add(g, 'box', 0xa8543a, [0.9, 1.9, 0.9], [0, 0.95, 0]); add(g, 'box', 0x9c918a, [1.0, 0.12, 1.0], [0, 1.95, 0]); add(g, 'cyl', 0x555555, [0.15, 0.35, 0.15], [0.2, 2.15, 0.2]); return g; }],
  ],
};

const obsCache = new Map();
export function makeObstacle(kind, stage, mover = false) {
  if (stage === 1 && hasProps(1) && kind !== 'high') {
    const g = new THREE.Group();
    if (kind === 'low') {
      const n = pick(['car_block', 'coconut_pile']);
      place(g, n, 0, 0, 0);
      return { g, hx: n === 'car_block' ? 0.7 : 0.42, hz: 0.3, top: 0.62 };
    }
    // oncoming traffic is an autorickshaw or a small bus; parked things also include a cow
    const n = mover ? pick(['autorickshaw', 'autorickshaw', 'bus']) : pick(['autorickshaw', 'cow', 'cow', 'bus']);
    if (n === 'bus') { place(g, 'bus', 0, 0, 0, 0, 0.62); return { g, hx: 0.78, hz: 1.95, top: 99 }; }
    if (n === 'cow') { place(g, 'cow', 0, 0, 0, pick([0, Math.PI]) + R(-0.25, 0.25)); return { g, hx: 0.7, hz: 0.45, top: 99 }; }   // standing across the lane
    place(g, 'autorickshaw', 0, 0, 0, 0, 0.9);
    return { g, hx: 0.68, hz: 1.2, top: 99 };
  }
  if (stage === 0 && hasProps(0)) {
    const g = new THREE.Group();
    if (kind === 'low') {
      const n = pick(['gift_box', 'flower_pot']);
      place(g, n, 0, 0, 0);
      return { g, hx: n === 'gift_box' ? 0.5 : 0.45, hz: 0.35, top: 0.62 };
    }
    if (kind === 'high') {
      // squash the garland arch so its garland hangs at slide height
      const m = place(g, 'garland_arch', 0, 0, 0);
      m.scale.y *= 0.69;
      return { g, hx: 0.7, hz: 0.25, bottom: 0.98 };
    }
    // waiters and guests wandering in the aisle, facing the runner
    const n = pick(['waiter', 'waiter', 'uncle', 'aunty', 'grandma', 'kid']);
    place(g, n, 0, 0, 0, R(-0.3, 0.3));
    return { g, hx: 0.5, hz: 0.35, top: 99 };
  }
  const list = OBS[kind][stage];
  const i = Math.floor(Math.random() * list.length);
  const key = kind + stage + ':' + i;
  if (!obsCache.has(key)) obsCache.set(key, bake(list[i]()));
  const g = obsCache.get(key).clone();
  if (kind === 'low') return { g, hx: 0.6, hz: 0.38, top: 0.62 };
  if (kind === 'high') return { g, hx: 0.7, hz: 0.2, bottom: 0.98 };
  const hz = stage === 3 ? 2.75 : stage === 1 ? 0.95 : stage === 2 ? 0.8 : 0.45;
  return { g, hx: 0.65, hz, top: 99 };
}

// ------------------------------------------------------------ sky extras
export function makeSkyExtras(stage) {
  const g = new THREE.Group();
  if (stage === 4 || stage === 0) {
    const n = 500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = R(-150, 150); pos[i * 3 + 1] = R(15, 90); pos[i * 3 + 2] = R(-160, -20); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.5, fog: false })));
  }
  if (stage === 4) {
    const moon = new THREE.Mesh(new THREE.SphereGeometry(7, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff4d6, fog: false }));
    moon.position.set(-35, 45, -150); g.add(moon);
  }
  if (stage === 1 || stage === 2) {
    const clouds = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 4; k++) add(c, 'sph', stage === 2 ? 0xffd9b8 : 0xffffff, [R(3, 6), R(1.5, 2.5), R(2, 3)], [k * 3, R(-0.5, 0.5), 0]);
      const b = bake(c); b.position.set(R(-70, 70), R(25, 45), R(-150, -80));
      b.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.fog = false; } });
      clouds.add(b);
    }
    g.add(clouds);
  }
  return g;
}
