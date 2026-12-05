// All sound is synthesised live with the Web Audio API: no sound files to download or license.
// Effects for every game event, plus a looping festive tune (tabla-style drums, a drone and a
// flute-like melody on a bright pentatonic scale) that speeds up a little each stage.
let ctx = null, master, sfxBus, musicBus, noiseBuf;
let muted = false;
try { muted = localStorage.getItem('ringChaseMuted') === '1'; } catch (e) {}

export function initAudio() {             // call from a tap/click (browsers need a user gesture)
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.32; musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  loadClips();
}
// ------------------------------------------------------------ recorded clips (files you add in game/sfx)
const CLIP_FILES = {
  chath: 'sfx/chath-chath.mp3', jayaram: 'sfx/jayaram.mp3', oodikkoo: 'sfx/oodikkoo.mp3',
  surya: 'sfx/innu-ninte-avasanamaada.mp3',                              // Surya: "innu ninte avasaanamaada"
  iniyum: 'sfx/iniyum-thallan.mp3',                                      // Devan after every hit he takes
  cycle: 'sfx/cycle-ottikkunne.mp3', hammeee: 'sfx/hammeee.mp3',         // Devan's random power-up reactions (with oodikkoo)
  darshana: 'sfx/darshana.mp3', jacky: 'sfx/sagar-alias-jacky.mp3',   // the runners' intro songs
};
const clips = {}, clipPlaying = {}, clipSources = {}, clipWaiters = {};
export const clipReady = name => !!clips[name];
export const clipDuration = name => (clips[name] ? clips[name].duration : 0);
// resolves once a clip has finished downloading and decoding
export function whenClip(name) {
  return clips[name] ? Promise.resolve() : new Promise(r => (clipWaiters[name] = clipWaiters[name] || []).push(r));
}
// fade a clip out over a short time, then stop it
export function fadeClip(name, secs = 0.6) {
  const s = clipSources[name]; if (!s || !s._gain) return;
  s._gain.gain.setTargetAtTime(0.0001, ctx.currentTime, secs / 4);
  setTimeout(() => stopClip(name), secs * 1000);
}
export function stopClip(name) { try { clipSources[name] && clipSources[name].stop(); } catch (e) {} }
function loadClips() {
  for (const [name, url] of Object.entries(CLIP_FILES)) {
    fetch(url).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(buf => {
      clips[name] = buf;
      (clipWaiters[name] || []).forEach(f => f()); clipWaiters[name] = [];
    }).catch(() => {});
  }
}
// play a clip once; skipped if it's still playing so it never stacks up
export function playClip(name, vol = 1) {
  if (!ctx || !clips[name] || clipPlaying[name]) return false;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = clips[name]; g.gain.value = vol;
  s.connect(g); g.connect(sfxBus);
  clipPlaying[name] = true; clipSources[name] = s; s._gain = g;
  s.onended = () => { clipPlaying[name] = false; clipSources[name] = null; };
  s.start();
  return true;
}
export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('ringChaseMuted', m ? '1' : '0'); } catch (e) {}
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
}

// ------------------------------------------------------------ building blocks
function tone(freq, dur, { type = 'sine', vol = 0.3, to = null, at = 0, attack = 0.005, bus = sfxBus, vibrato = 0 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  if (vibrato) {
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 5.5; lg.gain.value = freq * vibrato;
    lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, { vol = 0.3, at = 0, filter = 'lowpass', freq = 1200, to = null, q = 0.8, bus = sfxBus } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = filter; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

// ------------------------------------------------------------ effects
const jitter = () => 1 + (Math.random() - 0.5) * 0.04;
export const sfx = {
  coin() { const k = jitter(); tone(1318 * k, 0.08, { vol: 0.16, type: 'square' }); tone(1975 * k, 0.16, { vol: 0.14, type: 'square', at: 0.05 }); },
  heart() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, { vol: 0.15, type: 'triangle', at: i * 0.05 })); },
  jump() { tone(320, 0.18, { type: 'triangle', vol: 0.22, to: 760 }); noise(0.15, { vol: 0.06, filter: 'highpass', freq: 2500 }); },
  land() { tone(140, 0.09, { vol: 0.18, to: 70 }); },
  slide() { noise(0.35, { vol: 0.16, filter: 'bandpass', freq: 600, to: 2600, q: 1.2 }); },
  lane() { noise(0.09, { vol: 0.08, filter: 'bandpass', freq: 1800, to: 900, q: 2 }); },
  crash() {
    noise(0.45, { vol: 0.45, filter: 'lowpass', freq: 1400, to: 200 });
    tone(180, 0.5, { vol: 0.4, to: 45, type: 'sine' });
    [523, 415, 330].forEach((f, i) => tone(f, 0.16, { vol: 0.12, type: 'square', at: 0.25 + i * 0.12 }));   // "uh-oh" descending
  },
  smash() { noise(0.22, { vol: 0.3, filter: 'lowpass', freq: 2200, to: 300 }); tone(260, 0.15, { vol: 0.2, to: 90 }); },
  power() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, { vol: 0.14, type: 'triangle', at: i * 0.055 })); noise(0.5, { vol: 0.05, filter: 'highpass', freq: 5000 }); },
  powerEnd() { [784, 659, 523].forEach((f, i) => tone(f, 0.14, { vol: 0.1, type: 'triangle', at: i * 0.06 })); },
  shield() { tone(440, 0.4, { vol: 0.15, type: 'sine', to: 880 }); tone(660, 0.4, { vol: 0.1, type: 'sine', to: 1320, at: 0.05 }); },
  scooter() { tone(110, 0.6, { vol: 0.12, type: 'sawtooth', to: 220 }); tone(880, 0.12, { vol: 0.12, type: 'square', at: 0.05 }); tone(880, 0.12, { vol: 0.12, type: 'square', at: 0.22 }); },   // engine rev + horn
  prank() { tone(900, 0.35, { vol: 0.16, type: 'sine', to: 200 }); tone(200, 0.15, { vol: 0.2, at: 0.33, to: 90 }); },             // slide-whistle slip
  ready() { [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.25, { vol: 0.12, type: 'sine', at: i * 0.07 })); },
  throw() { noise(0.5, { vol: 0.2, filter: 'bandpass', freq: 400, to: 3000, q: 1.5 }); tone(300, 0.4, { vol: 0.1, type: 'triangle', to: 900 }); },
  hit() {
    noise(0.3, { vol: 0.45, filter: 'lowpass', freq: 1800, to: 150 }); tone(120, 0.35, { vol: 0.45, to: 40 });
    for (let i = 0; i < 6; i++) noise(0.25, { vol: 0.05, filter: 'bandpass', freq: 1500 + i * 300, at: 0.15 + i * 0.04, q: 3 });  // little crowd "ooh"
  },
  click() { tone(660, 0.06, { vol: 0.12, type: 'triangle' }); },
  stage() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, { vol: 0.16, type: 'triangle', at: i * 0.11 })); tone(1047, 0.6, { vol: 0.12, type: 'triangle', at: 0.44, vibrato: 0.01 }); },
  win() {
    const notes = [523, 659, 784, 1047, 784, 1047, 1319, 1568];
    notes.forEach((f, i) => tone(f, 0.32, { vol: 0.17, type: 'triangle', at: i * 0.13, vibrato: 0.008 }));
    for (let i = 0; i < 8; i++) noise(0.6, { vol: 0.12, filter: 'highpass', freq: 3000, at: 1.1 + i * 0.18 });   // fireworks crackle
  },
};

// ------------------------------------------------------------ music
// Mohanam-style pentatonic (C D E G A) melody over a drone, with tabla-like drums.
const SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3, 784.0, 880.0];
const PHRASES = [
  [5, 7, 8, 7, 5, 4, 3, 4, 5, -1, 7, 5, 4, 3, 2, -1],
  [3, 4, 5, 7, 8, 9, 8, 7, 5, -1, 4, 5, 3, 2, 0, -1],
  [7, 7, 8, 7, 5, 5, 4, 5, 7, 8, 9, 8, 7, 5, 4, -1],
  [2, 3, 4, 3, 2, 0, 2, 3, 4, 5, 4, 3, 2, -1, 0, -1],
];
let musicOn = false, nextNote = 0, step = 0, tempo = 118, timer = null, phrase = 0;
function drum(kind, t) {
  const at = t - ctx.currentTime;
  if (kind === 'dha') { tone(95, 0.28, { vol: 0.5, to: 55, at, bus: musicBus }); tone(330, 0.12, { vol: 0.12, at, bus: musicBus, to: 300 }); }
  if (kind === 'na') tone(520, 0.1, { vol: 0.16, at, bus: musicBus, to: 480 });
  if (kind === 'ti') noise(0.05, { vol: 0.08, filter: 'highpass', freq: 6000, at, bus: musicBus });
}
function scheduleStep(t) {
  const s = step % 16;
  if (s % 8 === 0) drum('dha', t);
  if (s % 8 === 3 || s % 8 === 6) drum('na', t);
  if (s % 2 === 1) drum('ti', t);
  if (s === 0) {                                   // drone: tonic + fifth, soft
    const at = t - ctx.currentTime, dur = 16 * 60 / tempo / 4;
    tone(130.8, dur, { type: 'sawtooth', vol: 0.025, at, attack: 0.3, bus: musicBus });
    tone(196.0, dur, { type: 'sawtooth', vol: 0.018, at, attack: 0.3, bus: musicBus });
  }
  const n = PHRASES[phrase][s];
  if (n >= 0) tone(SCALE[n] * 2, 60 / tempo / 2 * 0.95, { type: 'triangle', vol: 0.07, at: t - ctx.currentTime, attack: 0.02, bus: musicBus, vibrato: 0.006 });
  step++;
  if (step % 16 === 0) phrase = (phrase + 1) % PHRASES.length;
}
function scheduler() {
  if (!musicOn || !ctx) return;
  while (nextNote < ctx.currentTime + 0.15) { scheduleStep(nextNote); nextNote += 60 / tempo / 4; }
}
export function startMusic(stage = 0) {
  if (!ctx) return;
  tempo = 112 + stage * 6;
  if (musicOn) return;
  musicOn = true; nextNote = ctx.currentTime + 0.1; step = 0;
  timer = setInterval(scheduler, 50);
}
export function stopMusic() { musicOn = false; clearInterval(timer); }
export function setMusicTempo(stage) { tempo = 112 + stage * 6; }
