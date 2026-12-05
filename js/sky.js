// Sky and far background for each stage, all generated in code:
// a gradient sky dome with sun or moon, stars, drifting clouds, layered silhouettes
// (hills, palms, buildings, temple tower, pylons) and fireworks on the night stages.
// Everything follows the camera, so the background never gets closer while you run.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const R = (a, b) => a + Math.random() * (b - a);

const SKIES = [
  { // 1. Auditorium: festive night
    top: '#0b0626', mid: '#2a1240', hor: '#6a2a5a', glow: '#ff9ad0',
    body: { dir: [-0.45, 0.32, -0.83], color: '#fff2d6', size: 0.9993, halo: 0.25 },
    stars: 600, clouds: 0, fireworks: true,
    far: { color: '#3a1d4a', kind: 'hills', amp: 0.12 },
    near: { color: '#1c0f2c', kind: 'town', windows: '#ffcf6b', palms: 9 },
  },
  { // 2. Streets: bright Kerala day
    top: '#2f7fd0', mid: '#86bfe8', hor: '#e2f1f6', glow: '#fff4d0',
    body: { dir: [0.5, 0.55, -0.67], color: '#fffbe6', size: 0.9985, halo: 0.55 },
    stars: 0, clouds: 14, cloudTint: '#ffffff', fireworks: false,
    far: { color: '#8db59a', kind: 'hills', amp: 0.22 },
    near: { color: '#5e8f6c', kind: 'town', windows: null, palms: 14 },
  },
  { // 3. Market: warm sunset
    top: '#33386f', mid: '#d9806a', hor: '#ffc27a', glow: '#ffb070',
    body: { dir: [0.05, 0.07, -1], color: '#ffd28a', size: 0.997, halo: 0.9 },
    stars: 80, clouds: 10, cloudTint: '#ffb8a8', fireworks: false,
    far: { color: '#9a5f72', kind: 'hills', amp: 0.16 },
    near: { color: '#55304a', kind: 'temple', windows: '#ffb84a', palms: 10 },
  },
  { // 4. Railway station: late afternoon
    top: '#4f97d6', mid: '#a7c9df', hor: '#f3e3c0', glow: '#ffe2a0',
    body: { dir: [-0.6, 0.38, -0.7], color: '#fff3d0', size: 0.9982, halo: 0.6 },
    stars: 0, clouds: 12, cloudTint: '#fff6ea', fireworks: false,
    far: { color: '#98ab9c', kind: 'hills', amp: 0.2 },
    near: { color: '#6a7880', kind: 'pylons', windows: null, palms: 8 },
  },
  { // 5. Rooftops: city night with fireworks
    top: '#05081c', mid: '#121845', hor: '#3d3a78', glow: '#9a8cff',
    body: { dir: [0.38, 0.42, -0.82], color: '#fff4dc', size: 0.9988, halo: 0.35 },
    stars: 700, clouds: 0, fireworks: true,
    far: { color: '#1f2456', kind: 'city', windows: '#ffd77a', tall: 0.2 },
    near: { color: '#11143a', kind: 'city', windows: '#ffe08a', tall: 0.08 },
  },
];

// ------------------------------------------------------------ sky dome
function dome(cfg) {
  const b = cfg.body;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(cfg.top) }, mid: { value: new THREE.Color(cfg.mid) },
      hor: { value: new THREE.Color(cfg.hor) }, glow: { value: new THREE.Color(cfg.glow) },
      bodyDir: { value: new THREE.Vector3(...b.dir).normalize() }, bodyColor: { value: new THREE.Color(b.color) },
      bodySize: { value: b.size }, halo: { value: b.halo },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 top, mid, hor, glow, bodyColor, bodyDir; uniform float bodySize, halo; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 c = h > 0.0 ? mix(mix(hor, mid, smoothstep(0.0, 0.18, h)), top, smoothstep(0.18, 0.75, h)) : hor;
        float d = dot(normalize(vDir), bodyDir);
        c += glow * halo * pow(max(d, 0.0), 24.0) * 0.6;                 // wide warm glow around the sun/moon
        c += glow * 0.25 * pow(1.0 - abs(h), 10.0);                         // soft band of light on the horizon
        c = mix(c, bodyColor, smoothstep(bodySize, bodySize + 0.0004, d));  // the disc itself
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(450, 48, 24), mat);
  m.renderOrder = -10;
  return m;
}

// ------------------------------------------------------------ stars
function stars(n) {
  const pos = new Float32Array(n * 3), size = new Float32Array(n), phase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, y = R(0.08, 1);
    const r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(a) * r * 420, y * 420, Math.sin(a) * r * 420], i * 3);
    size[i] = R(1.2, 3.2); phase[i] = Math.random() * TAU;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  g.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 } },
    vertexShader: `attribute float size; attribute float phase; uniform float time; varying float vA;
      void main(){ vA = 0.55 + 0.45 * sin(time * 2.0 + phase); vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vec3(1.0, 0.97, 0.9), vA * (1.0 - d * 2.0)); }`,
  });
  const p = new THREE.Points(g, mat); p.renderOrder = -9;
  return p;
}

// ------------------------------------------------------------ silhouettes painted onto a ring around the camera
function ringTexture(layer, near) {
  const W = 2048, H = 512, ground = H * 0.86;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = layer.color;
  // seamless helper: draw at x and wrapped copies
  const wrap = (fn, px) => { fn(px); if (px < 200) fn(px + W); if (px > W - 200) fn(px - W); };

  // rolling hills (periods are whole numbers so the ring joins up)
  const hills = (base, amp, k) => {
    x.beginPath(); x.moveTo(0, H);
    for (let i = 0; i <= W; i += 8) {
      const t = i / W * TAU;
      const y = base - amp * (0.55 * Math.sin(3 * t + k) + 0.3 * Math.sin(7 * t + k * 2) + 0.15 * Math.sin(17 * t + k * 3));
      x.lineTo(i, y);
    }
    x.lineTo(W, H); x.closePath(); x.fill();
  };
  const palm = px => {
    const h = R(70, 120), lean = R(-18, 18);
    x.lineWidth = 7; x.strokeStyle = layer.color;
    x.beginPath(); x.moveTo(px, ground + 4); x.quadraticCurveTo(px + lean * 0.3, ground - h * 0.6, px + lean, ground - h); x.stroke();
    const tx = px + lean, ty = ground - h;
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.48, len = R(34, 48);
      x.lineWidth = 5; x.beginPath(); x.moveTo(tx, ty);
      x.quadraticCurveTo(tx + Math.cos(a) * len * 0.6, ty + Math.sin(a) * len * 0.6 - 8, tx + Math.cos(a) * len, ty + Math.sin(a) * len + 18); x.stroke();
    }
  };
  const building = (px, w, h, windows) => {
    x.fillRect(px, ground - h, w, h + 40);
    if (Math.random() < 0.5) { x.beginPath(); x.moveTo(px - 4, ground - h); x.lineTo(px + w / 2, ground - h - w * 0.35); x.lineTo(px + w + 4, ground - h); x.fill(); }   // sloped tile roof
    if (windows) {
      x.fillStyle = windows;
      for (let wy = ground - h + 10; wy < ground - 8; wy += 14) for (let wx = px + 5; wx < px + w - 7; wx += 11)
        if (Math.random() < (near ? 0.35 : 0.25)) x.fillRect(wx, wy, 5, 7);
      x.fillStyle = layer.color;
    }
  };
  const temple = px => {      // stepped temple tower (gopuram-style silhouette)
    let w = 120, y = ground;
    for (let i = 0; i < 7; i++) { const h = 26 - i * 1.5; x.fillRect(px - w / 2, y - h, w, h + 1); y -= h; w *= 0.82; }
    x.beginPath(); x.moveTo(px - w / 2 - 6, y); x.quadraticCurveTo(px, y - 34, px + w / 2 + 6, y); x.fill();
    x.fillRect(px - 2, y - 46, 4, 16);
  };
  const pylon = px => {
    x.strokeStyle = layer.color; x.lineWidth = 3;
    const h = 150, b = 30;
    x.beginPath();
    x.moveTo(px - b, ground); x.lineTo(px - 6, ground - h); x.lineTo(px + 6, ground - h); x.lineTo(px + b, ground);
    for (let k = 1; k < 6; k++) { const y = ground - h * k / 6, hw = b - (b - 6) * k / 6; x.moveTo(px - hw, y); x.lineTo(px + hw, y - h / 6); x.moveTo(px + hw, y); x.lineTo(px - hw, y - h / 6); }
    x.moveTo(px - 40, ground - h * 0.8); x.lineTo(px + 40, ground - h * 0.8);
    x.moveTo(px - 30, ground - h * 0.95); x.lineTo(px + 30, ground - h * 0.95);
    x.stroke();
  };

  if (layer.kind === 'hills') hills(ground - 40, H * layer.amp, Math.random() * 6);
  if (layer.kind === 'town' || layer.kind === 'temple' || layer.kind === 'pylons') {
    hills(ground - 6, 6, 1);
    let px = 0;
    while (px < W) { const w = R(40, 90); if (Math.random() < 0.75) wrap(q => building(q, w, R(30, 85), layer.windows), px); px += w + R(4, 40); }
    if (layer.kind === 'temple') { wrap(temple, W * 0.48); wrap(temple, W * 0.98); }
    if (layer.kind === 'pylons') for (let i = 0; i < 6; i++) wrap(pylon, (i + 0.3) * W / 6);
    for (let i = 0; i < layer.palms; i++) wrap(palm, R(0, W));
  }
  if (layer.kind === 'city') {
    let px = 0;
    while (px < W) {
      const w = R(30, 80), h = R(40, H * layer.tall + 60);
      wrap(q => building(q, w, h, layer.windows), px);
      if (Math.random() < 0.15) wrap(q => { x.fillRect(q + w / 2 - 1, ground - h - 30, 2, 30); x.fillStyle = '#ff4a4a'; x.fillRect(q + w / 2 - 2, ground - h - 32, 4, 4); x.fillStyle = layer.color; }, px);   // antenna with red light
      px += w + R(0, 10);
    }
  }
  x.fillRect(0, ground, W, H - ground);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 2;
  return t;
}

function ring(layer, radius, near) {
  const H = radius * 0.62;
  const geo = new THREE.CylinderGeometry(radius, radius, H, 96, 1, true);
  const mat = new THREE.MeshBasicMaterial({ map: ringTexture(layer, near), transparent: true, side: THREE.BackSide, depthWrite: false, fog: false });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = H / 2 - H * 0.14 - 2;    // the painted ground line sits just under the horizon
  m.renderOrder = near ? -7 : -8;
  return m;
}

// ------------------------------------------------------------ clouds
let cloudTex = null;
function cloudTexture() {
  if (cloudTex) return cloudTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const cx = R(50, 206), cy = R(55, 85), r = R(22, 42);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.6, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
  }
  cloudTex = new THREE.CanvasTexture(c); cloudTex.colorSpace = THREE.SRGBColorSpace;
  return cloudTex;
}

// ------------------------------------------------------------ fireworks
const FW_COLORS = ['#ff5d8f', '#ffd36a', '#7fe0ff', '#b98cff', '#8cff9e', '#ff9a4a'];
function burst() {
  const n = 90, pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, b = Math.acos(R(-1, 1)), s = R(16, 22);
    vel.push(new THREE.Vector3(Math.sin(b) * Math.cos(a) * s, Math.cos(b) * s, Math.sin(b) * Math.sin(a) * s));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)], size: 2.6, sizeAttenuation: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const p = new THREE.Points(g, mat);
  const a = R(-0.9, 0.9);
  p.position.set(Math.sin(a) * 190, R(45, 80), -Math.cos(a) * 190);
  p.userData = { vel, t: 0 };
  return p;
}

// ------------------------------------------------------------ public
export function makeSky(stage) {
  const cfg = SKIES[stage];
  const group = new THREE.Group();
  group.add(dome(cfg));
  const st = cfg.stars ? stars(cfg.stars) : null;
  if (st) group.add(st);
  const far = ring(cfg.far, 330, false), near = ring(cfg.near, 240, true);
  group.add(far, near);
  const clouds = [];
  for (let i = 0; i < cfg.clouds; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTexture(), color: cfg.cloudTint, transparent: true, depthWrite: false, fog: false, opacity: R(0.75, 0.95) }));
    const a = R(-1.4, 1.4), d = R(170, 260);
    s.position.set(Math.sin(a) * d, R(45, 110), -Math.cos(a) * d);
    s.scale.set(R(60, 110), R(26, 40), 1);
    s.renderOrder = -8;
    s.userData.speed = R(0.6, 1.6);
    group.add(s); clouds.push(s);
  }
  const bursts = [];
  let nextBurst = 1, time = 0;
  return {
    group,
    fogColor: new THREE.Color(cfg.hor),
    update(dt, cam) {
      time += dt;
      group.position.set(cam.x, 0, cam.z);
      near.position.x = -cam.x * 0.02;            // a hint of parallax when dodging lanes
      if (st) st.material.uniforms.time.value = time;
      for (const c of clouds) { c.position.x += c.userData.speed * dt; if (c.position.x > 260) c.position.x = -260; }
      if (cfg.fireworks) {
        nextBurst -= dt;
        if (nextBurst <= 0) { const b = burst(); group.add(b); bursts.push(b); nextBurst = R(0.8, 2.2); }
        for (let i = bursts.length - 1; i >= 0; i--) {
          const b = bursts[i], u = b.userData; u.t += dt;
          const arr = b.geometry.attributes.position.array;
          for (let k = 0; k < u.vel.length; k++) {
            const v = u.vel[k];
            arr[k * 3] = v.x * u.t; arr[k * 3 + 1] = v.y * u.t - 6 * u.t * u.t; arr[k * 3 + 2] = v.z * u.t;
          }
          b.geometry.attributes.position.needsUpdate = true;
          b.material.opacity = Math.max(0, 1 - u.t / 1.8);
          if (u.t > 1.8) { b.removeFromParent(); b.geometry.dispose(); b.material.dispose(); bursts.splice(i, 1); }
        }
      }
    },
    dispose() { group.removeFromParent(); },
  };
}
