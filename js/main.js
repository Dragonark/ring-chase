import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { TILE, makeTile, makeObstacle, loadStageProps, getProp, loadGLB, PROP_KEYS, propCount } from './scenery.js?v=9';
import { makeSky } from './sky.js?v=2';
import { initAudio, sfx, startMusic, stopMusic, setMusicTempo, isMuted, setMuted, playClip, stopClip, whenClip, clipDuration, fadeClip } from './audio.js?v=7';

// ---------------------------------------------------------------- settings
const params = new URLSearchParams(location.search);
// quick-test mode: 25-second stages. Turn on with ?short, #short (works on the hosted link) or the start-screen toggle.
let STAGE_SECONDS = params.has('short') || location.hash === '#short' ? 25 : 150;
const LANES = [-1.6, 0, 1.6];
const CHAR_SCALE = 1.5;
const GRAVITY = -26, JUMP_V = 8.8, SLIDE_TIME = 0.7;
const PARTNER_COST = 50;        // coins needed to call your partner (hearts count as 5)
const PLAYER_H = 1.35, SLIDE_H = 0.62;

const STAGES = [
  { name: 'The Auditorium', sky: 0x2a1638, night: true, speed: 8.5, mover: 0 },
  { name: 'The Streets', sky: 0x8fc3e8, speed: 10, mover: 0.25 },
  { name: 'The Market', sky: 0xe9a06a, speed: 11.5, mover: 0.3 },
  { name: 'The Railway Station', sky: 0xa9bccb, speed: 13, mover: 0.45 },
  { name: 'The Rooftops', sky: 0x161b40, night: true, speed: 14.5, mover: 0.2 },
];
// ---------------------------------------------------------------- in-game dialogue (Malayalam)
// Everything the characters and story say during play. Menus, buttons and HUD labels stay in English.
const ML = {
  names: { devika: 'ദേവിക', thajas: 'തേജസ്' },
  stages: [
    'മുഖംമൂടിക്കള്ളൻ മോതിരവും തട്ടിയെടുത്ത് ഓഡിറ്റോറിയത്തിൽ നിന്ന് ഓടി!',
    'അവൻ ഗേറ്റ് ചാടി റോഡിലൂടെ ഓടുന്നു!',
    'ഓട്ടോയിൽ നിന്ന് ചാടിയിറങ്ങി അവൻ തിരക്കുള്ള ചന്തയിലേക്ക്!',
    'അവൻ റെയിൽവേ പ്ലാറ്റ്ഫോമിലേക്ക് ചാടിക്കയറി!',
    'അവൻ ടെറസിന് മുകളിൽ കയറി. ഇതാണ് അവസാനത്തെ ഓട്ടം!',
  ],
  power: {
    rohith: 'ചേട്ടൻ എത്തി! വഴി മാറിക്കോ!',
    surya: 'സൂര്യയുടെ സ്പീഡ്! പറപ്പിച്ചോ!',
    dev: 'ദേവിന്റെ സ്കൂട്ടർ! കേറിക്കോ!',
    durga: 'ദുർഗയുടെ കവചം! പേടിക്കണ്ട!',
    gowri: 'ഗൗരിയുടെ കാന്തം! കാശെല്ലാം പോരട്ടെ!',
    meenachi: 'മീനാച്ചിയുടെ പണി! പഴത്തൊലിയിൽ തെന്നി!',
  },
  oodikkoo: 'ഓടിക്കോ!',
  chath: 'ഛത് ഛത് ഛത്!',
  cycle: 'റോഡിലൂടെ ആണോടാ സൈക്കിൾ ഓട്ടിക്കുന്നേ?',
  hammeee: 'ഹമ്മേ!',
  iniyum: 'ഒറ്റയടിക്ക് അങ്ങ് തീർത്തേക്ക്!',
  go: n => `പോ ${n}, പിടിക്ക്!`,
  knocked: n => `${n} അവനെ ഇടിച്ചിട്ടു!`,
  ready: n => `${n} റെഡി! മീറ്ററിൽ തൊട്ടോ`,
  oops: 'അയ്യോ! ഒന്നൂടെ നോക്ക്',
  durgaSaved: 'ദുർഗ രക്ഷിച്ചു!',
  whoIsIt: 'ആരാണ് ഈ മുഖംമൂടിക്കാരൻ?',
  reveal: 'ദേവൻ!',
  ringBack: 'മോതിരം ദേവികയുടെ കയ്യിൽ തിരിച്ചെത്തി! 💍',
  caughtTitle: 'കള്ളനെ പിടിച്ചു! 💍',
  caughtText: (c, h, rank) => `കള്ളൻ ദേവൻ ആയിരുന്നു! ദേവികയ്ക്കും തേജസിനും വിവാഹനിശ്ചയ ആശംസകൾ! ${c} കോയിനും ${h} ഹാർട്ടും കിട്ടി: ${rank}.`,
  ranks: ['മോതിരവേട്ട തുടക്കക്കാർ', 'ഷഗുൺ ശേഖരക്കാർ', 'ഇതിഹാസ മോതിരവേട്ടക്കാർ'],
  newBest: 'പുതിയ റെക്കോർഡ്!',
};
const partnerMl = () => ML.names[G.runnerName === 'devika' ? 'thajas' : 'devika'];

// cousins and their power-ups (boys are rarer but stronger)
const POWERS = {
  rohith:   { label: 'Big Brother Carry', time: 6, weight: 2 },
  surya:    { label: 'Speed Rush', time: 8, weight: 2 },
  dev:      { label: 'Scooter Zoom', time: 8, weight: 2 },
  durga:    { label: 'Shield Hug', time: 0, weight: 3 },
  gowri:    { label: 'Shagun Magnet', time: 10, weight: 3 },
  meenachi: { label: 'Prank Trap', time: 0, weight: 3 },
};
const MODELS = ['devika', 'thajas', 'devan', ...Object.keys(POWERS)];

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
const IS_PHONE = Math.min(innerWidth, innerHeight) < 700;
renderer.setPixelRatio(Math.min(IS_PHONE ? 1.25 : 1.5, devicePixelRatio));   // phones: a bit softer, much smoother
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1000);
const hemi = new THREE.HemisphereLight(0xfff1e0, 0x553344, 1.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-4, 10, 6);
scene.add(sun);
const fill = new THREE.DirectionalLight(0xfff0e0, 1.1);   // from behind the camera so the runner's back isn't a silhouette
fill.position.set(0, 4, 10);
scene.add(fill);
scene.fog = new THREE.Fog(0x000000, 45, 125);   // the track fades into the horizon colour of the sky

// on a tall portrait phone, widen the view and pull the camera back so all three lanes fit
let portrait = 0;
function fitCamera() {
  const aspect = innerWidth / innerHeight;
  portrait = Math.max(0, Math.min(1, (1 - aspect) / 0.55));     // 0 = landscape, 1 = tall phone
  camera.fov = 62 + 12 * portrait;
  camera.aspect = aspect; camera.updateProjectionMatrix();
}
fitCamera();
addEventListener('resize', () => {
  fitCamera();
  renderer.setSize(innerWidth, innerHeight);
});

const $ = id => document.getElementById(id);
const show = (id, on = true) => { $(id).hidden = !on; };

// ---------------------------------------------------------------- characters
const gltfs = {};
const mixers = new Set();

function makeChar(name) {
  const g = gltfs[name];
  const root = SkeletonUtils.clone(g.scene);
  root.scale.setScalar(CHAR_SCALE);
  root.traverse(o => { if (o.isMesh) { o.frustumCulled = false; } });
  const holder = new THREE.Group();
  holder.add(root);
  root.rotation.y = Math.PI;                      // models face +Z; the run goes toward -Z
  const mixer = new THREE.AnimationMixer(root);
  const clips = Object.fromEntries(g.animations.map(c => [c.name, c]));
  const actions = {};
  for (const n of ['Idle', 'Run', 'Wave', 'Jump', 'Slide', 'Throw']) if (clips[n]) actions[n] = mixer.clipAction(clips[n]);
  if (actions.Throw) { actions.Throw.setLoop(THREE.LoopOnce, 1); actions.Throw.clampWhenFinished = true; }
  let current = null, lockUntil = 0;
  const ch = {
    name, holder, root, mixer,
    play(n, scale = 1, fade = 0.12) {
      if (performance.now() < lockUntil) return;       // a one-shot (like Throw) is still playing
      const a = actions[n]; if (!a) return;
      a.timeScale = scale;
      if (current === a) return;
      a.reset().fadeIn(fade).play();
      if (current) current.fadeOut(fade);
      current = a;
    },
    once(n, seconds) {                                  // play a one-shot, then let play() take over again
      lockUntil = 0; current = null;
      for (const a of Object.values(actions)) a.fadeOut(0.08);
      ch.play(n, 1, 0.08);
      lockUntil = performance.now() + seconds * 1000;
    },
    face(dirZ) { root.rotation.y = dirZ < 0 ? Math.PI : 0; },
  };
  mixers.add(mixer);
  return ch;
}
function dropChar(ch) { if (!ch) return; ch.holder.removeFromParent(); mixers.delete(ch.mixer); }

// ---------------------------------------------------------------- world pieces
const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
const boxG = new THREE.BoxGeometry(1, 1, 1);
const cylG = new THREE.CylinderGeometry(1, 1, 1, 16);
const sphG = new THREE.SphereGeometry(1, 16, 12);
function part(geo, color, sx, sy, sz, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat(color)); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m;
}

const world = new THREE.Group(); scene.add(world);
let tiles = [], sky = null;

function buildTrack(st) {
  const idx = STAGES.indexOf(st);
  for (const t of tiles) t.removeFromParent();
  tiles = [];
  if (sky) sky.dispose();
  sky = makeSky(idx); scene.add(sky.group);
  scene.background = sky.fogColor;
  scene.fog.color.copy(sky.fogColor);
  hemi.intensity = st.night ? 1.4 : 1.5;
  sun.intensity = st.night ? 1.2 : 1.6;
  for (let i = 0; i < 10; i++) {
    const t = makeTile(idx);
    t.position.z = -i * TILE + TILE / 2;
    world.add(t); tiles.push(t);
  }
}

function recycleTrack(pz) {
  for (const t of tiles) if (t.position.z - TILE / 2 > pz + 8) t.position.z -= TILE * tiles.length;
}

function obstacleMesh(kind, stageIdx, mover) { return makeObstacle(kind, stageIdx, mover); }

const coinG = new THREE.CylinderGeometry(0.28, 0.28, 0.07, 20);
const coinM = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 0.8, roughness: 0.25, emissive: 0x5a3a00 });
const heartM = new THREE.MeshStandardMaterial({ color: 0xff4f7a, roughness: 0.4, emissive: 0x4a0010 });
function heartMesh() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.3); s.bezierCurveTo(-0.45, 0, -0.3, 0.32, 0, 0.12); s.bezierCurveTo(0.3, 0.32, 0.45, 0, 0, -0.3);
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }), heartM);
  return m;
}

// ---------------------------------------------------------------- state
const G = {
  state: 'loading', runnerName: 'devika', stage: 0,
  coins: 0, hearts: 0, stageCoins: 0, stageHearts: 0,
};
let player, thief, scooter = null, shieldMesh = null, stolenRing = null;
let P;                          // player physics
let items = [];                 // obstacles, coins, tokens
let spawnZ, prog, elapsed, powerTimer, nextPower, active, thiefLane, thiefX, thiefTimer, thiefHop, stumble;

function resetStage() {
  for (const it of items) { if (it.ch) dropChar(it.ch); it.obj.removeFromParent(); }
  items = [];
  if (scooter) { scooter.removeFromParent(); scooter = null; }
  if (shieldMesh) { shieldMesh.removeFromParent(); shieldMesh = null; }
  if (player.name !== G.runnerName) { const old = player; player = makeChar(G.runnerName); world.add(player.holder); dropChar(old); }
  buildTrack(STAGES[G.stage]);
  P = { lane: 1, x: 0, y: 0, vy: 0, z: 0, slide: 0, land: 0, speed: STAGES[G.stage].speed, invuln: 0, shield: false };
  player.holder.position.set(0, 0, 0);
  player.holder.rotation.set(0, 0, 0);
  player.root.scale.setScalar(CHAR_SCALE);
  spawnZ = -25; prog = 0; elapsed = 0; powerTimer = 0; nextPower = 9 + Math.random() * 6; active = null;
  thiefLane = 1; thiefX = 0; thiefTimer = 2; thiefHop = 0; stumble = 0;
  G.coins = G.stageCoins; G.hearts = G.stageHearts; G.meter = G.stageMeter;
  if (throwFx) { dropChar(throwFx.thrower); dropChar(throwFx.partner); throwFx = null; player.holder.visible = true; }
  knockT = 0; thief.holder.rotation.set(0, 0, 0);
  show('power', false);
  updateHud();
}

// ---------------------------------------------------------------- spawning
function spawnRow(z) {
  const st = G.stage;
  const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
  const nBlocked = Math.random() < 0.45 ? 2 : 1;
  const free = lanes.slice(nBlocked);
  for (const li of lanes.slice(0, nBlocked)) {
    const r = Math.random();
    let kind = r < 0.38 ? 'low' : r < 0.68 ? 'high' : 'block';
    const mover = kind === 'block' && Math.random() < STAGES[st].mover;
    const o = obstacleMesh(kind, st, mover);
    o.g.position.set(LANES[li], 0, z);
    world.add(o.g);
    items.push({ type: 'obs', kind, lane: li, obj: o.g, hx: o.hx, hz: o.hz, top: o.top, bottom: o.bottom, vz: mover ? 6 : 0, hit: false });
  }
  // coins in one free lane (sometimes a heart)
  const cl = free[Math.floor(Math.random() * free.length)];
  for (let i = 0; i < 5; i++) {
    const heart = i === 2 && Math.random() < 0.12;
    const model = !heart && getProp('coin');          // the heart-stamped gold coin model when it's loaded
    const m = heart ? heartMesh() : model || new THREE.Mesh(coinG, coinM);
    if (!heart && !model) m.rotation.x = Math.PI / 2;
    m.position.set(LANES[cl], model ? 0.42 : 0.7, z + 2 + i * 1.6);
    world.add(m);
    items.push({ type: heart ? 'heart' : 'coin', lane: cl, obj: m });
  }
  return free;
}

function spawnToken(z, lane, forced) {
  const names = Object.keys(POWERS);
  let total = names.reduce((s, n) => s + POWERS[n].weight, 0), r = Math.random() * total, pick = names[0];
  for (const n of names) { r -= POWERS[n].weight; if (r <= 0) { pick = n; break; } }
  if (forced) pick = forced;
  // the cousin stands in the lane facing the runner and waves, wrapped in a golden glow
  const holder = new THREE.Group();
  const ch = makeChar(pick); ch.play('Wave'); ch.face(1);
  holder.add(ch.holder);
  const fx = makeGlow();
  holder.add(fx.group);
  holder.position.set(LANES[lane], 0, z);
  world.add(holder);
  items.push({ type: 'token', lane, obj: holder, who: pick, ch, fx });
}

// ---------------------------------------------------------------- glow effects
function gradientTexture(stops, w, h, radial) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  const g = radial ? x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2) : x.createLinearGradient(0, h, 0, 0);
  for (const [o, col] of stops) g.addColorStop(o, col);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const GLOW_TEX = {
  halo: gradientTexture([[0, 'rgba(255,236,170,0.95)'], [0.35, 'rgba(255,200,90,0.45)'], [1, 'rgba(255,170,60,0)']], 128, 128, true),
  beam: gradientTexture([[0, 'rgba(255,214,110,0.75)'], [0.5, 'rgba(255,190,90,0.25)'], [1, 'rgba(255,170,60,0)']], 8, 128, false),
  spark: gradientTexture([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,230,150,0.9)'], [1, 'rgba(255,200,90,0)']], 32, 32, true),
};
const additive = map => ({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const BEAM_GEO = new THREE.CylinderGeometry(0.85, 0.85, 4.5, 24, 1, true);
const RING_GEO = new THREE.RingGeometry(0.55, 0.85, 40);
function makeGlow() {
  const group = new THREE.Group();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial(additive(GLOW_TEX.halo)));
  halo.scale.set(2.6, 2.6, 1); halo.position.set(0, 0.9, -0.15);
  const beam = new THREE.Mesh(BEAM_GEO, new THREE.MeshBasicMaterial({ ...additive(GLOW_TEX.beam), side: THREE.DoubleSide }));
  beam.position.y = 2.25;
  const ring = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
  const sparks = [];
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial(additive(GLOW_TEX.spark)));
    s.userData = { a: i / 10 * Math.PI * 2, r: 0.7 + (i % 3) * 0.12, h: Math.random() * 1.8, sp: 0.6 + Math.random() * 0.6 };
    group.add(s); sparks.push(s);
  }
  group.add(beam, ring, halo);
  return { group, halo, beam, ring, sparks };
}
function animateGlow(fx, t) {
  const pulse = 0.75 + 0.25 * Math.sin(t * 5);
  fx.halo.material.opacity = pulse;
  fx.beam.material.opacity = 0.28 + 0.12 * Math.sin(t * 3);   // soft, so the cousin's face stays clear
  fx.ring.scale.setScalar(1 + 0.08 * Math.sin(t * 4));
  for (const s of fx.sparks) {
    const u = s.userData; const a = u.a + t * u.sp;
    const y = (u.h + t * 0.7 * u.sp) % 2.0;
    s.position.set(Math.cos(a) * u.r, 0.1 + y, Math.sin(a) * u.r);
    s.scale.setScalar(0.18 * (1 - y / 2.2));
  }
}

// ---------------------------------------------------------------- power-ups
// While a power-up lasts you PLAY AS that cousin; when it ends you turn back into Devika/Thajas.
function swapModel(name) {
  const old = player;
  player = makeChar(name);
  player.holder.position.copy(old.holder.position);
  world.add(player.holder);
  player.play(G.state === 'play' ? 'Run' : 'Idle');
  dropChar(old);
  poof(player.holder.position);
}

// quick burst of sparkles when someone swaps in or out
const poofs = [];
function poof(pos) {
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial(additive(GLOW_TEX.spark)));
    const a = Math.random() * Math.PI * 2, up = Math.random();
    s.position.set(pos.x, pos.y + 0.4 + up * 1.2, pos.z);
    s.userData = { vx: Math.cos(a) * 3, vy: 1 + up * 3, vz: Math.sin(a) * 3, life: 0.6 };
    s.scale.setScalar(0.35);
    world.add(s); poofs.push(s);
  }
}
function updatePoofs(dt) {
  for (let i = poofs.length - 1; i >= 0; i--) {
    const s = poofs[i], u = s.userData;
    u.life -= dt;
    s.position.x += u.vx * dt; s.position.y += u.vy * dt; s.position.z += u.vz * dt;
    s.material.opacity = Math.max(0, u.life / 0.6);
    if (u.life <= 0) { s.removeFromParent(); s.material.dispose(); poofs.splice(i, 1); }
  }
}

function makeScooter() {
  const g = new THREE.Group();
  const model = getProp('scooter');                 // Dev's decorated scooter model, turned to face the run
  if (model) { model.rotation.y = -Math.PI / 2; g.add(model); return g; }
  g.add(part(boxG, 0xc9283c, 0.7, 0.45, 1.6, 0, 0.55));
  g.add(part(boxG, 0xfff3d6, 0.72, 0.25, 0.5, 0, 0.9, -0.6));
  for (const wz of [-0.7, 0.7]) {
    const wheel = part(cylG, 0x222222, 0.32, 0.18, 0.32, 0, 0.32, wz);
    wheel.rotation.z = Math.PI / 2;
    g.add(wheel);
  }
  for (let i = 0; i < 7; i++) g.add(part(sphG, i % 2 ? 0xffc43d : 0xf2792e, 0.08, 0.08, 0.08, -0.3 + i * 0.1, 1.05, -0.85));   // marigold garland on the front
  return g;
}

// Devan's voice lines: play the clip and show its words in a small bubble above him.
// Skipped if that clip is still playing, so lines never stack up.
function devanSays(line) {
  if (playClip(line, 1.0)) thiefSays(ML[line], 1.3);
}

// comic speech bubble above the thief's head
let bubble = null;
function thiefSays(text, secs) {
  if (!thief) return;
  if (bubble) { bubble.removeFromParent(); bubble.material.map.dispose(); bubble.material.dispose(); }
  // a compact bubble sized to the words
  const FONT = '800 52px "Baloo 2", "Baloo Chettan 2", system-ui, sans-serif';
  const m = document.createElement('canvas').getContext('2d'); m.font = FONT;
  const W = Math.max(180, Math.ceil(m.measureText(text).width) + 56), H = 150;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#fff6ea'; x.strokeStyle = '#3a1626'; x.lineWidth = 8;
  x.beginPath(); x.roundRect(6, 6, W - 12, 100, 44); x.fill(); x.stroke();
  x.beginPath(); x.moveTo(W / 2 - 22, 102); x.lineTo(W / 2, 142); x.lineTo(W / 2 + 22, 102); x.closePath(); x.fill(); x.stroke();
  x.fillRect(W / 2 - 20, 96, 40, 10);
  x.fillStyle = '#3a1626'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = FONT;
  x.fillText(text, W / 2, 58);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  // fixed on-screen size, so it stays readable however far ahead the thief is
  bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
  const h = 0.075 + 0.02 * portrait;
  bubble.scale.set(h * W / H, h, 1); bubble.position.set(0, 3.0, 0); bubble.renderOrder = 10;
  thief.holder.add(bubble);
  const mine = bubble;
  setTimeout(() => { if (bubble === mine) { mine.removeFromParent(); bubble = null; } }, secs * 1000);
}

// ---------------------------------------------------------------- cousin entrance scenes
// A comic strip across the middle of the screen: the cousin dashes from left to right in full sprint
// pose over a sunburst with speed lines, and says their line. Then you play as them.
const POWER_SCENES = {
  surya: { clip: 'surya', burst: ['#1f5fd6', '#3d8bff'], lines: '#ffffff' },   // "innu ninte avasaanamaada"
};
let PS = null;
function sunburst(c1, c2) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = c1; x.fillRect(0, 0, 1024, 512);
  x.fillStyle = c2;
  for (let i = 0; i < 28; i++) {
    const a0 = i / 28 * Math.PI * 2, a1 = a0 + Math.PI / 28;
    x.beginPath(); x.moveTo(512, 256); x.lineTo(512 + Math.cos(a0) * 1200, 256 + Math.sin(a0) * 1200); x.lineTo(512 + Math.cos(a1) * 1200, 256 + Math.sin(a1) * 1200); x.fill();
  }
  const g = x.createRadialGradient(512, 256, 30, 512, 256, 560);
  g.addColorStop(0, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function startPowerScene(who) {
  const cfg = POWER_SCENES[who];
  G.state = 'powerscene';
  show('hud', false);
  const s = new THREE.Scene();
  s.add(new THREE.HemisphereLight(0xffffff, 0x445577, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2, 3, 5); s.add(key);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100); cam.position.set(0, 0.2, 9); cam.lookAt(0, 0.2, 0);
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(64, 22), new THREE.MeshBasicMaterial({ map: sunburst(...cfg.burst), toneMapped: false }));
  bg.position.z = -4; s.add(bg);
  // speed lines streaking right-to-left behind and in front of the runner
  const lines = [];
  const lm = new THREE.MeshBasicMaterial({ color: cfg.lines, transparent: true, opacity: 0.85, toneMapped: false });
  for (let i = 0; i < 26; i++) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), lm);
    l.scale.set(1.5 + Math.random() * 3.5, 0.03 + Math.random() * 0.05, 1);
    l.position.set((Math.random() - 0.5) * 22, (Math.random() - 0.5) * 3.6, Math.random() < 0.3 ? 1.5 : -1);
    l.userData.v = 28 + Math.random() * 22;
    s.add(l); lines.push(l);
  }
  const actor = makeChar(who);
  actor.holder.rotation.y = -Math.PI / 2;               // facing right (+X)
  actor.holder.rotation.z = -0.32;                      // sprinting lean
  actor.root.scale.setScalar(CHAR_SCALE * 1.9);         // big: he fills most of the strip's height
  actor.play('Run', 2.4);                               // legs going flat out
  s.add(actor.holder);
  const D = Math.max(2.2, clipDuration(cfg.clip) + 0.3);
  PS = { who, s, cam, actor, lines, start: performance.now(), D, spoke: false };
  $('psFrame').hidden = false;
  const f = $('flash'); show('cine'); $('cine').classList.add('psonly');
  f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); setTimeout(() => f.classList.remove('go'), 800);
  sfx.power(); sfx.throw();
}
function renderPowerScene() {
  const p = PS, t = (performance.now() - p.start) / 1000;
  // fast in from the left, a slow-motion glide through the middle while he talks, then zoom off right
  const enter = 0.35, exit = p.D - 0.35;
  let x;
  if (t < enter) { const u = t / enter; x = -9 + 8 * (1 - (1 - u) * (1 - u)); }
  else if (t < exit) { const u = (t - enter) / (exit - enter); x = -1 + 2 * u; }
  else { const u = (t - exit) / 0.35; x = 1 + 9 * u * u; }
  p.actor.holder.position.set(x, -1.5, 0);
  for (const l of p.lines) { l.position.x -= l.userData.v / 60; if (l.position.x < -12) l.position.x = 12; }
  if (!p.spoke && t > 0.3) { p.spoke = true; playClip(POWER_SCENES[p.who].clip, 1.0); }
  // draw the strip over the frozen game: the middle third of the screen
  const W = innerWidth, H = innerHeight, sh = Math.round(H * (0.3 + 0.08 * portrait)), sy = Math.round((H - sh) / 2);
  p.cam.aspect = W / sh; p.cam.updateProjectionMatrix();
  p.cam.position.z = 7.2 + 1.5 * portrait;              // a bit further back on tall phones so he fits
  renderer.setScissorTest(true);
  renderer.setScissor(0, sy, W, sh); renderer.setViewport(0, sy, W, sh);
  renderer.clearDepth();
  renderer.render(p.s, p.cam);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
  const fr = $('psFrame'); fr.style.top = (H - sy - sh) + 'px'; fr.style.height = sh + 'px';
  if (t >= p.D) endPowerScene();
}
function endPowerScene() {
  const p = PS; if (!p) return;
  PS = null;
  dropChar(p.actor);
  p.s.traverse(o => { if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } if (o.geometry) o.geometry.dispose(); });
  $('psFrame').hidden = true; show('cine', false); $('cine').classList.remove('psonly');
  show('hud');
  G.state = 'play';
  activate(p.who);                                      // now you play as them for the length of the power-up
}

function activate(who) {
  endPower(true);
  const p = POWERS[who];
  sfx.power();
  // the thief panics with "Oodikkoo!" when a cousin comes to help (speech bubble above him too)
  // Devan reacts with a random line (cousins with their own entrance scene already said theirs).
  // Meenachi's banana peel always gets "hammeee!" as he slips, then his "after a hit" line.
  if (who === 'meenachi') { setTimeout(() => devanSays('hammeee'), 250); setTimeout(() => devanSays('iniyum'), 1700); }
  else if (!POWER_SCENES[who]) setTimeout(() => devanSays(['oodikkoo', 'cycle', 'hammeee'][Math.floor(Math.random() * 3)]), 250);
  if (who === 'durga') sfx.shield();
  if (who === 'dev') sfx.scooter();
  if (who === 'meenachi') sfx.prank();
  // durations: Durga's shield lasts until it saves you (or 12s), Meenachi's prank is a short 4s turn
  const time = who === 'durga' ? 12 : who === 'meenachi' ? 4 : p.time;
  active = { who, t: time, max: time };
  show('power'); $('powerName').textContent = p.label;
  swapModel(who);
  if (who === 'durga') {
    P.shield = true;
    shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.28, emissive: 0x2a6aa0 }));
    world.add(shieldMesh);
  }
  if (who === 'meenachi') {
    stumble = 1.6; prog = Math.min(0.999, prog + 0.06);
    // the banana peel he slipped on, left lying in his lane for a moment
    const peel = getProp('banana_peel');
    if (peel) { peel.position.set(thief.holder.position.x, 0.02, thief.holder.position.z + 0.6); peel.scale.multiplyScalar(1.4); world.add(peel); setTimeout(() => peel.removeFromParent(), 2500); }
  }
  if (who === 'dev') { scooter = makeScooter(); world.add(scooter); }
}

function endPower(quiet = false) {
  if (!active) return;
  if (!quiet) sfx.powerEnd();
  if (scooter) { scooter.removeFromParent(); scooter = null; }
  if (shieldMesh) { shieldMesh.removeFromParent(); shieldMesh = null; }
  P.shield = false;
  active = null; show('power', false);
  if (player && player.name !== G.runnerName) swapModel(G.runnerName);
}

const smashing = () => active && ['rohith', 'surya', 'dev'].includes(active.who);

// ---------------------------------------------------------------- partner throw
// Coins fill the meter. When it's full, whoever you're playing as throws your partner
// (Thajas if you chose Devika, Devika if you chose Thajas) at the thief to knock him flat.
let throwFx = null, knockT = 0;
const partnerName = () => (G.runnerName === 'devika' ? 'thajas' : 'devika');
const partnerLabel = () => (G.runnerName === 'devika' ? 'Thajas' : 'Devika');

// The throw is a short cutscene (about 3.4 s, played on the real clock):
//   0.0-1.4  the chosen runner grabs their partner and swings them round in two full spins
//   1.4      lets go: the partner is launched high into the sky
//   1.4-2.7  the partner sails up and comes crashing down on the thief
//   2.7      impact: thief flattened, "chath chath chath!", sparkles
//   3.4      back to the run (obstacles just ahead are cleared so you don't crash straight away)
const TS = { SPIN: 1.4, LAND: 2.7, END: 3.4 };
function callPartner() {
  if (G.state !== 'play' || throwFx || G.meter < PARTNER_COST) return;
  G.meter = 0;
  G.state = 'throwscene';
  show('hud', false);
  // the chosen runner always does the throw, even mid power-up (the power-up resumes afterwards)
  const S = player.holder.position.clone(); S.y = 0;
  player.holder.visible = false;
  if (scooter) scooter.visible = false;
  if (shieldMesh) shieldMesh.visible = false;
  const thrower = makeChar(G.runnerName); thrower.holder.position.copy(S); thrower.play('Idle'); world.add(thrower.holder);
  const partner = makeChar(partnerName()); partner.play('Jump'); world.add(partner.holder);
  const T = new THREE.Vector3(thiefX, 0, thief.holder.position.z);
  thief.play('Idle');
  throwFx = { start: performance.now(), S, T, thrower, partner, released: false, landed: false, from: null };
  sfx.throw();
}

function updateThrowScene() {
  const f = throwFx; if (!f) return;
  const t = (performance.now() - f.start) / 1000;
  const { S, T, thrower, partner } = f;
  const ph = partner.holder;
  if (t < TS.SPIN) {
    // swinging round: speeds up, partner lifts off the ground and stretches out horizontally
    const u = t / TS.SPIN, a = u * u * Math.PI * 4;          // two full turns, accelerating
    thrower.holder.rotation.y = a;
    const r = 0.95 + 0.25 * u;
    ph.position.set(S.x - Math.sin(a) * r, 0.35 + 0.75 * u, S.z - Math.cos(a) * r);
    ph.rotation.set(0, a, 0);
    ph.rotateZ(-1.35 * u);                                    // legs fly out sideways
    // camera circles the other way, close and low, for drama
    const ca = -a * 0.35 + 0.6;
    camera.position.set(S.x + Math.sin(ca) * 4.2, 2.0 + u * 0.6, S.z + Math.cos(ca) * 4.2);
    camera.lookAt(S.x, 1.0, S.z);
    if (!f.whoosh && u > 0.55) { f.whoosh = true; sfx.slide(); }
  } else if (t < TS.LAND) {
    if (!f.released) {
      f.released = true;
      f.from = ph.position.clone();
      thrower.holder.rotation.y = 0; thrower.once('Throw', 0.8);
      partner.once('Throw', 5);                                // arms out, superhero dive
      sfx.jump();
    }
    // a big arc: up into the sky, then straight down onto the thief
    const u = (t - TS.SPIN) / (TS.LAND - TS.SPIN);
    const hx = THREE.MathUtils.lerp(f.from.x, T.x, u), hz = THREE.MathUtils.lerp(f.from.z, T.z, u);
    const apex = 9;
    const y = THREE.MathUtils.lerp(f.from.y, 1.6, u) + apex * 4 * u * (1 - u);
    ph.position.set(hx, y, hz);
    ph.rotation.set(-0.4 - u * Math.PI * 1.5, 0, 0);          // tumbling forward, ending head-down
    if (u < 0.45) {                                            // watch them go up from behind the runner
      camera.position.set(S.x + 1.6, 2.2, S.z + 4.5);
      camera.lookAt(hx, y * 0.8, hz);
    } else {                                                   // cut to the thief, who looks up too late
      camera.position.set(T.x + 3.0, 2.4, T.z + 5.0);
      camera.lookAt(T.x, 1.6 + Math.max(0, y - 2) * 0.35, T.z);
    }
  } else {
    if (!f.landed) {
      f.landed = true;
      sfx.hit();
      devanSays('chath');                                       // Devan's "chath chath chath!" as they land on him
      setTimeout(() => devanSays('iniyum'), 2500);              // ...then, as he gets up: "iniyum thallan kondu pokunnengil..."
      knockT = 2.2 + (TS.END - TS.LAND); stumble = 0;
      prog = Math.min(0.999, prog + 0.12);
      for (let i = 0; i < 3; i++) poof(new THREE.Vector3(T.x + (Math.random() - 0.5), 0.6 + Math.random() * 0.6, T.z + (Math.random() - 0.5)));
      ph.rotation.set(0, 0, 0); ph.position.set(T.x, 0.55, T.z);
      partner.face(1); partner.once('Wave', 2);               // sitting on top of him, waving
      f.shake = 0.35;
    }
    thief.holder.rotation.x += (-1.45 - thief.holder.rotation.x) * 0.3;    // flattened
    thief.holder.position.set(T.x, 0.12, T.z);
    f.shake = Math.max(0, (f.shake || 0) - 1 / 60);
    camera.position.set(T.x + 2.6 + (Math.random() - 0.5) * f.shake, 2.0 + (Math.random() - 0.5) * f.shake, T.z + 4.2);
    camera.lookAt(T.x, 0.8, T.z);
    if (t >= TS.END) endThrowScene();
  }
}

function endThrowScene() {
  const f = throwFx; if (!f) return;
  poof(f.partner.holder.position);
  dropChar(f.thrower); dropChar(f.partner);
  throwFx = null;
  player.holder.visible = true;
  if (scooter) scooter.visible = true;
  if (shieldMesh) shieldMesh.visible = true;
  // clear the obstacles right ahead so the run picks up safely
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.type === 'obs' && it.obj.position.z > P.z - 18) { it.obj.removeFromParent(); items.splice(i, 1); }
  }
  P.invuln = Math.max(P.invuln, 0.8);
  show('hud');
  G.state = 'play';
}


// ---------------------------------------------------------------- input
function move(dir) {
  if (G.state !== 'play') return;
  const lane = Math.max(0, Math.min(2, P.lane + dir));
  if (lane !== P.lane) sfx.lane();
  P.lane = lane;
}
function jump() {
  if (G.state !== 'play') return;
  if (P.y <= 0.001) { P.vy = JUMP_V; P.slide = 0; sfx.jump(); }
}
function slide() {
  if (G.state !== 'play') return;
  if (P.y > 0.01) P.vy = Math.min(P.vy, -14);   // quick drop from the air
  if (P.slide <= 0) sfx.slide();
  P.slide = SLIDE_TIME;
}
addEventListener('keydown', e => {
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a') move(-1);
  else if (k === 'ArrowRight' || k === 'd') move(1);
  else if (k === 'ArrowUp' || k === 'w' || k === ' ') jump();
  else if (k === 'ArrowDown' || k === 's') slide();
  else if (k === 'Escape' || k === 'p') togglePause();
  else if (k === 'e' || k === 'Enter') callPartner();
  else return;
  e.preventDefault();
});
let t0 = null;
addEventListener('pointerdown', e => { t0 = { x: e.clientX, y: e.clientY, used: false }; });
addEventListener('pointermove', e => {
  if (!t0 || t0.used) return;
  const dx = e.clientX - t0.x, dy = e.clientY - t0.y;
  if (Math.hypot(dx, dy) < 28) return;
  t0.used = true;
  if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1); else if (dy < 0) jump(); else slide();
});
addEventListener('pointerup', () => { t0 = null; });

// ---------------------------------------------------------------- UI flow
// (pop-up text is no longer used during play; kept for future use)
function toast(text, ms = 1100) {
  const t = $('toast'); t.textContent = text; t.style.opacity = 1;
  clearTimeout(toast.h); toast.h = setTimeout(() => (t.style.opacity = 0), ms);
}
$('callBtn').addEventListener('pointerdown', e => e.stopPropagation());
$('callBtn').onclick = () => callPartner();
function updateHud() {
  const full = G.meter >= PARTNER_COST;
  $('callFill').style.width = (G.meter / PARTNER_COST * 100) + '%';
  $('callBtn').disabled = !full;
  $('callBtn').classList.toggle('ready', full);
  $('coins').textContent = G.coins; $('hearts').textContent = G.hearts;
  $('stageName').textContent = `Stage ${G.stage + 1}: ${STAGES[G.stage].name}`;
  $('meter').style.width = (prog * 100).toFixed(1) + '%';
}
function card(title, text, btn, fn) {
  $('cardTitle').textContent = title; $('cardText').textContent = text; $('cardBtn').textContent = btn;
  $('cardBtn').onclick = () => { initAudio(); sfx.click(); show('card', false); fn(); };
  show('card');
}
function startStage() {
  resetStage();
  card(`Stage ${G.stage + 1}: ${STAGES[G.stage].name}`, ML.stages[G.stage], 'Go!', () => {
    G.state = 'play'; show('hud');
    startMusic(G.stage); setMusicTempo(G.stage);
    player.play('Run', 1.1); thief.play('Run', 1.1);
  });
  G.state = 'card';
  player.play('Idle'); thief.play('Idle');
}
function crash() {
  G.state = 'crash';
  sfx.crash();
  player.play('Idle');
  setTimeout(() => { resetStage(); G.state = 'play'; player.play('Run', 1.1); }, 1100);
}
function stageClear() {
  G.state = 'card'; endPower(true);
  G.stageCoins = G.coins; G.stageHearts = G.hearts; G.stageMeter = G.meter;
  if (G.stage < STAGES.length - 1) {
    sfx.stage();
    G.stage++;
    startStage();
  } else {
    stopMusic();
    startEnding();
  }
}
function showFinalCard() {
  sfx.win();
  show('hud', false);
  {
    let best = 0;
    try { best = +localStorage.getItem('ringChaseBest') || 0; if (G.coins > best) localStorage.setItem('ringChaseBest', G.coins); } catch (e) {}
    const title = G.coins > 600 ? ML.ranks[2] : G.coins > 300 ? ML.ranks[1] : ML.ranks[0];
    card(ML.caughtTitle, ML.caughtText(G.coins, G.hearts, title) + (best && G.coins > best ? ' ' + ML.newBest : ''), 'Play again', () => newGame(G.runnerName));
  }
}
// ---------------------------------------------------------------- ending cutscene: the big reveal
// Timed to the Jayaram / Major Sreekumar clip (18 s): tension while the masked thief stands surrounded,
// the mask comes off on the bass drop at 7.8 s and the camera circles him; the ring goes home at 12 s.
const DROP = 7.75, HIT2 = 12.0, END = 17.2;
let E = null;
function startEnding() {
  G.state = 'cutscene';
  show('hud', false); show('cine');
  $('nameCard').classList.remove('slam'); $('cineCaption').classList.remove('on');
  $('nameCard').textContent = ML.reveal;
  const T = new THREE.Vector3(0, 0, P.z - 6);
  // clear the track around the scene
  for (const it of items) { if (it.ch) dropChar(it.ch); it.obj.removeFromParent(); }
  items = [];
  if (bubble) { bubble.removeFromParent(); bubble = null; }
  thief.holder.position.copy(T); thief.holder.rotation.set(0, 0, 0); thief.root.rotation.z = 0;
  thief.face(1); thief.play('Idle');
  // runner and partner stand facing him, cousins close in around him
  if (player.name !== G.runnerName) swapModel(G.runnerName);
  player.holder.position.set(-0.85, 0, T.z + 2.3); player.holder.rotation.set(0, 0, 0); player.play('Idle');
  const partner = makeChar(partnerName()); partner.holder.position.set(0.85, 0, T.z + 2.3); partner.play('Idle'); world.add(partner.holder);
  const cast = [partner];
  const names = Object.keys(POWERS);
  names.forEach((n, i) => {
    const a = (-0.55 + i / (names.length - 1) * 1.1) * Math.PI + Math.PI;   // a half-circle behind him
    const c = makeChar(n);
    c.holder.position.set(T.x + Math.sin(a) * 2.4, 0, T.z + Math.cos(a) * 2.4);
    c.holder.lookAt(T.x, 0, T.z); c.face(1);                                 // face the thief
    c.play('Idle'); world.add(c.holder); cast.push(c);
  });
  initAudio();
  const music = playClip('jayaram', 1.0);
  // the timeline runs on the real clock (not frame time) so the visuals stay locked to the music on slow phones
  E = { t: 0, start: performance.now(), T, cast, partner, dropped: false, hit2: false, music, mask: null, ringFly: null };
  setTimeout(() => { if (E) { $('cineCaption').textContent = ML.whoIsIt; $('cineCaption').classList.add('on'); } }, 900);
}

function maskSprite() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = '#141414';
  x.beginPath(); x.moveTo(8, 40); x.quadraticCurveTo(128, -10, 248, 40); x.quadraticCurveTo(250, 80, 200, 86); x.quadraticCurveTo(150, 90, 128, 62); x.quadraticCurveTo(106, 90, 56, 86); x.quadraticCurveTo(6, 80, 8, 40); x.fill();
  x.fillStyle = '#e9e2d0';
  x.beginPath(); x.ellipse(78, 52, 26, 16, 0, 0, Math.PI * 2); x.ellipse(178, 52, 26, 16, 0, 0, Math.PI * 2); x.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  s.scale.set(0.9, 0.34, 1);
  return s;
}

function updateEnding(dt) {
  const e = E; if (!e) return;
  e.t = (performance.now() - e.start) / 1000;
  const T = e.T, t = e.t;
  const look = new THREE.Vector3(T.x, 1.15, T.z);
  if (t < 2) {                                     // swing round from behind the runners to face the thief
    const u = t / 2, k = u * u * (3 - 2 * u);
    camera.position.lerpVectors(new THREE.Vector3(0, 3.4, T.z + 8), new THREE.Vector3(0, 1.8, T.z + 4.4), k);
  } else if (t < DROP) {                           // slow push-in on the masked face
    const u = (t - 2) / (DROP - 2), k = u * u;
    camera.position.lerpVectors(new THREE.Vector3(0, 1.8, T.z + 4.4), new THREE.Vector3(0, 1.45, T.z + 1.7), k);
    look.y = 1.15 + 0.2 * k;
    camera.position.x += Math.sin(t * 9) * 0.01 * k;   // a little nervous shake as it builds
  } else if (t < 15.8) {                           // the drop: orbit around the revealed thief
    const u = (t - DROP) / (15.8 - DROP);
    const a = (1 - Math.pow(1 - u, 2)) * Math.PI * 2;
    const r = 2.0 + 1.2 * u;
    camera.position.set(T.x + Math.sin(a) * r, 1.4 + 0.5 * u, T.z + Math.cos(a) * r);
  } else {                                         // pull back to a wide celebration shot
    const u = Math.min(1, (t - 15.8) / 1.4), k = u * u * (3 - 2 * u);
    camera.position.lerpVectors(new THREE.Vector3(T.x, 1.9, T.z + 3.2), new THREE.Vector3(T.x, 4.2, T.z + 8.5), k);
    look.y = 1.15 - 0.2 * k;
  }
  camera.lookAt(look);

  if (!e.dropped && t >= DROP) {
    e.dropped = true;
    $('cineCaption').classList.remove('on');
    const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
    setTimeout(() => f.classList.remove('go'), 800);
    $('nameCard').classList.add('slam');
    // the mask flies off; if an unmasked Devan model exists, swap to it
    e.mask = maskSprite(); e.mask.position.set(T.x, 1.35, T.z + 0.45); world.add(e.mask);
    e.maskV = new THREE.Vector3(1.6, 3.2, 1.2);
    if (gltfs.devan_unmasked) {
      const old = thief; thief = makeChar('devan_unmasked');
      thief.holder.position.copy(old.holder.position); thief.face(1); world.add(thief.holder);
      if (stolenRing) thief.holder.add(stolenRing);
      dropChar(old);
    }
    thief.play('Wave');                            // sheepish wave
    for (let i = 0; i < 4; i++) poof(new THREE.Vector3(T.x + (Math.random() - 0.5) * 2, 0.5 + Math.random(), T.z + (Math.random() - 0.5) * 2));
    e.cast.forEach((c, i) => setTimeout(() => c.play('Wave'), 120 * i));
  }
  if (e.mask) {
    e.maskV.y -= 9 * dt;
    e.mask.position.addScaledVector(e.maskV, dt);
    e.mask.material.rotation += dt * 9;
    if (e.mask.position.y < -1) { e.mask.removeFromParent(); e.mask = null; }
  }
  if (!e.hit2 && t >= HIT2) {
    e.hit2 = true;
    // the ring flies back from the thief to Devika
    const devika = G.runnerName === 'devika' ? player : e.partner;
    if (stolenRing) {
      const from = new THREE.Vector3(); stolenRing.getWorldPosition(from);
      thief.holder.remove(stolenRing); world.add(stolenRing); stolenRing.position.copy(from);
      e.ringFly = { from, to: devika.holder.position.clone().add(new THREE.Vector3(0, 1.9, 0)), u: 0 };
    }
    $('cineCaption').textContent = ML.ringBack; $('cineCaption').classList.add('on');
  }
  if (e.ringFly && stolenRing) {
    const r = e.ringFly; r.u = Math.min(1, r.u + dt / 1.1);
    stolenRing.position.lerpVectors(r.from, r.to, r.u); stolenRing.position.y += Math.sin(r.u * Math.PI) * 1.2;
    stolenRing.rotation.y += dt * 8;
    if (r.u >= 1 && !r.done) { r.done = true; poof(r.to); sfx.ready(); }
  }
  if (t >= END) finishEnding();
}

function finishEnding() {
  if (!E) return;
  stopClip('jayaram');
  for (const c of E.cast) dropChar(c);
  if (E.mask) E.mask.removeFromParent();
  E = null;
  show('cine', false);
  G.state = 'card';
  showFinalCard();
}
$('skipBtn').onclick = () => { if (E) { E.t = END; finishEnding(); } };

function togglePause() {
  if (G.state === 'play') { G.state = 'paused'; show('paused'); stopMusic(); }
  else if (G.state === 'paused') { G.state = 'play'; show('paused', false); startMusic(G.stage); }
}
$('pauseBtn').onclick = togglePause;
// sound on/off, remembered on this device
const soundBtn = $('soundBtn');
const showSound = () => { soundBtn.textContent = isMuted() ? '🔇' : '🔊'; soundBtn.setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Turn sound off'); };
showSound();
soundBtn.addEventListener('pointerdown', e => e.stopPropagation());
soundBtn.onclick = () => { initAudio(); setMuted(!isMuted()); showSound(); };
$('resumeBtn').onclick = togglePause;
$('quitBtn').onclick = () => { show('paused', false); newGame(G.runnerName); };

function newGame(runnerName) {
  G.runnerName = runnerName;
  G.stage = 0; G.coins = G.hearts = G.stageCoins = G.stageHearts = 0; G.meter = G.stageMeter = 0;
  $('callTxt').textContent = 'Call ' + (runnerName === 'devika' ? 'Thajas' : 'Devika');
  dropChar(player); dropChar(thief);
  player = makeChar(runnerName); world.add(player.holder);
  thief = makeChar('devan'); world.add(thief.holder);
  // the stolen ring sparkles above the thief's head so you always know who to chase
  if (stolenRing) stolenRing.removeFromParent();
  stolenRing = getProp('ring');
  if (stolenRing) {
    stolenRing.scale.multiplyScalar(0.9); stolenRing.position.set(0, 2.25, 0);
    const shine = new THREE.Sprite(new THREE.SpriteMaterial(additive(GLOW_TEX.halo)));
    shine.scale.set(1.1, 1.1, 1); shine.position.set(0, 0.45, 0);
    stolenRing.add(shine);
    thief.holder.add(stolenRing);
  }
  clearStartScene();
  startStage();
}

// start screen: both runners standing on the stage
let startChars = [];
function startScene() {
  buildTrack(STAGES[0]);
  for (const [n, x] of [['devika', -0.9], ['thajas', 0.9]]) {
    const c = makeChar(n); c.face(1); c.play('Idle'); c.holder.position.set(x, 0, -2);
    world.add(c.holder); startChars.push(c);
  }
  // the couple's decorated seat on the engagement stage behind them
  const seat = getProp('back_seat');
  if (seat) { seat.position.set(0, 0, -3.3); world.add(seat); startProps.push(seat); }
  for (const x of [-1.9, 1.9]) {
    const lamp = getProp('nilavilakku');
    if (lamp) { lamp.position.set(x, 0, -2.4); world.add(lamp); startProps.push(lamp); }
  }
  titleCamera();
}
// camera framings for the menus
function titleCamera() { camera.position.set(0, 2.3, 5.2 + 2 * portrait); camera.lookAt(0, 1.4, -4); }
function selectCamera() { camera.position.set(0, 1.6, 2.6 + 1.8 * portrait); camera.lookAt(0, 1.1, -2); }
let startProps = [];
function clearStartScene() { startChars.forEach(dropChar); startChars = []; startProps.forEach(p => p.removeFromParent()); startProps = []; }
const quick = $('quickTest');
quick.checked = STAGE_SECONDS === 25;
quick.onchange = () => { STAGE_SECONDS = quick.checked ? 25 : 150; };
document.querySelectorAll('[data-runner]').forEach(b => b.onclick = () => {
  // on phones, go fullscreen and keep the screen awake while playing (both are optional)
  if (IS_PHONE && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
  initAudio(); sfx.click();
  startIntro(b.dataset.runner);
});

// ---------------------------------------------------------------- menus: title -> choose runner -> runner's intro
$('playBtn').onclick = () => {
  initAudio(); sfx.click();
  show('title', false); show('start'); G.state = 'select';
  selectCamera();
};
$('backBtn').onclick = () => { sfx.click(); show('start', false); show('title'); G.state = 'title'; titleCamera(); };

// The chosen runner's intro: their song plays (Darshana for Devika, Sagar Alias Jacky for Thajas)
// while the camera circles them. It runs for the whole song; Skip appears once the song is playing.
const INTROS = {
  devika: { clip: 'darshana', song: '♪ Darshana', line: 'The bride is ready to chase!' },
  thajas: { clip: 'jacky', song: '♪ Sagar Alias Jacky', line: 'The groom is on the case!' },
};
let I = null;
function startIntro(name) {
  const info = INTROS[name];
  G.state = 'intro';
  show('start', false); show('intro');
  $('introName').textContent = name === 'devika' ? 'Devika' : 'Thajas';
  $('introSong').textContent = info.song;
  $('introLine').textContent = info.line;
  $('introFill').style.width = '0%';
  $('introStatus').textContent = 'Getting ready…';
  $('introSkip').hidden = true;
  const me = startChars.find(c => c.name === name);
  for (const c of startChars) c.holder.visible = c === me;     // spotlight on the chosen runner
  me.play('Wave');
  I = { name, me, start: performance.now(), dur: 6, playing: false, done: false };
  const mine = I;
  // wait for the song (up to 5 s); without it, the intro still runs for a few seconds
  Promise.race([whenClip(info.clip), new Promise(r => setTimeout(r, 5000))]).then(() => {
    if (I !== mine) return;
    if (playClip(info.clip, 1.0)) { mine.dur = clipDuration(info.clip); }
    mine.start = performance.now(); mine.playing = true;
    $('introSkip').hidden = false;
  });
}
function updateIntro() {
  const i = I; if (!i) return;
  const t = (performance.now() - i.start) / 1000;
  const p = i.playing ? Math.min(1, t / i.dur) : 0;
  $('introFill').style.width = (p * 100).toFixed(1) + '%';
  if (i.playing) $('introStatus').textContent = p < 1 ? `Starting in ${Math.ceil(i.dur - t)}s` : 'Here we go!';
  // slow orbit and push-in around the runner
  const c = i.me.holder.position, a = Math.sin(t * 0.25) * 0.7, r = 3.0 - 0.9 * Math.min(1, t / 12);
  camera.position.set(c.x + Math.sin(a) * r, 1.25, c.z + Math.cos(a) * r);
  camera.lookAt(c.x, 1.0, c.z);
  if (i.playing && t >= i.dur) endIntro();
}
function endIntro() {
  const i = I; if (!i || i.done) return;
  i.done = true; I = null;
  fadeClip(INTROS[i.name].clip, 0.5);
  show('intro', false);
  for (const c of startChars) c.holder.visible = true;
  newGame(i.name);
}
$('introSkip').onclick = () => { sfx.click(); endIntro(); };

// ---------------------------------------------------------------- main loop
const clock = new THREE.Clock();
function update(dt) {
  const st = STAGES[G.stage];
  elapsed += dt;
  const speedMul = active && active.who === 'surya' ? 1.6 : active && active.who === 'dev' ? 1.35 : 1;
  P.speed = st.speed + 1.5 * Math.min(1, elapsed / STAGE_SECONDS);
  const v = P.speed * speedMul;
  P.z -= v * dt;

  // progress toward the thief (guaranteed catch at 100%)
  prog = Math.min(1, prog + dt / STAGE_SECONDS * (speedMul > 1 ? 1.6 : 1));
  if (prog >= 1) { stageClear(); return; }

  // as Rohith you steer clear of obstacles automatically
  if (active && active.who === 'rohith') {
    const ahead = items.find(it => it.type === 'obs' && it.lane === P.lane && it.obj.position.z < P.z && it.obj.position.z > P.z - 7);
    if (ahead) {
      const blocked = new Set(items.filter(it => it.type === 'obs' && it.obj.position.z < P.z + 1 && it.obj.position.z > P.z - 7).map(it => it.lane));
      const opts = [P.lane - 1, P.lane + 1].filter(l => l >= 0 && l <= 2 && !blocked.has(l));
      if (opts.length) P.lane = opts[0];
    }
  }

  // lateral (smooth lane change), vertical (jump arc)
  const dx = LANES[P.lane] - P.x;
  P.x += dx * Math.min(1, dt * 16);                  // quick, snappy lane dodge
  const wasAir = P.y > 0.001;
  P.vy += GRAVITY * dt; P.y += P.vy * dt;
  if (P.y < 0) { P.y = 0; P.vy = 0; if (wasAir) { P.land = 0.18; sfx.land(); } }
  P.slide = Math.max(0, P.slide - dt);
  P.land = Math.max(0, (P.land || 0) - dt);
  P.invuln = Math.max(0, P.invuln - dt);
  const riding = active && active.who === 'dev';
  const lift = riding ? 0.6 : 0;
  const h = player.holder;
  h.position.set(P.x, P.y + lift, P.z);
  if (scooter) { scooter.position.set(P.x, P.y, P.z - 0.15); scooter.rotation.z = -dx * 0.12; }

  // body language: turn and lean into lane dodges, lie back to slide (the Jump/Slide animations do the limbs)
  const k = Math.min(1, dt * 16);
  const yawT = -dx * 0.4;
  const rollT = -dx * 0.16;
  const pitchT = P.slide > 0 && !riding ? 0.85 : 0;
  h.rotation.y += (yawT - h.rotation.y) * k;
  h.rotation.z += (rollT - h.rotation.z) * k;
  h.rotation.x += (pitchT - h.rotation.x) * Math.min(1, dt * 20);
  // tiny squash on landing so jumps feel grounded
  const squash = P.land > 0 ? 1 - 0.12 * Math.sin(P.land / 0.18 * Math.PI) : 1;
  player.root.scale.set(CHAR_SCALE * (2 - squash), CHAR_SCALE * squash, CHAR_SCALE * (2 - squash));

  if (riding) player.play('Idle');
  else if (P.slide > 0) player.play('Slide', 1, 0.08);
  else if (P.y > 0.001) player.play('Jump', 1, 0.08);
  else player.play('Run', 1.05 + (v - 8) * 0.05);
  if (shieldMesh) shieldMesh.position.set(P.x, P.y + 0.8, P.z);

  // power-up timer
  if (active) {
    active.t -= dt;
    if (!active.cosmetic) $('powerBar').style.width = Math.max(0, active.t / active.max * 100) + '%';
    if (active.t <= 0) endPower();
  }

  // spawn ahead
  while (spawnZ > P.z - 75) {
    const free = spawnRow(spawnZ);
    powerTimer += 1;
    if (elapsed > nextPower && !items.some(i => i.type === 'token')) {
      spawnToken(spawnZ + 5, free[0]);
      nextPower = elapsed + 18 + Math.random() * 10;
    }
    spawnZ -= Math.max(11, v * 1.25);
  }

  // items
  const pTop = P.y + (P.slide > 0 ? SLIDE_H : PLAYER_H) + lift;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i], o = it.obj;
    if (it.vz) o.position.z += it.vz * dt;
    if (it.type === 'coin' || it.type === 'heart') o.rotation.y += dt * 4;
    if (it.type === 'token') animateGlow(it.fx, elapsed);
    if (it.flying) { o.position.y += it.flying.vy * dt; it.flying.vy -= 20 * dt; o.rotation.x += dt * 8; o.position.x += it.flying.vx * dt; }

    // magnet pulls coins in
    if (active && active.who === 'gowri' && (it.type === 'coin' || it.type === 'heart')) {
      const d = o.position.z - P.z;
      if (d < 0 && d > -14) { o.position.x += (P.x - o.position.x) * Math.min(1, dt * 8); o.position.z += (P.z - o.position.z) * Math.min(1, dt * 6); it.lane = P.lane; o.position.y += (P.y + 0.7 - o.position.y) * Math.min(1, dt * 8); }
    }

    const dz = Math.abs(o.position.z - P.z), dx = Math.abs(o.position.x - P.x);
    if (it.type === 'coin' || it.type === 'heart') {
      if (dz < 0.7 && dx < 0.7 && Math.abs(o.position.y - (P.y + lift + 0.7)) < 1.0) {
        if (it.type === 'coin') { G.coins++; sfx.coin(); } else { G.hearts++; sfx.heart(); }
        const was = G.meter;
        G.meter = Math.min(PARTNER_COST, G.meter + (it.type === 'coin' ? 1 : 5));
        if (was < PARTNER_COST && G.meter >= PARTNER_COST) sfx.ready();   // the meter button glows and pulses; no pop-up text
        o.removeFromParent(); items.splice(i, 1); continue;
      }
    } else if (it.type === 'token') {
      if (dz < 0.9 && dx < 0.8) {
        dropChar(it.ch); o.removeFromParent(); items.splice(i, 1);
        if (POWER_SCENES[it.who]) startPowerScene(it.who); else activate(it.who);   // some cousins get an entrance first
        continue;
      }
    } else if (it.type === 'obs' && !it.hit) {
      if (dz < it.hz + 0.3 && dx < it.hx + 0.25) {
        let hit = false;
        if (it.kind === 'low') hit = P.y + lift < it.top - 0.05;
        else if (it.kind === 'high') hit = pTop > it.bottom;
        else hit = true;
        if (hit) {
          if (active && active.who === 'rohith') { /* carried: pass by */ }
          else if (smashing() || P.invuln > 0) { knock(it); }
          else if (P.shield) { P.invuln = 1; knock(it); endPower(); }
          else { crash(); return; }
        }
      }
    }
    if (o.position.z > P.z + 8 || o.position.y < -5) { if (it.ch) dropChar(it.ch); o.removeFromParent(); items.splice(i, 1); }
  }

  // thief runs ahead, swaps lanes, hops over things
  thiefTimer -= dt;
  if (thiefTimer <= 0) { thiefLane = Math.floor(Math.random() * 3); thiefTimer = 2.5 + Math.random() * 2.5; }
  thiefX += (LANES[thiefLane] - thiefX) * Math.min(1, dt * 4);
  const tz = P.z - (4 + 16 * (1 - prog));
  const near = items.some(it => it.type === 'obs' && it.lane === thiefLane && Math.abs(it.obj.position.z - tz) < 1.6);
  if (near && thiefHop <= 0) thiefHop = 0.6;
  thiefHop -= dt;
  const hopY = thiefHop > 0 ? Math.sin((1 - thiefHop / 0.6) * Math.PI) * 1.8 : 0;
  stumble = Math.max(0, stumble - dt);
  knockT = Math.max(0, knockT - dt);
  if (knockT > 0) {
    // knocked flat on his face, then scrambles back up
    const down = knockT > 0.5 ? 1 : knockT / 0.5;
    thief.holder.rotation.x += (-1.45 * down - thief.holder.rotation.x) * Math.min(1, dt * 12);
    thief.holder.position.set(thiefX, 0.15 * down, tz);
    thief.play('Idle');
  } else {
    thief.holder.rotation.x += (0 - thief.holder.rotation.x) * Math.min(1, dt * 12);
    thief.holder.position.set(thiefX, hopY, tz);
    thief.play('Run', 1.1);
  }
  thief.root.rotation.z = stumble > 0 ? Math.sin(stumble * 14) * 0.5 : 0;
  if (stolenRing) { stolenRing.rotation.y += dt * 2.5; stolenRing.position.y = 2.25 + Math.sin(elapsed * 3) * 0.08; }

  recycleTrack(P.z);
  updateHud();
}

function knock(it) {
  it.hit = true;
  sfx.smash();
  it.flying = { vy: 7, vx: (Math.random() - 0.5) * 10 };
}

function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  if (G.state === 'play') update(dt);
  for (const m of mixers) m.update(G.state === 'paused' ? 0 : dt);
  if (G.state !== 'paused') updatePoofs(dt);
  if (sky) sky.update(G.state === 'paused' ? 0 : dt, camera.position);
  if (G.state === 'cutscene') updateEnding(dt);
  else if (G.state === 'throwscene') updateThrowScene();
  else if (G.state === 'powerscene') { /* gameplay frozen behind the entrance strip */ }
  else if (G.state === 'intro') updateIntro();
  else if (player && ['play', 'crash', 'card', 'paused'].includes(G.state)) {
    // camera follows tightly behind, swinging with lane dodges and rising a little on jumps
    const target = new THREE.Vector3(P.x * (0.7 - 0.3 * portrait), 3.3 + 1.2 * portrait + P.y * 0.35, P.z + 5.4 + 1.8 * portrait);
    camera.position.lerp(target, Math.min(1, dt * 8));
    camera.lookAt(P.x * (0.55 - 0.3 * portrait), 1.0 + P.y * 0.3, P.z - 8);
  }
  renderer.render(scene, camera);
  if (PS) renderPowerScene();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- load
const loader = new GLTFLoader();
let done = 0;
const TOTAL = MODELS.length + propCount();   // characters + all stage props
const tick = () => { done++; document.querySelector('#bar b').style.width = Math.min(100, done / TOTAL * 100) + '%'; };
Promise.all([
  ...MODELS.map(n => loadGLB(loader, `models/${n}.glb?v=4`).then(g => { gltfs[n] = g; tick(); })),
  ...PROP_KEYS.map(k => loadStageProps(loader, k, tick)),
]).then(() => {
  // optional: an unmasked Devan for the reveal (models/devan_unmasked.glb); the ending works without it
  loadGLB(loader, 'models/devan_unmasked.glb?v=1').then(g => { gltfs.devan_unmasked = g; }).catch(() => {});
  show('loading', false); show('title');
  G.state = 'title';
  startScene();
}).catch(err => {
  document.querySelector('#loading h2').textContent = 'Could not load the characters. Check your connection and reload.';
  console.error(err);
});
requestAnimationFrame(frame);

// test hooks (only with ?debug): advance the game without waiting for real time
if (params.has('debug')) {
  window.__game = {
    G, get P() { return P; }, get player() { return player; }, get items() { return items; }, get prog() { return prog; }, get active() { return active; },
    step(seconds, dt = 1 / 30) { for (let t = 0; t < seconds && G.state === 'play'; t += dt) { update(dt); for (const m of mixers) m.update(dt); } return G.state; },
    give(who) { activate(who); }, sfx, ending() { stopMusic(); startEnding(); }, get E() { return E; },
    seek(t) { if (!E) return; const prev = E.t; for (let s = prev; s <= t && E; s += 0.05) { E.start = performance.now() - s * 1000; updateEnding(0.05); } if (E) { E.start = performance.now() - t * 1000; updateEnding(0); } for (const m of mixers) m.update(0.3); renderer.render(scene, camera); },
    fillMeter() { G.meter = PARTNER_COST; updateHud(); }, callPartner,
    powerScene(who) { startPowerScene(who); }, psSeek(t) { if (PS) { PS.start = performance.now() - t * 1000; PS.spoke = true; renderer.render(scene, camera); for (const m of mixers) m.update(0.05); renderPowerScene(); } }, get PS() { return PS; },
    throwSeek(t) { if (!throwFx) return; for (let s = 0; s <= t; s += 0.1) { throwFx.start = performance.now() - s * 1000; updateThrowScene(); if (!throwFx) return; } for (const m of mixers) m.update(0.2); renderer.render(scene, camera); }, get throwFx() { return throwFx; }, get knockT() { return knockT; },
    token(who, ahead = 7) {
      for (const it of items.filter(i => i.type !== 'token' && i.lane === P.lane && i.obj.position.z > P.z - ahead - 3)) { it.obj.removeFromParent(); items.splice(items.indexOf(it), 1); }
      spawnToken(P.z - ahead, P.lane, who);
    },
    goStage(n) {
      if (!player) { player = makeChar('thajas'); world.add(player.holder); thief = makeChar('devan'); world.add(thief.holder); clearStartScene(); show('start', false); }
      show('card', false); show('title', false); show('start', false); G.stage = n; resetStage(); G.state = 'play'; show('hud'); player.play('Run'); thief.play('Run');
      P.invuln = 99;
      for (let t = 0; t < 2; t += 1 / 30) update(1 / 30);
      P.invuln = 0;
      camera.position.set(P.x * 0.5, 3.4, P.z + 5.6); camera.lookAt(P.x * 0.35, 1.0, P.z - 8);
      G.state = 'paused';
    },
    move, jump, slide,
  };
}
